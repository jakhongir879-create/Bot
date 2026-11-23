"""Agentning "miyasi": Claude bilan fikrlash va vositalarni chaqirish sikli."""
from __future__ import annotations

import asyncio
import logging
import os

import anthropic

from .config import PRICES, Agent
from .store import Store
from .tools import Sender, run_tool, tool_definitions

log = logging.getLogger("brain")

MAX_STEPS = 15
FALLBACK_MODELS = {"claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2"}
BASE_BETAS = ["thinking-binding-controls-2026-08-01"]


class BudgetExceeded(Exception):
    pass


class Brain:
    def __init__(self, store: Store):
        self.store = store
        self.client = anthropic.AsyncAnthropic(max_retries=4)
        self.sem = asyncio.Semaphore(int(os.environ.get("MAX_CONCURRENCY", "8")))
        self.global_budget = float(os.environ.get("GLOBAL_DAILY_BUDGET_USD", "20"))
        self.chat_locks: dict[tuple[str, str], asyncio.Lock] = {}

    # ---------- xarajat ----------
    def _check_budget(self, agent: Agent) -> None:
        if self.store.spent_today() >= self.global_budget:
            raise BudgetExceeded("Bugungi umumiy limit tugadi")
        if self.store.spent_today(agent.name) >= agent.daily_budget_usd:
            raise BudgetExceeded(f"'{agent.name}' agentining bugungi limiti tugadi")

    def _record(self, agent: Agent, usage) -> None:
        pin, pout = PRICES[agent.model]
        inp = usage.input_tokens or 0
        cw = getattr(usage, "cache_creation_input_tokens", 0) or 0
        cr = getattr(usage, "cache_read_input_tokens", 0) or 0
        out = usage.output_tokens or 0
        cost = (inp * pin + cw * pin * 1.25 + cr * pin * 0.1 + out * pout) / 1_000_000
        # web_search: $10 / 1000 qidiruv
        stu = getattr(usage, "server_tool_use", None)
        if stu is not None:
            cost += (getattr(stu, "web_search_requests", 0) or 0) * 0.01
        self.store.add_usage(agent.name, cost, inp + cw + cr, out)

    # ---------- tarix ----------
    @staticmethod
    def _trim(messages: list, turns: int) -> list:
        """Eng eski suhbatlarni boshidan kesadi (faqat oddiy foydalanuvchi xabari chegarasidan)."""
        starts = [i for i, m in enumerate(messages)
                  if m["role"] == "user" and isinstance(m["content"], str)]
        if len(starts) > turns:
            return messages[starts[-turns]:]
        return messages

    # ---------- asosiy sikl ----------
    async def run(self, agent: Agent, chat: str, text: str, *, sender: Sender | None = None) -> str:
        lock = self.chat_locks.setdefault((agent.name, chat), asyncio.Lock())
        async with lock:
            try:
                self._check_budget(agent)
            except BudgetExceeded as e:
                return f"⚠️ {e}. Ertaga yana ishlayman."

            history = self._trim(self.store.get_history(agent.name, chat), agent.history_turns)
            if history and history[-1]["role"] == "user":
                # oldingi ish chala qolgan (tool_result bilan tugagan) - yangi matnni shunga qo'shamiz
                history[-1]["content"].append({"type": "text", "text": text})
                messages = history
            else:
                messages = history + [{"role": "user", "content": text}]

            try:
                answer = await self._loop(agent, messages, sender)
            except BudgetExceeded as e:
                answer = f"⚠️ {e}. Ish to'xtatildi."
            except anthropic.RateLimitError:
                return "⏳ Hozir so'rovlar ko'p, birozdan keyin qayta yozing."
            except anthropic.AuthenticationError:
                log.error("ANTHROPIC_API_KEY noto'g'ri")
                return "⚠️ API kalit noto'g'ri. Administrator .env faylini tekshirsin."
            except anthropic.APIStatusError as e:
                log.error("API xatosi %s: %s", e.status_code, e.message)
                if e.status_code == 400 and "credit" in str(e.message).lower():
                    return "⚠️ Anthropic hisobida kredit tugagan."
                return "⚠️ Texnik xatolik, birozdan keyin urinib ko'ring."
            except anthropic.APIConnectionError:
                return "⚠️ Claude serveriga ulanib bo'lmadi, birozdan keyin urinib ko'ring."

            self.store.save_history(agent.name, chat, messages)
            return answer

    async def _loop(self, agent: Agent, messages: list, sender: Sender | None) -> str:
        tools = tool_definitions(agent.tools, agent.model)
        betas = list(BASE_BETAS)
        extra: dict = {}
        if agent.model in FALLBACK_MODELS:
            betas.append("server-side-fallback-2026-07-01")
            extra["fallbacks"] = "default"
        if tools:
            extra["tools"] = tools

        allowed = {t["name"] for t in tools if "input_schema" in t}
        texts: list[str] = []
        for _ in range(MAX_STEPS):
            self._check_budget(agent)
            async with self.sem:
                async with self.client.beta.messages.stream(
                    model=agent.model,
                    max_tokens=agent.max_tokens,
                    system=[{"type": "text", "text": agent.system}],
                    messages=messages,
                    thinking={"type": "adaptive",
                              "block_binding": {"prefix_mismatch_behavior": "drop_block"}},
                    output_config={"effort": agent.effort},
                    cache_control={"type": "ephemeral"},
                    betas=betas,
                    **extra,
                ) as stream:
                    resp = await stream.get_final_message()
            self._record(agent, resp.usage)

            messages.append({"role": "assistant",
                             "content": [b.model_dump(mode="json", exclude_none=True) for b in resp.content]})
            texts = [b.text for b in resp.content if b.type == "text" and b.text.strip()]

            if resp.stop_reason == "refusal":
                return "Kechirasiz, bu so'rovga javob bera olmayman."
            if resp.stop_reason == "pause_turn":
                continue  # server vositasi (web qidiruv) davom etadi
            if resp.stop_reason != "tool_use":
                break

            results = []
            for block in resp.content:
                if block.type != "tool_use":
                    continue
                try:
                    if block.name not in allowed:
                        raise ValueError(f"{block.name} bu agentga ruxsat etilmagan")
                    out = await run_tool(block.name, dict(block.input), agent=agent.name,
                                         store=self.store, sender=sender)
                    results.append({"type": "tool_result", "tool_use_id": block.id, "content": out})
                except Exception as e:  # vosita xatosini Claude'ga qaytaramiz
                    log.warning("[%s] %s xato: %s", agent.name, block.name, e)
                    results.append({"type": "tool_result", "tool_use_id": block.id,
                                    "content": f"Xato: {e}", "is_error": True})
            messages.append({"role": "user", "content": results})
        else:
            log.warning("[%s] %d qadamdan oshdi", agent.name, MAX_STEPS)

        return "\n\n".join(texts) or "(javob yo'q)"

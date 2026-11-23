"""Agentlarni agents/*.yaml fayllaridan o'qish."""
from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
AGENTS_DIR = ROOT / "agents"
DATA_DIR = ROOT / "data"

KNOWN_TOOLS = {"web_search", "web_fetch", "eslatma", "telegram_yuborish", "vaqt"}
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,62}$")

# $ / 1M token (kirish, chiqish). Kesh o'qish kirish narxining ~10%.
PRICES = {
    "claude-opus-5-5": (4.0, 20.0),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-haiku-5-5": (0.10, 0.50),
    "claude-fable-5-2": (8.0, 40.0),
}


class ConfigError(Exception):
    pass


@dataclass
class Schedule:
    cron: str            # "0 9 * * *" -> har kuni 09:00 (Toshkent vaqti)
    task: str            # agentga beriladigan topshiriq
    report_chat_id: int | None = None  # natijani Telegramga yuborish (ixtiyoriy)


@dataclass
class Agent:
    name: str
    system: str
    model: str = "claude-opus-5-5"
    effort: str = "medium"
    max_tokens: int = 16000
    tools: list[str] = field(default_factory=list)
    daily_budget_usd: float = 2.0
    history_turns: int = 20
    token_env: str | None = None          # Telegram bot tokeni turgan o'zgaruvchi nomi
    allowed_users: list[int] = field(default_factory=list)  # bo'sh = hamma yoza oladi
    schedules: list[Schedule] = field(default_factory=list)
    enabled: bool = True

    @property
    def telegram_token(self) -> str | None:
        return os.environ.get(self.token_env) if self.token_env else None


def _parse(path: Path) -> Agent:
    raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    name = raw.get("name") or path.stem
    if not NAME_RE.match(name):
        raise ConfigError(f"{path.name}: nom faqat kichik lotin harf, raqam, '-' va '_' bo'lishi kerak")
    if not raw.get("system"):
        raise ConfigError(f"{path.name}: 'system' (agentning vazifasi) yozilmagan")
    tools = raw.get("tools") or []
    unknown = set(tools) - KNOWN_TOOLS
    if unknown:
        raise ConfigError(f"{path.name}: noma'lum vosita(lar): {', '.join(sorted(unknown))}. "
                          f"Mavjud: {', '.join(sorted(KNOWN_TOOLS))}")
    model = raw.get("model", "claude-opus-5-5")
    if model not in PRICES:
        raise ConfigError(f"{path.name}: model '{model}' tanilmadi. Mavjud: {', '.join(PRICES)}")
    effort = raw.get("effort", "medium")
    if effort not in {"low", "medium", "high", "xhigh", "max"}:
        raise ConfigError(f"{path.name}: effort low/medium/high/xhigh/max bo'lishi kerak")
    schedules = []
    for s in raw.get("schedules") or []:
        if not s.get("cron") or not s.get("task"):
            raise ConfigError(f"{path.name}: har bir schedule'da 'cron' va 'task' bo'lishi kerak")
        if len(s["cron"].split()) != 5:
            raise ConfigError(f"{path.name}: cron 5 qismdan iborat bo'lishi kerak, masalan '0 9 * * *'")
        schedules.append(Schedule(cron=s["cron"], task=s["task"], report_chat_id=s.get("report_chat_id")))
    return Agent(
        name=name,
        system=raw["system"].strip(),
        model=model,
        effort=effort,
        max_tokens=int(raw.get("max_tokens", 16000)),
        tools=tools,
        daily_budget_usd=float(raw.get("daily_budget_usd", 2.0)),
        history_turns=int(raw.get("history_turns", 20)),
        token_env=raw.get("telegram", {}).get("token_env") if raw.get("telegram") else None,
        allowed_users=[int(u) for u in (raw.get("telegram") or {}).get("allowed_users", [])],
        schedules=schedules,
        enabled=bool(raw.get("enabled", True)),
    )


def load_agents() -> dict[str, Agent]:
    agents: dict[str, Agent] = {}
    for path in sorted(AGENTS_DIR.glob("*.yaml")):
        if path.name.startswith("_"):
            continue
        agent = _parse(path)
        if agent.name in agents:
            raise ConfigError(f"'{agent.name}' nomli agent ikki marta bor")
        if agent.enabled:
            agents[agent.name] = agent
    return agents

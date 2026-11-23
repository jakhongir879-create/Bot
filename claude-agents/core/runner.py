"""Hamma agentlarni 24/7 ishga tushiradi: Telegram botlar + jadval bo'yicha topshiriqlar."""
from __future__ import annotations

import asyncio
import logging

from aiogram import Bot, Dispatcher, F
from aiogram.client.default import DefaultBotProperties
from aiogram.filters import Command
from aiogram.types import Message
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from .brain import Brain
from .config import Agent, Schedule
from .store import TZ, Store

log = logging.getLogger("runner")


def split(text: str, size: int = 4000) -> list[str]:
    return [text[i:i + size] for i in range(0, len(text), size)] or [""]


class Runner:
    def __init__(self, agents: dict[str, Agent]):
        self.agents = agents
        self.store = Store()
        self.brain = Brain(self.store)
        self.bots: dict[str, Bot] = {}          # agent nomi -> Bot
        self.bot_agent: dict[int, Agent] = {}   # bot id -> agent
        self.scheduler = AsyncIOScheduler(timezone=TZ)

    def sender_for(self, agent: Agent):
        bot = self.bots.get(agent.name)
        if bot is None:
            return None

        async def send(chat_id: int, text: str) -> None:
            for part in split(text):
                await bot.send_message(chat_id, part)
        return send

    # ---------- Telegram ----------
    def _dispatcher(self) -> Dispatcher:
        dp = Dispatcher()

        @dp.message(Command("start"))
        async def start(msg: Message, bot: Bot):
            agent = self.bot_agent[bot.id]
            await msg.answer(f"Salom! Men {agent.name} agentiman. Savolingizni yozing.\n"
                             f"/yangi - suhbatni yangidan boshlash")

        @dp.message(Command("yangi"))
        async def reset(msg: Message, bot: Bot):
            agent = self.bot_agent[bot.id]
            self.store.clear_history(agent.name, str(msg.chat.id))
            await msg.answer("Suhbat tozalandi.")

        @dp.message(Command("id"))
        async def my_id(msg: Message):
            await msg.answer(f"Sizning ID: {msg.from_user.id}\nChat ID: {msg.chat.id}")

        @dp.message(F.text)
        async def on_text(msg: Message, bot: Bot):
            agent = self.bot_agent[bot.id]
            if agent.allowed_users and msg.from_user.id not in agent.allowed_users:
                await msg.answer("Bu bot faqat egasi uchun.")
                return
            await bot.send_chat_action(msg.chat.id, "typing")
            name = msg.from_user.full_name or "foydalanuvchi"
            text = f"[{name}, id {msg.from_user.id}]: {msg.text}"
            answer = await self.brain.run(agent, str(msg.chat.id), text, sender=self.sender_for(agent))
            for part in split(answer):
                await msg.answer(part)

        return dp

    # ---------- Jadval ----------
    async def run_scheduled(self, agent: Agent, sch: Schedule) -> None:
        log.info("[%s] jadval topshirig'i boshlandi", agent.name)
        answer = await self.brain.run(agent, "schedule", sch.task, sender=self.sender_for(agent))
        log.info("[%s] jadval natijasi: %s", agent.name, answer[:300])
        if sch.report_chat_id and agent.name in self.bots:
            for part in split(f"🤖 {agent.name}:\n\n{answer}"):
                await self.bots[agent.name].send_message(sch.report_chat_id, part)

    async def start(self) -> None:
        for agent in self.agents.values():
            token = agent.telegram_token
            if agent.token_env and not token:
                log.warning("[%s] %s o'zgaruvchisi bo'sh - Telegram o'chiq", agent.name, agent.token_env)
            if token:
                bot = Bot(token, default=DefaultBotProperties())
                me = await bot.get_me()
                self.bots[agent.name] = bot
                self.bot_agent[me.id] = agent
                log.info("[%s] Telegram: @%s", agent.name, me.username)
            for sch in agent.schedules:
                self.scheduler.add_job(self.run_scheduled, CronTrigger.from_crontab(sch.cron, timezone=TZ),
                                       args=[agent, sch], max_instances=1, coalesce=True,
                                       misfire_grace_time=600)
                log.info("[%s] jadval: %s", agent.name, sch.cron)

        self.scheduler.start()
        log.info("%d ta agent ishga tushdi (%d Telegram bot, %d jadval)", len(self.agents),
                 len(self.bots), len(self.scheduler.get_jobs()))
        if self.bots:
            await self._dispatcher().start_polling(*self.bots.values(), handle_signals=True)
        else:
            await asyncio.Event().wait()  # faqat jadval - abadiy kutish

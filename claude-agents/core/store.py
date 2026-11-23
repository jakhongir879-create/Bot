"""SQLite: suhbat tarixi, eslatmalar va xarajat hisobi."""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime
from zoneinfo import ZoneInfo

from .config import DATA_DIR

TZ = ZoneInfo("Asia/Tashkent")


def today() -> str:
    return datetime.now(TZ).strftime("%Y-%m-%d")


class Store:
    def __init__(self, path=None):
        DATA_DIR.mkdir(exist_ok=True)
        self.db = sqlite3.connect(path or DATA_DIR / "agents.db", check_same_thread=False)
        self.lock = threading.Lock()
        with self.lock:
            self.db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS history (
                    agent TEXT, chat TEXT, messages TEXT, PRIMARY KEY (agent, chat));
                CREATE TABLE IF NOT EXISTS usage (
                    day TEXT, agent TEXT, cost REAL, input_tokens INTEGER, output_tokens INTEGER,
                    requests INTEGER, PRIMARY KEY (day, agent));
                CREATE TABLE IF NOT EXISTS notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, agent TEXT, created TEXT, text TEXT);
            """)

    # --- suhbat tarixi ---
    def get_history(self, agent: str, chat: str) -> list:
        with self.lock:
            row = self.db.execute("SELECT messages FROM history WHERE agent=? AND chat=?",
                                  (agent, chat)).fetchone()
        return json.loads(row[0]) if row else []

    def save_history(self, agent: str, chat: str, messages: list) -> None:
        with self.lock:
            self.db.execute("INSERT OR REPLACE INTO history VALUES (?,?,?)",
                            (agent, chat, json.dumps(messages, ensure_ascii=False)))
            self.db.commit()

    def clear_history(self, agent: str, chat: str) -> None:
        with self.lock:
            self.db.execute("DELETE FROM history WHERE agent=? AND chat=?", (agent, chat))
            self.db.commit()

    # --- xarajat ---
    def add_usage(self, agent: str, cost: float, inp: int, out: int) -> None:
        with self.lock:
            self.db.execute("""
                INSERT INTO usage VALUES (?,?,?,?,?,1)
                ON CONFLICT(day, agent) DO UPDATE SET cost=cost+excluded.cost,
                  input_tokens=input_tokens+excluded.input_tokens,
                  output_tokens=output_tokens+excluded.output_tokens, requests=requests+1
            """, (today(), agent, cost, inp, out))
            self.db.commit()

    def spent_today(self, agent: str | None = None) -> float:
        with self.lock:
            if agent:
                row = self.db.execute("SELECT SUM(cost) FROM usage WHERE day=? AND agent=?",
                                      (today(), agent)).fetchone()
            else:
                row = self.db.execute("SELECT SUM(cost) FROM usage WHERE day=?", (today(),)).fetchone()
        return row[0] or 0.0

    def usage_report(self, day: str | None = None) -> list[tuple]:
        with self.lock:
            return self.db.execute(
                "SELECT agent, requests, input_tokens, output_tokens, cost FROM usage "
                "WHERE day=? ORDER BY cost DESC", (day or today(),)).fetchall()

    # --- eslatmalar (agentning uzoq muddatli xotirasi) ---
    def add_note(self, agent: str, text: str) -> None:
        with self.lock:
            self.db.execute("INSERT INTO notes (agent, created, text) VALUES (?,?,?)",
                            (agent, datetime.now(TZ).isoformat(timespec="minutes"), text))
            self.db.commit()

    def get_notes(self, agent: str, limit: int = 30) -> list[tuple]:
        with self.lock:
            return self.db.execute(
                "SELECT created, text FROM notes WHERE agent=? ORDER BY id DESC LIMIT ?",
                (agent, limit)).fetchall()

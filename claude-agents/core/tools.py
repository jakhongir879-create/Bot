"""Agent ishlata oladigan vositalar (tools)."""
from __future__ import annotations

from datetime import datetime
from typing import Awaitable, Callable

from .store import TZ, Store

# Anthropic serverida ishlaydigan vositalar (kod yozish shart emas)
SERVER_TOOLS = {
    "web_search": {"type": "web_search_20260209", "name": "web_search", "max_uses": 5},
    "web_fetch": {"type": "web_fetch_20260209", "name": "web_fetch", "max_uses": 5},
}

# O'zimiz bajaradigan vositalar
CUSTOM_TOOLS = {
    "eslatma": [
        {
            "name": "eslatma_saqlash",
            "description": "Keyinroq kerak bo'ladigan muhim ma'lumotni uzoq muddatli xotiraga saqlaydi "
                           "(mijoz istaklari, kelishuvlar, topilgan faktlar). Suhbat tarixi o'chsa ham saqlanib qoladi.",
            "input_schema": {"type": "object", "properties": {
                "matn": {"type": "string", "description": "Saqlanadigan qisqa va aniq matn"}},
                "required": ["matn"], "additionalProperties": False},
            "strict": True,
        },
        {
            "name": "eslatmalarni_oqish",
            "description": "Avval saqlangan eslatmalarni (eng yangisidan) o'qiydi.",
            "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
            "strict": True,
        },
    ],
    "telegram_yuborish": [
        {
            "name": "telegram_yuborish",
            "description": "Agentning Telegram boti orqali berilgan chat_id ga xabar yuboradi. "
                           "Faqat topshiriqda aytilgan chatlarga yubor.",
            "input_schema": {"type": "object", "properties": {
                "chat_id": {"type": "integer"},
                "matn": {"type": "string"}},
                "required": ["chat_id", "matn"], "additionalProperties": False},
            "strict": True,
        }
    ],
    "vaqt": [
        {
            "name": "hozirgi_vaqt",
            "description": "Toshkent bo'yicha hozirgi sana, hafta kuni va vaqtni qaytaradi.",
            "input_schema": {"type": "object", "properties": {}, "additionalProperties": False},
            "strict": True,
        }
    ],
}

Sender = Callable[[int, str], Awaitable[None]]


# Haiku modellari web vositalarining oddiy versiyasini ishlatadi
BASIC_SERVER_TOOLS = {
    "web_search": {"type": "web_search_20250305", "name": "web_search", "max_uses": 5},
    "web_fetch": {"type": "web_fetch_20250910", "name": "web_fetch", "max_uses": 5},
}


def tool_definitions(names: list[str], model: str) -> list[dict]:
    """Ro'yxat har doim bir xil tartibda: kesh (arzonroq narx) buzilmasligi uchun."""
    server = BASIC_SERVER_TOOLS if "haiku" in model else SERVER_TOOLS
    defs: list[dict] = []
    for name in sorted(names):
        if name in server:
            defs.append(server[name])
        else:
            defs.extend(CUSTOM_TOOLS[name])
    return defs


async def run_tool(name: str, args: dict, *, agent: str, store: Store, sender: Sender | None) -> str:
    if name == "eslatma_saqlash":
        text = str(args.get("matn", "")).strip()
        if not text:
            raise ValueError("matn bo'sh")
        store.add_note(agent, text[:2000])
        return "Saqlandi."
    if name == "eslatmalarni_oqish":
        notes = store.get_notes(agent)
        return "\n".join(f"[{c}] {t}" for c, t in notes) or "Eslatmalar yo'q."
    if name == "hozirgi_vaqt":
        now = datetime.now(TZ)
        kunlar = ["dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba", "yakshanba"]
        return f"{now:%Y-%m-%d %H:%M}, {kunlar[now.weekday()]} (Toshkent)"
    if name == "telegram_yuborish":
        if sender is None:
            raise RuntimeError("Bu agentga Telegram bot ulanmagan")
        await sender(int(args["chat_id"]), str(args["matn"])[:4000])
        return "Yuborildi."
    raise ValueError(f"Noma'lum vosita: {name}")

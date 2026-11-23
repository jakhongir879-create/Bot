"""Claude agentlar platformasi.

  python main.py run                     hamma agentlarni 24/7 ishga tushirish
  python main.py list                    agentlar ro'yxati
  python main.py check                   sozlamalar va API kalitni tekshirish
  python main.py try <agent> "matn"      agentga bitta xabar yuborib javobini ko'rish
  python main.py new <nom>               yangi agent shablonini yaratish
  python main.py usage                   bugungi xarajat hisoboti
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import os
import sys

from dotenv import load_dotenv

from core.config import AGENTS_DIR, ROOT, ConfigError, load_agents

TEMPLATE = """# Agent nomi (fayl nomi bilan bir xil bo'lsin)
name: {name}

# Model: claude-opus-5-5 (eng aqlli), claude-sonnet-5-5 (o'rtacha), claude-haiku-5-5 (eng arzon)
model: claude-opus-5-5
# Fikrlash chuqurligi: low / medium / high
effort: medium

# Bir kunda shu agent sarflashi mumkin bo'lgan maksimal summa ($)
daily_budget_usd: 1

# Vositalar: web_search, web_fetch, eslatma, telegram_yuborish, vaqt
tools: [vaqt, eslatma]

# Agentning vazifasi va xulqi
system: |
  Sen {name} nomli yordamchi agentsan. Vazifang: ...
  Javoblaringni o'zbek tilida, qisqa va aniq yoz.

# Telegram bot (ixtiyoriy). Tokenni .env fayliga yozing.
# telegram:
#   token_env: {env}
#   allowed_users: []   # bo'sh bo'lsa hamma yoza oladi; masalan [123456789]

# Jadval bo'yicha avtomatik ish (ixtiyoriy). Vaqt - Toshkent bo'yicha.
# schedules:
#   - cron: "0 9 * * *"        # har kuni 09:00
#     task: "Bugungi ishlar rejasini tuz"
#     report_chat_id: 123456789  # natijani shu chatga yuboradi
"""


def cmd_list(_):
    agents = load_agents()
    for a in agents.values():
        tg = f"telegram={a.token_env}" if a.token_env else "telegram=yo'q"
        print(f"- {a.name:24} {a.model:18} ${a.daily_budget_usd}/kun  {tg}  jadval={len(a.schedules)}  "
              f"vositalar={','.join(a.tools) or '-'}")
    print(f"\nJami: {len(agents)} ta faol agent")


def cmd_check(_):
    agents = load_agents()
    print(f"✓ {len(agents)} ta agent fayli to'g'ri")
    for a in agents.values():
        if a.token_env and not a.telegram_token:
            print(f"! {a.name}: .env da {a.token_env} bo'sh")
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print("✗ ANTHROPIC_API_KEY topilmadi (.env faylini to'ldiring)")
        sys.exit(1)
    import anthropic
    try:
        anthropic.Anthropic().models.retrieve("claude-opus-5-5")
        print("✓ API kalit ishlayapti")
    except anthropic.AuthenticationError:
        print("✗ API kalit noto'g'ri")
        sys.exit(1)


def cmd_try(args):
    from core.brain import Brain
    from core.store import Store
    agents = load_agents()
    if args.agent not in agents:
        sys.exit(f"'{args.agent}' agenti topilmadi. Mavjud: {', '.join(agents)}")
    store = Store()
    answer = asyncio.run(Brain(store).run(agents[args.agent], "terminal", args.text))
    print(answer)
    print(f"\n(bugun {args.agent} sarfladi: ${store.spent_today(args.agent):.4f})")


def cmd_new(args):
    path = AGENTS_DIR / f"{args.name}.yaml"
    if path.exists():
        sys.exit(f"{path.name} allaqachon bor")
    env = args.name.upper().replace("-", "_") + "_BOT_TOKEN"
    path.write_text(TEMPLATE.format(name=args.name, env=env), encoding="utf-8")
    print(f"Yaratildi: agents/{path.name} - faylni oching va 'system' qismini yozing.")


def cmd_usage(_):
    from core.store import Store
    rows = Store().usage_report()
    total = 0.0
    for agent, req, inp, out, cost in rows:
        total += cost
        print(f"{agent:24} so'rov={req:5}  kirish={inp:9}  chiqish={out:8}  ${cost:.4f}")
    print(f"\nBugun jami: ${total:.4f}")


def cmd_run(_):
    from core.runner import Runner
    agents = load_agents()
    if not agents:
        sys.exit("agents/ papkasida faol agent yo'q")
    asyncio.run(Runner(agents).start())


def main():
    load_dotenv(ROOT / ".env")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)

    p = argparse.ArgumentParser(description="Claude agentlar platformasi")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("run").set_defaults(fn=cmd_run)
    sub.add_parser("list").set_defaults(fn=cmd_list)
    sub.add_parser("check").set_defaults(fn=cmd_check)
    sub.add_parser("usage").set_defaults(fn=cmd_usage)
    t = sub.add_parser("try")
    t.add_argument("agent")
    t.add_argument("text")
    t.set_defaults(fn=cmd_try)
    n = sub.add_parser("new")
    n.add_argument("name")
    n.set_defaults(fn=cmd_new)

    args = p.parse_args()
    try:
        args.fn(args)
    except ConfigError as e:
        sys.exit(f"Sozlama xatosi: {e}")


if __name__ == "__main__":
    main()

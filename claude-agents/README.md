# Claude agentlar platformasi

Bitta serverda istalgancha (10, 100, 500…) Claude AI agentni 24 soat ishlatadi.
Har bir agent — `agents/` papkasidagi bitta `.yaml` fayl. Kod yozish shart emas.

Agent qila oladi:
- **Telegram bot** bo'lib mijozlar/sizga javob berish
- **Jadval bo'yicha** o'zi ishlash (har kuni 08:00, har 6 soatda va h.k.) va natijani Telegramga yuborish
- Internetdan qidirish (`web_search`), sahifa o'qish (`web_fetch`), xotiraga yozish (`eslatma`), Telegram xabar yuborish

Pul **sizning Anthropic API kreditingizdan** yechiladi. Har bir agentga va umumiy kunlik limit qo'yiladi — limit tugasa agent ertangacha to'xtaydi, kredit tugab qolmaydi.

> Muhim: claude.ai obunasi (Pro/Max) va API krediti — alohida narsalar. Bu platforma uchun
> **console.anthropic.com** da kredit sotib olib, **API Key** yaratish kerak.

## 1. API kalit olish
1. https://console.anthropic.com → ro'yxatdan o'ting
2. **Billing** → kredit qo'shing (masalan $10)
3. **API Keys** → *Create Key* → `sk-ant-...` ni nusxalang

## 2. VPS ga o'rnatish (Ubuntu)
```bash
git clone <repo-manzil> && cd Bot/claude-agents
bash vps-ornatish.sh          # Docker o'rnatadi va .env yaratadi
nano .env                     # ANTHROPIC_API_KEY va bot tokenlarini yozing
bash vps-ornatish.sh          # tekshiradi va ishga tushiradi
```
Shu bilan agentlar 24/7 ishlaydi; server qayta yoqilsa ham o'zi qayta ishga tushadi.

Foydali buyruqlar:
```bash
docker compose logs -f                                     # jonli loglar
docker compose restart                                     # agent fayllarini o'zgartirgandan keyin
docker compose exec agents python main.py usage            # bugungi xarajat
docker compose exec agents python main.py list             # agentlar ro'yxati
docker compose exec agents python main.py try sotuvchi "Salom, narxlar qancha?"
```

## 3. Yangi agent qo'shish
```bash
python main.py new marketolog        # agents/marketolog.yaml shablonini yaratadi
```
Faylni ochib `system` (vazifa), `tools`, `telegram`, `schedules` ni to'ldiring, so'ng `docker compose restart`.

Telegram bot uchun: @BotFather → `/newbot` → tokenni `.env` ga `MARKETOLOG_BOT_TOKEN=...` deb yozing.
Har bir Telegram agentga alohida bot kerak. Telegram'siz (faqat jadval bo'yicha ishlaydigan) agentlarga token shart emas.

### Agent fayli
| Maydon | Ma'nosi |
|---|---|
| `model` | `claude-opus-5-5` (eng aqlli, $4/$20 1M token), `claude-sonnet-5-5` ($2/$10), `claude-haiku-5-5` (eng arzon, $0.10/$0.50) |
| `effort` | `low` / `medium` / `high` — qancha chuqur o'ylashi (low = tez va arzon) |
| `daily_budget_usd` | shu agent uchun kunlik limit |
| `tools` | `web_search`, `web_fetch`, `eslatma`, `telegram_yuborish`, `vaqt` |
| `system` | agentning vazifasi, qoidalari, bilimlari |
| `telegram.token_env` | `.env` dagi token nomi |
| `telegram.allowed_users` | faqat shu ID lar yoza oladi (botga `/id` yozib bilasiz) |
| `schedules` | `cron` (Toshkent vaqti) + `task` + ixtiyoriy `report_chat_id` |

`_` bilan boshlangan fayllar o'chiq hisoblanadi (`agents/_namuna-faqat-jadval.yaml`).

## 500 ta agent haqida
- Barcha agentlar bitta jarayonda ishlaydi; `MAX_CONCURRENCY` (`.env`) bir vaqtda nechta so'rov ketishini belgilaydi.
- Asosiy cheklov — narx va Anthropic hisobingizdagi tezlik limiti (rate limit), server emas. 1–2 GB RAM li VPS yuzlab agentga yetadi.
- Arzonlashtirish: ko'p xabarli oddiy ishlar uchun `claude-haiku-5-5` yoki `effort: low`; murakkab ishlar uchun `claude-opus-5-5`.
- Har bir agentga `daily_budget_usd`, hammasiga `GLOBAL_DAILY_BUDGET_USD` qo'ying.

## Telegram buyruqlari
`/start` — salomlashish, `/yangi` — suhbatni tozalash, `/id` — o'z ID ingizni bilish.

## Tuzilishi
```
main.py            buyruqlar (run, list, check, try, new, usage)
core/config.py     agents/*.yaml ni o'qish va tekshirish
core/brain.py      Claude bilan fikrlash sikli, kunlik limit, xatolar
core/tools.py      vositalar
core/runner.py     Telegram botlar + jadval
core/store.py      SQLite: tarix, eslatmalar, xarajat (data/agents.db)
```

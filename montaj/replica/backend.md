# Backend: montaj/server

Node 22 · Express 5 · Postgres (Neon) via `pg` · pg-boss (jobs on the same DB) · grammY · Cloudflare R2 · FFmpeg.

**Changed from architecture.md:** plain `pg` + SQL migrations instead of Prisma. The schema was already SQL, and Prisma needs an engine download, which this environment may block. Migrations: `npm run migrate` (also runs on API/worker start, with an advisory lock).

## Run it locally

```bash
cd montaj/server && cp .env.example .env    # fill DATABASE_URL and JWT_SECRET; the rest can stay empty
npm install && npm run dev                   # API + jobs on :8080 (fake STT, local file storage)
cd ../web && cp .env.example .env && npm install && npm run dev   # web on :5173
npm test                                     # in server/: needs a Postgres at DATABASE_URL (default: local :54329/montaj_test)
```

Processes: **API** (`npm start`: HTTP + Telegram bot) and **worker** (`npm run worker`: transcribe, render, notify, crons). With `RUN_JOBS=true` one process does both (fine for the start). The `Dockerfile` has ffmpeg + Inter for rendering.

## What works (22 automated tests + a full browser run)

| area | status |
| --- | --- |
| Auth | Telegram Mini App `initData` and Login Widget, both HMAC-checked with a 24 h age limit; JWT in an httpOnly cookie + Bearer token (the Telegram WebView can block cookies); dev sign-in only when `NODE_ENV≠production` |
| Account deletion | files + data deleted; payment records kept by law but unlinked (`user_id = null`) |
| Credits | expiring lots + append-only ledger; soonest-expiring used first; hourly expiry; refunded once on failure |
| Montage | create → presigned upload → `uploaded` → transcribe job → S06 approve (charge, idempotent under double-click) → render job → done → Telegram notify; fix: first free, then 10 credits |
| Limits | 3 active per user, 20 per 24 h: race-free per user |
| Render (FFmpeg) | normalise 1–3 parts to 1080×1920 or 1920×1080; cut pauses/fillers/stutters; captions with the active word highlighted; hook headline (Sarlavha); loudness −14 LUFS; optional music; progress % |
| Payments | Payme Merchant API (JSON-RPC: Check/Create/Perform/Cancel/CheckTransaction/GetStatement) and Click SHOP API (prepare/complete, MD5 sign): idempotent, a duplicate perform/complete grants once |
| Bot | /start (+ `ref_` links), /balans, video/voice in chat (≤20 MB) → style keyboard → montage; approve button; >20 MB → Mini App upload |
| Jobs | transcribe, render (retried once, then failed + refunded), notify (montage status, payment receipts, admin alerts), expire-credits (hourly), cleanup-files (daily 03:13 Tashkent), stuck-montages (every 10 min) |

## Not done / not verified: be honest about these

- **Real STT never ran.** The ElevenLabs driver follows their public API but has not been called with a key. **Next step: run 20 real Uzbek clips** and compare with Gemini / Whisper before choosing (architecture.md risk #1).
- **Payme and Click are tested only with simulated calls** written from their public docs. Both have sandboxes: run their test suites (Payme "Песочница", Click test environment) before going live; error codes and fields may need small fixes.
- **Telegram messages** were tested with an intercepted API, not a live bot.
- Fix instructions are stored but not applied (it re-renders the same plan). Needs an LLM edit-plan step.
- B-roll, podcast clips, subtitle-only type, Studio, referral earnings/payouts, Uzum, phone OTP: not started.
- Music: one optional file, no licensed library yet.
- One bot instance only (style choice is kept in memory between the video and the button press).

## Keys the user creates (Claude never signs up or types them)

| key | where | needed for |
| --- | --- | --- |
| `DATABASE_URL` | neon.tech → project → connection string | everything |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | @BotFather → /newbot; then /setdomain for the Login Widget | bot, Mini App, web sign-in |
| `R2_*` | Cloudflare → R2 → bucket + API token (Object Read & Write); CORS: allow PUT/GET from `WEB_ORIGIN` | uploads in production |
| `ELEVENLABS_API_KEY` | elevenlabs.io → API keys | real STT |
| `PAYME_MERCHANT_ID`, `PAYME_KEY` | business.paycom.uz merchant cabinet (needs a contract) | Payme |
| `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY` | merchant.click.uz (needs a contract) | Click |

Webhook URLs to give the providers: `{API_PUBLIC_URL}/webhooks/payme`, `{API_PUBLIC_URL}/webhooks/click/prepare`, `{API_PUBLIC_URL}/webhooks/click/complete`.

## Security checklist

- [x] secrets only in env vars; `.env*` in `.gitignore` (except `.env.example`); nothing secret in the web bundle (only `VITE_*` public values)
- [x] input validated with zod on every route; JSON body limits (256 kB, webhooks 16–64 kB)
- [x] authorisation on every read/write: every montage/payment query is scoped by `user_id`; **tested with a second user** (404 on read, approve, srt, payment completion; empty lists)
- [x] rate limits on auth (20/min) and payment creation (10/min)
- [x] webhooks verify signatures: Telegram secret token, Payme Basic auth (constant-time), Click MD5 sign (constant-time)
- [x] uploads: type + size limits before signing, re-checked with ffprobe; files on R2 (separate domain) with 15-minute signed URLs; local driver signs URLs and blocks path traversal (tested)
- [x] no user data in URLs or logs: ids only; error logs print method + path, not bodies or tokens
- [x] `npm audit --omit=dev`: 0 vulnerabilities (server and web)
- [ ] privacy policy listing processors: Neon (DB), Cloudflare (files), ElevenLabs (speech), Telegram, Payme/Click: **to write before launch** (/replica-launch)
- [ ] backups: Neon has point-in-time restore on paid plans; check it is on before launch
- [x] CORS: only `WEB_ORIGIN`, with credentials

## STT benchmark (run before choosing the provider)

```bash
cd montaj/server
# clips/01.mp4 + clips/01.txt, 02.mp4 + 02.txt ... (20 real Uzbek clips: dialects, Russian words, street noise)
# .txt = exactly what was said, including "ee" and repeats
STT_DRIVER=elevenlabs node --env-file=.env scripts/stt-bench.mjs ./clips
```

Prints word error rate (WER) per clip and overall, writes `clips/stt-report.csv`. WER ignores case, punctuation and the different o'/g' apostrophes (unit-tested in `test/wer.test.js`). Rough guide: under 10% the approval step is a quick check; 10–20% users will edit a lot; over 20% the product feels broken.

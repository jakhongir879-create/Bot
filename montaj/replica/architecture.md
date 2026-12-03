# Architecture: Montaj clone (working name; rebuilds the core features of Montiy)

Built on the stack the user already ships in `moliyabot`: Node 22 + grammY + Express + Prisma + Neon + a React (Vite) Mini App + Render. One database, one API, plus one separate **render worker** (video needs CPU, FFmpeg and Chromium, so it cannot live on the API server).

## Stack

| layer | choice | why |
| --- | --- | --- |
| Telegram bot | grammY (webhook, inside the API process) | already used in moliyabot; the bot is the main sales channel |
| web + Mini App | React 19 + Vite + TanStack Query, one app served both as a Telegram Mini App and at the web URL | the moliyabot mini-app pattern; one codebase for both |
| API | Express 5 + zod + helmet + express-rate-limit | known stack; nothing new to learn |
| database | Postgres on Neon | already in use; one DB also holds the job queue |
| ORM | Prisma (`schema.sql` = migration 0001, then `prisma db pull`) | known |
| auth | Telegram Mini App `initData` HMAC check + Telegram Login Widget on the web → our JWT (httpOnly cookie); phone + SMS OTP later | no passwords; one account = `users.telegram_id` |
| files | Cloudflare R2 (S3 API), presigned PUT for uploads, presigned GET for downloads | no egress fees on video; the browser uploads straight to R2, not through the API |
| queue | pg-boss (on the same Postgres) | no Redis; retries, priorities and cron in one place |
| speech-to-text | **test before choosing**: ElevenLabs Scribe (Uzbek, word timestamps) vs. Gemini 2.x audio (already used) vs. self-hosted Whisper large-v3 | the main quality risk; needs a 20-clip Uzbek test set |
| edit plan (LLM) | Claude or Gemini: cut fillers/repeats, pick the hook, place B-roll, pick podcast clips | JSON output validated with zod |
| render | FFmpeg (cuts, audio cleanup, loudness) + **Remotion** (captions, motion cards, styles as React components) | each style is one React composition = easy to add styles. Check the Remotion licence: companies with 4+ people need a paid licence |
| stock B-roll | Pexels API + Pixabay API (official, own key) | free, licence allows it |
| music | own licensed library in R2 (Artlist/Epidemic subscription, or CC0) | Montiy's library cannot be taken |
| payments | Click (Merchant API) + Payme (Merchant API); or one aggregator (Multicard/Paylov) to save time | the local market; Stripe does not work in UZ |
| SMS | Eskiz.uz (later) | OTP for phone login |
| hosting | API: Render (starter, not free: webhooks must not sleep). Worker: a Hetzner/Contabo VPS with 4-8 vCPU, Docker | rendering on Render is expensive and slow; a VPS gives fixed cost |
| monitoring | Sentry + an admin alert in Telegram | |

## Schema

Tables: 15 (+ the pg-boss schema). Access rules: **data-layer checks**: every query is scoped by the `user_id` in the verified JWT; admin routes check `users.is_admin`. Full SQL: `replica/schema.sql` (applied cleanly to Postgres 16).

Key decisions:
- **Credits = `credit_lots` + `credit_ledger`.** Each purchase is a lot (with `expires_at` 30 days out). A charge uses the lot that expires soonest, under `SELECT ... FOR UPDATE`. The ledger only ever appends; balance = `sum(remaining)` of lots that have not expired.
- **Idempotency:** unique on `payments(provider, provider_txn_id)`, `credit_lots(payment_id)` and `referral_earnings(payment_id)`: a payment webhook that arrives twice adds credit only once.
- **One trial per account and per card:** `trial_uses.user_id unique` + `card_token_hash unique`.
- **Price frozen at approval:** `montages.credit_cost` is written when the user approves.
- Money is `bigint` tiyin + `currency`.

## API

### Auth
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| POST /auth/telegram/webapp | verify Mini App initData, upsert user, issue JWT | anyone | `initData`, `ref?` | user, cookie | F01, F08 |
| POST /auth/telegram/widget | verify Login Widget hash | anyone | widget payload, `ref?` | user, cookie | F01 |
| POST /auth/otp/send, /auth/otp/verify | SMS login (later) | anyone, rate-limited | phone / code | cookie | — |
| POST /auth/logout | | user | | | |
| GET /me | profile + balance (montage, subtitle) + limits | user | | user, balances | all |
| PATCH /me | language | user | `language` | user | S18 |
| DELETE /me | delete account (files, montages, credits; payments anonymised) | user | confirm | 204 | S18 |

### Catalogue
| GET /types | montage types | anyone | | list | S03 |
| GET /styles?type= | styles with price and sample URL | anyone | type | list | S04 |
| GET /packages | packages | anyone | | list | S15 |

### Montage (the core loop)
| method path | does | who | input | output | flow |
| --- | --- | --- | --- | --- | --- |
| POST /montages | create a draft; check limits (3 active, 20/24h) | user | `style_id`, `parts:[{role,media,mime,size}]`, `channel` | montage + presigned PUT URLs | F01, F02 |
| POST /montages/:id/uploaded | mark uploads done → job `transcribe` | owner | | status `transcribing` | F01 |
| GET /montages/:id | status, transcript, B-roll suggestions, output URL | owner | | montage | S06–S08 |
| PATCH /montages/:id/transcript | save edited text | owner, status `awaiting_approval` | `words` / `text` | montage | S06 |
| POST /montages/:id/broll/:clipId/approve | approve AI B-roll → charge, job `broll` | owner | | clip | F06 |
| POST /montages/:id/approve | **charge credits** (transaction) → job `render` with priority from the user's package | owner | | status `queued` | F01, F02 |
| POST /montages/:id/fix | re-render (1 free, then 10 credits) | owner, status `done` | `instructions` | new montage `fix_of` | F03 |
| POST /montages/:id/cancel | before approval: no charge | owner | | | |
| GET /montages?cursor= | history (last 7 days) | user | | list | S16 |
| GET /montages/:id/download, /srt | presigned GET | owner | | redirect | S08 |
| GET /montages/:id/podcast-clips, POST …/select | podcast clips | owner | ids | list | F04 |

### Billing
| POST /payments | create a pending payment + payment URL (Click/Payme) | user | `package_slug`, `provider` | `pay_url` | S15 |
| POST /webhooks/click/prepare, /complete | Click Merchant API | Click (sign check) | | Click format | F01, F02 |
| POST /webhooks/payme | Payme JSON-RPC (CheckPerform, Create, Perform, Cancel, Check, GetStatement) | Payme (Basic auth) | | JSON-RPC | F01, F02 |
| GET /referrals | link, invitees, balance | user | | | S17 |
| POST /payouts | withdraw to card (≥100,000 so'm) or swap for credits (950 so'm = 1 credit) | user | `kind`, `amount`, `card` | payout | F07 |

### Telegram
| POST /webhooks/telegram/:secret | grammY webhook | Telegram (secret token) | update | 200 | F08 |

### Admin
| GET/PATCH /admin/styles, /admin/packages, /admin/users/:id/credits, /admin/payouts | | is_admin | | | — |

**Webhooks in:** Telegram, Click, Payme. **Out:** Telegram messages (montage ready / failed / payment received).

### Jobs (pg-boss)
| job | trigger | does |
| --- | --- | --- |
| `transcribe` | upload finished | ffprobe → audio extract → STT (word timestamps) → status `awaiting_approval` → Telegram "check the text" |
| `plan` | after transcribe | LLM edit plan: cuts (pauses > 0.4 s, repeats), hook, B-roll suggestions |
| `render` | approve; priority from package | FFmpeg cuts + Remotion style → R2 → `done`, `expires_at = +7d` → Telegram send the file (≤50 MB) or a link. On error: retry ×2, then `failed` + **credit refund** |
| `broll` | B-roll approved | Pexels / AI generator → R2; failure = refund |
| `expire-credits` | cron every hour | lots past `expires_at` → remaining=0 + ledger `expire` |
| `cleanup-files` | cron daily 03:00 Tashkent | delete R2 files of montages past `expires_at` → status `expired` |
| `stuck-montages` | cron every 10 min | `rendering` > 30 min → requeue or fail + refund |
| `referral-unlock` | cron daily | earnings that unlock after 14 days |

## The parts that bite

- **Telegram file limit:** the Bot API downloads at most 20 MB and uploads at most 50 MB. A 3-minute 1080p video is often bigger → for large videos the bot gives a Mini App/web upload link (straight to R2). Alternatively run your own Local Bot API server (up to 2 GB).
- **Idempotency:** Click/Payme send the same transaction again → the unique index plus a state machine (`pending→paid` only once). Telegram updates repeat too: dedupe by `update_id`.
- **Races:** the credit charge and the 3-active-montage limit run in one transaction with `FOR UPDATE` on the user's lots. Pressing "Approve" twice → `status='awaiting_approval'` is checked in the UPDATE's `WHERE`.
- **Expiring credits:** the soonest-expiring lot is used first. Packages bought before the expiry rule never expire (`expires_at null`).
- **Time zones:** stored in UTC; crons and messages use `Asia/Tashkent` (no DST, UTC+5).
- **Rate limits:** STT/LLM APIs → concurrency set per pg-boss queue; Pexels 200 req/h.
- **File sizes:** limits in the presigned PUT (content-length-range), plus ffprobe checks length (3 min reels; longer for podcasts).
- **Render cost and time:** at about 10 minutes per 1 minute of video, one VPS gives ~6 parallel renders. The queue priority (package) does the work.
- **Deleting data:** `DELETE /me` → R2 files + DB cascade; payment records stay by law (anonymised).
- **Music licence:** Content ID claims → choose music that is safe for YouTube/Instagram.
- **Uzbek STT:** Latin/Cyrillic, dialect, Russian words mixed in → the approval step lowers the risk, but measure accuracy first.

## Build order

1. **Vertical slice (week 1–2):** in the Telegram bot, `/start` → 1 style ("Clean captions": pause cuts + subtitles + music) → send a video (≤20 MB) → STT → text approval with inline buttons → render → finished video back. Credits granted by hand by an admin.
   Screens: S19 (+ S06 in a simple Mini App). Tables: users, styles, montage_types, montages, montage_parts, credit_lots, credit_ledger. Routes: auth/webapp, montages/*, the telegram webhook. Jobs: transcribe, plan, render.
2. **Must-haves (week 3–5):** web/Mini App S02–S08 + S15–S16; R2 upload for large files; packages + Click/Payme; credit refund; limits; 7-day cleanup; 3 styles of our own (reels ×2, YouTube lesson ×1); account deletion; UZ/RU.
3. **Should-haves (week 6–9):** trial payment (one per card), queue priority, 1 free fix, Studio (text/colour/font/music), subtitle editor + .srt, hook headline, stock B-roll, voice-message montage, multi-part (hook/main/CTA), podcast clips, Cyrillic/EN interface.
4. **Could-haves:** referral programme + payouts, AI B-roll, text-to-video, AI chat (style from a reference), full editor, iOS/Android (Expo), desktop app, SEO pages.
5. **Fixes from replica-entrepreneur:** after that step runs.

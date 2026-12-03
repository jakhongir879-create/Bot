# Deploy: Sozla

**Status (2026-12-03): NOT deployed. Preflight fails: the production launch is stopped.** Everything that can be prepared without your accounts is prepared; the steps below are what you do, in order.

## 1. Preflight

| check | result | |
| --- | --- | --- |
| e2e (`cd e2e && npx playwright test`) | 41 passed, 1 skipped (desktop-only keyboard test on mobile) | ✅ |
| server tests (`cd server && npm test`) | 23 passed, 0 failed | ✅ |
| parity (`parity.py replica/features.csv`) | 64.4 / 100; **must-haves 13 of 19** | ❌ |
| rebrand sweep (`sweep.py . --config replica/brand.json`) | Clean, exit 0 | ✅ |
| store listing (`listing.py`) | 0 errors, 0 warnings | ✅ |
| production build (`cd web && npx vite build`) | passes | ✅ |
| `npm audit --omit=dev` (server, web) | 0 vulnerabilities, 0 vulnerabilities | ✅ |
| open S1 / S2 bugs (`bugs.md`) | 0 / 0 | ✅ |
| privacy policy + terms live, every processor listed | pages exist; **12 `[..]` placeholders** (owner details, refund rule, hosting, ElevenLabs data setting); lawyer review pending | ❌ |
| account deletion works | yes (tested) | ✅ |
| favicon, titles, OG image are ours | yes: `favicon.svg`, "Sozla: o'zbekcha video montaj", `og.png` 1200×630 (added in this step) | ✅ |
| cookie banner | not needed: only the essential session cookie, no analytics cookies, users in UZ | ✅ |

### The six must-haves that are partial (from `parity.py`)

1. **Uzbek STT**: driver written, never run with a real key. → needs your ElevenLabs key; measure on 20 real clips.
2. **Payments**: Payme + Click written and tested with simulated calls; never run against the providers' sandboxes. → needs merchant accounts.
3. **Montage types**: Reels + YouTube live; podcast / subtitles-only / vlog are "coming soon". Can launch like this if the page says so (it does).
4. **Style samples**: no sample video per style yet. → render our own samples once STT is real.
5. **Telegram notifications**: tested only with an intercepted API. → needs the real bot token.
6. **Music**: one optional file; no licensed library. → choose and license music.

Done since: the "fix" button is now a real re-edit (reopen the text, fix words or restore cuts, re-render; first one free; charged only on approval; tested). Applying free-text notes ("music louder") would need an LLM step: not built.

**Verdict:** a **private beta on a staging setup** (test payments, you hand out credits, 10–20 invited people) is reasonable once you create the accounts below. A **public launch** is not, until items 1, 2, 5 and the legal pages are done.

## 2. Production services (you create the accounts; never send keys in chat)

| service | what to do | env vars it gives |
| --- | --- | --- |
| **Neon** | new project **"sozla-prod"** (separate from any dev DB), region EU (Frankfurt); copy the pooled connection string; check backups / point-in-time restore on your plan | `DATABASE_URL` |
| **Telegram** | @BotFather → `/newbot` (name "Sozla", username e.g. `sozla_bot` if free) → `/setdomain` = your site domain (for the Login Widget) → `/setmenubutton` = Web App `https://<domain>/app` → set the avatar from `web/public/favicon.svg` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` |
| **Cloudflare R2** | bucket `sozla-media`; API token with Object Read & Write on that bucket only; CORS from `server/r2-cors.json` (edit the domain); lifecycle rule: delete objects after 8 days (backup for the app's 7-day cleanup) | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` |
| **ElevenLabs** | API key; in settings turn on zero data retention / no training if your plan allows, and write that into `/maxfiylik` | `ELEVENLABS_API_KEY` |
| **Payme / Click** | merchant contracts; endpoints in `launch/pricing.md`; run their sandbox suites while `PAYMENT_TEST_MODE=true` | `PAYME_*`, `CLICK_*` |
| **Render** | New → Blueprint → this repo (`montaj/render.yaml`): creates `sozla-api` (starter) and `sozla-worker` (standard, ffmpeg in Docker). Enter the secret values in the dashboard. Copy `JWT_SECRET` from the API to the worker. | — |
| **Vercel** (or Cloudflare Pages) | import the repo, root `montaj/web`, build `npm run build`, output `dist`; env: `VITE_API_URL=https://api.<domain>`, `VITE_TELEGRAM_BOT_USERNAME`, `VITE_SITE_URL=https://<domain>`. SPA routing: `vercel.json` / `public/_redirects` are included | — |

Then set on the API: `WEB_ORIGIN=https://<domain>`, `API_PUBLIC_URL=https://api.<domain>`, `ADMIN_TELEGRAM_IDS=<your Telegram id>`. Migrations run automatically when the API and the worker start (with a lock).

Worker sizing: start with Render "standard" and `RENDER_CONCURRENCY=1`. When renders queue up, move the worker to a VPS with 4–8 vCPU (Hetzner/Contabo, `docker run ... npm run worker`) and raise concurrency: same image, same env.

## 3. Domain and DNS

Domain: e.g. **sozla.uz** (check and buy at any `.uz` registrar listed on cctld.uz; it was not checked from here). Canonical host: the apex `sozla.uz`; `www` redirects to it.

| record | name | value |
| --- | --- | --- |
| A | `@` | `76.76.21.21` (Vercel apex: confirm in Vercel's domain settings) |
| CNAME | `www` | `cname.vercel-dns.com` |
| CNAME | `api` | `sozla-api.onrender.com` (the exact host Render shows) |
| TXT | as Vercel/Render ask | their verification values |

Email: the product sends no email (everything goes through Telegram), so no SPF/DKIM is needed now. If you add a support mailbox later, add the mail provider's SPF, DKIM and `v=DMARC1; p=none; rua=mailto:<you>@sozla.uz`, tightened to `quarantine` once reports are clean.

HTTPS: automatic on Vercel and Render; check both `https://sozla.uz` and `https://api.sozla.uz/health` → `{"ok":true}`.

## 4. Watch it

- Uptime: a free monitor (UptimeRobot / Better Stack) on `https://sozla.uz/` and `https://api.sozla.uz/health`, alerting your phone.
- Errors: Render logs now; add Sentry to API, worker and web before the public launch (not integrated yet).
- Admin alerts in Telegram (to `ADMIN_TELEGRAM_IDS`): failed renders, transcription errors, render timeouts and 5xx on payment webhooks; the same text at most once per 10 minutes (tested).
- Funnel: `/stat` in the bot (admins only): new users, uploads, approved, done, failed, payments and their sum for 24 h and 7 days.
- After deploying: do the whole flow on the live site yourself (sign in with Telegram, trial, upload a real 30 s Uzbek video, approve, receive it in Telegram), then on your phone inside the Mini App.

## 5. First week: what to watch

- STT word errors on real videos (ask the first users which words were wrong)
- render time per minute and queue length (raise `RENDER_CONCURRENCY` or move the worker to a VPS)
- failed renders and refunds (should be near zero; each one is a bug)
- trial → first paid pack conversion
- Payme/Click webhook errors in the logs
- R2 storage growth (the 7-day cleanup must keep it flat)

## 6. Mobile apps

None yet: the web app and the Telegram Mini App cover phones. `launch/listing.json` is ready for later.

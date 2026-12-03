# Build log

Web app: `web/` (React 19 + Vite + Tailwind v4 + React Router 7 + TanStack Query). Data layer `web/src/data/api.js` is FAKE (same signatures as architecture.md); /replica-backend replaces it. E2E check: login → type → style → upload (with error) → approve text (keyboard) → render → .srt download → history → buy package → profile → delete account, at 390px and 1440px, no console errors.

| ID | date | status | missing | harder than expected |
| --- | --- | --- | --- | --- |
| shell | 2026-12-03 | done | i18n strings (only uz-Latn) | sign-in → /app bounced back to /kirish (stale "no user" cache); fixed by writing the login result into the cache |
| S01 Landing | 2026-12-03 | done | real before/after video, legal pages | — |
| S02 Sign-in | 2026-12-03 | partial | real Telegram Login Widget / Mini App initData; phone OTP | — |
| S03 New montage | 2026-12-03 | done | podcast/subtitle/vlog types are "coming soon" | — |
| S04 Style | 2026-12-03 | partial | sample videos of our styles (need the render worker) | — |
| S05 Upload | 2026-12-03 | partial | real presigned R2 upload, multi-part (hook/main/CTA), voice messages | — |
| S06 Approve text | 2026-12-03 | partial | real STT, word-level editing, B-roll suggestions | the sticky approve bar hid under the mobile tab bar; fixed |
| S07 Progress | 2026-12-03 | partial | real queue/render; Telegram notification | — |
| S08 Finished | 2026-12-03 | partial | real video player + download (needs render output) | — |
| S09–S14 | 2026-12-03 | stub | Studio, subtitle editor, editor, podcast, text-to-video, AI chat | — |
| S15 Balance | 2026-12-03 | partial | real Click/Payme redirect + webhook | — |
| S16 History | 2026-12-03 | done | — | — |
| S17 Referrals | 2026-12-03 | stub | whole referral programme | — |
| S18 Profile | 2026-12-03 | partial | language switch has no translations yet | — |
| S19 Telegram bot | — | not started | the bot flow (part of /replica-backend) | — |

## Backend (2026-12-03)

| part | status | missing | harder than expected |
| --- | --- | --- | --- |
| server: auth, credits, montages, payments, jobs, bot, ffmpeg render | done (22 tests + full browser run: upload → transcribe → approve → render → play → .srt in ~8 s) | real STT run, Payme/Click sandbox runs, live bot check | captions blinked off for 60 ms between word groups (fixed, test added); bot keyboard ended with an empty row (fixed) |
| web: real data layer | done | Login Widget is untested (needs a real bot + domain) | Telegram WebView may block cookies, so sign-in also returns a Bearer token |

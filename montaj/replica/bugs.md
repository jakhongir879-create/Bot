# Bugs

Only reproduced bugs. Each fix kept its test. Severity: S1 data loss / security / payments wrong / core flow blocked · S2 feature broken, no workaround · S3 broken with a workaround, or visibly wrong · S4 cosmetic.

**Open: none.** S1: 0 · S2: 0 · S3: 5 fixed · S4: 1 fixed (+ 4 fixed earlier during build/backend, listed at the end).

---

### B1 · S3 · Credit amounts not exposed to screen readers: fixed in `cfd50e7`
- **Steps:** open any screen with a credit badge (S04, S06, S15, landing prices); run axe.
- **Expected:** the amount is read out ("40 kredit").
- **Actual:** `aria-label` on a plain `<span>` (axe `aria-prohibited-attr`, serious); the number itself was `aria-hidden`, so many screen readers announced nothing.
- **Evidence:** e2e axe on S01, S04, S06, S15.
- **Fix:** visible number + visually-hidden " kredit" text. **Test:** axe checks in `e2e/specs/*`.

### B2 · S4 · Logo link name did not match its visible text: fixed in `cfd50e7`
- **Steps:** any app screen; axe.
- **Expected:** voice-control users can say what they see ("Montaj").
- **Actual:** link labelled "Bosh sahifa" while showing "Montaj" (axe `label-content-name-mismatch`).
- **Fix:** removed the override; the name is "Montaj". **Test:** `account.spec.js` "every link and button has a name".

### B3 · S3 · No internet → user thrown to the sign-in page: fixed in `cfd50e7`
- **Steps:** signed in; lose the connection; open any `/app/...` page (or a page load where `/me` fails).
- **Expected:** "Internet aloqasi yo'q" with a retry; stay on the page.
- **Actual:** redirected to `/kirish`, as if signed out. Two causes: a failed `/me` was treated as "no session", and React Query *paused* the request offline (no error, no data).
- **Evidence:** `F02-E9b` failed with the sign-in page on screen.
- **Fix:** `/me` runs with `networkMode: 'always'`; the layout shows an offline/server-error state with "Qayta urinish". **Test:** `F02-E9b`.

### B4 · S3 · History items had no usable name: fixed in `cfd50e7`
- **Steps:** finish a montage; open S16 Tarix; find the item by its title with a screen reader / `getByRole('link', { name: /clip · Sof/ })`.
- **Expected:** link named "clip · Sof Tayyor".
- **Actual:** not found: each link wrapped a live region (`role=status`), which also made the list chatty.
- **Fix:** `ProgressCard live={false}` in lists; live region kept on S07 only. **Test:** `F02-H1` (history step).

### B5 · S3 · Keyboard focus lost after moving to the next step: fixed in `cfd50e7`
- **Steps:** keyboard only: S04 → Enter on "Video yuklash".
- **Expected:** focus on the new page; the next Tab reaches the file picker.
- **Actual:** focus stayed on the removed button (body); screen readers were not told the page changed.
- **Fix:** after each route change, focus moves to the page's `h1`. **Test:** `F02-E13`.

### B6 · S3 · Rate limits by IP block real users behind a shared mobile IP: fixed in `cfd50e7`
- **Steps:** many people sign in / start payments from one IP within a minute (mobile carriers in Uzbekistan share IPs via CGNAT; reproduced by the e2e suite).
- **Expected:** each person can sign in and pay.
- **Actual:** after 20 sign-ins (or 10 payment starts) per IP per minute everyone on that IP got 429; e2e sign-ins failed.
- **Fix:** sign-in limit configurable (`AUTH_RATE_LIMIT`, default 60/min/IP); payment limit is per user, not per IP. **Test:** e2e suite (many sign-ins from one IP).

---

## Fixed earlier (found while building)

| id | sev | what | where |
| --- | --- | --- | --- |
| B0a | S2 | after sign-in the app bounced back to the sign-in page (stale "no user" cache) | web, build log |
| B0b | S3 | the approve bar hid under the mobile tab bar | web, build log |
| B0c | S3 | captions blinked off for 60 ms between word groups | render, `segment.test.js` |
| B0d | S3 | bot style keyboard ended with an empty row | bot, `bot.test.js` |

## To check (not reproduced: needs real services)

- Telegram iOS WebView: does the Mini App keep the session (Bearer token in `sessionStorage`) across reopenings?
- Telegram Login Widget on the real domain (`/setdomain` in @BotFather).
- R2 CORS for browser uploads from `WEB_ORIGIN`; uploads of 200–500 MB on a mobile connection (no resume yet).
- Real Uzbek STT accuracy (dialects, Russian words, noise).
- Payme / Click sandbox suites.
- Rendered MP4 playback in Instagram/TikTok upload (H.264 + AAC, faststart: should be fine).

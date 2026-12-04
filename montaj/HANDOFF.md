# Sozla: where things stand (2026-12-03)

Read this first in a new session. Repo `jakhongir879-create/bot`, branch `claude/dreamy-tesla-b0fpdf`, folder `montaj/`.

## What it is
Sozla: Uzbek-language AI video montage (a clean-room rebuild of Montiy's features, own brand). Upload a video → Uzbek speech becomes text → the user checks/edits it → FFmpeg cuts pauses/fillers, adds word-by-word captions (Latin or Cyrillic), levels the voice → finished reels in the web app and in Telegram.

## Done and tested
- `server/` Node 22 + Express + Postgres (pg) + pg-boss + grammY + FFmpeg. 68 tests (`npm test`, needs local Postgres on :54329).
- `web/` React + Vite + Tailwind; Telegram Mini App + website; UZ / ЎЗ / RU. `e2e/` Playwright: 88 cases.
- Credits (90-day lots, refund on failure), trial 5 000 so'm, packs Bloger/Biznes/Agentlik, Payme + Click webhooks (simulated tests only), receipts and admin alerts in Telegram, admin bot commands `/kredit <tg_id> <n> [days]` and `/stat`.
- Re-edit (reopen the text, re-render; first one free), multi-part upload (hook + main + CTA), Cyrillic captions, voice clean-up (RNNoise), **subtitles-only type** (no cuts, original size, 3⚡ per started minute), **caption look picker** on S06 (5 looks, top/middle/bottom, 3 sizes, captions on/off; in the web app and as a 🎨 menu on the bot's approval message). Dars stays captionless unless the user switches captions on. **Background music**: 3 built-in tracks we synthesised ourselves (`server/scripts/make-music.mjs` → `assets/music/`, no licence issue): Sokin (default for Sof), Quvnoq (Sarlavha), Ilhom, or none; ducks under speech (sidechain), fades out; picker with previews on S06 and a 🎵 button on the bot's approval message.
- **Live Telegram test passed** (2026-12-03): real bot, real file download, render, video sent back to the chat.
- Docs in `replica/`: `deploy.md` (what to create and in which order), `backend.md`, `launch/pricing.md`, `brand.md`, `bugs.md`, `parity.md` (features 65/100).

**Podcast clips** (type `podcast`, style `klip`, 30⚡ per selected clip): upload up to 90 min → transcribe → `services/clips.js` suggests up to 5 non-overlapping 20–60 s clips (opens on a question/number/strong word, ends on a full sentence; top 3 preselected) → the user ticks clips (web checkboxes, bot ✅/⬜ number buttons) → each clip is rendered as its own 1080×1920 reels with captions, music, cuts and its own .srt; sent one by one in Telegram. Reframing: the podcast keeps its wide frame and each kept range is cropped to 9:16 around the talking face (`render/reframe.js`: skin colour in the upper 40 % of the frame × movement, with hysteresis; pure FFmpeg, no ML). On the owner's cafe clip 4 of 6 sampled frames had the face fully centred; fast pans and a hand in front of the face still miss. Limits: heuristic ranking (an LLM can replace `score()`), fake STT has no meaning, so judge it with real STT.

**Vlog** (type `blog`, style `vlog`, 35⚡): up to 10 clips picked at once (10 min in all) → no STT; each clip becomes a ~3 s shot after a short lead-in, the rest a restorable cut on S06 ("Lavhalarni tekshiring") → one 1080×1920 reel under music (Quvnoq by default), the clips' own sound at −14 dB, no captions by default. Web only (the bot takes one file at a time).

**SMM desk** (`/app/smm`, `services/posts.js`, `social/instagram.js`, migration 0010):
- Instagram account via OAuth ("Instagram API with Instagram Login"; token stored AES-GCM-encrypted, refreshed daily when <10 days left). `IG_DRIVER=fake` (default) for dev/tests; `graph` needs `IG_APP_ID`, `IG_APP_SECRET`, `IG_REDIRECT_URI` (= `https://api.<domain>/social/instagram/callback`) from a Meta app with `instagram_business_basic` + `instagram_business_content_publish`, and the host `graph.instagram.com` / `api.instagram.com` reachable. Field names follow Meta's docs as of writing: re-check when going live.
- Post queue: a finished video (or one podcast clip) → draft with caption → «Tasdiqlash: jadval bo'yicha» or «Hozir chiqarish» → the `publish-posts` cron (every minute) publishes; 3 attempts, then `failed` with the reason (editable, approve again). One post per video.
- Cycles: weekly slots in Tashkent time (presets: every day 19:00, Mon/Wed/Fri 19:00, weekdays 12:30); each approved post takes the next free slot.
- Bot: «📲 Instagramga» under every finished video (each podcast clip has its own) queues it at the next slot.
- Publishing safety (migration 0013): the container id and `publish_requested_at` are stored before `media_publish`; a failure after that is reconciled from the container status (PUBLISHED → published) and never retried blindly, else `failed` with "check Instagram". Posts stuck in `publishing` 30 min+ are swept. Approving takes a per-user lock (no two posts in one slot); all slots taken for a year → `no_slot` instead of posting at once; the montage's video is kept until 2 days after its slot. OAuth state is bound to a one-time httpOnly nonce cookie (constant-time HMAC check). Idea generations are counted per run under a lock (5/day).
- Carousels: title + 2–8 points → JPEG slides (cover, numbered points, CTA; themes oq/qora/yashil; `render/carousel.js`) → one carousel post.
- Ideas (`ai/ideas.js`, `services/ideas.js`, migration 0011): business profile (niche, audience, CTA, tone) → Claude (`claude-opus-5-5`, web search over what currently works in the niche, JSON schema output, server-side refusal fallback) → reel scripts (scenes: what to say / show / on-screen text / seconds) and carousels (one tap → slides → draft). 5 generations a day per user. `AI_DRIVER=fake` by default; `claude` needs `ANTHROPIC_API_KEY` (and api.anthropic.com reachable). Tested once with a real key (2026-12-04): 4 ideas in 67 s for the owner's niche (AI sales bot): 2 filmable reel scripts with scenes, 2 carousels, captions and hashtags, prices left as [narx]. Card planning with Claude also checked (picks steps, icons, headlines; spacing enforced in code).
- Autopilot (`smm-autopilot` cron 09:17 Tashkent): users who switched it on and connected Instagram get fresh ideas and up to 2 carousel drafts each morning, plus a Telegram message; nothing is published without their tap.
- SMM page tabs: Postlar (queue + manual carousel), G'oyalar, Sozlamalar (Instagram, weekly slots, profile, autopilot).

**Tushuntir style** (the client's reference reel, 55⚡): at key moments the picture switches to a white card: the speaker in a round window (live), a big icon (Lucide, ISC, `assets/icons`), a yellow label ("1-qadam", "Muhim", "50%") and a headline from the spoken words; captions continue. Moments are planned from the approved text (`ai/explainer.js`): Claude when `AI_DRIVER=claude`, otherwise rules (step words incl. "-si" forms, numbers, key words; ≥6 s apart, ≤40 % of the talk, 1.5–5 s each). Not like the reference yet: no cut-out stick figure with the speaker's head, no animated props; needs real STT for meaningful cards.

## Not done / known gaps (from the owner's first live test)
1. **Real Uzbek STT never ran** (fake text in tests). Needs an ElevenLabs key (environment → Network secrets, host `api.elevenlabs.io`, header `xi-api-key`) and 3–5 real clips + what was said → `server/scripts/stt-bench.mjs`.
2. ~~Voice not denoised~~: **done** — `VOICE_CLEAN`: highpass 80 Hz → **RNNoise** (`arnndn`, model in `server/assets/rnnoise/`, check its licence before launch) → light `afftdn`, before loudnorm. Test (speech + cafe-like noise): pause noise −43.6 → −67.9 dB, speech −0.6 dB. The owner's first live clip (a cafe) was re-rendered with it and sent for listening. Nearby talkers cannot be removed by any filter. Style option `denoise: false` turns it off.
3. **Reference reel** ("make it like this one"): optional `ref` part on S05; `render/reference.js` reads caption on/off, position (top/middle/bottom) and white vs yellow from outlined text pixels, plus cut pace (→ pause cutting), and pre-fills the caption picker; the user can change it. FFmpeg only. Verified on our own renders (4 of 5 looks; the boxed look is not told apart) and on the owner's clip (no captions → off). Not read: fonts, animations, music (music vs café noise under speech is not reliable without a model), b-roll. In the bot: send the reel with the caption «namuna» before your video (`/namuna`, `/namuna_yoq`); it is attached to the next montage once. An LLM/vision step could read the rest.
4. **The app/web buttons do not open**: the site is not deployed; in the live test `WEB_ORIGIN` was a placeholder. Deploy per `replica/deploy.md` (Neon, R2, Render, Vercel, domain).
5. Payme/Click never run against their sandboxes; legal pages have `[..]` placeholders. Music: 3 synthesised tracks only; a real licensed library can be added as more files in `assets/music/`.

## Notes from the live test
- The owner's "no subtitles" clip used the **Dars** style, which is captionless by default; captions can now be switched on per montage.
- The live bot process still runs the code from before the caption picker: restart it (the token must come from the environment, never a file).

## Owner actions
- The bot token was pasted in chat: **revoke it in @BotFather (`/revoke`)** and put the new one only in secrets.
- The current bot is named "montiy" / `@montiyaimontajbot` (the original's name): **create a new bot named Sozla** before launch.

## Run the live bot in a cloud session
The container needs `api.telegram.org` allowed (done in the "Jakhongir bots + Montiy research" environment). Node there must use the proxy: run with `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`, `BOT_MODE=polling`, the token in the environment (never in files). Grant test credits with `/kredit` after setting `ADMIN_TELEGRAM_IDS`.

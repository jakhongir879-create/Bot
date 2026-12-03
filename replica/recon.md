# Recon map: Montiy (Telegram bot + web; iOS/Android/desktop later)

Scope: the core loop: upload a video or voice message, approve the Uzbek transcript, get back a finished reels in the chosen style. Telegram bot + web app first. Editor, AI chat and mobile apps come later.
For: the user's own product for the Uzbek market (content creators, small businesses, agencies).
Date: 2026-12-03

**Source limitation:** only public pages were read. The web app (`/app/`) needs a login and JavaScript. Its screens are not seen yet, so screen details are inferred from the landing page, the FAQ and the terms (confidence: medium). The next step is for the user to show the app's screens from their own account (screenshots) → `replica/screens/`.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | marketing site | https://montiy.app/ | features, montage types, 25+ styles, prices, FAQ |
| 2 | link in bio | https://montiy.app/link/ | channels: App Store, Play, Telegram bot, Instagram |
| 3 | public offer, part 1 | https://montiy.app/terms | montage flow, limits, AI, IP, 7-day storage |
| 4 | public offer, part 2 | https://montiy.app/terms-2 | credit prices per style, packages, Multicard, trial, referrals, credit refunds |
| 5 | styles | https://montiy.app/stil/ | list of styles |
| 6 | podcast | https://montiy.app/podkast-reels/ | 3 podcast montage types |
| 7 | subtitles | https://montiy.app/subtitr-qoyish/ | subtitle editor, .srt, Premiere panel (pro.monty.uz) |
| 8 | hooks | https://montiy.app/hooklar/ | SEO/marketing page: hook templates |
| 9 | industries | https://montiy.app/soha/ | 12 industry pages (SEO) |
| 10 | desktop | https://montiy.app/download/ | Mac (M/Intel), Windows apps |
| 11 | App Store | https://apps.apple.com/app/id6829525027 | not read (host blocked) |
| 12 | Google Play | https://play.google.com/store/apps/details?id=uz.monty.app | not read (host blocked) |
| 13 | Telegram bot | https://t.me/MontyUz_Bot | not read; the user can show it in their own Telegram |

Terms check: there is no clause banning a competing product. Clause 4.1 bans circumventing limits and automated overloading. Clause 7.4 says the program, design, **styles, font set**, code and brand are theirs, so our styles and brand will be created from scratch.

## Core loop

The user uploads a video, approves the Uzbek text, and gets a finished reels with pauses cut, subtitles, motion and music, without having to edit it themselves. People pay with credits.

## Screens (inferred; to be confirmed from the user's account)

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Landing | / | sales, trial CTA | hero, before/after video, montage types, prices, FAQ | filled |
| S02 | Sign-in | /app/, bot /start | Telegram / phone+SMS / Apple / Google | auth buttons, OTP input | default, OTP error |
| S03 | Home / new montage | /app/ | pick montage type | type cards (Reels, YouTube, Blog, Podcast, Subtitles), balance | empty (new user), filled |
| S04 | Pick a style | after S03 | style catalogue | style cards: sample video, credit price, "works from voice messages too" badge | filled |
| S05 | Upload | after S04 | video / voice / several parts | dropzone, part order (hook / main / CTA), limit hints | empty, uploading %, size/length error |
| S06 | Transcript (approve the text) | after upload | review and fix the STT text | editable text, AI B-roll suggestions, "Approve" button, price | loading (STT), filled, error |
| S07 | Montage in progress | after approval | queue / progress | progress, queue position, "you'll be notified in Telegram" | queued, rendering, failed (credits refunded) |
| S08 | Finished video | notification / history | watch, download, request a fix | player, download, .srt, "Fix" (1 free), "Open in Studio" | ready, expired (after 7 days) |
| S09 | Studio | from S08 | change text/colour/font/music | timeline, text layers, music picker | — |
| S10 | Subtitle editor | Subtitles type | 20+ subtitle styles | text, font, colour, position | — |
| S11 | Editor | from the menu | manual cutting, mask, snapping, text | timeline, canvas | — |
| S12 | Podcast clips | Podcast type | pick clips from a long video | clip list, 9:16 preview | — |
| S13 | Text-to-video | from the menu | text/voice → video | text field, style | — |
| S14 | AI chat | from the menu | reference video → new style | chat, video upload | — |
| S15 | Balance / packages | menu, "Top up" | buy credits | packages (Start/Active/Popular/Enterprise), trial, payment redirect | default, payment pending, success |
| S16 | History | menu | montages from the last 7 days | list, status | empty, filled |
| S17 | Referrals | menu | invite link, balance, withdrawal | link, %, withdraw to card (100k+) | — |
| S18 | Profile / settings | menu | language, delete account | language UZ/ЎЗ/RU/EN, "Delete account" | — |
| S19 | Telegram bot | t.me bot | the same core loop in chat | inline buttons for type/style, file upload, text approval | — |

## Flows

```
F01 First reels (trial)
    S02 -> S03 -> S04 -> S05 -> S06 -> trial payment -> S07 -> S08
    happy path clicks: ~7 (sign in, type, style, upload, approve, pay, download)
    edge: video longer than 2 minutes (no trial), card already used for a trial, STT error,
          failed montage → credits refunded, page closed → notified in Telegram

F02 Reels with a package
    S15 (buy package) -> S03 -> S04 -> S05 -> S06 -> S07 -> S08
    edge: not enough credits, 3 montages already in progress, 20/24h limit, package expired (30 days)

F03 Fix the finished video
    S08 -> "Fix" (1 free, then 10 credits) or S09 Studio -> S08

F04 Podcast to reels
    S03 (Podcast) -> S04 (Quick cut / White subtitles / Black subtitles) -> S05 (long video) -> S06 -> S12 -> S08 (several clips)

F05 Subtitles only
    S03 (Subtitles) -> S05 -> S06 -> S10 -> S08 (+ .srt)
    price: 1 credit per minute started, or the Subtitle 30 package

F06 AI B-roll
    S06: Montiy suggests scenes -> user approves -> credits charged per clip (image 10, video 30) -> not ready = refunded

F07 Invite a friend
    S17 link -> friend signs up -> buys within 180 days -> 5/10/15% to balance -> after 14 days: withdraw to card or swap for credits

F08 Montage inside Telegram
    S19: /start -> type -> style -> send video -> approve text -> finished video as a file (up to 50 MB)
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Button | primary (CTA), secondary, ghost, store badge | default, hover, disabled, loading | all |
| Type card | Reels, YouTube, Blog, Podcast, Subtitles | default, selected | S03 |
| Style card | sample video + name + ⚡ price + "voice too" badge | default, selected, playing | S04, /stil |
| Dropzone / file picker | video, voice, multi-part | empty, uploading, error | S05 |
| Transcript editor | text editing, B-roll suggestions | loading, editable, saved | S06 |
| Progress / queue | position, % | queued, rendering, done, failed | S07 |
| Video player | 9:16, 16:9 | loading, playing, expired | S04, S08 |
| Credit balance badge | — | normal, low | header |
| Pricing card | Start, Active, Popular ("MOST POPULAR"), Enterprise ("BEST VALUE") | default, highlighted | S01, S15 |
| FAQ accordion | — | collapsed, open | S01 |
| Language switcher | UZ · ЎЗ · RU · EN | — | header |
| Toast / notification | success, error | — | all + Telegram messages |

## Inferred data model

```
User        id, telegram_id, phone, apple_id, google_id, language, created_at, deleted_at
            evidence: terms 3.1, "one account on every platform"   confidence: high
CreditLedger id, user_id, delta, reason (purchase|montage|refund|trial|referral_swap|bonus),
            expires_at (30 days), montage_id?, payment_id?, created_at
            evidence: terms-2 2.5-2.6, 4.1   confidence: high
Package     id, name, credits, price_uzs, price_usd, kind (montage|subtitle), valid_days
            evidence: terms-2 2.2   confidence: high
Payment     id, user_id, package_id, amount, provider, provider_txn_id, card_token, card_last4, status
            evidence: terms-2 5.1   confidence: high
MontageType id, code (reels|youtube|blog|podcast|subtitle), aspect (9:16|16:9)   confidence: high
Style       id, type_id, name, credit_cost, supports_voice, sample_video_url, config (json)
            evidence: landing page styles list   confidence: high
Montage     id, user_id, style_id, status (uploaded|transcribing|awaiting_approval|queued|rendering|done|failed|expired),
            transcript (json: words with timestamps), approved_at, credits_charged, output_url, srt_url,
            free_fix_used, priority, expires_at (7 days), error
            evidence: terms 2.2, 5.2, 8.2; FAQ   confidence: high (fields: medium)
MontagePart id, montage_id, order, kind (hook|main|cta), file_url, media (video|voice), duration
            evidence: terms 2.3, FAQ   confidence: medium
BrollClip   id, montage_id, kind (stock|ai_image|ai_video), prompt, status, credit_cost
            evidence: terms-2 2.1, 2.6   confidence: medium
Referral    id, referrer_id, referred_id, created_at; ReferralEarning id, payment_id, percent, amount, unlock_at
            evidence: terms-2 3.2   confidence: high
Payout      id, user_id, amount, card_number(masked), status   confidence: medium
TrialUse    user_id, card_token   (one trial per account/card)   confidence: high
```

Relationships: User 1-n Montage, Montage 1-n MontagePart, Montage 1-n BrollClip, Style n-1 MontageType, User 1-n CreditLedger, User 1-n Payment, User 1-n Referral.

## Feature matrix

See `features.csv`. Must: 19, should: 14, could: 10, skip: 3.

## Out of scope (cannot or should not be cloned)

- Montiy's styles, design, font set and brand (terms 7.4). We create our own styles.
- Their music library (licensed from third parties, 7.3). We use our own licence or open-licence music.
- Their users, ambassadors and partner network.
- The Premiere Pro panel (a separate product).
- Their texts and SEO content (hooks, industry pages). If needed, we write our own.

## Size

Screens 19, flows 8, entities 12. Hard parts:
1. **Uzbek STT with word-level timestamps.** Quality decides everything (options: Whisper large-v3 / a fine-tuned Uzbek model, or a paid API; test it).
2. **Render pipeline.** Turning styles into code (subtitle animation, motion cards, B-roll, music, cuts) with a GPU/CPU queue. FFmpeg + Remotion/Motion Canvas.
3. **Payments and credit accounting.** Click/Payme/Uzum merchant contracts, expiring credits, refunds.
4. More: picking podcast clips + face framing, the Telegram 20 MB upload limit, AI B-roll cost.

Size: **L** (a quarter) for the full product. The MVP (Telegram bot + web: 2-3 of our own reels styles, STT, approval, pause cutting, subtitles, music, credits, Click/Payme) is **M** (a few weeks).

# Parity: Montaj vs Montiy (2026-12-03)

**Verdict: not shippable yet.** 6 of 19 must-haves are partial, and the one that decides everything (real Uzbek speech-to-text) has never run. Open bugs: S1 0, S2 0.

| score | value | read it as |
| --- | --- | --- |
| **features** | **62.2** | the number that matters: what a user can do |
| layout (S01 landing only) | 31.1 (1440: 38.8 · 390: 23.5) | low **on purpose**: same structure (hero text left, demo right, CTAs, steps, prices, FAQ), our own copy, colours and visuals. Not something to chase |
| combined (tool) | 56.0 | dragged down by the deliberate layout difference |

Only the public landing page could be compared: Montiy's app screens need a login. Screenshots are in `screens/` (reference only, never shipped), ours in `clone-screens/`, edge-map diffs in `diffs/`.

## By area, weakest first
- platform                       0.0  (2 features)
- marketing                      0.0  (1 features)
- editor                        28.6  (4 features)
- ai                            40.9  (6 features)
- notifications                 50.0  (1 features)
- growth                        50.0  (1 features)
- i18n                          50.0  (1 features)
- render                        63.3  (6 features)
- montaj                        63.6  (4 features)
- upload                        71.4  (3 features)
- auth                          75.0  (5 features)
- billing                       75.0  (5 features)
- backend                      100.0  (2 features)
- library                      100.0  (1 features)

## Missing, in build order
- [must] ai: O'zbek nutqini matnga aylantirish (STT), partial  (eng qiyin qism: o'zbek STT sifati | ElevenLabs Scribe driver written; NOT yet run with a real key; fake STT in dev/tests)
- [must] billing: To'lov: Click / Payme / Uzum (yoki agregator), partial  (merchant shartnoma kerak | Payme JSON-RPC + Click prepare/complete written and tested with simulated calls; needs the providers' sandbox before launch; Uzum not done)
- [must] montaj: Montaj turini tanlash (Reels / YouTube / Blog / Podkast / Subtitr), partial  (S03 done; Reels, YouTube, Podkast, Subtitr active; Blog 'coming soon')
- [must] montaj: Stil tanlash (har stilning narxi va namunasi bilan), partial  (stillar o'zimizniki bo'ladi; ularniki emas | S04 done with 3 own styles; sample videos not rendered yet)
- [must] notifications: Tayyor videoni Telegramda yuborish + tayyor bo'lganda xabar, partial  (notify job sends text/video; tested only with an intercepted API, not a live bot)
- [must] render: Fon musiqasi (litsenziyali kutubxona), done  (o'z kutubxonamiz yoki ochiq litsenziyali | 3 own synthesised tracks, per-style default, user choice, sidechain ducking)
- [should] ai: Podkastdan lavhalarni avtomatik topish va 9:16 kesish, partial  (heuristic clip finder: hooks, full sentences, 20–60 s; crop follows the talking face (skin colour x motion, FFmpeg only). Not yet: LLM ranking, ML face detection)
- [should] auth: Kirish: telefon raqam + SMS kod, no  (SMS provayder kerak (Eskiz/PlayMobile))
- [should] billing: Sinov montaji arzon narxda (har hisob/karta uchun 1 marta), no
- [should] editor: Studio: tayyor videoda matn/rang/shrift/musiqani o'zgartirish, no
- [should] editor: Subtitr muharriri (20+ uslub; matn/shrift/rang/joy), no
- [should] render: Motion grafika / kartalar / B-roll stilga qarab, no
- [should] render: Stok B-roll (Pexels/Pixabay API), no  (rasmiy API orqali)
- [should] i18n: UZ / Кирилл / RU / EN interfeys, partial  (switcher only; Uzbek Latin strings)
- [should] montaj: Har reelsga 1 bepul tuzatish, partial  (1 free then 10 credits; re-renders, but the written instructions are not applied yet (needs an LLM edit step))
- [should] upload: Bir nechta qism (hook + asosiy + CTA) ni ketma-ket ulash, partial  (API takes up to 3 parts and the worker joins them; no UI yet)
- [should] upload: Ovozli xabardan montaj (yuzsiz stillar), partial  (API + bot accept voice for voice styles (Dars); web upload is video-only)
- [could] ai: AI B-roll (matndan rasm/klip generatsiya), no  (qimmat; tashqi API)
- [could] ai: AI chat (referens video uslubini o'rganish), no  (juda murakkab — keyinroq)
- [could] ai: Matndan AI video, no
- [could] auth: Kirish: Apple / Google, no  (mobil ilovalar bilan birga)
- [could] editor: Editor: kesish / maska / snapping / matn, no  (katta ish — keyinroq)
- [could] marketing: SEO sahifalar: sohalar / hooklar / blog, no  (kontent o'zimiz yozamiz)
- [could] platform: Kompyuter ilovasi (Mac/Windows), no  (veb ilova yetarli bo'lishi mumkin)
- [could] platform: iOS / Android ilovalar, no  (2-bosqich)
- [could] growth: Taklif (referal) dasturi 5/10/15%, partial  (ref link records who invited whom; no earnings/payouts yet)

## Left out on purpose (not scored)
- Premiere Pro paneli (subtitr): alohida mahsulot — doiradan tashqarida
- Montiy stillari dizayni va shriftlar to'plami: ofertaning 7.4-bandi: ularniki; o'z stillarimizni yaratamiz
- Montiy musiqa kutubxonasi: uchinchi shaxs litsenziyasi (7.3); o'zimiz litsenziya olamiz
- Montiy foydalanuvchilari va ambassadorlari: tarmoq va hamkorlar ko'chirilmaydi

## Screens
- replica/clone-screens/S01-390-viewport.png  23.5
- replica/clone-screens/S01-1440-viewport.png  38.8

## Behaviour differences (from Montiy's public pages and offer)

| flow | Montiy | Montaj | fix or keep |
| --- | --- | --- | --- |
| First video | **paid trial 6 000 so'm**, no watermark, one per account and card | must buy a 135 000 so'm package first | **fix (top 1)**: the trial is the main conversion step |
| Core flow clicks | ~7: type → style → upload → approve → pay/confirm → download | 6 (sign in, style, upload, pick file, approve, download) + 2 for the first top-up | keep; same or better |
| Landing hero | real before/after video of a person | grey placeholder boxes | **fix**: record our own before/after demo |
| Styles | 25+ across 5 types, each with a sample video | 3 styles, 2 types, no sample videos | fix gradually: 2–3 more reels styles + rendered samples |
| Upload | hook + main + CTA as separate files, voice messages | one file in the web app (API takes 3); voice only in the bot | fix: multi-part upload UI |
| "Fix" request | 1 free fix per reels (instructions applied) | 1 free fix, but the instructions are ignored | fix: LLM step that turns the note into plan changes |
| Failed montage | credits back automatically | same, tested | keep |
| Done notification | Telegram message | Telegram message + the video file itself (≤50 MB) | keep (ours is one step shorter) |
| Telegram bot | being reduced to AI montage only; rest moves to the app | full core loop in chat | keep: a reason to switch for bot users |
| Storage | 7 days | 7 days | keep |
| Payments | Multicard (Uzcard, Humo, Payme, Click, Uzum) | Payme + Click direct; Uzum missing | keep direct, add Uzum later |
| Languages | UZ, Кирилл, RU, EN | UZ (Latin) only; switcher saves a choice but there are no translations | fix: Cyrillic + RU at least |
| Platforms | iOS, Android, Mac, Windows, Telegram | web + Mini App + bot | keep for now (Mini App covers phones) |

## Top five to build next

1. **Real Uzbek STT, measured.** Run 20 real clips through ElevenLabs Scribe (and Gemini / Whisper for comparison); pick by word error rate. Without this nothing else matters. *(needs your ElevenLabs key)*
2. **Paid trial reels** (one per account and card, small price), so a new user can try before buying a package.
3. **Sample videos for each style + a real before/after demo** on the landing page (rendered by our own pipeline).
4. **Payments live in sandbox**: Payme and Click test suites pass; Uzum after. *(needs merchant accounts)*
5. **Music library + 2 more reels styles**, then the multi-part (hook / main / CTA) upload UI.

After those: `/replica-entrepreneur` reads what Montiy's users complain about, so the clone becomes better, not just a copy.

# Brand: Sozla

**Why the placeholder had to go:** "Montaj" starts with the same "Mont-" as Montiy and sits in the same category. It is confusingly similar by sound and look, which is exactly the trademark test. (The word *montaj* stays in the copy as the ordinary Uzbek word for video editing.)

## The name

Angle (from `fixes.md`): honest, Uzbek-first video editing, with Telegram as the channel.

20 candidates:

| style | candidates |
| --- | --- |
| descriptive | Kesuv, Kesim, Tayyorla, Qisqa |
| compound | Gapbor, So'zkes, Kadrla, Ovozli |
| invented | Zuvo, Yorqa, Tilla, Ravo |
| metaphor | Oyna, Qalam, Chiroq, Lavha |
| verb | Kes, Ayt, Gapir, **Sozla** |

Cut on the spot: Ravon-like names (car brand in UZ), names with an apostrophe (domains, handles), anything starting with "Mont".

### Shortlist and checks

Checks run **2026-12-03** from this session. "to run" = not checked: never assume it is free.

| name | means | App Store (UZ, US) | Google Play (UZ search) | trademark (UZ: ima.uz, WIPO, EUIPO, USPTO cl. 9/42) | domain `.uz` / `.app` | handles (Telegram, Instagram, TikTok) |
| --- | --- | --- | --- | --- | --- | --- |
| **Sozla** ★ | "tune it", and read as *so'zla*, "speak": the product in one word | no match (UZ: 0 results, US: none) | no app named Sozla | to run | to run | to run |
| Kadrla | "frame it" | no exact match | no exact match | to run | to run | to run |
| Yorliq | "label, caption" | no exact match | no exact match | to run | to run | to run |
| Kesgich | "cutter" | no exact match (UZ) | many generic "cutter" apps: weak, descriptive | to run | to run | to run |
| ~~Gapir~~ | "speak" | **taken: an app called "Gapir" in the UZ App Store** | — | — | — | — |
| ~~Lavha~~ | "scene" | **taken: "Lavha – Video Editor" in the UZ App Store** | — | — | — | — |
| ~~Zuvo~~ | invented | **taken: several Zuvo apps** | — | — | — | — |

**Recommendation: Sozla.** Before money is spent on it (domain, logo, ads): run the remaining checks, and have a trademark lawyer search Uzbekistan's register (Intellectual Property Agency, ima.uz) in classes 9 and 42. The name lives in one constant (`web/src/brand.js`, plus `index.html` and `public/favicon.svg`), so switching to Kadrla or Yorliq is a small change.

## Palette

Montiy (from its public landing page screenshot, recorded so the sweep catches them): warm off-white `#f6f5f2`, black buttons, a pink/purple app tile `#f1cdcf`, dark card `#18151e`.

Sozla takes a different family: **firuza (turquoise)**, the colour of Samarkand's domes.

| role | light | dark |
| --- | --- | --- |
| accent | `#0b6e66` (6.1:1 on white) | `#3fd1c0` (10.0:1 on bg) |
| accent-hover | `#095a54` | `#6fe0d3` |
| accent-soft | `#e3f3f1` | `#0f2e2b` |
| on-accent | `#ffffff` | `#03201d` |
| credit (⚡) | `#8a5a00` on `#fdf3dc` | `#f2c25b` on `#2e2410` |

`contrast.py`: light 17 pairs, 0 failing AA; dark 17 pairs, 0 failing AA. Regenerate CSS with `python3 replica/design/build-tokens.py`.

## Logo brief

- **Idea:** you speak, we edit: a speech bubble holding an "S".
- **Mark type:** symbol + wordmark ("Sozla" in Manrope ExtraBold). The symbol alone is the app icon, favicon and Telegram bot avatar.
- **Draft in place:** `web/public/favicon.svg` and `Mark` in `web/src/layout/Logo.jsx`: a turquoise bubble with a tail at the bottom left and a white stroked "S". It reads at 16 px and 64 px (`clone-screens/favicon-64.png`). A designer should refine the "S" curve and the tail.
- **Must work:** 16 px favicon, 1024×1024 app icon (iOS: no transparency, full-bleed turquoise), Telegram avatar (circle crop: keep the S centred), social image 1200×630.
- **Deliverables:** SVG (mark, wordmark, lockup), PNG 1024 icon, favicon set (16/32/180/512), OG image 1200×630.
- **Must not resemble Montiy's mark** (a rounded square tile with a smiling face in pink/purple): no rounded-square tile, no face, no pink/purple. Ours is a bubble shape, turquoise, a letter. Checked side by side against their public page.

## Voice

**Aniq, iliq, halol**: clear, warm, honest.

| word | means | does not mean |
| --- | --- | --- |
| aniq (clear) | short sentences, the number before the adjective | dry or technical |
| iliq (warm) | talk like a helpful friend who edits videos | cutesy, emoji in every line |
| halol (honest) | say the price, the limit and the failure plainly | salesy, "best", "#1", "revolutionary" |

| do | don't |
| --- | --- |
| "Bu montaj: 40 ⚡. Balans: 100 ⚡." | "Atigi 40 kredit evaziga ajoyib video!" |
| "Montaj chiqmadi. Kreditlar qaytarildi." | "Kechirasiz, nimadir xato ketdi :(" |
| "Videolar 7 kun saqlanadi: yuklab oling." | "Videolaringiz xavfsiz saqlanadi" (when it is 7 days) |
| "Siz gapiring. Montajni biz qilamiz." | "Sun'iy intellekt inqilobi!" |
| "Xato so'zni tuzating, keyin tasdiqlang." | "Matnni moderatsiya qiling" (jargon) |

### The 10 most-seen strings (all written for this product, none echo Montiy's phrasing)

| where | string |
| --- | --- |
| landing hero | Siz gapiring. Montajni biz qilamiz. |
| main CTA | Birinchi videoni yuklash |
| sign-in | Bitta hisob: sayt, Telegram bot va ilovada balansingiz bir xil. |
| S03 heading | Salom, {ism}! Qanday video kerak? |
| S06 approve button | Tasdiqlash va montaj qilish |
| S06 price line | Montaj narxi ⚡ 40 · balans ⚡ 100 |
| S07 | Sahifani yopsangiz ham bo'ladi: tayyor bo'lganda Telegram'ga yozamiz. |
| S08 | Video tayyor. Yana 7 kun saqlanadi, keyin o'chiriladi: yuklab oling. |
| failure | Montaj chiqmadi. Bu bizning tomondagi xato. Kreditlaringiz qaytarildi. |
| empty history | Hali montaj yo'q. Birinchi videongizni yuklang, qolganini biz qilamiz. |

## Sweep

`python3 sweep.py . --config replica/brand.json` → **Clean** (2026-12-03): no Montiy name, domain or colour left in the code. Checked by eye: page title "Sozla: o'zbekcha video montaj", favicon, header logo, footer, landing in light and dark (`clone-screens/brand-*.png`). Still to make: OG image, 1024 app icon, Telegram bot avatar and the bot's name (@BotFather).

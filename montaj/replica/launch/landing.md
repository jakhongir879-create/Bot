# Landing page: Sozla

Built in `web/src/pages/Landing.jsx` (route `/`). Every claim on the page is something the product does today; anything not built is left off.

| # | section | content | grounded in |
| --- | --- | --- | --- |
| 1 | **Hero** | eyebrow: "O'zbek tilida gapiradigan bloger va bizneslar uchun" · H1: "Siz gapiring. Montajni biz qilamiz." · line: pauses cut, Uzbek captions, minutes; "Obunasiz, narxi oldindan ko'rinadi." · button: "Birinchi videoni 5 000 so'mga sinash" · **real product screenshot** (S06, `public/product-s06.png`) | angle A in `fixes.md` |
| 2 | **The problem** | "Obuna kartangizdan o'zi yechiladi" / "O'zbekchani tushunmaydi": paraphrased, no reviewer quotes | hate #1–2 and #4 |
| 3 | **How it works** | upload → check the text → get the video (site + Telegram) | core flow F02 |
| 4 | **Features, fixes first** | no subscription + price first · credits back on failure · Uzbek word-by-word captions · pauses/fillers cut · all inside Telegram · credits last 90 days | fixes #1, #3, #4 + parity |
| 5 | **Pricing** | trial banner (5 000 so'm) + Bloger / Biznes / Agentlik cards with "who it is for", credits, validity, ≈ per reels | `pricing.md` |
| 6 | **FAQ** | accuracy in Uzbek (honest: "often, not always; you check it first") · wait time · when money is taken · what if it fails · file limits · privacy / 7-day deletion | real objections + review themes |
| 7 | **Final CTA** | "Birinchi videongizni bugun montaj qiling" · 5 000 so'm, no subscription | — |
| — | Footer | links to `/oferta` and `/maxfiylik` (drafts: lawyer + owner details needed) | — |

Left off on purpose: testimonials, user counts, ratings, "trusted by" logos (none exist yet), any mention of another app, Latin/Cyrillic caption choice (not built yet). The free first re-edit is in the FAQ (built and tested).

Checks: axe (WCAG 2.1 A/AA) on `/`, `/oferta`, `/maxfiylik`: 0 serious/critical. Contrast: tokens 0 AA failures (light + dark); the final CTA uses `on-accent` on `accent` (6.1:1).

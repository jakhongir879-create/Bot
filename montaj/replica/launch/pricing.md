# Pricing: Sozla

## What others charge (read 2026-12-03)

| product | model | prices | source |
| --- | --- | --- | --- |
| Montiy (the original) | credit packs, no subscription, credits valid **30 days**, non-refundable | trial 6 000 so'm (≤1 min) / 10 000 (≤2 min); Start 100⚡ 145 000; Faol 300⚡ 345 000; Ommabop 600⚡ 570 000; Enterprise 3 000⚡ 2 220 000. Reels style 50⚡. Their own "per reels": 48 000 → 37 000 so'm | montiy.app (landing) and montiy.app/terms-2 |
| Captions | subscription | Basic $6.99/week, $9.99–11.49/month, $69.99/year; Max $29.99 | App Store UZ, In-App Purchases |
| CapCut | subscription | Standard $4.99/month, $29.99/year; Pro $9.99/month | App Store UZ, In-App Purchases |
| OpusClip | subscription | Starter $14; Pro $25/month, $149.99/year | App Store UZ, In-App Purchases |

USD → so'm at ~11 900 (the rate implied by Montiy's own "345 000 so'm ($29)"). Captions Basic monthly ≈ 119 000–137 000 so'm, with no Uzbek guarantee.

## What reviewers said about price and billing (`feedback.md`, 265 category reviews)

- Price / subscription / paywall: **72 reviews** (27%), 6 sources, avg 1.8★
- Charged unexpectedly / refunds / cancelling: **25**, 5 sources, avg 1.6★
- Limits or credits ran out by surprise: **19**, 5 sources

So: no subscription, no automatic charges, the price on screen before every charge, and no surprise expiry.

## The model

- **No subscription. No auto-renew.** One-time credit packs paid with Payme or Click. Nothing is ever charged without a tap.
- **Trial:** 1 video for **5 000 so'm** (45⚡: one reels of any style, up to 3 minutes), once per account. Cheaper and less restricted than Montiy's (6 000 for ≤1 min). Built and tested.
- **Credits last 90 days** (Montiy: 30). Built (`migrations/0004`).
- **Reels = 35⚡ (Sof) / 45⚡ (Sarlavha); YouTube lesson = 15⚡.**
- Three packs, named by who they are for:

| pack | for | credits | price | ≈ per Sof reels | vs Montiy per reels |
| --- | --- | --- | --- | --- | --- |
| **Bloger** | 1–2 videos a week | 150 | 149 000 so'm | ≈ 34 800 | 48 000 (Start) |
| **Biznes** ★ | shops, clinics, courses posting daily | 450 | 399 000 so'm | ≈ 31 000 | 43 000 (Faol) |
| **Agentlik** | several clients | 2 000 | 1 590 000 so'm | ≈ 27 800 | 37 000 (Enterprise) |

No annual plan: there is no subscription to discount. Biznes and Agentlik get a faster queue.

## Decisions only the owner can make (not on the site yet)

1. **Refund of unused credits.** Proposal from `fixes.md`: unused credits of a pack refundable within 14 days of purchase, through support. It answers the #2 complaint, but it is a money commitment and must fit Uzbek consumer law and your accounting. The offer has a `[..]` placeholder for it.
2. **Unit cost check before launch.** Not measured yet: speech-to-text cost per minute (ElevenLabs or the chosen provider), render time per minute on the chosen VPS, storage and traffic. Measure on 20 real videos; then check that 35⚡ ≈ 27 800–34 800 so'm covers the cost of a 1–3 minute reels with margin.
3. Whether the trial should also be limited per card (Montiy does this via Multicard card tokens; Payme/Click direct merchant APIs may not return a card token: check with them).

## Billing in the product (fixes)

- [x] price and balance shown before every charge (S06); credits are taken only on "Tasdiqlash"
- [x] no subscriptions, no stored cards, nothing to cancel
- [x] failed montage → credits back automatically, once (tested)
- [x] one trial per account (tested)
- [x] payment history on S15
- [x] receipt message in Telegram after each payment: package, amount, credits added, expiry date, new balance (tested)
- [ ] fiscal receipt (OFD / soliq.uz requirement for payments in Uzbekistan): ask Payme/Click which fiscalization they provide

## What to create in the payment cabinets (the owner does this)

- **Payme** (business.paycom.uz): a merchant "cashbox"; endpoint `{API_PUBLIC_URL}/webhooks/payme`; account field `payment_id`; amounts in tiyin. Packages live in our DB (`packages` table), not in Payme.
- **Click** (merchant.click.uz): a service; Prepare URL `{API_PUBLIC_URL}/webhooks/click/prepare`, Complete URL `{API_PUBLIC_URL}/webhooks/click/complete`.
- Run both providers' sandbox tests before switching `PAYMENT_TEST_MODE=false`.

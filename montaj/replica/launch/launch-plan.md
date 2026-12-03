# Launch plan: Sozla

## Gate: do not open sales until

1. **Real Uzbek STT measured** on 20 real clips (dialects, Russian words, street noise): word error rate written down, provider chosen. If captions are bad, nothing else saves the launch.
2. **Payme and Click sandbox** suites pass; `PAYMENT_TEST_MODE=false` only after.
3. Owner details in `/oferta` and `/maxfiylik` filled, lawyer read them; refund decision made (`pricing.md`).
4. Unit cost per reels measured and below the price with margin.
5. The bot tested in a real chat end to end (manual checklist in `test-plan.md`).
6. ~~The "fix" button~~: done: it is now a text re-edit that really changes the video (tested).

## Before launch: a beta list

- A Telegram channel for Sozla (the owner creates it) with a pinned "Beta: first video free for the first 50 people who reply", answered by hand.
- Invite **10–20 real creators and small businesses** you can talk to (see "first 10"). Give them credits by hand in the bot: `/kredit <telegram_id> <miqdor> [kun]` (admins only; they get a message), watch them use it, write down every place they hesitate. `/stat` shows the 24 h / 7 day funnel.
- Ask each one, after their first video: would you pay 149 000 so'm for 4 more? What would stop you?

## Analytics and errors (live before the first outside user)

- Errors: Sentry (free tier) on the API, worker and web.
- Product analytics without third-party cookies: Plausible or self-hosted Umami for the site; for the funnel, our own DB already has it: sign-ins → uploads → approved → done → paid. Write one SQL view for the daily funnel.
- Admin alert in Telegram for: failed renders, payment webhook errors, STT errors: **built** (set `ADMIN_TELEGRAM_IDS`).

## Where the target users are

- **Uzbek Telegram**: SMM and blogger chats, business owner communities, regional "biznes" groups. Post a real before/after made with Sozla, not an ad.
- **Instagram / TikTok**: short reels showing a raw clip becoming a finished reels in Sozla, edited *with Sozla*.
- **The pain in the research**: people angry about surprise subscription charges and missing Uzbek (UZ, KZ, RU App Store reviews of the global apps). Speak to that pain in posts: "obunasiz, narx oldindan ko'rinadi", never by naming another app.
- Product Hunt / Hacker News: not the audience for an Uzbek-language tool; skip for now.

## Launch post (lead with the fix)

> Sozla: o'zbekcha video montaj, obunasiz. Xom videoni botga yuboring, matnni tekshiring, subtitrli reels o'sha chatga qaytadi. Narx har montajdan oldin ko'rinadi, chiqmasa kredit qaytadi. Birinchi video 5 000 so'm.

## First 10 users to talk to by hand

No names here: the owner fills this from their own network. Aim for a mix:
- 3 solo Uzbek-speaking bloggers (talking-head reels)
- 3 local businesses that post daily: a clinic, a café/restaurant, an education centre
- 2 SMM freelancers / small agencies (Agentlik pack)
- 2 people who teach on YouTube (Dars style)

For each: date of the call, what they make, first video result, would they pay, the one thing to fix.

## Store listing (later)

`listing.json` passes `listing.py` (0 errors, 0 warnings). There is no native app yet: the web app and Telegram Mini App cover phones. Before any store submission: screenshots at the sizes App Store Connect / Play Console ask for at upload time, privacy labels and the data-safety form (matching `/maxfiylik`), age rating, and a demo account for the reviewer.

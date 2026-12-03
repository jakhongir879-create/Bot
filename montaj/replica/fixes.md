# What to do better: evidence and plan

## Read this first: what the evidence is

- **Montiy itself has no written reviews yet.** App Store: 2 ratings (5.0), 0 written reviews in Apple's official review feed for the UZ, RU, US and KZ stores (checked 2026-12-03). Google Play: 500+ installs, no ratings shown. So nothing below is "what Montiy's users hate".
- Instead: **265 real reviews of the same job** (AI auto-captions / auto-edit for talking videos) from Apple's official customer-review feeds: Captions (UZ 29, KZ 43, RU 50), Edits (KZ 50), CapCut (RU 50), OpusClip (GB 44). 2023-03 → 2026-12. 106 are 1★.
- Reading: the same people Montaj wants (CIS creators, Uzbek creators in the UZ store) describe what goes wrong with this kind of app. Treat it as **category evidence**. Montiy may already avoid some of these.
- Raw data: `reviews.csv` (verbatim: review title — body), report: `feedback.md`. Links point to Apple's official feed page that contains the review; `#review-<id>` is the review's id. Apple's feed was flaky (the same request returned 0 or 50), so some stores are missing. Not scraped: one feed request per page, as Apple publishes it.
- Reviewers' words are research, **not testimonials**: never on our site or ads.

## 1. What they hate (ranked)

| # | problem | reviews | sources | quotes |
| --- | --- | --- | --- | --- |
| 1 | **Everything is behind a subscription / paywall** | 72 (27%), avg 1.8★ | 6 | "Все платное!" ([CapCut RU](https://itunes.apple.com/ru/rss/customerreviews/page=1/id=1500855883/sortby=mostrecent/json#review-14851020931)) · "musir pragrama faqat pulga ishlid" ([Captions UZ](https://itunes.apple.com/uz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-12699893086)) |
| 2 | **Charged unexpectedly, can't get money back** | 25, avg 1.6★ | 5 | "у меня была подписка на год и должны были списывать по 2500 ежемесячно, прошел месяц а у меня списали все деньги!!!" ([Captions KZ](https://itunes.apple.com/kz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-10659409037)) · "I asked for a refund, but they didn't." ([Captions KZ](https://itunes.apple.com/kz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-14322807707)) |
| 3 | **Crashes and lost work**: project not saved, export stuck, black screen | bugs 31 + export 27, avg ~2★ | 6 | "Проект не сохранился!!" ([Captions RU](https://itunes.apple.com/ru/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-13632393475)) · "Не сохраняется, доходит до 10.8% и все" ([Edits KZ](https://itunes.apple.com/kz/rss/customerreviews/page=1/id=6738967378/sortby=mostrecent/json#review-14666052095)) · "when “ready” there’s no video , just a black screen." ([OpusClip GB](https://itunes.apple.com/gb/rss/customerreviews/page=1/id=6743615403/sortby=mostrecent/json#review-13826555435)) |
| 4 | **Captions wrong, or the language isn't supported** | 44, avg 2.5★ | 6 | "No Uzbek language is working in MAX subscription! … my content is usually in Uzbek language" ([Captions UZ](https://itunes.apple.com/uz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-13248954555)) · "Субтитры накладываются друг на друга." ([Edits KZ](https://itunes.apple.com/kz/rss/customerreviews/page=1/id=6738967378/sortby=mostrecent/json#review-13681894578)) |
| 5 | **Limits / credits run out by surprise** | 19, avg 2.0★ | 5 | "Оказывается лимит исчерпан!!!!" ([Captions RU](https://itunes.apple.com/ru/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-13374231300)) |
| 6 | Slow processing | 18 | 5 | in `feedback.md` |
| 7 | Support doesn't answer | 9 | 4 | in `feedback.md` |
| 8 | AI result is wrong / ads promise more than it does | 11 | 3 | "Жарнамасында автомонтаж бар деген еді, өтірік" (Kazakh: "the ad said auto-montage, it's a lie") ([Edits KZ](https://itunes.apple.com/kz/rss/customerreviews/page=1/id=6738967378/sortby=mostrecent/json#review-14024592320)) |
| – | Watermark; sign-in | 1; 2 | **thin** | not a trend |

## 2. What is missing (asked for by name)

All **thin** (1–5 reviews each), listed so they are not lost:
- **Russian** speech/captions: "Please add Russian language." ([Captions KZ](https://itunes.apple.com/kz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-10252851162)), "Добавьте русский." ([Captions RU](https://itunes.apple.com/ru/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-12488678795)), "Почему в ai shorts нет русского языка?" ([Captions UZ](https://itunes.apple.com/uz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-10572916374)): 3 reviews, 3 stores.
- **Uzbek**: "we do content to Uzbek auditory it will be great if you add uzbek language because even Vn and CapCut does not supporting the Uzbek language" ([Captions UZ, 3★, 2023](https://itunes.apple.com/uz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-9731461689)). 2 reviews, 1 store.
- Fixing a caption without breaking it: "if you fix something in the subtitles, double subtitles will immediately appear. and there is no button anywhere to fix it" ([Captions UZ, 1★](https://itunes.apple.com/uz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-12252679700)). 1 review + 1 similar in KZ.
- Per-word caption styling inside a sentence (Edits KZ, 5★): 1 review.
- Aspect-ratio change, teleprompter, background fill (Edits KZ): 1 each.

## 3. What is unsolved (whole jobs these apps ignore)

- **Uzbek-speaking creators.** The global apps either don't do Uzbek or break it (quotes above). Montiy exists because of this. Montaj competes with Montiy here, so this is the market, not the angle.
- **Bilingual Uzbek + Russian creators** (Russian words inside Uzbek speech; Russian-language audiences in UZ/KZ). Evidence: the Russian requests above + Montiy offers only Uzbek speech. **Hypothesis, thin**: check with 10 real creators before building.
- **People who don't want another app.** "It just asks for update but I cannot update it", "after opening it says download the last version from the website, on the website it says download it from the appstore" ([Captions UZ](https://itunes.apple.com/uz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-12020415283), [and](https://itunes.apple.com/uz/rss/customerreviews/page=1/id=1541407007/sortby=mostrecent/json#review-14202161145)). 3 reviews, 1 store: **thin**, but it matches the Telegram-first idea (Montiy is moving features *out* of its bot).

## Fix plan (evidence × cost)

| # | build | why (evidence) | size | skill |
| --- | --- | --- | --- | --- |
| 1 | **Never surprise-charge**: no subscription, no auto-renew (have), price shown before every charge (have), **unused credits refundable for 14 days** and validity **90 days** instead of Montiy's 30 | hate #1 + #2 + #5: 116 reviews, 6 sources | S (rules) | `/replica-launch` decides the numbers |
| 2 | **Cheap first video** (trial) so nobody pays for a package blind | hate #1, parity gap | S–M | `/replica-build` + `/replica-backend` |
| 3 | **Never lose work, never ship a black screen**: render on the server (have), text autosaves (have), the finished file is checked (has video + audio, right length) before "done", else auto-retry/refund; video also delivered to Telegram (have) | hate #3: 58 reviews, 6 sources | S | `/replica-backend` |
| 4 | **Captions in Latin or Cyrillic Uzbek, user's choice**; keep Russian words as spoken | hate #4 (44), missing: Russian (3), Uzbek (2) | M | `/replica-backend` (transliteration + STT check) |
| 5 | **Edit a caption = one caption** (we replace the segment, tested); later per-word style in Studio | missing (thin, 2) | S now / M later | `/replica-build` |
| 6 | **ETA on the progress screen** and Telegram ping when done (ping: have) | hate #6: 18 | S | `/replica-build` |
| 7 | **Honest marketing**: show real before/after made by our own pipeline; no promise the product doesn't keep | hate #8: 11 | S | `/replica-launch` |

Rows 1, 3, 4, 6 were added to `features.csv` with `original = no`.

## The angle

**A (recommended): honest and Uzbek-first**
```
For Uzbek creators who are tired of subscriptions that charge by surprise and apps that don't understand Uzbek,
Montaj edits your video in Uzbek (Latin or Cyrillic captions), shows the price before it charges, and gives credits back if a video fails.
Evidence: price/billing/limits 116 reviews across 6 store feeds; language 44 across 6; Uzbek asked for in the UZ store.
```

**B: Telegram-first, no app to install**
```
For busy business owners who don't want another app,
Montaj does the whole edit inside Telegram: send the video, check the text, get the reel back in the chat.
Evidence: thin (3 reviews about installs/updates, 1 store) + Montiy is moving its bot's features into its app.
```

**C: bilingual creators**
```
For creators who speak Uzbek and Russian in the same video,
Montaj keeps both languages right in the captions.
Evidence: thin (Russian asked for in 3 reviews, 3 stores). Validate first.
```

Recommendation: **A as the promise, B as the channel** (the bot is already built and tested). C only after talking to real creators. Never use Montiy's (or any other app's) name in our name, ads or store listing.

Next: `/replica-brand`.

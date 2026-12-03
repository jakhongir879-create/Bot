# Test plan: Montaj

Flows come from `recon.md`. **auto** = Playwright in `montaj/e2e/` (full stack: real API + worker with FFmpeg + web build, fake STT, test payments) · **server** = `montaj/server/test/` (node:test) · **manual** = needs real outside services · **n/a** = feature not built yet (see features.csv).

Every e2e spec fails on: a console error, any 5xx response, and serious/critical axe violations on each screen it visits.

## F01 First reels (trial)
| ID | case | expect | how |
| --- | --- | --- | --- |
| F01-H1 | trial payment 6 000 so'm, then montage | n/a: no trial package yet | n/a |

## F02 Reels with a package (core loop)
| ID | case | expect | how |
| --- | --- | --- | --- |
| F02-H1 | sign in → buy → type → style → upload → approve text → wait → video plays → .srt | video plays in the page, balance 100 → 60 | auto |
| F02-E1 | double click "Approve" | charged once | auto + server |
| F02-E2 | refresh on S06 after editing a word | the edit is still there | auto |
| F02-E3 | back button on S05 → S04 | style still selectable, no montage created | auto |
| F02-E4 | emoji and accents in the edited text (o'g'il, ʻ, «», 🔥) | saved and in the .srt | auto |
| F02-E5 | very long text in a segment (2 000 chars) | saved; 2 001 refused by the server | **not automated yet** (server has the limit) |
| F02-E6 | file name 120 characters | title shortened, layout does not break at 390 px | auto |
| F02-E7 | video longer than 3 min | error before upload | auto |
| F02-E8 | wrong file type (.png renamed?) | error, nothing uploaded | auto |
| F02-E9 | network drops during upload | clear error, can retry | auto |
| F02-E10 | session expired / signed out mid-flow | sent to sign-in, then back to the page | auto |
| F02-E11 | second user opens the first user's montage URL | "not found", no data | auto + server |
| F02-E12 | 4th montage while 3 are active | clear limit message | auto + server |
| F02-E13 | keyboard only, whole flow | every step reachable, focus visible, focus moves to the new page | auto (desktop) |
| F02-E14 | mobile 390 px and desktop 1440 px | no horizontal scroll | auto |
| F02-E15 | two tabs approve the same montage | charged once | server |
| F02-N1 | not enough credits at approval | message + link to top up; text kept | auto |
| F02-N2 | render fails twice | "failed", credits refunded once | server |
| F02-N3 | montage deleted by expiry (7 days) | "expired" screen | **not automated yet** (cleanup job untested) |

## F03 Fix the finished video
| F03-H1 | first fix free → new montage renders | balance unchanged | auto + server |
| F03-N1 | second fix with 0 credits | "not enough credits" | server |

## F04 Podcast → clips · F05 Subtitles only · F06 AI B-roll
n/a: not built yet.

## F07 Invite a friend
| F07-H1 | `/start ref_CODE` links the referrer | referred_by set | server |
| F07-E1 | earnings 5/10/15% | n/a | n/a |

## F08 Montage inside Telegram
| F08-H1 | /start → video → style → approve | messages and buttons | server (intercepted API) |
| F08-E1 | video > 20 MB | sent to the Mini App | server |
| F08-E2 | voice message | only voice styles offered | server |
| F08-M1 | real bot in a real chat | **manual**: needs a bot token |

## Billing
| B-H1 | buy package (test mode) | credits appear, payment listed | auto |
| B-M1 | Payme sandbox suite | **manual**: needs a merchant account |
| B-M2 | Click test environment | **manual** |
| B-E1 | duplicate Payme perform / Click complete | credits granted once | server |

## Account
| A-H1 | change language | saved | auto |
| A-H2 | delete account | signed out, data gone, payments anonymised | auto + server |
| A-M1 | Telegram Login Widget on the real domain | **manual** |

## Manual checklist (for the owner)
1. Real bot: send a 15 s Uzbek video, check the text, approve, receive the video in chat.
2. Mini App from the bot's menu button opens signed in.
3. Payme sandbox: run all their checks. Click: test payment.
4. Real STT: 20 Uzbek clips (dialects, Russian words, noise) and write down how many words were wrong.

## Last run (2026-12-03)

- e2e: **38 cases, 37 passed, 1 skipped** (19 tests × mobile Pixel 7 + desktop 1440; the keyboard test is desktop-only): `cd montaj/e2e && npm test` (needs local Postgres on :54329)
- server: **22 passed** (`cd montaj/server && npm test`)
- axe (WCAG 2.1 A/AA, serious + critical): 0 on S01–S06, S08, S15, S16, S18
- manual cases (bot in a real chat, Payme/Click sandboxes, Login Widget, real STT): **not run**: need the owner's keys

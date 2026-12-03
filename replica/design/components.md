# Components: Montaj clone

Tokens: `tokens.json` (light), `tokens.dark.json` (dark). Icons: **Lucide** (ISC). Fonts: **Inter** (UI) and **Manrope** (headings), both OFL with Latin + Cyrillic, served from Google Fonts / Fontsource. Not taken from Montiy: logo, Figtree font, colours, style names, texts. Every label is written fresh.

Theme: inside the Telegram Mini App, `Telegram.WebApp.colorScheme` → `data-theme="light|dark"`; on the web, `prefers-color-scheme`. The Telegram MainButton/BackButton are used on the main CTA screens (S04–S06).

Base: React 19 + Tailwind v4 + Radix UI primitives (Dialog, Accordion, RadioGroup, Toast) for accessibility.

---

```
Button
  variants  primary, secondary, ghost, danger
  sizes     sm 32px, md 40px, lg 48px (lg = mobile CTA, full width)
  states    default, hover (accent-hover), active (scale .98), focus-visible (2px ring accent, 2px offset),
            disabled (opacity .5, cursor not-allowed), loading (spinner on the left, label stays, aria-busy)
  tokens    primary: bg accent / text on-accent; secondary: bg surface-2 / text text; ghost: transparent / text accent;
            danger: bg danger / text on-accent; radius md; font sm/600 (lg: base/600)
  a11y      a real <button>; icon-only → aria-label; loading → aria-busy="true", the label is not hidden
  used on   all
```

```
TypeCard  (montage type: Reels, YouTube, Blog, Podcast, Subtitles)
  layout    icon (Lucide: Smartphone, MonitorPlay, Clapperboard, Mic, Captions) + title + one line + "from N ⚡"
  states    default, hover (border accent), selected (border 2px accent + bg accent-soft), disabled ("coming soon")
  tokens    bg surface, border border, radius lg, padding 16
  a11y      RadioGroup (role=radio, arrow keys move between cards), aria-checked
  used on   S03
```

```
StyleCard
  layout    9:16 (or 16:9) sample video (muted, loop, plays on hover/focus; poster frame shown) + name + CreditBadge
            + "from a voice message too" tag (supports_voice)
  states    default, selected, playing, loading (skeleton), sample error (poster only)
  tokens    radius lg, shadow card; selected → ring 2px accent
  a11y      RadioGroup; the video has aria-hidden, the description is text; prefers-reduced-motion → no autoplay
  used on   S04, the /styles page
```

```
CreditBadge
  variants  price ("50 ⚡"), balance ("320 ⚡" in the header), low (balance < cheapest style)
  tokens    bg credit-soft, text credit, radius pill, font xs/600; low → danger-soft / danger
  a11y      aria-label="50 credits" (the ⚡ symbol is not read out)
  used on   header, S03, S04, S06, S15
```

```
Dropzone / FilePicker
  variants  video, voice, multi (hook / main / CTA slots)
  states    empty (dashed border-input, icon Upload), drag-over (border accent, bg accent-soft),
            uploading (progress %, cancel), done (thumbnail + duration + "replace"),
            error (danger text: "File is larger than 3 minutes" / "Only MP4 or MOV")
  limits    MP4/MOV, vertical (reels), 3 min; podcast up to 60 min
  a11y      inside a <label> + <input type=file>, keyboard Enter/Space; progress role=progressbar aria-valuenow
  used on   S05
```

```
TranscriptEditor
  layout    paragraphs; each word is a span (start/end); low-confidence words underlined (dotted warning);
            cut pieces (pauses/repeats) crossed out in text-muted; B-roll suggestions as chips in the margin
  states    loading (skeleton + "Converting the text..."), editable, saving (autosave 1 s debounce), saved, error
  actions   click a word → edit; "Restore" on a cut piece; approve B-roll chip / reject
  footer    price "This montage: 50 ⚡ · Balance: 320 ⚡" + Button primary "Approve and edit";
            `stickyFooter` only on the full S06 screen (in the Mini App the Telegram MainButton is used instead)
  a11y      contenteditable is not used: one <textarea> per segment (simple and accessible)
  used on   S06
```

```
ProgressCard  (montage status)
  states    queued (queue position), transcribing, rendering (% + stage: "Cutting", "Captions", "Music"),
            done (green check), failed (danger + "Credits refunded"), expired
  tokens    bg surface, radius lg; bar track surface-2, fill accent
  a11y      role=status aria-live=polite; the % in text as well
  used on   S07, S16
```

```
VideoPlayer
  variants  9:16, 16:9
  states    loading, playing, paused, error, expired ("The video was kept for 7 days and has been deleted")
  actions   Download, .srt, Fix (with the "1 free" badge), Open in Studio
  a11y      native <video controls>, captions track (.vtt) if available
  used on   S04, S08
```

```
PricingCard
  variants  default, highlighted (badge: "Popular" / "Best value": our own words)
  layout    name, credits, price in so'm, price per reels, validity 30 days, queue priority, perks list
  states    default, hover, selected, buying (loading)
  tokens    highlighted → border 2px accent
  used on   S01, S15
```

```
ProviderPicker  (Click / Payme / Uzum)
  RadioGroup, provider logo (official merchant materials, under their rules) + name
  used on   S15
```

```
Accordion (FAQ)
  Radix Accordion; chevron rotates; one open at a time
  used on   S01, /styles
```

```
LanguageSwitcher
  UZ · ЎЗ · RU · EN; segmented control (header) or a list (S18)
  a11y      lang attribute changes, each item has its own lang="..."
```

```
Toast
  variants  success, error, info
  position  bottom-centre on mobile (above the tabbar), top-right on desktop; 4 s; swipe to close
  a11y      Radix Toast, role=status
```

```
Header / TabBar
  header    56px: logo (temporary text logo), CreditBadge balance, profile
  tabbar    64px (mobile app): New, History, Balance, Profile; Lucide: Plus, History, Zap, User
  a11y      nav landmark, aria-current="page"
```

```
EmptyState
  icon + heading + one line + CTA. E.g. History is empty → "No montages yet" + "New montage"
```

```
Skeleton, Spinner, Modal (Radix Dialog: confirm deleting the account), Input/OTP (6 boxes, paste support)
```

---

# Video styles (our own, MVP)

These are **ours**, made from scratch: not Montiy's styles or their names. Each one is a Remotion composition, and its config lives in `styles.config`. Safe zone: keep text out of the top 220px and bottom 380px of a 1080×1920 frame (Instagram/TikTok UI).

| slug | name (working) | type | ⚡ | idea |
| --- | --- | --- | --- | --- |
| `sof` | Sof | reels | 40 | pause cuts, speech level −14 LUFS, word-by-word captions: Manrope ExtraBold 64px, white + 6px black stroke, the active word in accent colour; quiet music −24 dB |
| `sarlavha` | Sarlavha | reels | 50 | `sof` + first 3 s: the hook as a big headline (Unbounded 88px, 2 lines) on a dark plate; 1.08× zoom-in on emphasis words; stock B-roll 2–3 times |
| `dars` | Dars | youtube 16:9 | 15 | pause cuts, no captions; between sections a "Part 1 · Topic" card (bg surface, Manrope 72px); clean sound |

Later: `podkast-tez` (podcast clip, 9:16 face crop, captions), `subtitr` (captions only, 10+ presets), voice-message → kinetic text (no face).

Video fonts: Manrope, Unbounded, Inter (OFL, with Cyrillic). Music: our own licensed library.

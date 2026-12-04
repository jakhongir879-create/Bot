// Carousel slides (1080x1350, Instagram portrait) drawn with FFmpeg + libass: a cover, numbered point
// slides and a closing call to action. Same fonts as the captions (Inter), three colour themes.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { run } from './ffmpeg.js'

export const THEMES = {
  oq: { bg: '0xF6F4EF', ink: '&H00141414', muted: '&H00707070', accent: '&H00666E0B' },       // light, brand teal accent
  qora: { bg: '0x111315', ink: '&H00FFFFFF', muted: '&H00A0A0A0', accent: '&H003BD4FF' },     // dark, yellow accent
  yashil: { bg: '0x0B6E66', ink: '&H00FFFFFF', muted: '&H00D8E8E6', accent: '&H003BD4FF' },   // brand teal
}
const W = 1080, H = 1350
// the slide font has no emoji: drop them (and libass override characters) rather than draw empty boxes
const esc = (s) => String(s ?? '').replace(/[{}\\]/g, '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '')
  .replace(/[ \t]+/g, ' ').replace(/\r?\n/g, '\\N').trim()

function ass(theme, events) {
  const t = THEMES[theme] ?? THEMES.oq
  const style = (name, size, colour, bold, align, mv = 0) => `Style: ${name},Inter,${size},${colour},${colour},&H00000000,&H00000000,${bold ? -1 : 0},0,0,0,100,100,0,0,1,0,0,${align},110,110,${mv},1`
  return ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', '',
    '[V4+ Styles]', 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    style('Cover', 112, t.ink, true, 4), style('Kicker', 46, t.accent, true, 7, 130), style('Num', 190, t.accent, true, 7, 170),
    style('Head', 86, t.ink, true, 7), style('Body', 46, t.ink, false, 7), style('Foot', 34, t.muted, false, 1, 70), style('Page', 34, t.muted, false, 3, 70),
    style('Cta', 96, t.ink, true, 5), style('CtaSub', 52, t.accent, true, 5), '',
    '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events.map(([st, text, pos]) => `Dialogue: 0,0:00:00.00,0:00:01.00,${st},,0,0,0,,${pos ? `{\\pos(${pos})}` : ''}${text}`), ''].join('\n')
}

/**
 * slides: [{ title, text }] in order (2–8 points); returns JPEG paths: cover, one per point, CTA.
 * handle: "@sahifa" shown at the bottom; cta: closing line ("Saqlab qo'ying", "Direktga yozing"...).
 */
// fixed words on the slides, in the carousel's language
const WORDS = {
  uz: { kicker: (n) => `${n} ta muhim narsa`, cta: "Foydali bo'lsa, saqlab qo'ying", follow: "Obuna bo'ling" },
  ru: { kicker: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'главный пункт' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'главных пункта' : 'главных пунктов'}`, cta: 'Сохраните, пригодится', follow: 'Подписывайтесь' },
  en: { kicker: (n) => `${n} key points`, cta: 'Save this for later', follow: 'Follow for more' },
}

export async function renderCarousel({ title, slides, theme = 'oq', handle = '', cta, lang = 'uz', workdir }) {
  const w = WORDS[lang] ?? WORDS.uz
  cta ??= w.cta
  const t = THEMES[theme] ?? THEMES.oq
  const total = slides.length + 2
  const foot = handle ? [['Foot', esc(handle)]] : []
  const pages = [
    [['Kicker', esc(w.kicker(slides.length))], ['Cover', esc(title), `110,${H / 2 - 40}`], ...foot, ['Page', `1/${total} →`]],
    ...slides.map((s, i) => [
      ['Num', String(i + 1).padStart(2, '0')],
      // heading and body in one event so libass wraps and stacks them (no guessed line heights)
      ['Head', esc(s.title || s.text) + (s.title && s.text ? `\\N{\\fs22} \\N{\\fs56\\b0}${esc(s.text)}` : ''), `110,420`],
      ...foot, ['Page', `${i + 2}/${total}${i + 2 < total ? ' →' : ''}`],
    ]),
    [['Cta', esc(cta), `${W / 2},${H / 2 - 50}`], ['CtaSub', esc(handle || w.follow), `${W / 2},${H / 2 + 90}`], ['Page', `${total}/${total}`]],
  ]
  const out = []
  for (const [i, events] of pages.entries()) {
    const a = path.join(workdir, `slide-${i}.ass`), png = path.join(workdir, `slide-${String(i + 1).padStart(2, '0')}.jpg`) // Instagram takes JPEG only
    await writeFile(a, ass(theme, events))
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${t.bg}:s=${W}x${H}:d=1`, '-vf', `ass=${a.replace(/:/g, '\\:')}`, '-frames:v', '1', '-q:v', '2', png])
    out.push(png)
  }
  return out
}

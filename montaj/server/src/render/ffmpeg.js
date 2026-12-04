// FFmpeg render pipeline (MVP for the styles sof, sarlavha, dars).
import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { forScript } from '../services/translit.js'
import { ICON_DIR, ICONS } from './icons.js'

export function run(bin, args, { onLine } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    p.stdout.on('data', (d) => { out += d; if (onLine) for (const l of String(d).split('\n')) onLine(l) })
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000) })
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`${bin} exited ${code}: ${err.slice(-600)}`))))
  })
}

export async function probe(file) {
  const j = JSON.parse(await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]))
  const v = j.streams.find((s) => s.codec_type === 'video')
  return {
    durationMs: Math.round(Number(j.format.duration) * 1000),
    width: v?.width ?? 0, height: v?.height ?? 0, rotation: Number(v?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0),
    hasVideo: !!v, hasAudio: j.streams.some((s) => s.codec_type === 'audio'),
  }
}

export const SIZE = { '9:16': [1080, 1920], '16:9': [1920, 1080] }

// Voice clean-up before loudness:
//  1. highpass 80 Hz: rumble (wind, AC, handling noise)
//  2. arnndn (RNNoise, a small speech-trained neural net): babble, cafe noise, street, fans
//  3. afftdn: a light pass on the remaining steady hiss
// Without the RNNoise model file only 1 and 3 run (much weaker on cafe/street noise).
const RNN_MODEL = process.env.RNNOISE_MODEL || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/rnnoise/sh.rnnn')
const MUSIC_DIR = process.env.MUSIC_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/music')
/** Built-in tracks (made by scripts/make-music.mjs); 'yoq' = no music. */
export const MUSIC = ['yoq', 'sokin', 'quvnoq', 'ilhom']
export function musicPathFor(choice) {
  if (!choice || choice === 'yoq' || !MUSIC.includes(choice)) return null
  const p = path.join(MUSIC_DIR, `${choice}.m4a`)
  return existsSync(p) ? p : null
}
export const HAS_RNNOISE = existsSync(RNN_MODEL)
export const VOICE_CLEAN = HAS_RNNOISE
  ? `highpass=f=80,arnndn=m='${RNN_MODEL.replace(/'/g, '')}',afftdn=nr=10:nf=-40:tn=1`
  : 'highpass=f=80,afftdn=nr=12:nf=-35:tn=1'

/** Parts (video or voice) -> one normalised source: target size, 30 fps, 48 kHz stereo. */
/** Output size: a fixed aspect, or 'original' = the first video's display size (even, long side ≤ 1920). */
export function sizeFor(aspect, info) {
  if (SIZE[aspect]) return SIZE[aspect]
  let w = info?.width || 1080, h = info?.height || 1920
  if (Math.abs(info?.rotation ?? 0) % 180 === 90) [w, h] = [h, w]
  const k = Math.min(1, 1920 / Math.max(w, h))
  const even = (x) => Math.max(2, Math.round((x * k) / 2) * 2)
  return [even(w), even(h)]
}

export async function normalize(parts, out, aspect) {
  const args = ['-y', '-v', 'error']
  const infos = []
  for (const p of parts) { infos.push(await probe(p)); args.push('-i', p) }
  const [W, H] = sizeFor(aspect, infos.find((x) => x.hasVideo))
  const f = []
  let idx = parts.length
  infos.forEach((info, i) => {
    if (info.hasVideo) f.push(`[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30,format=yuv420p[v${i}]`)
    else { args.push('-f', 'lavfi', '-t', String(info.durationMs / 1000), '-i', `color=c=0x0f1114:s=${W}x${H}:r=30`); f.push(`[${idx}:v]format=yuv420p,setsar=1[v${i}]`); idx++ }
    if (info.hasAudio) f.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`)
    else { args.push('-f', 'lavfi', '-t', String(info.durationMs / 1000), '-i', 'anullsrc=r=48000:cl=stereo'); f.push(`[${idx}:a]anull[a${i}]`); idx++ }
  })
  f.push(`${parts.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${parts.length}:v=1:a=1[v][a]`)
  args.push('-filter_complex', f.join(';'), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out)
  await run('ffmpeg', args)
  return probe(out)
}

export const extractAudio = (src, out) => run('ffmpeg', ['-y', '-v', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '64k', out])

/** Kept time ranges from segments, merged, with a little padding so words are not clipped. */
export function keepRanges(segments, durationMs, padMs = 60) {
  const r = segments.filter((s) => !s.cut && s.end_ms > s.start_ms)
    .map((s) => [Math.max(0, s.start_ms - padMs), Math.min(durationMs, s.end_ms + padMs)])
    .sort((a, b) => a[0] - b[0])
  const merged = []
  for (const x of r) {
    const last = merged.at(-1)
    if (last && x[0] <= last[1] + 120) last[1] = Math.max(last[1], x[1])
    else merged.push([...x])
  }
  return merged.length ? merged : [[0, durationMs]]
}

/** Maps a source time to the output time after the cuts (null if it falls in a cut). */
export function mapTime(ranges, t) {
  let acc = 0
  for (const [a, b] of ranges) {
    if (t < a) return null
    if (t <= b) return acc + (t - a)
    acc += b - a
  }
  return null
}

// ---- captions (ASS) --------------------------------------------------------------------
const assTime = (ms) => {
  const cs = Math.max(0, Math.round(ms / 10))
  return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`
}
const esc = (s) => s.replace(/[{}\\]/g, '').replace(/\n/g, ' ')
const HIGHLIGHT = '&H003BD4FF' // warm yellow (ASS is &HAABBGGRR)

/** Caption looks the user can pick (colours are ASS &HAABBGGRR). */
export const CAPTION_LOOKS = {
  klassik: { text: '&H00FFFFFF', hi: HIGHLIGHT, outline: '&H00000000', back: '&H64000000', border: 1, outlineK: 1 / 11 },
  sariq: { text: '&H003BD4FF', hi: '&H00FFFFFF', outline: '&H00000000', back: '&H64000000', border: 1, outlineK: 1 / 11 },
  blok: { text: '&H00FFFFFF', hi: HIGHLIGHT, outline: '&H50000000', back: '&H50000000', border: 3, outlineK: 1 / 5 },
  yashil: { text: '&H00FFFFFF', hi: '&H005EC522', outline: '&H00000000', back: '&H64000000', border: 1, outlineK: 1 / 8 },
  kuchli: { text: '&H00FFFFFF', hi: HIGHLIGHT, outline: '&H00000000', back: '&H00000000', border: 1, outlineK: 1 / 7, upper: true, scale: 1.15 },
}
export const CAPTION_POS = ['past', 'orta', 'tepa']
export const CAPTION_SIZE = { s: 0.85, m: 1, l: 1.2 }
export const DEFAULT_CAPTION = { look: 'klassik', pos: 'past', size: 'm' }

export function buildAss({ segments, ranges, aspect, size, captions = true, hook = null, script = 'latin', caption = DEFAULT_CAPTION }) {
  const look = CAPTION_LOOKS[caption?.look] ?? CAPTION_LOOKS.klassik
  const pos = CAPTION_POS.includes(caption?.pos) ? caption.pos : 'past'
  const k = (CAPTION_SIZE[caption?.size] ?? 1) * (look.scale ?? 1)
  const base = (t) => esc(forScript(t, script))
  const tx = (t) => (look.upper ? base(t).toLocaleUpperCase('uz') : base(t))
  const [W, H] = size ?? SIZE[aspect]
  const tall = H > W
  // caption size and position scale with the frame (1080×1920 → 68 px, 420 px above the bottom for the platform UI)
  const capSize = Math.round((tall ? W * 0.063 : H * 0.05) * k)
  const capMargin = pos === 'tepa' ? Math.round(H * (tall ? 0.14 : 0.08)) : pos === 'orta' ? 0 : Math.round(tall ? H * 0.22 : H * 0.083)
  const align = pos === 'tepa' ? 8 : pos === 'orta' ? 5 : 2
  const hookSize = Math.round(tall ? W * 0.085 : H * 0.067), hookMargin = Math.round(tall ? H * 0.135 : H * 0.11)
  const lines = [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // bottom captions above the platform UI safe zone (380 px)
    `Style: Cap,Inter,${capSize},${look.text},${look.text},${look.outline},${look.back},-1,0,0,0,100,100,0,0,${look.border},${Math.max(2, Math.round(capSize * look.outlineK))},0,${align},80,80,${capMargin},1`,
    `Style: Hook,Inter,${hookSize},&H00FFFFFF,&H00FFFFFF,&H00141210,&HC8141210,-1,0,0,0,100,100,0,0,3,24,0,8,90,90,${hookMargin},1`,
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ]
  if (captions) {
    for (const s of segments) {
      if (s.cut) continue
      const words = (s.words?.length ? s.words : [{ w: s.text, s: s.start_ms, e: s.end_ms }])
        .map((w) => ({ ...w, os: mapTime(ranges, w.s), oe: mapTime(ranges, w.e) })).filter((w) => w.os !== null)
      // the user may have edited the text: then show the edited text as one caption per segment
      const edited = s.words?.length && s.words.map((w) => w.w).join(' ') !== s.text
      if (edited || !words.length) {
        const a = mapTime(ranges, s.start_ms), b = mapTime(ranges, s.end_ms)
        if (a !== null) lines.push(`Dialogue: 0,${assTime(a)},${assTime(b ?? a + 2000)},Cap,,0,0,0,,${tx(s.text)}`)
        continue
      }
      for (let i = 0; i < words.length; i += 3) {
        const chunk = words.slice(i, i + 3)
        chunk.forEach((w, j) => {
          const next = j < chunk.length - 1 ? chunk[j + 1] : words[i + 3]
          // hold the caption until the next word if it follows within 400 ms: no blank flashes between chunks
          const end = next && next.os - (w.oe ?? w.os) < 400 ? next.os : (w.oe ?? w.os + 300)
          const txt = chunk.map((x, k) => (k === j ? `{\\c${look.hi}}${tx(x.w)}{\\c${look.text}}` : tx(x.w))).join(' ')
          lines.push(`Dialogue: 0,${assTime(w.os)},${assTime(Math.max(end, w.os + 80))},Cap,,0,0,0,,${txt}`)
        })
      }
    }
  }
  if (hook) lines.push(`Dialogue: 1,${assTime(0)},${assTime(3000)},Hook,,0,0,0,,{\\fad(120,200)}${tx(hook).toUpperCase()}`)
  return lines.join('\n') + '\n'
}

/** Cuts + captions + loudness. onProgress(0..100). */
export async function renderStyle({ src, segments, style, aspect, out, workdir, musicPath, onProgress, script = 'latin', caption, reframe, seekMs = 0, cards = [] }) {
  const info = await probe(src)
  // "cuts: false" (subtitles only): keep the whole video
  const ranges = style.config?.cuts === false ? [[0, info.durationMs]] : keepRanges(segments, info.durationMs, 60)
  const size = sizeFor(aspect, info)
  const seek = Math.max(0, Math.min(seekMs, ranges[0][0]))
  const total = ranges.reduce((s, [a, b]) => s + (b - a), 0)
  // the user's choice wins; otherwise the style decides (Dars is captionless by default)
  const captions = caption?.on ?? (style.config?.captions !== false && style.slug !== 'dars')
  const clean = style.config?.denoise === false ? '' : `${VOICE_CLEAN},`
  const firstSpoken = segments.find((s) => !s.cut)?.text ?? ''
  const hook = style.slug === 'sarlavha' ? firstSpoken.split(/\s+/).slice(0, 7).join(' ') : null
  const assPath = `${workdir}/captions.ass`
  await writeFile(assPath, buildAss({ segments, ranges, aspect, size, captions, hook, script, caption }))

  const f = []
  // a wide source for a vertical result (podcast clips): each range gets its own crop window
  const [W, H] = size
  const wide = reframe && info.width / info.height > W / H + 0.01
  const crops = wide ? await reframe(ranges, info, W / H) : null
  const cw = Math.round((info.height * W / H) / 2) * 2
  ranges.forEach(([a, b], i) => {
    const crop = crops ? `,crop=${cw}:${info.height}:${Math.min(info.width - cw, Math.max(0, Math.round(crops[i] * info.width)))}:0,scale=${W}:${H},setsar=1` : ''
    f.push(`[0:v]trim=start=${(a - seek) / 1000}:end=${(b - seek) / 1000},setpts=PTS-STARTPTS${crop}[v${i}]`)
    f.push(`[0:a]atrim=start=${(a - seek) / 1000}:end=${(b - seek) / 1000},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=${Math.max(0, (b - a) / 1000 - 0.02)}:d=0.02[a${i}]`)
  })
  f.push(`${ranges.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${ranges.length}:v=1:a=1[vc][ac]`)
  // input seek (fast, keyframe-accurate then decoded to exact time): trims are relative to the seek point
  const args = ['-y', '-v', 'error', ...(seek ? ['-ss', String(seek / 1000)] : []), '-i', src, ...(musicPath ? ['-stream_loop', '-1', '-i', musicPath] : [])]
  // explainer cards: at chosen moments a white card (speaker in a round window, icon, yellow label, headline)
  const shown = cards.map((c) => ({ ...c, a: mapTime(ranges, c.start_ms) })).filter((c) => c.a !== null)
    .map((c) => ({ ...c, b: mapTime(ranges, c.end_ms) ?? c.a + (c.end_ms - c.start_ms) }))
  let vin = 'vc'
  if (shown.length) {
    const sec = (ms) => (ms / 1000).toFixed(3)
    const F = Math.round(W * 0.36 / 2) * 2, fy = Math.round(H * 0.12), I = Math.round(W * 0.26 / 2) * 2, iy = fy + F + Math.round(H * 0.035)
    f.push('[vc]split=2[vmain][vface]',
      // the round window: a big square from the upper middle of the frame, where a talking head is (close-ups too)
      `[vface]crop=w='min(iw,ih)*0.8':h='min(iw,ih)*0.8':x='(iw-min(iw,ih)*0.8)/2':y='ih*0.08',scale=${F}:${F},format=yuva420p,` +
      `geq=lum='p(X,Y)':cb='p(X,Y)':cr='p(X,Y)':a='if(lt(hypot(X-${F / 2},Y-${F / 2}),${F / 2 - 2}),255,0)'[face]`,
      `color=c=0xF4F4F2:s=${W}x${H}:r=30:d=${sec(total)}[wbg]`,
      `[wbg][face]overlay=(W-w)/2:${fy}:shortest=1[card0]`)
    let idx = 1 + (musicPath ? 1 : 0)
    shown.forEach((c, k) => {
      args.push('-loop', '1', '-t', sec(total), '-i', path.join(ICON_DIR, `${ICONS.includes(c.icon) ? c.icon : 'sparkles'}.png`))
      // the icon pops in (80 -> 106 -> 100 %) and rises 36 px in its first 0.2-0.34 s, like the reference reel
      const a = sec(c.a), pop = `if(lt(t-${a},0.2),0.8+1.3*(t-${a}),if(lt(t-${a},0.34),1.06-0.43*(t-${a}-0.2),1))`
      f.push(`[${idx}:v]format=rgba,scale=w='trunc(${I}*${pop}/2)*2':h='trunc(${I}*${pop}/2)*2':eval=frame[ic${k}]`,
        `[card${k}][ic${k}]overlay=x='(W-w)/2':y='${iy}+(${I}-h)/2+36*max(0,1-(t-${a})/0.2)':enable='between(t,${a},${sec(c.b)})'[card${k + 1}]`)
      idx++
    })
    f.push(`[vmain][card${shown.length}]overlay=0:0:enable='${shown.map((c) => `between(t,${sec(c.a)},${sec(c.b)})`).join('+')}'[vcard]`)
    const cardsAss = `${workdir}/cards.ass`
    const ty = iy + I + Math.round(H * 0.03)
    // label pops like the icon, the headline rises 36 px a beat later; both fade out
    const ev = (c, st, text, y) => st === 'Label'
      ? `Dialogue: 0,${assTime(c.a + 80)},${assTime(c.b)},Label,,0,0,0,,{\\move(${W / 2},${y + 36},${W / 2},${y},0,200)\\fad(120,150)\\fscx80\\fscy80\\t(0,200,\\fscx106\\fscy106)\\t(200,340,\\fscx100\\fscy100)}${esc(forScript(text, script))}`
      : `Dialogue: 0,${assTime(c.a + 180)},${assTime(c.b)},Head,,0,0,0,,{\\move(${W / 2},${y + 36},${W / 2},${y},0,200)\\fad(200,150)}${esc(forScript(text, script))}`
    // the closing "subscribe" button of the reference, over the last 2 s
    const sub = `Dialogue: 1,${assTime(Math.max(0, total - 2000))},${assTime(total)},Sub,,0,0,0,,{\\pos(${W / 2},${Math.round(H * 0.2)})\\fad(150,0)\\fscx80\\fscy80\\t(0,200,\\fscx106\\fscy106)\\t(200,340,\\fscx100\\fscy100)}${esc(forScript("Obuna bo'ling", script))}`
    await writeFile(cardsAss, ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '', '[V4+ Styles]',
      'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
      `Style: Label,Inter,${Math.round(W * 0.046)},&H00141414,&H00141414,&H003BD4FF,&H003BD4FF,-1,0,0,0,100,100,0,0,3,${Math.round(W * 0.012)},0,8,90,90,0,1`,
      `Style: Head,Inter,${Math.round(W * 0.062)},&H00141414,&H00141414,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,8,110,110,0,1`,
      `Style: Sub,Inter,${Math.round(W * 0.042)},&H00FFFFFF,&H00FFFFFF,&H00E0892B,&H00E0892B,-1,0,0,0,100,100,0,0,3,${Math.round(W * 0.02)},0,5,90,90,0,1`,
      '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      ...shown.flatMap((c) => [ev(c, 'Label', c.label, ty), ev(c, 'Head', c.headline, ty + Math.round(W * 0.09))]), sub, ''].join('\n'))
    f.push(`[vcard]ass=${cardsAss.replace(/:/g, '\\:')}[vtext]`)
    vin = 'vtext'
  }
  f.push(`[${vin}]ass=${assPath.replace(/:/g, '\\:')}[v]`)
  const ambient = style.config?.ambient_db // vlog: the clips' own sound stays quietly under the music
  if (musicPath && ambient != null) {
    const end = total / 1000
    f.push(`[ac]volume=${ambient}dB[amb]`,
      `[1:a]aformat=sample_rates=48000:channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11,atrim=0:${end},afade=t=out:st=${Math.max(0, end - 1.5)}:d=1.5[mus]`,
      `[amb][mus]amix=inputs=2:duration=first:normalize=0[a]`)
  } else if (musicPath) {
    // the music ducks under the voice (sidechain) and fades out at the end
    const end = total / 1000
    f.push(`[ac]${clean}loudnorm=I=-14:TP=-1.5:LRA=11,asplit=2[voice][key]`,
      `[1:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${style.config?.music_db ?? -14}dB,atrim=0:${end},afade=t=out:st=${Math.max(0, end - 1.5)}:d=1.5[mus0]`,
      `[mus0][key]sidechaincompress=threshold=0.03:ratio=6:attack=30:release=500[mus]`,
      `[voice][mus]amix=inputs=2:duration=first:normalize=0[a]`)
  } else {
    f.push(`[ac]${clean}loudnorm=I=-14:TP=-1.5:LRA=11[a]`)
  }
  args.push('-filter_complex', f.join(';'), '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', out)
  let last = -1
  await run('ffmpeg', args, {
    onLine: (l) => {
      const m = /^out_time_us=(\d+)/.exec(l)
      if (!m || !onProgress) return
      const pct = Math.min(99, Math.floor((Number(m[1]) / 1000 / total) * 100))
      if (pct >= last + 5) { last = pct; onProgress(pct) }
    },
  })
  return { durationMs: total, ranges }
}

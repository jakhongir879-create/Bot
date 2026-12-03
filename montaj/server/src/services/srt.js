import { forScript } from './translit.js'

const pad = (n, w = 2) => String(n).padStart(w, '0')
export const srtTime = (ms) => `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`

/** transcript segments [{start_ms,end_ms,text,cut}] -> SRT, timed on the ORIGINAL video. */
export function toSrt(segments, script = 'latin') {
  return segments.filter((s) => !s.cut && s.text?.trim())
    .map((s, i) => `${i + 1}\n${srtTime(s.start_ms)} --> ${srtTime(s.end_ms)}\n${forScript(s.text.trim(), script)}\n`).join('\n')
}

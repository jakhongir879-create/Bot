// Words with timestamps -> editable segments. Long pauses, fillers and stutters become "cut" segments
// (the user can restore them on S06). Pure function, unit-tested.
const FILLERS = new Set(['ee', 'eee', 'eeee', 'e', 'mm', 'mmm', 'hmm', 'aa', 'aaa', 'ə', 'э', 'ээ', 'эээ', 'мм', 'ммм', 'а-а', 'xm', 'xmm'])
const norm = (w) => w.toLowerCase().replace(/[.,!?;:«»"'…()-]+/g, '')
const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

/**
 * @param words [{text, start_ms, end_ms}] in order
 * @param opts {minPauseMs, maxWords}
 * @returns segments [{time, start_ms, end_ms, text, cut?, words}]
 */
export function segment(words, { minPauseMs = 400, maxWords = 10 } = {}) {
  const out = []
  let cur = null
  const flush = () => { if (cur?.words.length) out.push(cur); cur = null }
  const push = (w) => {
    if (!cur) cur = { start_ms: w.start_ms, end_ms: w.end_ms, words: [] }
    cur.words.push(w); cur.end_ms = w.end_ms
  }
  let prev = null
  for (const w of words) {
    if (!w.text?.trim()) continue
    const gap = prev ? w.start_ms - prev.end_ms : w.start_ms
    if (gap >= Math.max(minPauseMs, 250)) { // a pause worth cutting
      flush()
      out.push({ start_ms: prev ? prev.end_ms : 0, end_ms: w.start_ms, words: [], cut: gap >= 1500 ? 'uzun pauza' : 'pauza', text: '…' })
    }
    const n = norm(w.text)
    const filler = FILLERS.has(n)
    const stutter = prev && n && n === norm(prev.text) // "xullas xullas" -> keep the second
    if (filler || stutter) {
      flush()
      const target = stutter && out.at(-1)?.cut !== 'takror' ? null : out.at(-1)
      if (target?.cut && target.cut !== 'pauza' && target.cut !== 'uzun pauza') { target.words.push(w); target.end_ms = w.end_ms; target.text += ` ${w.text}` }
      else out.push({ start_ms: w.start_ms, end_ms: w.end_ms, words: [w], cut: filler ? 'to\'ldiruvchi so\'z' : 'takror', text: w.text })
      if (stutter && !filler) { // move the stuttered word out, keep the repeat as speech
        const last = out.pop()
        const kept = last.words.pop()
        if (last.words.length) out.push(last)
        const prevSeg = [...out].reverse().find((s) => !s.cut)
        // the previous occurrence is the cut one; this one is spoken
        if (prevSeg && prevSeg.words.at(-1) === prev) {
          prevSeg.words.pop(); prevSeg.end_ms = prevSeg.words.at(-1)?.end_ms ?? prevSeg.start_ms
          if (!prevSeg.words.length) out.splice(out.indexOf(prevSeg), 1)
          out.push({ start_ms: prev.start_ms, end_ms: prev.end_ms, words: [prev], cut: 'takror', text: prev.text })
        }
        push(kept)
      }
      prev = w
      continue
    }
    push(w)
    if (cur.words.length >= maxWords || /[.!?…]$/.test(w.text)) flush()
    prev = w
  }
  flush()
  out.sort((a, b) => a.start_ms - b.start_ms)
  return out.map((s) => ({
    time: fmt(s.start_ms), start_ms: s.start_ms, end_ms: s.end_ms,
    text: s.cut ? s.text : s.words.map((w) => w.text).join(' '),
    ...(s.cut ? { cut: s.cut } : {}),
    words: s.words.map((w) => ({ w: w.text, s: w.start_ms, e: w.end_ms })),
  }))
}

// Podcast -> short clips. Picks self-contained 20–60 s windows of the transcript, scored by how
// dense the speech is, whether it opens with a hook (a question, a number, a strong opener) and
// ends on a full sentence. Pure function, unit-tested. An LLM ranker can replace score() later.
const HOOK_START = /^(nega|nima|qanday|qachon|qayerda|kim|necha|qaysi|eng|hech qachon|hamma|aslida|sir|muhim|bilasizmi|tasavvur|почему|что|как|самое|никогда)\b/i
const QUESTION = /\?/
const NUMBER = /\d/
const END = /[.!?…]$/

/** Clip windows from segments [{start_ms,end_ms,text,cut?}] -> [{start_ms,end_ms,title,text,score,selected}] */
export function suggestClips(segments, { minMs = 20_000, maxMs = 60_000, count = 5, preselect = 3 } = {}) {
  const speech = segments.filter((s) => !s.cut && s.end_ms > s.start_ms)
  const cands = []
  for (let i = 0; i < speech.length; i++) {
    let talk = 0
    for (let j = i; j < speech.length; j++) {
      const dur = speech[j].end_ms - speech[i].start_ms
      if (dur > maxMs) break
      talk += speech[j].end_ms - speech[j].start_ms
      if (dur < minMs) continue
      const first = speech[i].text.trim(), last = speech[j].text.trim()
      const text = speech.slice(i, j + 1).map((s) => s.text.trim()).join(' ')
      const score = talk / dur                                  // 0..1: little dead air
        + (HOOK_START.test(first) ? 0.5 : 0) + (QUESTION.test(first) ? 0.4 : 0) + (NUMBER.test(first) ? 0.2 : 0)
        + (END.test(last) ? 0.3 : 0)                            // ends on a full sentence
        + Math.min(dur, 45_000) / 45_000 * 0.2                  // a little preference for 30–45 s
      cands.push({ start_ms: speech[i].start_ms, end_ms: speech[j].end_ms, text, score })
    }
  }
  cands.sort((a, b) => b.score - a.score || a.start_ms - b.start_ms)
  const picked = []
  for (const c of cands) {
    if (picked.length >= count) break
    if (picked.some((p) => c.start_ms < p.end_ms && p.start_ms < c.end_ms)) continue // no overlaps
    picked.push(c)
  }
  return picked.sort((a, b) => a.start_ms - b.start_ms).map((c, k, arr) => ({
    start_ms: c.start_ms, end_ms: c.end_ms,
    title: c.text.split(/\s+/).slice(0, 7).join(' ').replace(/[,.;:]+$/, ''),
    text: c.text.length > 400 ? `${c.text.slice(0, 400)}…` : c.text,
    score: Math.round(c.score * 100) / 100,
    selected: [...arr].sort((a, b) => b.score - a.score).indexOf(c) < preselect,
  }))
}

/** The transcript of one clip: everything outside the window becomes a cut. */
export function clipSegments(segments, clip) {
  return segments.map((s) => (s.end_ms <= clip.start_ms || s.start_ms >= clip.end_ms ? { ...s, cut: s.cut || 'klipdan tashqarida' } : s))
}

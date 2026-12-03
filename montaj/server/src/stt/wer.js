// Word error rate for Uzbek text: (substitutions + deletions + insertions) / reference words.
// Normalises case, the many apostrophes of o'/g' (ʻ ’ ` ʼ '), punctuation and spaces.
export function normalise(text) {
  return text.toLowerCase()
    .replace(/[ʻʼ’‘`´]/g, "'")
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/(^|\s)'+|'+(\s|$)/g, ' ')
    .split(/\s+/).filter(Boolean)
}

export function wer(reference, hypothesis) {
  const r = normalise(reference), h = normalise(hypothesis)
  if (!r.length) return { wer: h.length ? 1 : 0, ref: 0, errors: h.length, sub: 0, del: 0, ins: h.length }
  // Levenshtein over words, keeping the op counts
  let prev = Array.from({ length: h.length + 1 }, (_, j) => ({ d: j, s: 0, x: 0, i: j }))
  for (let i = 1; i <= r.length; i++) {
    const cur = [{ d: i, s: 0, x: i, i: 0 }]
    for (let j = 1; j <= h.length; j++) {
      const same = r[i - 1] === h[j - 1]
      const sub = { ...prev[j - 1], d: prev[j - 1].d + (same ? 0 : 1), s: prev[j - 1].s + (same ? 0 : 1) }
      const del = { ...prev[j], d: prev[j].d + 1, x: prev[j].x + 1 }
      const ins = { ...cur[j - 1], d: cur[j - 1].d + 1, i: cur[j - 1].i + 1 }
      cur.push([sub, del, ins].reduce((a, b) => (b.d < a.d ? b : a)))
    }
    prev = cur
  }
  const e = prev[h.length]
  return { wer: e.d / r.length, ref: r.length, errors: e.d, sub: e.s, del: e.x, ins: e.i }
}

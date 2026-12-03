import { test } from 'node:test'
import assert from 'node:assert/strict'
import { suggestClips, clipSegments } from '../src/services/clips.js'

// 10-minute talk: 5 s sentences with 0.5 s gaps; a few hooks sprinkled in
const segs = []
for (let i = 0, t = 0; i < 120; i++, t += 5500) {
  const hook = { 20: 'Nega ko\'pchilik reklamaga pul sarflaydi?', 70: 'Eng katta xato 3 ta narsada.', 100: 'Bilasizmi, mijoz nima istaydi?' }[i]
  segs.push({ time: '', start_ms: t, end_ms: t + 5000, text: hook ?? `Bu ${i}-gap, oddiy davom etadigan fikr.` })
  if (i === 50) segs.push({ start_ms: t + 5000, end_ms: t + 5400, text: 'eee', cut: "to'ldiruvchi so'z" })
}

test('clips: up to 5, 20–60 s, no overlaps, start on the hooks, top 3 preselected', () => {
  const c = suggestClips(segs)
  assert.equal(c.length, 5)
  for (const x of c) { const d = x.end_ms - x.start_ms; assert.ok(d >= 20_000 && d <= 60_000, `duration ${d}`) }
  for (let i = 1; i < c.length; i++) assert.ok(c[i].start_ms >= c[i - 1].end_ms, 'sorted, no overlap')
  const starts = c.map((x) => x.start_ms)
  for (const i of [20, 70, 100]) assert.ok(starts.includes(i * 5500), `clip starts at the hook #${i}`)
  assert.equal(c.filter((x) => x.selected).length, 3)
  assert.ok(c.filter((x) => x.selected).every((x) => [20, 70, 100].map((i) => i * 5500).includes(x.start_ms)))
  assert.match(c.find((x) => x.start_ms === 20 * 5500).title, /^Nega ko'pchilik/)
})

test('clips: a short talk gives nothing; clipSegments cuts everything outside the window', () => {
  assert.deepEqual(suggestClips(segs.slice(0, 3)), [])
  const clip = { start_ms: 11000, end_ms: 32000 }
  const s = clipSegments(segs.slice(0, 10), clip)
  assert.deepEqual(s.filter((x) => !x.cut).map((x) => x.start_ms), [11000, 16500, 22000, 27500])
})

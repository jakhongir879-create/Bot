import { test } from 'node:test'
import assert from 'node:assert/strict'
import { segment } from '../src/stt/segment.js'

const W = (list) => { let t = 0; return list.map((x) => { if (typeof x === 'number') { t += x; return null } const w = { text: x, start_ms: t, end_ms: t + 300 }; t += 320; return w }).filter(Boolean) }

test('pauses, fillers and stutters become cut segments; speech is kept in order', () => {
  const segs = segment(W(['Salom', 'do\'stlar.', 900, 'ee', 'bugun', 'bugun', 'reklama', 'haqida.']))
  const kept = segs.filter((s) => !s.cut).map((s) => s.text).join(' | ')
  const cut = segs.filter((s) => s.cut).map((s) => `${s.cut}:${s.text}`)
  assert.equal(kept, 'Salom do\'stlar. | bugun reklama haqida.')
  assert.deepEqual(cut, ['pauza:…', 'to\'ldiruvchi so\'z:ee', 'takror:bugun'])
  for (let i = 1; i < segs.length; i++) assert.ok(segs[i].start_ms >= segs[i - 1].start_ms, 'sorted by time')
})

test('long text splits at sentence ends and every 10 words; times are m:ss', () => {
  const words = W(Array.from({ length: 25 }, (_, i) => `so'z${i}`))
  const segs = segment(words)
  assert.deepEqual(segs.map((s) => s.words.length), [10, 10, 5])
  assert.equal(segs[1].time, '0:03')
})

test('a 2 s gap is a long pause', () => {
  assert.equal(segment(W(['bir', 2000, 'ikki']))[1].cut, 'uzun pauza')
})

test('captions: no blank gap between word chunks of one segment', async () => {
  const { buildAss, keepRanges } = await import('../src/render/ffmpeg.js')
  const segs = segment(W(['bir', 'ikki', 'uch', 'tort', 'besh']))
  const ev = buildAss({ segments: segs, ranges: keepRanges(segs, 5000), aspect: '9:16' }).split('\n').filter((l) => l.startsWith('Dialogue'))
  const t = (x) => { const [h, m, s] = x.split(':'); return Number(h) * 3600 + Number(m) * 60 + Number(s) }
  for (let i = 1; i < ev.length; i++) assert.ok(t(ev[i].split(',')[1]) - t(ev[i - 1].split(',')[2]) <= 0.001, ev[i])
})

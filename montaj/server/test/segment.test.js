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

test('caption look, position and size change the ASS style', async () => {
  const { buildAss, keepRanges } = await import('../src/render/ffmpeg.js')
  const segs = [{ time: '0:00', start_ms: 0, end_ms: 2000, text: 'salom dunyo', words: [{ w: 'salom', s: 0, e: 900 }, { w: 'dunyo', s: 1000, e: 1900 }] }]
  const style = (cap) => buildAss({ segments: segs, ranges: keepRanges(segs, 2000), aspect: '9:16', caption: cap }).split('\n').find((l) => l.startsWith('Style: Cap')).split(',')
  const def = style(undefined)
  assert.equal(def[18], '2') // bottom
  const top = style({ look: 'blok', pos: 'tepa', size: 'l' })
  assert.equal(top[18], '8'); assert.equal(top[15], '3') // top, boxed
  assert.ok(Number(top[2]) > Number(def[2])) // bigger
  assert.equal(style({ look: 'klassik', pos: 'orta', size: 'm' })[18], '5')
  const loud = buildAss({ segments: segs, ranges: keepRanges(segs, 2000), aspect: '9:16', caption: { look: 'kuchli', pos: 'past', size: 'm' } })
  assert.match(loud, /SALOM/)
  assert.ok(!/SALOM/.test(buildAss({ segments: segs, ranges: keepRanges(segs, 2000), aspect: '9:16' })))
})

test('explainer rules: steps become cards with a step label, the step words cut from the headline, ≥6 s apart', async () => {
  const { planByRules } = await import('../src/ai/explainer.js')
  const seg = (text, s, e) => ({ start_ms: s, end_ms: e, text })
  const cards = planByRules([seg('Salom, bugun uchta narsa', 0, 2500), seg('Birinchi qadam: mijozingizni aniq biling', 3000, 6000),
    seg('Ikkinchi qadam darhol kelsa ham', 7000, 9000) /* too soon after the first card: skipped */, seg('Ikkinchisi, narxni ochiq yozing', 12500, 15500),
    seg('Buni ko\'pchilik unutadi va mijozni yo\'qotadi', 16000, 21000), seg('Uchinchi qadam natijani tekshiring', 22000, 25500)])
  assert.deepEqual(cards.map((c) => [c.label, c.headline, c.icon]), [
    ['1-qadam', 'mijozingizni aniq biling', 'users'], ['2-qadam', 'narxni ochiq yozing', 'wallet'], ['3-qadam', 'natijani tekshiring', 'target']])
})

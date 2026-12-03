import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { renderStyle, musicPathFor } from '../src/render/ffmpeg.js'
import { analyseReference, settingsFrom } from '../src/render/reference.js'

// Closed loop: make "reference reels" with our own renderer in known looks, then read them back.
const dir = mkdtempSync(path.join(tmpdir(), 'ref-'))
const src = path.join(dir, 'src.mp4')
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'gradients=s=540x960:speed=0.02:c0=0x203040:c1=0x405060:d=14:r=25',
  '-f', 'lavfi', '-i', "flite=text='Bugun sizga oddiy bir xato haqida gapiraman, uni ko p odam qiladi va pul yo qotadi. Keling, birga ko ramiz.':voice=slt,aresample=48000,apad=whole_dur=14",
  '-t', '14', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', src])
const words = 'Bugun sizga oddiy bir xato haqida gapiraman uni ko\'p odam qiladi va pul yo\'qotadi keling birga ko\'ramiz'.split(' ')
const segs = [{ start_ms: 300, end_ms: 13500, text: words.join(' '), words: words.map((w, i) => ({ w, s: 300 + i * 700, e: 300 + i * 700 + 600 })) }]
async function make(name, caption, music = false) {
  const out = path.join(dir, `${name}.mp4`)
  await renderStyle({ src, out, workdir: dir, aspect: '9:16', segments: segs, style: { slug: 'sof', config: { cuts: false, denoise: false } },
    caption, musicPath: music ? musicPathFor('sokin') : null })
  return out
}

test('reference: yellow captions on top', { timeout: 120_000 }, async () => {
  const r = await analyseReference(await make('a', { look: 'sariq', pos: 'tepa', size: 'm', on: true }, true))
  console.log('a', JSON.stringify(r))
  assert.deepEqual(r.captions, { on: true, pos: 'tepa', look: 'sariq' })
  assert.equal(r.aspect, '9:16')
  assert.deepEqual(settingsFrom(r).caption, { on: true, pos: 'tepa', look: 'sariq', size: 'm' })
})

test('reference: white captions at the bottom', { timeout: 120_000 }, async () => {
  const r = await analyseReference(await make('b', { look: 'klassik', pos: 'past', size: 'm', on: true }, false))
  console.log('b', JSON.stringify(r))
  assert.deepEqual(r.captions, { on: true, pos: 'past', look: 'klassik' })
})

test('reference: middle captions with a green highlight count as white', { timeout: 120_000 }, async () => {
  const r = await analyseReference(await make('d', { look: 'yashil', pos: 'orta', size: 'l', on: true }))
  assert.deepEqual(r.captions, { on: true, pos: 'orta', look: 'klassik' })
})

test('reference: no captions at all', { timeout: 120_000 }, async () => {
  const r = await analyseReference(await make('c', { on: false }, false))
  console.log('c', JSON.stringify(r))
  assert.equal(r.captions.on, false)
  assert.equal(settingsFrom(r).caption.on, false)
})

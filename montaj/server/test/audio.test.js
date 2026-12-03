import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { VOICE_CLEAN, HAS_RNNOISE } from '../src/render/ffmpeg.js'

// RMS level (dB) of a time window of an audio file.
function level(file, start, dur) {
  const r = execFileSync('sh', ['-c', `ffmpeg -v info -ss ${start} -t ${dur} -i "${file}" -af astats -f null - 2>&1 | grep "RMS level dB" | tail -1`], { encoding: 'utf8' })
  return Number(/(-?[\d.]+)\s*$/.exec(r.trim())[1])
}

test('voice clean-up: cafe-like noise in pauses drops a lot, the speech stays', () => {
  assert.ok(HAS_RNNOISE, 'the RNNoise model is bundled (assets/rnnoise/sh.rnnn)')
  const dir = mkdtempSync(path.join(tmpdir(), 'audio-'))
  const noisy = path.join(dir, 'noisy.wav'), clean = path.join(dir, 'clean.wav')
  // 2 s of steady background (pink noise + hum), then a sentence over the same noise plus a quieter far-away talker
  execFileSync('ffmpeg', ['-v', 'error', '-y',
    '-f', 'lavfi', '-i', "flite=text='Hello, today we talk about one simple mistake that costs a lot of money':voice=slt,aresample=48000,adelay=2000|2000,apad=whole_dur=7",
    '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.03:duration=7:seed=7,aresample=48000',
    '-f', 'lavfi', '-i', 'sine=frequency=50:duration=7:sample_rate=48000,volume=0.03',
    '-f', 'lavfi', '-i', "flite=text='so where were we yes the order came late again and the coffee was cold':voice=kal,aresample=48000,volume=0.12,adelay=2000|2000,apad=whole_dur=7",
    '-filter_complex', '[0]volume=1.6[s];[s][1][2][3]amix=inputs=4:normalize=0,aformat=sample_rates=48000:channel_layouts=mono', noisy])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', noisy, '-af', VOICE_CLEAN, clean])
  const nB = level(noisy, 0.2, 1.6), nA = level(clean, 0.2, 1.6)
  const sB = level(noisy, 2.3, 3.5), sA = level(clean, 2.3, 3.5)
  console.log(`background in pauses ${nB.toFixed(1)} → ${nA.toFixed(1)} dB; speech ${sB.toFixed(1)} → ${sA.toFixed(1)} dB`)
  assert.ok(nB - nA >= 15, `pause noise only dropped ${(nB - nA).toFixed(1)} dB`)
  assert.ok(Math.abs(sB - sA) <= 4, `speech level changed ${(sA - sB).toFixed(1)} dB`)
})

test('music: three built-in tracks; music ducks under speech and is audible in pauses', async () => {
  const { MUSIC, musicPathFor, renderStyle } = await import('../src/render/ffmpeg.js')
  for (const m of MUSIC.filter((x) => x !== 'yoq')) assert.ok(musicPathFor(m), `assets/music/${m}.m4a`)
  assert.equal(musicPathFor('yoq'), null); assert.equal(musicPathFor('../x'), null)
  const dir = mkdtempSync(path.join(tmpdir(), 'music-'))
  const src = path.join(dir, 'src.mp4'), out = path.join(dir, 'out.mp4')
  // 3 s silence, then 4 s of speech, then 3 s silence, with a plain video
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=gray:s=320x568:d=10:r=25',
    '-f', 'lavfi', '-i', "flite=text='Hello, today we talk about one simple mistake that costs money':voice=slt,aresample=48000,adelay=3000|3000,apad=whole_dur=10",
    '-shortest', '-c:v', 'libx264', '-c:a', 'aac', src])
  await renderStyle({ src, out, workdir: dir, aspect: 'original', segments: [], style: { slug: 'subtitr', config: { cuts: false, denoise: false } },
    musicPath: musicPathFor('sokin'), caption: { on: false } })
  const pause = level(out, 0.8, 1.6), speech = level(out, 3.5, 2.5)
  const noMusic = path.join(dir, 'plain.mp4')
  await renderStyle({ src, out: noMusic, workdir: dir, aspect: 'original', segments: [], style: { slug: 'subtitr', config: { cuts: false, denoise: false } }, caption: { on: false } })
  console.log(`music in pause ${pause.toFixed(1)} dB, speech ${speech.toFixed(1)} dB, speech without music ${level(noMusic, 3.5, 2.5).toFixed(1)} dB`)
  assert.ok(pause > -45, 'music is audible when nobody talks')
  assert.ok(speech - pause >= 6, 'speech stays well above the music')
  assert.ok(Math.abs(speech - level(noMusic, 3.5, 2.5)) <= 2, 'music barely adds to the speech level (ducked)')
})

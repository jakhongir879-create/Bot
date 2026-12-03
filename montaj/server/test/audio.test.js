import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { VOICE_CLEAN } from '../src/render/ffmpeg.js'

// RMS level (dB) of a time window of an audio file.
function level(file, start, dur) {
  const r = execFileSync('sh', ['-c', `ffmpeg -v info -ss ${start} -t ${dur} -i "${file}" -af astats -f null - 2>&1 | grep "RMS level dB" | tail -1`], { encoding: 'utf8' })
  return Number(/(-?[\d.]+)\s*$/.exec(r.trim())[1])
}

test('voice clean-up lowers the background noise in pauses by 8 dB or more and keeps the voice', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'audio-'))
  const noisy = path.join(dir, 'noisy.wav'), clean = path.join(dir, 'clean.wav')
  // 2 s of hiss + hum, then 2 s of a "voice" (tone with harmonics) over the same noise
  execFileSync('ffmpeg', ['-v', 'error', '-y',
    '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.04:duration=4:seed=7',
    '-f', 'lavfi', '-i', 'sine=frequency=50:duration=4,volume=0.05',
    '-f', 'lavfi', '-i', 'sine=frequency=220:duration=2,aformat=channel_layouts=mono,adelay=2000|2000,volume=0.5',
    '-filter_complex', '[0][1][2]amix=inputs=3:normalize=0', '-ar', '48000', noisy])
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', noisy, '-af', VOICE_CLEAN, clean])
  const noiseBefore = level(noisy, 0.3, 1.4), noiseAfter = level(clean, 0.3, 1.4)
  const voiceBefore = level(noisy, 2.3, 1.4), voiceAfter = level(clean, 2.3, 1.4)
  assert.ok(noiseBefore - noiseAfter >= 8, `noise ${noiseBefore} → ${noiseAfter} dB`)
  assert.ok(voiceBefore - voiceAfter <= 2, `voice ${voiceBefore} → ${voiceAfter} dB`)
  console.log(`noise in pauses ${noiseBefore} → ${noiseAfter} dB, voice ${voiceBefore} → ${voiceAfter} dB`)
})

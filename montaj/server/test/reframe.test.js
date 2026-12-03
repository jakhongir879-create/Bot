import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { motionProfile, chooseCrops, followSpeaker } from '../src/render/reframe.js'
import { renderStyle, probe } from '../src/render/ffmpeg.js'

// A 1280x720 "two-person podcast" on a beige wall: two skin-coloured faces at x 170–370 and 910–1110.
// The left one talks (moves) for 0–6 s, the right one for 6–12 s; the other face sits still.
function podcast(dir) {
  const f = path.join(dir, 'pod.mp4')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=0xb9b2a0:s=1280x720:r=25:d=12',
    '-f', 'lavfi', '-i', 'color=c=0xd29a7c:s=200x230:r=25:d=12', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=12',
    '-filter_complex', "[1]split[f1][f2];[0][f1]overlay=x='170+if(lt(t,6),25*sin(t*11),0)':y=60+'if(lt(t,6),12*sin(t*7),0)'[a];[a][f2]overlay=x='910+if(gte(t,6),25*sin(t*11),0)':y=60+'if(gte(t,6),12*sin(t*7),0)'[v]",
    '-map', '[v]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', f])
  return f
}

test('reframe: the crop follows the moving speaker, left then right, and holds still in between', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'reframe-'))
  const src = podcast(dir)
  const prof = await motionProfile(src, 0, 12_000)
  assert.ok(prof.frames.length >= 40)
  const cropFrac = (720 * 9 / 16) / 1280 // 0.316
  const x = chooseCrops(prof, [[500, 2500], [3000, 5500], [6500, 9000], [9500, 11500]], cropFrac)
  const centreOf = (l) => (l + cropFrac / 2) * 1280
  console.log('crop centres', x.map((l) => Math.round(centreOf(l))))
  assert.ok(Math.abs(centreOf(x[0]) - 270) < 50, 'first speaker (left) in frame')
  assert.equal(x[1], x[0], 'same speaker: no jitter')
  assert.ok(Math.abs(centreOf(x[2]) - 1010) < 50, 'second speaker (right) in frame')
  assert.equal(x[3], x[2])
})

test('reframe: a still frame stays centred; the render outputs 1080x1920', async () => {
  const still = chooseCrops({ fps: 4, startMs: 0, frames: Array.from({ length: 20 }, () => new Array(48).fill(0)) }, [[0, 4000]], 0.3)
  assert.ok(Math.abs(still[0] - 0.35) < 0.03, String(still[0]))
  const dir = mkdtempSync(path.join(tmpdir(), 'reframe-'))
  const src = podcast(dir), out = path.join(dir, 'out.mp4')
  const segs = [{ start_ms: 500, end_ms: 4000, text: 'chapdagi odam' }, { start_ms: 7000, end_ms: 11000, text: "o'ngdagi odam" }]
  await renderStyle({ src, out, workdir: dir, aspect: '9:16', segments: segs, style: { slug: 'klip', config: { denoise: false } }, reframe: followSpeaker(src) })
  const info = await probe(out)
  assert.equal(info.width, 1080); assert.equal(info.height, 1920)
  assert.ok(info.durationMs > 7000 && info.durationMs < 8000)
})

// Wide video -> vertical crop that follows the person talking. No ML dependency, two FFmpeg measurements of
// the upper 40 % of the frame (where faces are; gesturing hands are mostly lower), per vertical strip:
//   skin: how much of the strip has skin colour (finds faces, ignores walls, chairs and dark clothes)
//   motion: how much the strip changes between frames (the person talking moves more)
// energy = skin x (1 + motion share): a face that talks wins over a face that listens, and a shaking
// background never wins on its own. A switch to the other side needs clearly more energy (hysteresis).
import { spawn } from 'node:child_process'

const COLS = 48

const SKIN = "geq=lum='if(gte(cr(X\\,Y)\\,140)*gte(cr(X\\,Y)-cb(X\\,Y)\\,16)*gt(lum(X\\,Y)\\,60)\\,255\\,0)':cb=128:cr=128"

function columns(src, startMs, endMs, fps, chain) {
  return new Promise((resolve, reject) => {
    const args = ['-v', 'error', '-ss', String(startMs / 1000), '-t', String(Math.max(0.5, (endMs - startMs) / 1000)), '-i', src, '-an',
      '-vf', `fps=${fps},crop=iw:ih*0.4:0:0,scale=192:-2,${chain},scale=${COLS}:1:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-']
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks = []; let err = ''
    p.stdout.on('data', (d) => chunks.push(d))
    p.stderr.on('data', (d) => { err = (err + d).slice(-2000) })
    p.on('error', reject)
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`reframe analysis failed: ${err.slice(-300)}`))
      const buf = Buffer.concat(chunks), frames = []
      for (let i = 0; i + COLS <= buf.length; i += COLS) frames.push([...buf.subarray(i, i + COLS)])
      resolve(frames)
    })
  })
}

/** Per-frame energy of COLS vertical strips over [startMs, endMs]: { fps, startMs, frames: number[][] }. */
export async function motionProfile(src, startMs, endMs, { fps = 4 } = {}) {
  const [skin, motion] = await Promise.all([
    columns(src, startMs, endMs, fps, `format=yuv444p,${SKIN},format=gray`),
    columns(src, startMs, endMs, fps, 'format=gray,tblend=all_mode=difference'),
  ])
  const frames = skin.map((sk, i) => {
    const mo = motion[i] ?? motion.at(-1) ?? []
    const total = mo.reduce((a, v) => a + v, 0) || 1
    return sk.map((v, c) => v * (1 + (COLS * (mo[c] ?? 0)) / total)) // motion share: 1 = average strip
  })
  return { fps, startMs, frames }
}

/**
 * Left edge (0..1 of the frame width) of the crop window for each kept range.
 * @param profile from motionProfile, @param ranges [[a,b]] ms, @param cropFrac crop width / frame width
 */
export function chooseCrops(profile, ranges, cropFrac, { hysteresis = 1.35, minEnergy = 20 } = {}) {
  const win = Math.max(1, Math.round(cropFrac * COLS))
  const centre = (COLS - win) / 2
  let prev = null, prevLeft = null
  return ranges.map(([a, b]) => {
    const energy = new Array(COLS).fill(0)
    profile.frames.forEach((f, i) => {
      const t = profile.startMs + (i / profile.fps) * 1000
      if (t >= a && t <= b) f.forEach((v, c) => { energy[c] += v })
    })
    const sum = (pos) => energy.slice(pos, pos + win).reduce((s, v) => s + v, 0)
    let best = Math.round(centre), bestE = -1
    for (let pos = 0; pos <= COLS - win; pos++) { const e = sum(pos); if (e > bestE) { bestE = e; best = pos } }
    const perFrame = bestE / Math.max(1, ((b - a) / 1000) * profile.fps)
    let keep = false
    if (perFrame < minEnergy) keep = true                                                  // nothing moves: stay where we are
    else if (prev !== null && best !== prev && bestE < sum(prev) * hysteresis) keep = true // not clearly better: no jump
    else if (prev !== null && Math.abs(best - prev) <= 2) keep = true                      // small drift: hold still
    if (keep && prevLeft !== null) return prevLeft
    if (keep) best = Math.round(centre)
    // centre the window on the movement inside it (the speaker), not on the window's left edge
    const w = energy.slice(best, best + win), tot = w.reduce((s, v) => s + v, 0)
    const c = tot > 0 ? w.reduce((s, v, k) => s + v * (best + k + 0.5), 0) / tot : best + win / 2
    const left = Math.min(1 - cropFrac, Math.max(0, c / COLS - cropFrac / 2))
    prev = best; prevLeft = left
    return left
  })
}

/** renderStyle's reframe hook: (ranges, info, targetRatio) -> left fractions. Falls back to centre on any error. */
export const followSpeaker = (src) => async (ranges, info, targetRatio) => {
  const cropFrac = Math.min(1, (info.height * targetRatio) / info.width)
  try {
    const profile = await motionProfile(src, ranges[0][0], ranges.at(-1)[1])
    return chooseCrops(profile, ranges, cropFrac)
  } catch (e) {
    console.error('[reframe] centre crop:', e.message)
    return ranges.map(() => (1 - cropFrac) / 2)
  }
}

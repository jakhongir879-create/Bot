// "Make it like this one": reads a reference reel and turns what it can measure into our own settings.
// No ML, FFmpeg only, so it is honest about what it sees:
//   captions: white or yellow pixels with a dark outline next to them (how caption letters look) per band
//   pace: hard cuts per minute (fast edits -> cut shorter pauses)
import { spawn } from 'node:child_process'
import { probe } from './ffmpeg.js'

const BANDS = ['tepa', 'orta', 'past'] // top 0–33 %, middle 33–60 %, bottom 60–100 % of the frame
// caption letters have a dark outline or box: count a text-coloured pixel only if a pixel 3 px away is dark
const DARK_NEAR = 'lt(min(min(lum(X-2\\,Y)\\,lum(X+2\\,Y))\\,min(lum(X\\,Y-2)\\,lum(X\\,Y+2)))\\,70)'
const WHITE = `geq=lum='if(gt(lum(X\\,Y)\\,215)*lt(abs(cb(X\\,Y)-128)\\,14)*lt(abs(cr(X\\,Y)-128)\\,14)*${DARK_NEAR}\\,255\\,0)':cb=128:cr=128`
const YELLOW = `geq=lum='if(gt(lum(X\\,Y)\\,170)*lt(cb(X\\,Y)\\,80)*gt(cr(X\\,Y)\\,140)*${DARK_NEAR}\\,255\\,0)':cb=128:cr=128`

function ff(args, binary = true) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const out = []; let err = ''
    p.stdout.on('data', (d) => out.push(d))
    p.stderr.on('data', (d) => { err = (err + d).slice(-20000) })
    p.on('error', reject)
    p.on('close', (code) => (code === 0 ? resolve(binary ? Buffer.concat(out) : err) : reject(new Error(`reference analysis: ${err.slice(-300)}`))))
  })
}

/** Share (0..255) of text-coloured pixels in each band, per frame at `fps`. */
async function bandProfile(src, mask, fps, maxSec) {
  // the mask is shrunk to a 96x96 grid (area average, 16-bit) and the rows are summed into the bands here:
  // one big downscale to 1x1 is not a true average in swscale
  const N = 96
  const buf = await ff(['-v', 'error', '-t', String(maxSec), '-i', src, '-an',
    '-vf', `fps=${fps},scale=360:-2,format=yuv444p,${mask},format=gray,format=gray16le,scale=${N}:${N}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'gray16le', '-'])
  const bands = [[0, Math.round(N * 0.33)], [Math.round(N * 0.33), Math.round(N * 0.6)], [Math.round(N * 0.6), N]]
  const frames = []
  for (let off = 0; off + N * N * 2 <= buf.length; off += N * N * 2) {
    frames.push(bands.map(([a, b]) => {
      let sum = 0
      for (let y = a; y < b; y++) for (let x = 0; x < N; x++) sum += buf.readUInt16LE(off + (y * N + x) * 2)
      return sum / ((b - a) * N) / 256
    }))
  }
  return frames
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export async function analyseReference(src, { maxSec = 60 } = {}) {
  const info = await probe(src)
  const fps = 3
  const [white, yellow] = await Promise.all([bandProfile(src, WHITE, fps, maxSec), bandProfile(src, YELLOW, fps, maxSec)])
  const n = Math.min(white.length, yellow.length)
  const change = [0, 1, 2].map((b) => mean(Array.from({ length: n - 1 }, (_, i) =>
    Math.abs(white[i + 1][b] + yellow[i + 1][b] - white[i][b] - yellow[i][b]))))
  const presence = [0, 1, 2].map((b) => mean(white.slice(0, n).map((f, i) => f[b] + yellow[i][b])))
  // outlined white/yellow text is rare in ordinary footage: its share alone finds the caption band
  const band = presence.indexOf(Math.max(...presence))
  const captionsOn = presence[band] >= 0.15
  const yellowShare = mean(yellow.slice(0, n).map((f) => f[band])) / Math.max(0.01, presence[band])

  // hard cuts per minute
  const log = await ff(['-v', 'info', '-t', String(maxSec), '-i', src, '-an', '-vf', "scale=160:-2,select='gt(scene,0.35)',showinfo", '-f', 'null', '-'], false)
  const cuts = (log.match(/pts_time:/g) ?? []).length
  const minutes = Math.max(0.1, Math.min(maxSec * 1000, info.durationMs) / 60000)
  const cutsPerMin = Math.round(cuts / minutes)

  return {
    aspect: info.height > info.width ? '9:16' : '16:9',
    captions: { on: captionsOn, pos: BANDS[band], look: yellowShare > 0.58 ? 'sariq' : 'klassik' },
    cutsPerMin,
    debug: { change: change.map((x) => +x.toFixed(2)), presence: presence.map((x) => +x.toFixed(2)), yellowShare: +yellowShare.toFixed(2) },
  }
}

/** What we apply from a reference: caption on/position/look and pause cutting. Music stays the user's choice:
 * telling music from café noise under speech is not reliable without a trained model. */
export function settingsFrom(ref) {
  return {
    caption: { on: ref.captions.on, pos: ref.captions.pos, look: ref.captions.look, size: 'm' },
    min_pause_ms: ref.cutsPerMin >= 20 ? 250 : ref.cutsPerMin >= 8 ? 350 : 450,
  }
}

// Generates the built-in background tracks (our own synthesis, so no licence questions):
//   node scripts/make-music.mjs  ->  assets/music/{sokin,quvnoq,ilhom}.m4a  (32 s seamless loops)
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/music')
mkdirSync(OUT, { recursive: true })
const hz = (n) => 440 * 2 ** ((n - 69) / 12) // MIDI note -> Hz

// chord progressions, 4 chords x bar seconds, MIDI notes (root, third, fifth, octave)
const TRACKS = {
  sokin: { bar: 4, chords: [[57, 60, 64, 69], [53, 57, 60, 65], [48, 52, 55, 60], [55, 59, 62, 67]], pluck: 0, pulse: 0 },        // Am F C G, slow pad
  quvnoq: { bar: 2, chords: [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65]], pluck: 0.25, pulse: 0.5 },  // C G Am F, plucks + beat
  ilhom: { bar: 4, chords: [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]], pluck: 0.5, pulse: 0 },     // D Bm G A, warm arpeggio
}

function expr({ bar, chords, pluck, pulse }) {
  const loop = bar * chords.length
  const idx = `floor(mod(t,${loop})/${bar})`
  const pick = (k) => chords.reduce((acc, c, i) => `if(eq(${idx},${i}),${hz(c[k]).toFixed(3)},${acc})`, '0')
  const env = `(0.5-0.5*cos(2*PI*mod(t,${bar})/${bar}))^0.35` // soft swell inside each chord, silent at the joins
  const pad = [0, 1, 2, 3].map((k) => `sin(2*PI*${pick(k)}*t)+0.5*sin(2*PI*${pick(k)}*1.003*t)`).join('+')
  let e = `0.06*${env}*(${pad})`
  if (pluck) {
    const step = `floor(mod(t,${bar})/${pluck})`
    const note = [0, 1, 2, 3].reduce((acc, k) => `if(eq(mod(${step},4),${k}),${pick(k)}*2,${acc})`, '0')
    e += `+0.18*exp(-7*mod(t,${pluck}))*sin(2*PI*${note}*t)`
  }
  if (pulse) e += `+0.25*exp(-22*mod(t,${pulse}))*sin(2*PI*55*t)` // soft kick
  return { e, loop }
}

for (const [name, tr] of Object.entries(TRACKS)) {
  const { e, loop } = expr(tr)
  const dur = loop * Math.ceil(32 / loop)
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `aevalsrc='${e}':s=48000:d=${dur}`,
    '-af', 'lowpass=f=5000,aecho=0.8:0.6:60|120:0.25|0.15,loudnorm=I=-20:TP=-3:LRA=7,aformat=channel_layouts=stereo',
    '-c:a', 'aac', '-b:a', '128k', path.join(OUT, `${name}.m4a`)])
  console.log(name, `${dur}s`)
}

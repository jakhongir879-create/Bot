// STT benchmark on real Uzbek clips.
// Put clips and their correct transcripts side by side:  clips/01.mp4 + clips/01.txt (what was really said).
// Run:  node --env-file=.env scripts/stt-bench.mjs ./clips      (STT_DRIVER=elevenlabs, ELEVENLABS_API_KEY set)
// Prints word error rate per clip and overall; writes clips/stt-report.csv. Clip files are not uploaded anywhere but the STT API.
import { readdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { transcribe } from '../src/stt/index.js'
import { extractAudio, probe } from '../src/render/ffmpeg.js'
import { wer } from '../src/stt/wer.js'
import { config } from '../src/config.js'

const dir = process.argv[2]
if (!dir) { console.error('usage: stt-bench.mjs <folder with NN.mp4 + NN.txt>'); process.exit(1) }
if (config.STT_DRIVER === 'fake') console.warn('STT_DRIVER=fake: numbers are meaningless, set STT_DRIVER=elevenlabs')
const clips = (await readdir(dir)).filter((f) => /\.(mp4|mov|m4a|mp3|ogg|wav)$/i.test(f)).sort()
const rows = []
let refWords = 0, errWords = 0
const tmp = await mkdtemp(path.join(tmpdir(), 'stt-'))
try {
  for (const f of clips) {
    const base = f.replace(/\.[^.]+$/, '')
    const ref = await readFile(path.join(dir, `${base}.txt`), 'utf8').catch(() => null)
    if (!ref) { console.warn(`skip ${f}: no ${base}.txt`); continue }
    const audio = path.join(tmp, `${base}.mp3`)
    await extractAudio(path.join(dir, f), audio)
    const { durationMs } = await probe(path.join(dir, f))
    const t0 = Date.now()
    const words = await transcribe(audio, durationMs)
    const hyp = words.map((w) => w.text).join(' ')
    const s = wer(ref, hyp)
    refWords += s.ref; errWords += s.errors
    rows.push({ clip: f, seconds: (durationMs / 1000).toFixed(1), stt_seconds: ((Date.now() - t0) / 1000).toFixed(1), words: s.ref,
      wer: (s.wer * 100).toFixed(1), sub: s.sub, del: s.del, ins: s.ins, hypothesis: hyp.replace(/[\n,]/g, ' ') })
    console.log(`${f}: WER ${(s.wer * 100).toFixed(1)}% (${s.errors}/${s.ref} words), ${rows.at(-1).stt_seconds}s`)
  }
} finally { await rm(tmp, { recursive: true, force: true }) }
const head = Object.keys(rows[0] ?? { clip: 0 })
await writeFile(path.join(dir, 'stt-report.csv'), [head.join(','), ...rows.map((r) => head.map((k) => r[k]).join(','))].join('\n') + '\n')
console.log(`\nOverall WER: ${refWords ? ((errWords / refWords) * 100).toFixed(1) : '-'}% on ${rows.length} clips, ${refWords} words (provider: ${config.STT_DRIVER})`)

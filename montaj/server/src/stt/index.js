// Speech-to-text drivers. Each returns words [{text, start_ms, end_ms}].
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { config } from '../config.js'

async function elevenlabs(audioPath) {
  // ElevenLabs Speech-to-Text (Scribe). Check the current model id and params in their API docs.
  const form = new FormData()
  form.append('model_id', process.env.ELEVENLABS_STT_MODEL ?? 'scribe_v1')
  form.append('language_code', 'uzb')
  form.append('timestamps_granularity', 'word')
  form.append('tag_audio_events', 'false')
  form.append('file', new Blob([await readFile(audioPath)]), path.basename(audioPath))
  const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method: 'POST', headers: { 'xi-api-key': config.ELEVENLABS_API_KEY }, body: form, signal: AbortSignal.timeout(10 * 60_000),
  })
  if (!r.ok) throw new Error(`stt ${r.status}: ${(await r.text()).slice(0, 200)}`)
  const j = await r.json()
  return (j.words ?? []).filter((w) => w.type === 'word')
    .map((w) => ({ text: w.text, start_ms: Math.round(w.start * 1000), end_ms: Math.round(w.end * 1000) }))
}

// Deterministic fake for dev/tests: words spread over the clip.
const FAKE = 'Ko\'pchilik reklamaga pul sarflashdan oldin ee bitta narsani tekshirmaydi. Bugun shu shu xatoni qanday chetlab o\'tishni ko\'rsataman. Izohda reja deb yozing.'.split(' ')
async function fake(_audioPath, durationMs = 8000) {
  if (durationMs > 30_000) return fakeLong(durationMs)
  const step = Math.max(200, Math.floor((durationMs - 1200) / FAKE.length))
  return FAKE.map((text, i) => {
    const start = 300 + i * step + (i === 8 ? 600 : 0) + (i > 8 ? 600 : 0) // a pause after word 8
    return { text, start_ms: start, end_ms: start + step - 60 }
  })
}

// long recordings (podcasts): a natural pace, a short pause after each sentence, a question now and then
const SENTENCES = ["Nega ko'pchilik reklamaga pul sarflaydi?", "Chunki natijani oldindan o'lchamaydi.", "Eng katta xato 3 ta narsada.",
  "Birinchisi, mijozni bilmaslik.", "Ikkinchisi, taklif aniq emas.", "Uchinchisi, sabr yetishmaydi.", "Bilasizmi, mijoz aslida nima istaydi?",
  "U o'z muammosining yechimini istaydi.", "Shuning uchun gapni muammodan boshlang.", "Keyin bitta aniq qadamni ko'rsating."]
function fakeLong(durationMs) {
  const out = []
  let t = 500, k = 0
  while (t < durationMs - 1500) {
    for (const w of SENTENCES[k++ % SENTENCES.length].split(' ')) {
      if (t > durationMs - 1500) break
      out.push({ text: w, start_ms: t, end_ms: t + 340 }); t += 400
    }
    t += k % 4 === 0 ? 1600 : 700
  }
  return out
}

export const transcribe = config.STT_DRIVER === 'elevenlabs' ? elevenlabs : fake

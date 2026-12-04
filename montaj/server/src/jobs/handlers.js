// Background jobs. Each handler is safe to run twice (status checks + singleton keys).
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { q, one, tx } from '../db.js'
import { config } from '../config.js'
import { storage } from '../storage/index.js'
import { enqueue } from '../queue.js'
import { transcribe as stt } from '../stt/index.js'
import { segment } from '../stt/segment.js'
import { suggestClips, clipSegments } from '../services/clips.js'
import { followSpeaker } from '../render/reframe.js'
import { analyseReference, settingsFrom } from '../render/reference.js'
import { planCards } from '../ai/explainer.js'
import { normalize, extractAudio, renderStyle, musicPathFor, mapTime, probe } from '../render/ffmpeg.js'
import { toSrt } from '../services/srt.js'
import { failAndRefund } from '../services/montages.js'
import * as credits from '../services/credits.js'
import * as posts from '../services/posts.js'
import * as ideas from '../services/ideas.js'
import { notifyUser, sendReceipt, sendAdmin, sendSmm } from './notify.js'
import { alertAdmins } from '../queue.js'

const MAX_ATTEMPTS = 2
const MAX_SOURCE_MS = { reels: 3 * 60_000, youtube: 30 * 60_000, subtitle: 30 * 60_000, podcast: 90 * 60_000, blog: 10 * 60_000 }
const withDir = async (fn) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'montaj-'))
  try { return await fn(dir) } finally { await rm(dir, { recursive: true, force: true }) }
}
const loadMontage = (id) => one(`select m.*, s.slug as style_slug, s.config as style_config, s.type_code, s.credit_cost as style_cost,
                                       t.aspect from montages m join styles s on s.id=m.style_id join montage_types t on t.code=s.type_code where m.id=$1`, [id])
/** Segments re-timed onto the rendered video (after the cuts), for the .srt of a clip. */
const retime = (segs, ranges) => segs.filter((x) => !x.cut).flatMap((x) => {
  const a = mapTime(ranges, x.start_ms)
  if (a === null) return []
  const b = mapTime(ranges, x.end_ms) ?? a + (x.end_ms - x.start_ms)
  return [{ ...x, start_ms: Math.round(a), end_ms: Math.round(b) }]
})
const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
/** Vlog: clip i (in upload order) -> a kept shot of up to shotMs after a short lead-in, the rest a restorable cut. */
export function vlogSegments(durations, shotMs = 3000) {
  const out = []
  let at = 0
  durations.forEach((d, i) => {
    const lead = Math.min(400, Math.floor(d / 10)), end = Math.min(at + d, at + lead + shotMs)
    if (lead > 0) out.push({ time: mmss(at), start_ms: at, end_ms: at + lead, text: '…', cut: 'boshi' })
    out.push({ time: mmss(at + lead), start_ms: at + lead, end_ms: end, text: `${i + 1}-lavha` })
    if (at + d - end > 300) out.push({ time: mmss(end), start_ms: end, end_ms: at + d, text: `${i + 1}-lavha davomi`, cut: 'uzun lavha' })
    at += d
  })
  return out
}
const setPlan = (id, patch) => q(`update montages set edit_plan = coalesce(edit_plan,'{}'::jsonb) || $2 where id=$1 and status='rendering'`, [id, patch])

/** Retries once, then gives up: transcribe failures cost nothing; render failures are refunded. */
async function attempt(id, fn, onGiveUp) {
  try { return await fn() } catch (e) {
    const r = await one('update montages set attempts = attempts + 1 where id=$1 returning attempts', [id])
    console.error(`[job] montage ${id} attempt ${r?.attempts}:`, e.message)
    if ((r?.attempts ?? MAX_ATTEMPTS) >= MAX_ATTEMPTS) { await onGiveUp(e); return }
    throw e // pg-boss retries
  }
}

export async function transcribeJob({ montageId }) {
  const m = await loadMontage(montageId)
  if (!m || m.status !== 'transcribing') return
  await attempt(montageId, () => withDir(async (dir) => {
    const all = (await q('select * from montage_parts where montage_id=$1 order by ord', [montageId])).rows
    const parts = all.filter((p) => p.role !== 'ref'), refPart = all.find((p) => p.role === 'ref')
    const local = []
    for (const p of parts) { const f = path.join(dir, `part-${p.ord}`); await storage.download(p.file_key, f); local.push(f) }
    // a reference reel: read its caption look and pace; the user's own later choices still win
    let reference = null
    if (refPart && !m.edit_plan?.reference) {
      try {
        const f = path.join(dir, 'reference'); await storage.download(refPart.file_key, f)
        const r = await analyseReference(f)
        reference = { captions: r.captions, cutsPerMin: r.cutsPerMin, ...settingsFrom(r) }
      } catch (e) { console.error(`[job] reference for ${montageId}:`, e.message) } // a bad reference never blocks the montage
    }
    const src = path.join(dir, 'source.mp4')
    // a podcast keeps its wide frame: each clip is cropped to 9:16 later, following the speaker
    const info = await normalize(local, src, m.type_code === 'podcast' ? 'original' : m.aspect)
    const max = MAX_SOURCE_MS[m.type_code] ?? MAX_SOURCE_MS.reels
    if (info.durationMs > max) {
      await q(`update montages set status='failed', error=$2 where id=$1`, [montageId, `Video ${Math.ceil(info.durationMs / 60000)} daqiqa: bu tur uchun ${max / 60000} daqiqagacha`])
      await enqueue('notify', { montageId, kind: 'failed' })
      return
    }
    const sourceKey = `u/${m.user_id}/m/${montageId}/source.mp4`
    await storage.upload(sourceKey, src, 'video/mp4')
    if (m.type_code === 'blog') { // vlog: no speech to transcribe; each clip becomes a short shot the user can keep or cut
      const segments = vlogSegments(await Promise.all(local.map(async (f) => (await probe(f)).durationMs)), m.style_config?.shot_ms ?? 3000)
      const r = await one(`update montages set status='awaiting_approval', transcript=$2, duration_ms=$3,
                             edit_plan = coalesce(edit_plan,'{}'::jsonb) || $4 where id=$1 and status='transcribing' returning id`,
        [montageId, JSON.stringify(segments), info.durationMs, { source_key: sourceKey }])
      if (r) await enqueue('notify', { montageId, kind: 'awaiting_approval' })
      return
    }
    const audio = path.join(dir, 'audio.mp3')
    await extractAudio(src, audio)
    const words = await stt(audio, info.durationMs)
    const segments = segment(words, { minPauseMs: reference?.min_pause_ms ?? m.style_config?.min_pause_ms ?? 400 })
    const plan = { source_key: sourceKey }
    if (reference) { plan.reference = reference; if (!m.edit_plan?.caption) plan.caption = reference.caption }
    if (m.type_code === 'podcast') {
      plan.clips = suggestClips(segments)
      if (!plan.clips.length) {
        await q(`update montages set status='failed', error=$2 where id=$1`, [montageId, 'Klip uchun yetarli gap topilmadi: kamida 20 soniyalik uzluksiz suhbat kerak'])
        await enqueue('notify', { montageId, kind: 'failed' })
        return
      }
    }
    const r = await one(`update montages set status='awaiting_approval', transcript=$2, duration_ms=$3,
                           edit_plan = coalesce(edit_plan,'{}'::jsonb) || $4 where id=$1 and status='transcribing' returning id`,
      [montageId, JSON.stringify(segments), info.durationMs, plan])
    if (r) await enqueue('notify', { montageId, kind: 'awaiting_approval' })
  }), async (e) => {
    await q(`update montages set status='failed', error=$2 where id=$1 and status='transcribing'`, [montageId, `transcribe: ${e.message}`.slice(0, 500)])
    await alertAdmins(`Matnga aylantirish xatosi (montaj ${montageId.slice(0, 8)}): ${e.message}`.slice(0, 500))
    await enqueue('notify', { montageId, kind: 'failed' })
  })
}

export async function renderJob({ montageId }) {
  const claimed = await one(`update montages set status='rendering', edit_plan = coalesce(edit_plan,'{}'::jsonb) || '{"progress":0,"stage":"Tayyorlanmoqda"}'
                             where id=$1 and status in ('queued','rendering') returning id`, [montageId])
  if (!claimed) return
  const m = await loadMontage(montageId)
  // a fix re-uses the original montage's normalised source
  const sourceKey = m.edit_plan?.source_key ?? (await one(`select edit_plan->>'source_key' as k from montages where id=$1`, [m.fix_of]))?.k
  const uploaded = new Set() // keys written by this run: removed again if it gives up
  await attempt(montageId, () => withDir(async (dir) => {
    if (!sourceKey) throw new Error('source missing')
    const src = path.join(dir, 'source.mp4')
    await storage.download(sourceKey, src)
    const stage = (p) => (p < 35 ? 'Pauzalar kesilmoqda' : p < 75 ? 'Subtitr qo\'yilmoqda' : 'Ovoz va musiqa')
    const script = m.edit_plan?.script ?? 'latin'
    const base = { src, workdir: dir, aspect: m.aspect, style: { slug: m.style_slug, config: m.style_config },
      musicPath: musicPathFor(m.edit_plan?.music ?? m.style_config?.music ?? 'yoq'), script, caption: m.edit_plan?.caption,
      reframe: m.type_code === 'podcast' ? followSpeaker(src) : undefined }
    // a podcast renders each selected clip as its own video; everything else renders once
    const clips = m.type_code === 'podcast' ? (m.edit_plan?.clips ?? []).map((c, i) => ({ ...c, i })).filter((c) => c.selected) : [null]
    if (!clips.length) throw new Error('no clips selected')
    const outputs = {}
    let firstKeys = null, totalMs = 0, bytes = 0
    for (const [k, clip] of clips.entries()) {
      const segs = clip ? clipSegments(m.transcript ?? [], clip) : (m.transcript ?? [])
      const out = path.join(dir, `out-${k}.mp4`)
      if (clip && !segs.some((x) => !x.cut)) throw new Error(`clip ${clip.i + 1} has no speech left`)
      // a clip seeks close to its start instead of decoding the long source from the beginning
      // explainer style: the key moments become white cards (planned from the approved text)
      const cards = m.style_config?.explainer ? await planCards(segs) : []
      const { durationMs, ranges } = await renderStyle({ ...base, out, segments: segs, cards, seekMs: clip ? Math.max(0, clip.start_ms - 2000) : 0,
        onProgress: (p) => setPlan(montageId, { progress: Math.floor((k * 100 + p) / clips.length), stage: clips.length > 1 ? `${k + 1}/${clips.length}-klip` : stage(p) }).catch(() => {}) })
      const name = clip ? `klip-${clip.i + 1}` : 'montaj'
      const outKey = `u/${m.user_id}/m/${montageId}/${name}.mp4`
      const srtKey = `u/${m.user_id}/m/${montageId}/${clip ? `klip-${clip.i + 1}` : 'subtitr'}.srt`
      uploaded.add(outKey); uploaded.add(srtKey)
      await storage.upload(outKey, out, 'video/mp4')
      // a clip's .srt follows the clip video (cuts included); the full montage's .srt keeps the source timing, as before
      await storage.putText(srtKey, toSrt(clip ? retime(segs, ranges) : segs, script), 'application/x-subrip')
      if (clip) outputs[clip.i] = { key: outKey, srt: srtKey, ms: durationMs }
      firstKeys ??= { outKey, srtKey }
      totalMs += durationMs; bytes += (await stat(out)).size
    }
    const allKeys = [firstKeys.outKey, firstKeys.srtKey, ...Object.values(outputs).flatMap((o) => [o.key, o.srt])]
    const done = await one(`update montages set status='done', output_key=$2, srt_key=$3, finished_at=now(), expires_at=now() + interval '7 days',
               edit_plan = coalesce(edit_plan,'{}'::jsonb) || $4 where id=$1 and status='rendering' returning id`,
      [montageId, firstKeys.outKey, firstKeys.srtKey, { progress: 100, stage: 'Tayyor', output_ms: totalMs, output_bytes: bytes, ...(clips[0] ? { outputs } : {}) }])
    if (!done) { // timed out and refunded meanwhile: do not hand out the video as well
      await Promise.allSettled([...new Set(allKeys)].map((key) => storage.remove(key)))
      return
    }
    await enqueue('notify', { montageId, kind: 'done' })
  }), async (e) => {
    await Promise.allSettled([...uploaded].map((key) => storage.remove(key))) // no orphan clips from a failed run
    await failAndRefund(montageId, `render: ${e.message}`)
    await alertAdmins(`Montaj chiqmadi, kredit qaytarildi (montaj ${montageId.slice(0, 8)}): ${e.message}`.slice(0, 500))
    await enqueue('notify', { montageId, kind: 'failed' })
  })
}

export async function notifyJob({ montageId, paymentId, kind, text, userId, drafts, reels }) {
  if (!config.TELEGRAM_BOT_TOKEN) return
  if (kind === 'admin') return sendAdmin(text)
  if (kind === 'smm') {
    const u = await one('select telegram_id, language from users where id=$1', [userId])
    if (u?.telegram_id) await sendSmm(u, { drafts, reels })
    return
  }
  if (kind === 'payment') {
    // only for a payment that really is paid (the job may outlive a rolled-back transaction)
    const p = await one(`select p.id, p.amount_tiyin, p.provider, k.name as package_name, u.telegram_id, u.language, l.granted as credits, l.expires_at,
                                (select coalesce(sum(remaining),0)::int from credit_lots x where x.user_id=p.user_id and x.kind='montage'
                                   and x.remaining>0 and (x.expires_at is null or x.expires_at>now())) as balance
                         from payments p join packages k on k.id=p.package_id join users u on u.id=p.user_id
                         left join credit_lots l on l.payment_id=p.id where p.id=$1 and p.status='paid'`, [paymentId])
    if (p?.telegram_id) await sendReceipt(p)
    return
  }
  const m = await one(`select m.*, u.telegram_id, u.language, s.name as style_name, s.slug as style_slug, s.config as style_config, s.credit_cost as style_cost, s.cost_unit, m.edit_plan->>'title' as title
                       from montages m join users u on u.id=m.user_id join styles s on s.id=m.style_id where m.id=$1`, [montageId])
  if (!m?.telegram_id || !config.TELEGRAM_BOT_TOKEN) return
  await notifyUser(m, kind)
}

// ---- crons -------------------------------------------------------------------------------
export async function expireCreditsJob() { await tx((c) => credits.expireLots(c)) }

export async function cleanupFilesJob() {
  await cleanupPostMediaJob()
  const rows = (await q(`select m.id, m.output_key, m.srt_key, m.edit_plan->>'source_key' as source_key, m.edit_plan->'outputs' as outputs, m.status,
                                array(select file_key from montage_parts p where p.montage_id=m.id) as parts
                         from montages m
                         where (m.status='done' and m.expires_at < now())
                            or (m.status in ('failed','cancelled') and m.updated_at < now() - interval '7 days')
                         limit 500`)).rows
  for (const r of rows) {
    // parts can be shared with a fix: only delete when no live montage still points at them
    const shared = await one(`select 1 from montage_parts p join montages m on m.id=p.montage_id
                              where p.file_key = any($1) and m.id <> $2 and m.status not in ('expired','failed','cancelled') limit 1`, [r.parts, r.id])
    const clipKeys = Object.values(r.outputs ?? {}).flatMap((o) => [o.key, o.srt])
    const keys = [...new Set([r.output_key, r.srt_key, ...clipKeys, ...(shared ? [] : [r.source_key, ...r.parts])])].filter(Boolean)
    await Promise.allSettled(keys.map((k) => storage.remove(k)))
    await q(`update montages set status = case when status='done' then 'expired' else status end, output_key=null, srt_key=null, edit_plan = edit_plan - 'outputs' where id=$1`, [r.id])
  }
}

/** Carousel slides of posts that are finished with (published, cancelled or failed 30+ days ago) are removed. */
export async function cleanupPostMediaJob() {
  const rows = (await q(`select id, media from posts where kind='carousel' and status in ('published','cancelled','failed')
                         and updated_at < now() - interval '30 days' and media <> '[]'::jsonb limit 500`)).rows
  for (const r of rows) {
    await Promise.allSettled(r.media.map((m) => storage.remove(m.key)))
    await q(`update posts set media='[]'::jsonb where id=$1`, [r.id])
  }
}

export async function stuckMontagesJob() {
  const stuck = (await q(`select id from montages where status='rendering' and updated_at < now() - interval '30 minutes'`)).rows
  for (const { id } of stuck) {
    await failAndRefund(id, 'render timeout'); await enqueue('notify', { montageId: id, kind: 'failed' })
    await alertAdmins(`Montaj 30 daqiqadan oshdi, to'xtatildi va kredit qaytarildi (montaj ${id.slice(0, 8)})`)
  }
  await q(`update montages set status='cancelled', error='upload not finished' where status='uploading' and created_at < now() - interval '6 hours'`)
  await q(`update montages set status='failed', error='transcribe timeout' where status='transcribing' and updated_at < now() - interval '1 hour'`)
}

export async function publishPostsJob() { await posts.publishDue() }
export async function refreshTokensJob() { await posts.refreshTokens() }
export async function autopilotJob() {
  for (const r of await ideas.autopilot()) if (r.drafts || r.reels) await enqueue('notify', { kind: 'smm', userId: r.userId, drafts: r.drafts, reels: r.reels })
}

export const HANDLERS = {
  transcribe: transcribeJob, render: renderJob, notify: notifyJob,
  'expire-credits': expireCreditsJob, 'cleanup-files': cleanupFilesJob, 'stuck-montages': stuckMontagesJob, 'publish-posts': publishPostsJob, 'refresh-ig-tokens': refreshTokensJob, 'smm-autopilot': autopilotJob,
}

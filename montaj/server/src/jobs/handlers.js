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
import { normalize, extractAudio, renderStyle, musicPathFor } from '../render/ffmpeg.js'
import { toSrt } from '../services/srt.js'
import { failAndRefund } from '../services/montages.js'
import * as credits from '../services/credits.js'
import { notifyUser, sendReceipt, sendAdmin } from './notify.js'
import { alertAdmins } from '../queue.js'

const MAX_ATTEMPTS = 2
const MAX_SOURCE_MS = { reels: 3 * 60_000, youtube: 30 * 60_000, subtitle: 30 * 60_000 }
const withDir = async (fn) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'montaj-'))
  try { return await fn(dir) } finally { await rm(dir, { recursive: true, force: true }) }
}
const loadMontage = (id) => one(`select m.*, s.slug as style_slug, s.config as style_config, s.type_code, s.credit_cost as style_cost,
                                       t.aspect from montages m join styles s on s.id=m.style_id join montage_types t on t.code=s.type_code where m.id=$1`, [id])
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
    const parts = (await q('select * from montage_parts where montage_id=$1 order by ord', [montageId])).rows
    const local = []
    for (const p of parts) { const f = path.join(dir, `part-${p.ord}`); await storage.download(p.file_key, f); local.push(f) }
    const src = path.join(dir, 'source.mp4')
    const info = await normalize(local, src, m.aspect)
    const max = MAX_SOURCE_MS[m.type_code] ?? MAX_SOURCE_MS.reels
    if (info.durationMs > max) {
      await q(`update montages set status='failed', error=$2 where id=$1`, [montageId, `Video ${Math.ceil(info.durationMs / 60000)} daqiqa: bu tur uchun ${max / 60000} daqiqagacha`])
      await enqueue('notify', { montageId, kind: 'failed' })
      return
    }
    const sourceKey = `u/${m.user_id}/m/${montageId}/source.mp4`
    await storage.upload(sourceKey, src, 'video/mp4')
    const audio = path.join(dir, 'audio.mp3')
    await extractAudio(src, audio)
    const words = await stt(audio, info.durationMs)
    const segments = segment(words, { minPauseMs: m.style_config?.min_pause_ms ?? 400 })
    const r = await one(`update montages set status='awaiting_approval', transcript=$2, duration_ms=$3,
                           edit_plan = coalesce(edit_plan,'{}'::jsonb) || $4 where id=$1 and status='transcribing' returning id`,
      [montageId, JSON.stringify(segments), info.durationMs, { source_key: sourceKey }])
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
  await attempt(montageId, () => withDir(async (dir) => {
    if (!sourceKey) throw new Error('source missing')
    const src = path.join(dir, 'source.mp4')
    await storage.download(sourceKey, src)
    const out = path.join(dir, 'out.mp4')
    const stage = (p) => (p < 35 ? 'Pauzalar kesilmoqda' : p < 75 ? 'Subtitr qo\'yilmoqda' : 'Ovoz va musiqa')
    const { durationMs } = await renderStyle({
      src, out, workdir: dir, aspect: m.aspect, segments: m.transcript ?? [],
      style: { slug: m.style_slug, config: m.style_config }, musicPath: musicPathFor(m.edit_plan?.music ?? m.style_config?.music ?? 'yoq'), script: m.edit_plan?.script ?? 'latin', caption: m.edit_plan?.caption,
      onProgress: (p) => setPlan(montageId, { progress: p, stage: stage(p) }).catch(() => {}),
    })
    const outKey = `u/${m.user_id}/m/${montageId}/montaj.mp4`
    const srtKey = `u/${m.user_id}/m/${montageId}/subtitr.srt`
    await storage.upload(outKey, out, 'video/mp4')
    await storage.putText(srtKey, toSrt(m.transcript ?? [], m.edit_plan?.script ?? 'latin'), 'application/x-subrip')
    const size = (await stat(out)).size
    const done = await one(`update montages set status='done', output_key=$2, srt_key=$3, finished_at=now(), expires_at=now() + interval '7 days',
               edit_plan = coalesce(edit_plan,'{}'::jsonb) || $4 where id=$1 and status='rendering' returning id`,
      [montageId, outKey, srtKey, { progress: 100, stage: 'Tayyor', output_ms: durationMs, output_bytes: size }])
    if (!done) { // timed out and refunded meanwhile: do not hand out the video as well
      await Promise.allSettled([storage.remove(outKey), storage.remove(srtKey)])
      return
    }
    await enqueue('notify', { montageId, kind: 'done' })
  }), async (e) => {
    await failAndRefund(montageId, `render: ${e.message}`)
    await alertAdmins(`Montaj chiqmadi, kredit qaytarildi (montaj ${montageId.slice(0, 8)}): ${e.message}`.slice(0, 500))
    await enqueue('notify', { montageId, kind: 'failed' })
  })
}

export async function notifyJob({ montageId, paymentId, kind, text }) {
  if (!config.TELEGRAM_BOT_TOKEN) return
  if (kind === 'admin') return sendAdmin(text)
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
  const rows = (await q(`select m.id, m.output_key, m.srt_key, m.edit_plan->>'source_key' as source_key, m.status,
                                array(select file_key from montage_parts p where p.montage_id=m.id) as parts
                         from montages m
                         where (m.status='done' and m.expires_at < now())
                            or (m.status in ('failed','cancelled') and m.updated_at < now() - interval '7 days')
                         limit 500`)).rows
  for (const r of rows) {
    // parts can be shared with a fix: only delete when no live montage still points at them
    const shared = await one(`select 1 from montage_parts p join montages m on m.id=p.montage_id
                              where p.file_key = any($1) and m.id <> $2 and m.status not in ('expired','failed','cancelled') limit 1`, [r.parts, r.id])
    const keys = [r.output_key, r.srt_key, ...(shared ? [] : [r.source_key, ...r.parts])].filter(Boolean)
    await Promise.allSettled(keys.map((k) => storage.remove(k)))
    await q(`update montages set status = case when status='done' then 'expired' else status end, output_key=null, srt_key=null where id=$1`, [r.id])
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

export const HANDLERS = {
  transcribe: transcribeJob, render: renderJob, notify: notifyJob,
  'expire-credits': expireCreditsJob, 'cleanup-files': cleanupFilesJob, 'stuck-montages': stuckMontagesJob,
}

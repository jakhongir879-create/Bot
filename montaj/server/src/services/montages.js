import { randomUUID } from 'node:crypto'
import { q, one, tx } from '../db.js'
import { bad, notFound, conflict } from '../errors.js'
import { storage } from '../storage/index.js'
import { enqueue } from '../queue.js'
import * as credits from './credits.js'

export const LIMITS = { active: 3, perDay: 20, maxBytes: 500 * 1024 * 1024 }
const ACTIVE = `('uploading','transcribing','awaiting_approval','queued','rendering')`
const EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' }

/** Price of a montage: per video, or per started minute of the source (subtitles only). */
export const selectedClips = (m) => (m.edit_plan?.clips ?? []).filter((c) => c.selected)
/** Price at approval: per video, per started minute, or per selected clip. */
export function priceOf(cost, unit, durationMs, clips = 1) {
  if (unit === 'clip') return cost * clips
  if (unit !== 'minute') return cost
  return cost * Math.max(1, Math.ceil((durationMs ?? 0) / 60_000))
}

export function toPublic(m) {
  if (!m) return m
  return {
    id: m.id, status: m.status, title: m.title, styleId: m.style_id, styleSlug: m.style_slug, styleName: m.style_name,
    type: m.type_code, cost: m.credit_cost ?? priceOf(m.style_cost, m.cost_unit, m.duration_ms, selectedClips(m).length), costUnit: m.cost_unit, charged: m.credits_charged, transcript: m.transcript,
    progress: m.progress ?? null, stage: m.stage ?? null, error: m.status === 'failed' ? 'Montaj chiqmadi, kredit qaytarildi' : null,
    fixOf: m.fix_of, createdAt: m.created_at, approvedAt: m.approved_at, durationMs: m.duration_ms, parts: m.parts_count ?? undefined,
    finishedAt: m.finished_at, expiresAt: m.expires_at, hasOutput: !!m.output_key, hasSrt: !!m.srt_key, script: m.edit_plan?.script ?? 'latin', caption: { look: 'klassik', pos: 'past', size: 'm', on: !['dars', 'vlog'].includes(m.style_slug), ...(m.edit_plan?.caption ?? {}) },
    music: m.edit_plan?.music ?? m.style_config?.music ?? 'yoq',
    reference: m.edit_plan?.reference ? { captions: m.edit_plan.reference.captions, cutsPerMin: m.edit_plan.reference.cutsPerMin } : null,
    clips: m.edit_plan?.clips?.map(({ start_ms, end_ms, title, text, selected }, i) => ({ i, start_ms, end_ms, title, text, selected: !!selected,
      ready: !!m.edit_plan?.outputs?.[i] })),
  }
}

const SELECT = `select m.*, s.slug as style_slug, s.config as style_config, s.name as style_name, s.credit_cost as style_cost, s.cost_unit, s.type_code,
                       m.edit_plan->>'title' as title, (m.edit_plan->>'progress')::int as progress, m.edit_plan->>'stage' as stage
                from montages m join styles s on s.id = m.style_id`

export async function getOwned(userId, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound('Montaj topilmadi')
  const m = await one(`${SELECT} where m.id=$1 and m.user_id=$2`, [id, userId])
  if (!m) throw notFound('Montaj topilmadi') // another user's montage looks exactly like a missing one
  return m
}
export async function list(userId) {
  return (await q(`${SELECT} where m.user_id=$1 and m.created_at > now() - interval '30 days' order by m.created_at desc limit 100`, [userId])).rows
}

/** Draft + upload URLs. parts: [{role, media, mime, size, name}] */
export async function create(userId, { styleSlug, parts, channel = 'web', title }) {
  const style = await one(`select s.* from styles s join montage_types t on t.code=s.type_code where s.slug=$1 and s.is_active and t.is_active`, [styleSlug])
  if (!style) throw bad('bad_style', 'Bu uslub mavjud emas')
  // several clips only for a vlog (up to 10); otherwise hook + main + CTA at most, plus one reference
  if (parts.filter((p) => p.role !== 'ref').length > (style.type_code === 'blog' ? 10 : 3)) throw bad('too_many_parts', 'Juda ko\'p fayl')
  for (const p of parts) {
    if (!EXT[p.mime]) throw bad('bad_type', 'Faqat MP4/MOV video yoki ovozli xabar')
    if (p.media === 'voice' && !style.supports_voice) throw bad('no_voice', 'Bu uslub ovozli xabar bilan ishlamaydi')
    if (p.size > LIMITS.maxBytes) throw bad('too_large', 'Fayl 500 MB dan katta')
  }
  return tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [userId]) // limits are race-free per user
    const lim = (await c.query(`select count(*) filter (where status in ${ACTIVE})::int as active,
                                     count(*) filter (where created_at > now() - interval '24 hours' and fix_of is null)::int as day
                                from montages where user_id=$1`, [userId])).rows[0]
    if (lim.active >= LIMITS.active) throw conflict('limit_active', `Bir vaqtda ${LIMITS.active} tagacha montaj. Birortasi tugashini kuting.`)
    if (lim.day >= LIMITS.perDay) throw conflict('limit_day', `Bir kunda ${LIMITS.perDay} tagacha video. Ertaga davom eting.`)
    const id = randomUUID()
    const lang = (await c.query('select language from users where id=$1', [userId])).rows[0]?.language
    await c.query(`insert into montages (id, user_id, style_id, source_channel, status, edit_plan) values ($1,$2,$3,$4,'uploading',$5)`,
      [id, userId, style.id, channel, { title: (title ?? parts[0]?.name ?? 'video').replace(/\.[^.]+$/, '').slice(0, 80),
        script: lang === 'uz_cyrl' ? 'cyrillic' : 'latin' }])
    const uploads = []
    for (const [i, p] of parts.entries()) {
      const key = `u/${userId}/m/${id}/part-${i}.${EXT[p.mime]}`
      await c.query(`insert into montage_parts (montage_id, ord, role, media, file_key, mime, size_bytes) values ($1,$2,$3,$4,$5,$6,$7)`,
        [id, i, p.role ?? 'main', p.media ?? 'video', key, p.mime, p.size])
      uploads.push({ ord: i, url: await storage.putUrl(key, p.mime, p.size), method: 'PUT', headers: { 'content-type': p.mime } })
    }
    return { id, uploads }
  })
}

export async function markUploaded(userId, id) {
  const m = await getOwned(userId, id)
  if (m.status !== 'uploading') return m
  const parts = (await q('select * from montage_parts where montage_id=$1 order by ord', [id])).rows
  for (const p of parts) {
    const h = await storage.head(p.file_key)
    if (!h) throw bad('not_uploaded', 'Fayl hali yuklanmagan')
    if (h.size > LIMITS.maxBytes) throw bad('too_large', 'Fayl juda katta')
  }
  const r = await one(`update montages set status='transcribing' where id=$1 and status='uploading' returning id`, [id])
  if (r) await enqueue('transcribe', { montageId: id }, { singletonKey: `tr-${id}` })
  return getOwned(userId, id)
}

/** Caption options chosen on S06 (before approval only). */
export async function setOptions(userId, id, { script, caption, music, clips }) {
  const patch = { ...(script ? { script } : {}), ...(caption ? { caption } : {}), ...(music ? { music } : {}) }
  if (clips) { // indexes of the suggested clips to render
    const m = await getOwned(userId, id)
    const all = m.edit_plan?.clips ?? []
    if (!all.length || clips.some((i) => i >= all.length)) throw bad('bad_clips', 'Bunday klip yo\'q')
    // a re-edit is priced as a fix, so it may only re-render clips that were already paid for
    if (m.fix_of && clips.some((i) => !all[i].paid)) throw bad('fix_clips', 'Qayta montajda faqat oldin tanlangan kliplarni qayta qilish mumkin. Yangi klip uchun podkastni qayta yuklang.')
    patch.clips = all.map((c, i) => ({ ...c, selected: clips.includes(i) }))
  }
  const r = await one(`update montages set edit_plan = coalesce(edit_plan,'{}'::jsonb) || $3 where id=$1 and user_id=$2 and status='awaiting_approval' returning id`,
    [id, userId, patch])
  if (!r) throw conflict('state', 'Sozlamani endi o\'zgartirib bo\'lmaydi')
  return getOwned(userId, id)
}

export async function saveTranscript(userId, id, transcript) {
  const r = await one(`update montages set transcript=$3 where id=$1 and user_id=$2 and status='awaiting_approval' returning id`, [id, userId, JSON.stringify(transcript)])
  if (!r) throw conflict('state', 'Matnni endi o\'zgartirib bo\'lmaydi')
  return getOwned(userId, id)
}

/** Charges credits and queues the render. Idempotent: a second call returns the montage unchanged. */
export async function approve(userId, id) {
  const res = await tx(async (c) => {
    const m = (await c.query(`select m.*, s.credit_cost, s.cost_unit from montages m join styles s on s.id=m.style_id
                              where m.id=$1 and m.user_id=$2 for update of m`, [id, userId])).rows[0]
    if (!m) throw notFound('Montaj topilmadi')
    if (m.status !== 'awaiting_approval') return { queued: false }
    const { priority } = await credits.balance(c, userId)
    m.credit_cost = priceOf(m.credit_cost, m.cost_unit, m.duration_ms, selectedClips(m).length)
    if (m.cost_unit === 'clip' && !selectedClips(m).length) throw bad('no_clips', 'Kamida bitta klipni tanlang')
    const empty = selectedClips(m).find((cl) => !(m.transcript ?? []).some((x) => !x.cut && x.end_ms > cl.start_ms && x.start_ms < cl.end_ms))
    if (empty) throw bad('empty_clip', 'Tanlangan klipda gap qolmadi: undagi hamma bo\'lak kesilgan. Klipni olib tashlang yoki bo\'lakni qaytaring.')
    if (m.fix_of) {
      await c.query('select id from montages where id=$1 for update', [m.fix_of]) // serialise re-edits of one video
      m.credit_cost = await fixPrice(c, m.fix_of, id)
    }
    await credits.charge(c, userId, m.credit_cost, { montageId: id })
    const text = (m.transcript ?? []).filter((s) => !s.cut).map((s) => s.text).join(' ')
    await c.query(`update montages set status='queued', credit_cost=$2, credits_charged=$2, approved_text=$3, approved_at=now(), priority=$4, attempts=0
                   where id=$1`, [id, m.credit_cost, text, priority])
    return { queued: true, priority }
  })
  if (res.queued) await enqueue('render', { montageId: id }, { priority: res.priority, singletonKey: `rd-${id}`, retryLimit: 1, expireInSeconds: 1800 })
  return getOwned(userId, id)
}

export async function cancel(userId, id) {
  const r = await one(`update montages set status='cancelled' where id=$1 and user_id=$2 and status in ('uploading','transcribing','awaiting_approval') returning id`, [id, userId])
  if (!r) throw conflict('state', 'Montaj boshlangan, bekor qilib bo\'lmaydi')
}

export const FIX_COST = 10
// The price of a re-edit: the first approved re-edit of a video is free, later ones cost FIX_COST.
async function fixPrice(c, parentId, selfId = null) {
  const r = await c.query(`select count(*)::int as n from montages where fix_of=$1 and approved_at is not null and id <> coalesce($2::uuid, '00000000-0000-0000-0000-000000000000')`, [parentId, selfId])
  return r.rows[0].n === 0 ? 0 : FIX_COST
}

/** Re-edit a finished video: opens a copy at the text-approval step (S06). Nothing is charged until it is approved. */
export async function requestFix(userId, id) {
  const newId = await tx(async (c) => {
    const m = (await c.query(`select * from montages where id=$1 and user_id=$2 for update`, [id, userId])).rows[0]
    if (!m) throw notFound('Montaj topilmadi')
    if (m.status !== 'done') throw conflict('state', 'Faqat tayyor videoni qayta montaj qilish mumkin')
    const open = await c.query(`select id from montages where fix_of=$1 and status='awaiting_approval' limit 1`, [id])
    if (open.rows[0]) return open.rows[0].id // one open re-edit at a time: reuse it
    const newId = randomUUID()
    const { source_key, title, script, caption, music, clips } = m.edit_plan ?? {}
    await c.query(`insert into montages (id, user_id, style_id, source_channel, status, transcript, duration_ms, edit_plan, credit_cost, fix_of)
                   values ($1,$2,$3,$4,'awaiting_approval',$5,$6,$7,$8,$9)`,
      [newId, userId, m.style_id, m.source_channel, JSON.stringify(m.transcript), m.duration_ms,
       { source_key, script, caption, music, clips: clips?.map((x) => ({ ...x, paid: !!x.selected })), title: `${(title ?? 'video').replace(/ \(qayta\)$/, '')} (qayta)` }, await fixPrice(c, id), id])
    await c.query(`insert into montage_parts (montage_id, ord, role, media, file_key, mime, size_bytes, duration_ms)
                   select $2, ord, role, media, file_key, mime, size_bytes, duration_ms from montage_parts where montage_id=$1`, [id, newId])
    return newId
  })
  return getOwned(userId, newId)
}

/** Called by the render worker when it gives up. Refund + failed, once. */
export async function failAndRefund(id, reason) {
  return tx(async (c) => {
    const m = (await c.query(`select * from montages where id=$1 for update`, [id])).rows[0]
    if (!m || m.status === 'failed') return null
    await credits.refundMontage(c, id)
    await c.query(`update montages set status='failed', error=$2, credits_charged=0 where id=$1`, [id, String(reason).slice(0, 500)])
    return m
  })
}

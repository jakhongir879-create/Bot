// SMM post queue: drafts from finished montages (or generated carousels) -> approved with one tap ->
// published now or at the next free weekly slot ("cycle") -> the publish job posts them to Instagram.
import { q, one, tx } from '../db.js'
import { bad, notFound, conflict } from '../errors.js'
import { storage } from '../storage/index.js'
import { instagram } from '../social/instagram.js'
import { seal, open } from '../social/crypto.js'
import { renderCarousel } from '../render/carousel.js'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

const TZ_MIN = 5 * 60 // Asia/Tashkent is UTC+5 all year
export const toPublic = (p) => p && ({
  id: p.id, kind: p.kind, status: p.status, montageId: p.montage_id, clip: p.clip, caption: p.caption,
  media: (p.media ?? []).map((m) => ({ type: m.type })), scheduledAt: p.scheduled_at, publishedAt: p.published_at,
  permalink: p.permalink, error: p.status === 'failed' ? p.error : null, createdAt: p.created_at,
})

/* ---- account --------------------------------------------------------------------------- */
export async function account(userId) {
  const a = await one('select ig_user_id, username, token_expires_at, connected_at from ig_accounts where user_id=$1', [userId])
  return a ? { connected: true, username: a.username, expiresAt: a.token_expires_at } : { connected: false }
}
export async function saveAccount(userId, { igUserId, username, token, expiresIn }) {
  await q(`insert into ig_accounts (user_id, ig_user_id, username, token_enc, token_expires_at) values ($1,$2,$3,$4, now() + make_interval(secs => $5))
           on conflict (user_id) do update set ig_user_id=excluded.ig_user_id, username=excluded.username, token_enc=excluded.token_enc,
             token_expires_at=excluded.token_expires_at, connected_at=now()`, [userId, igUserId, username, seal(token), expiresIn ?? 60 * 86400])
}
export const disconnect = (userId) => q('delete from ig_accounts where user_id=$1', [userId])

/* ---- slots ("cycles") ------------------------------------------------------------------ */
export async function getSlots(userId) {
  return (await q('select dow, minute from post_slots where user_id=$1 order by dow, minute', [userId])).rows
}
export async function setSlots(userId, slots) {
  await tx(async (c) => {
    await c.query('delete from post_slots where user_id=$1', [userId])
    for (const s of slots) await c.query('insert into post_slots (user_id, dow, minute) values ($1,$2,$3) on conflict do nothing', [userId, s.dow, s.minute])
  })
  return getSlots(userId)
}
/** The next weekly slot after `after` that no other scheduled post of this user takes; null when no slots are set.
 * Every slot of the coming year taken: throws (never falls back to "now"). */
export async function nextFreeSlot(userId, after = new Date(Date.now() + 5 * 60_000), c = { query: q }) {
  const slots = (await c.query('select dow, minute from post_slots where user_id=$1 order by dow, minute', [userId])).rows
  if (!slots.length) return null
  const taken = new Set((await c.query(`select scheduled_at from posts where user_id=$1 and status in ('scheduled','publishing') and scheduled_at >= $2`, [userId, after]))
    .rows.map((r) => Math.floor(new Date(r.scheduled_at).getTime() / 60_000)))
  const local = new Date(after.getTime() + TZ_MIN * 60_000) // shift so getUTC* reads Tashkent wall time
  const day0 = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  for (let d = 0; d < 7 * 53; d++) {
    const dayStart = day0 + d * 86_400_000, dow = new Date(dayStart).getUTCDay()
    for (const s of slots) {
      if (s.dow !== dow) continue
      const at = dayStart + s.minute * 60_000 - TZ_MIN * 60_000 // back to UTC
      if (at < after.getTime() || taken.has(Math.floor(at / 60_000))) continue
      return new Date(at)
    }
  }
  throw conflict('no_slot', 'Jadvaldagi barcha vaqtlar band: yangi vaqt qo\'shing yoki «Hozir chiqarish»ni tanlang')
}

/* ---- posts ----------------------------------------------------------------------------- */
export async function list(userId) {
  return (await q('select * from posts where user_id=$1 order by coalesce(scheduled_at, created_at) desc limit 100', [userId])).rows
}
async function owned(userId, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound('Post topilmadi')
  const p = await one('select * from posts where id=$1 and user_id=$2', [id, userId])
  if (!p) throw notFound('Post topilmadi')
  return p
}
export const get = owned

/** A reel draft from a finished montage (or one podcast clip). */
export async function fromMontage(userId, montageId, { clip = null, caption } = {}) {
  if (!/^[0-9a-f-]{36}$/i.test(montageId)) throw notFound('Montaj topilmadi')
  const m = await one(`select m.id, m.status, m.output_key, m.edit_plan from montages m where m.id=$1 and m.user_id=$2`, [montageId, userId])
  if (!m) throw notFound('Montaj topilmadi')
  if (m.status !== 'done') throw conflict('state', 'Video hali tayyor emas')
  // a podcast's "whole video" is its first ready clip: store it with its index so web and bot see one post
  const outputs = m.edit_plan?.outputs
  if (clip === null && outputs && Object.keys(outputs).length) clip = Math.min(...Object.keys(outputs).map(Number))
  const key = clip === null ? m.output_key : outputs?.[clip]?.key
  if (!key) throw notFound('Bunday klip yo\'q')
  const existing = await one(`select * from posts where user_id=$1 and montage_id=$2 and clip is not distinct from $3 and status <> 'cancelled' order by created_at desc limit 1`, [userId, montageId, clip])
  if (existing) return existing // one post per video: tapping twice does not post twice
  const title = (m.edit_plan?.title ?? '').replace(/ \(qayta\)$/, '')
  return one(`insert into posts (user_id, kind, montage_id, clip, caption, media) values ($1,'reel',$2,$3,$4,$5) returning *`,
    [userId, montageId, clip, (caption ?? title).slice(0, 2200), JSON.stringify([{ key, type: 'video' }])])
}

/** Draws the slides, stores them and opens a carousel draft with a caption built from the points. */
export async function createCarousel(userId, { title, slides, theme = 'oq', handle, cta, caption, lang = 'uz' }) {
  const acc = await one('select username from ig_accounts where user_id=$1', [userId])
  const at = handle ?? (acc?.username ? `@${acc.username}` : '')
  const dir = await mkdtemp(path.join(tmpdir(), 'car-'))
  try {
    const files = await renderCarousel({ title, slides, theme, handle: at, cta, lang, workdir: dir })
    const id = randomUUID(), keys = []
    for (const [i, f] of files.entries()) {
      const key = `u/${userId}/c/${id}/slide-${String(i + 1).padStart(2, '0')}.jpg`
      await storage.upload(key, f, 'image/jpeg'); keys.push(key)
    }
    const text = caption ?? [title, '', ...slides.map((s, i) => `${i + 1}. ${s.title || s.text}`), '', cta || "Foydali bo'lsa, saqlab qo'ying 📌"].join('\n')
    return carouselDraft(userId, { keys, caption: text })
  } finally { await rm(dir, { recursive: true, force: true }) }
}

/** A carousel draft from images already in storage. */
export async function carouselDraft(userId, { keys, caption = '' }) {
  if (keys.length < 2 || keys.length > 10) throw bad('bad_carousel', 'Carousel 2–10 ta rasmdan iborat bo\'ladi')
  return one(`insert into posts (user_id, kind, caption, media) values ($1,'carousel',$2,$3) returning *`,
    [userId, caption.slice(0, 2200), JSON.stringify(keys.map((key) => ({ key, type: 'image' })))])
}

export async function setCaption(userId, id, caption) {
  const r = await one(`update posts set caption=$3, updated_at=now() where id=$1 and user_id=$2 and status in ('draft','failed') returning *`, [id, userId, caption.slice(0, 2200)])
  if (!r) throw conflict('state', 'Chiqarilgan yoki navbatdagi postni o\'zgartirib bo\'lmaydi')
  return r
}

/** One tap: when = 'now' | 'slot' (next free weekly slot) | ISO time. Needs a connected Instagram account. */
export async function approve(userId, id, when = 'slot') {
  await owned(userId, id) // someone else's post reads as missing, before anything else
  if (!(await account(userId)).connected) throw conflict('no_instagram', 'Avval Instagram akkauntini ulang')
  return tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`slots:${userId}`]) // two approvals never take the same slot
    const p = (await c.query('select * from posts where id=$1 and user_id=$2 for update', [id, userId])).rows[0]
    if (!p) throw notFound('Post topilmadi')
    if (!['draft', 'failed'].includes(p.status)) return p
    let at = new Date()
    if (when === 'slot') at = (await nextFreeSlot(userId, undefined, c)) ?? new Date()
    else if (when !== 'now') {
      at = new Date(when)
      if (Number.isNaN(at.getTime()) || at < new Date(Date.now() - 60_000)) throw bad('bad_time', 'Vaqt noto\'g\'ri')
    }
    // the montage's video must outlive the slot (montages are cleaned up 7 days after they finish)
    if (p.montage_id) await c.query(`update montages set expires_at = greatest(expires_at, $2::timestamptz + interval '2 days') where id=$1`, [p.montage_id, at])
    return (await c.query(`update posts set status='scheduled', scheduled_at=$3, error=null, attempts=0, ig_container_id=null, publish_requested_at=null, updated_at=now()
                           where id=$1 and user_id=$2 returning *`, [id, userId, at])).rows[0]
  })
}

export async function cancel(userId, id) {
  const r = await one(`update posts set status='cancelled', updated_at=now() where id=$1 and user_id=$2 and status in ('draft','scheduled','failed') returning *`, [id, userId])
  if (!r) throw conflict('state', 'Bu postni endi bekor qilib bo\'lmaydi')
  return r
}

/* ---- publishing (job) ------------------------------------------------------------------ */
const MAX_ATTEMPTS = 3
const markPublished = (id, r = {}) => q(`update posts set status='published', published_at=now(), ig_media_id=coalesce($2, ig_media_id), permalink=coalesce($3, permalink),
                                         error=null, updated_at=now() where id=$1`, [id, r.mediaId ?? null, r.permalink ?? null])
const UNSURE = 'Instagram javob bermadi: post chiqqan bo\'lishi mumkin. Instagramda tekshiring; chiqmagan bo\'lsa, qayta tasdiqlang.'

/**
 * Publishes due posts (each row claimed with skip locked). Before media_publish the post records its container and
 * publish_requested_at: once that is set, a failure is never retried blindly (Instagram may have posted it);
 * the container status decides, otherwise the post is marked failed with a "check Instagram" note.
 */
export async function publishDue({ limit = 10 } = {}) {
  await sweepStuck()
  const due = (await q(`update posts set status='publishing', attempts=attempts+1, updated_at=now()
                        where id in (select id from posts where status='scheduled' and scheduled_at <= now() order by scheduled_at limit $1 for update skip locked)
                        returning *`, [limit])).rows
  for (const p of due) {
    let requested = false, acc = null, token = null
    try {
      acc = await one('select * from ig_accounts where user_id=$1', [p.user_id])
      if (!acc) throw Object.assign(new Error('Instagram akkaunti ulanmagan'), { final: true })
      token = open(acc.token_enc)
      const urls = await Promise.all(p.media.map((m) => storage.getUrl(m.key)))
      const hooks = {
        onContainer: (cid) => q(`update posts set ig_container_id=$2, updated_at=now() where id=$1`, [p.id, cid]),
        beforePublish: async () => { requested = true; await q(`update posts set publish_requested_at=now(), updated_at=now() where id=$1`, [p.id]) },
      }
      const args = { igUserId: acc.ig_user_id, token, caption: p.caption, containerId: p.ig_container_id ?? undefined, hooks }
      const r = p.kind === 'reel' ? await instagram.publishReel({ ...args, videoUrl: urls[0] }) : await instagram.publishCarousel({ ...args, imageUrls: urls })
      await markPublished(p.id, r)
    } catch (e) {
      if (requested) { // media_publish was sent: find out instead of posting again
        const cur = await one('select ig_container_id from posts where id=$1', [p.id])
        const st = cur?.ig_container_id ? await instagram.containerStatus(cur.ig_container_id, token).catch(() => null) : null
        if (st === 'PUBLISHED') { await markPublished(p.id); continue }
        await q(`update posts set status='failed', error=$2, updated_at=now() where id=$1`, [p.id, UNSURE])
        continue
      }
      const final = e.final || p.attempts >= MAX_ATTEMPTS
      await q(`update posts set status=$2, error=$3, ig_container_id=null, scheduled_at = case when $2='scheduled' then now() + interval '10 minutes' else scheduled_at end, updated_at=now() where id=$1`,
        [p.id, final ? 'failed' : 'scheduled', String(e.message).slice(0, 500)])
    }
  }
  return due.length
}

/** Posts left in 'publishing' by a crash (30 min+): published if Instagram says so, otherwise back to the queue or failed. */
export async function sweepStuck() {
  const stuck = (await q(`select p.*, a.token_enc from posts p left join ig_accounts a on a.user_id=p.user_id
                          where p.status='publishing' and p.updated_at < now() - interval '30 minutes' for update of p skip locked`)).rows
  for (const p of stuck) {
    const st = p.ig_container_id && p.token_enc ? await instagram.containerStatus(p.ig_container_id, open(p.token_enc)).catch(() => null) : null
    if (st === 'PUBLISHED') { await markPublished(p.id); continue }
    if (p.publish_requested_at) { await q(`update posts set status='failed', error=$2, updated_at=now() where id=$1`, [p.id, UNSURE]); continue }
    // never reached media_publish: safe to try again (the same container is reused if it is still valid)
    await q(`update posts set status=$2, error='Chiqarish uzilib qoldi', ig_container_id=null, scheduled_at=now(), updated_at=now() where id=$1`, [p.id, p.attempts >= MAX_ATTEMPTS ? 'failed' : 'scheduled'])
  }
}

/** Keeps 60-day tokens alive: refresh those expiring within 10 days. */
export async function refreshTokens() {
  const rows = (await q(`select * from ig_accounts where token_expires_at < now() + interval '10 days'`)).rows
  for (const a of rows) {
    try {
      const r = await instagram.refresh(open(a.token_enc))
      await q(`update ig_accounts set token_enc=$2, token_expires_at=now() + make_interval(secs => $3) where user_id=$1`, [a.user_id, seal(r.token), r.expiresIn])
    } catch (e) { console.error('[instagram] refresh', a.user_id, e.message) }
  }
}

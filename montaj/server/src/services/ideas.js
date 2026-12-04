// Ideas desk: the business profile, AI-generated ideas (reel scripts and carousels), one tap from a
// carousel idea to a post draft, and the autopilot that keeps drafts coming and asks for approval.
import { q, one, tx } from '../db.js'
import { bad, notFound, conflict } from '../errors.js'
import { ai } from '../ai/ideas.js'
import * as posts from './posts.js'

const LIMIT_PER_DAY = 10 // AI runs per user per day: ideas, reference adaptations and translations (each one is a paid call)

export const toPublic = (i) => i && ({ id: i.id, format: i.format, title: i.title, hook: i.hook, why: i.why, caption: i.caption,
  hashtags: i.hashtags, scenes: i.scenes, slides: i.slides, status: i.status, postId: i.post_id, createdAt: i.created_at,
  lang: i.lang, sourceUrl: i.source_url, sourceNote: i.source_note, origin: i.origin })

export async function getProfile(userId) {
  const p = await one('select niche, audience, tone, offer, autopilot from smm_profiles where user_id=$1', [userId])
  return p ?? { niche: '', audience: '', tone: '', offer: '', autopilot: false }
}
export async function setProfile(userId, p) {
  await q(`insert into smm_profiles (user_id, niche, audience, tone, offer, autopilot) values ($1,$2,$3,$4,$5,$6)
           on conflict (user_id) do update set niche=excluded.niche, audience=excluded.audience, tone=excluded.tone, offer=excluded.offer,
             autopilot=excluded.autopilot, updated_at=now()`, [userId, p.niche, p.audience, p.tone, p.offer, !!p.autopilot])
  return getProfile(userId)
}

export async function list(userId) {
  return (await q(`select * from ideas where user_id=$1 and status <> 'dismissed' order by created_at desc limit 60`, [userId])).rows
}

/** One paid AI run: counted before the call, under a per-user lock, so parallel requests cannot pass the daily limit. */
async function countRun(userId) {
  await tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`ideas:${userId}`])
    const used = (await c.query(`select count(*)::int n from idea_runs where user_id=$1 and created_at > now() - interval '24 hours'`, [userId])).rows[0].n
    if (used >= LIMIT_PER_DAY) throw conflict('limit_day', `Bir kunda ${LIMIT_PER_DAY} martagacha AI so'rovi mumkin`)
    await c.query('insert into idea_runs (user_id) values ($1)', [userId])
  })
}
const cleanUrl = (u) => (/^https?:\/\//i.test(String(u ?? '')) ? String(u).slice(0, 500) : '')
async function store(userId, i, { lang = 'uz', origin = 'generated' } = {}) {
  return one(`insert into ideas (user_id, format, title, hook, why, caption, hashtags, scenes, slides, lang, source_url, source_note, origin)
              values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning *`,
    [userId, i.format === 'reel' ? 'reel' : 'carousel', String(i.title).slice(0, 200), i.hook ?? '', i.why ?? '', String(i.caption ?? '').slice(0, 2000),
      JSON.stringify(i.hashtags ?? []), JSON.stringify(i.scenes ?? []), JSON.stringify((i.slides ?? []).slice(0, 8)), lang,
      cleanUrl(i.source_url), String(i.source_note ?? '').slice(0, 500), origin])
}
async function needProfile(userId) {
  const profile = await getProfile(userId)
  if (!profile.niche.trim()) throw bad('no_profile', 'Avval sohangizni yozing: nima sotasiz, kimga')
  return profile
}

/** Asks the AI for ideas for this user's niche (it looks at top posts, Uzbek, Russian and English) and stores them. */
export async function generate(userId, { count = 5, notes = '', lang = 'uz' } = {}) {
  const profile = await needProfile(userId)
  await countRun(userId)
  const ideas = await ai.generate({ profile, count, notes, lang })
  const out = []
  for (const i of ideas.slice(0, 10)) out.push(await store(userId, i, { lang }))
  return out
}

/** A post the owner liked (slide screenshots and/or links) -> one idea with the same structure, written for this business. */
export async function fromReference(userId, { images = [], links = [], notes = '', lang = 'uz', format = 'carousel' }) {
  if (!images.length && !links.length) throw bad('no_reference', 'Namuna rasmini yoki havolasini qo\'shing')
  const profile = await needProfile(userId)
  await countRun(userId)
  const [i] = await ai.fromReference({ profile, images, links, notes, lang, format })
  if (!i) throw bad('no_idea', 'Namunadan g\'oya chiqmadi: boshqa rasm yoki havola bilan urinib ko\'ring')
  return store(userId, { ...i, source_url: i.source_url || links[0] }, { lang, origin: 'reference' })
}

/** The same idea in another language, as a new idea (the original stays). */
export async function translate(userId, id, lang) {
  const i = await owned(userId, id)
  if (i.lang === lang) throw bad('same_lang', 'G\'oya allaqachon shu tilda')
  await countRun(userId)
  const t = await ai.translate({ idea: { format: i.format, title: i.title, hook: i.hook, why: i.why, caption: i.caption, hashtags: i.hashtags,
    scenes: i.scenes, slides: i.slides, source_url: i.source_url, source_note: i.source_note }, lang })
  return store(userId, { ...t, format: i.format, source_url: i.source_url, source_note: i.source_note }, { lang, origin: 'translation' })
}

async function owned(userId, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw notFound('G\'oya topilmadi')
  const i = await one('select * from ideas where id=$1 and user_id=$2', [id, userId])
  if (!i) throw notFound('G\'oya topilmadi')
  return i
}
export async function dismiss(userId, id) { await owned(userId, id); await q(`update ideas set status='dismissed' where id=$1`, [id]) }

const fullCaption = (i) => [i.caption, (i.hashtags ?? []).join(' ')].filter(Boolean).join('\n\n').slice(0, 2200)

/** A carousel idea -> slides drawn -> a post draft waiting for approval. */
export async function toCarousel(userId, id, { theme = 'oq' } = {}) {
  const i = await owned(userId, id)
  if (i.format !== 'carousel') throw bad('not_carousel', 'Bu g\'oya reels uchun: uni suratga olib yuklang')
  if (i.post_id) return posts.get(userId, i.post_id)
  // the slides get their own big numbers: drop "1. " / "1) " the AI may have written
  const slides = i.slides.filter((s) => s.title || s.text).map((s) => ({ ...s, title: String(s.title ?? '').replace(/^\s*\d+[.)]\s*/, '') })).slice(0, 8)
  if (slides.length < 2) throw bad('bad_carousel', 'G\'oyada slaydlar yetarli emas')
  // the closing slide says the business's own call to action (for its own language; a translation keeps the language's default)
  const offer = i.lang === 'uz' ? (await getProfile(userId)).offer?.trim() : ''
  const p = await posts.createCarousel(userId, { title: i.title, slides: slides.map((s) => ({ title: s.title.slice(0, 80), text: s.text.slice(0, 300) })), theme, caption: fullCaption(i),
    lang: i.lang, ...(offer ? { cta: offer.slice(0, 80) } : {}) })
  await q(`update ideas set status='used', post_id=$2 where id=$1`, [id, p.id])
  return p
}

/**
 * Autopilot (daily): for each user who turned it on and connected Instagram, when fewer than 2 drafts wait,
 * generate ideas, turn the carousel ones into drafts and tell the user to approve them. Nothing is published
 * without the user's tap. Returns [{userId, drafts}] for the notification.
 */
export async function autopilot() {
  const users = (await q(`select p.user_id from smm_profiles p join ig_accounts a on a.user_id=p.user_id where p.autopilot and p.niche <> ''`)).rows
  const report = []
  for (const { user_id: userId } of users) {
    try {
      const waiting = (await one(`select count(*)::int n from posts where user_id=$1 and status='draft'`, [userId])).n
      if (waiting >= 2) continue
      const ideas = await generate(userId, { count: 4 })
      let drafts = 0
      for (const i of ideas.filter((x) => x.format === 'carousel').slice(0, 2)) { await toCarousel(userId, i.id); drafts++ }
      report.push({ userId, drafts, reels: ideas.filter((x) => x.format === 'reel').length })
    } catch (e) { console.error('[autopilot]', userId, e.message) }
  }
  return report
}

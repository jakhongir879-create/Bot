import express from 'express'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { config } from './config.js'
import { q, one } from './db.js'
import { HttpError, bad, notFound } from './errors.js'
import { loadUser, requireUser, setSession, clearSession } from './auth/session.js'
import { verifyInitData, verifyLoginWidget } from './auth/telegram.js'
import * as users from './services/users.js'
import * as montages from './services/montages.js'
import * as pay from './payments/service.js'
import * as payme from './payments/payme.js'
import * as click from './payments/click.js'
import { storage } from './storage/index.js'
import { alertAdmins } from './queue.js'
import { toSrt } from './services/srt.js'
import * as posts from './services/posts.js'
import * as ideas from './services/ideas.js'
import { instagram } from './social/instagram.js'
import { THEMES } from './render/carousel.js'
import { CAPTION_LOOKS, CAPTION_POS, CAPTION_SIZE, MUSIC } from './render/ffmpeg.js'

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
const body = (schema, req) => {
  const r = schema.safeParse(req.body ?? {})
  if (!r.success) throw bad('invalid', r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
  return r.data
}

export function createApp({ telegramWebhook } = {}) {
  const app = express()
  app.set('trust proxy', 1)
  app.disable('x-powered-by')
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.use((req, res, next) => { // CORS for the web app / Mini App only
    const o = req.get('origin')
    if (o && o === config.WEB_ORIGIN) {
      res.set({ 'access-control-allow-origin': o, 'access-control-allow-credentials': 'true', vary: 'Origin',
        'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE' })
      if (req.method === 'OPTIONS') return res.sendStatus(204)
    }
    next()
  })
  app.get('/health', (_req, res) => res.json({ ok: true }))

  // ---- webhooks (before JSON body limits for the app) ------------------------
  app.post('/webhooks/payme', express.json({ limit: '64kb' }), ah(async (req, res) => {
    res.json(await payme.handle(req.body, req.get('authorization')))
  }))
  app.post('/webhooks/click/prepare', express.urlencoded({ extended: false, limit: '16kb' }), ah(async (req, res) => res.json(await click.handle(req.body, 0))))
  app.post('/webhooks/click/complete', express.urlencoded({ extended: false, limit: '16kb' }), ah(async (req, res) => res.json(await click.handle(req.body, 1))))
  if (telegramWebhook) {
    app.post(`/webhooks/telegram`, express.json({ limit: '1mb' }), (req, res, next) => {
      if (req.get('x-telegram-bot-api-secret-token') !== config.TELEGRAM_WEBHOOK_SECRET) return res.sendStatus(401)
      next()
    }, telegramWebhook)
  }

  // ---- local storage (dev/test only; R2 serves files itself in production) -----------
  if (config.STORAGE_DRIVER === 'local') {
    app.put('/files/*key', ah(async (req, res) => {
      const key = req.params.key.join('/')
      if (!storage.verify('PUT', key, req.query.exp, req.query.sig)) return res.sendStatus(403)
      await storage.writeStream(key, req, montages.LIMITS.maxBytes)
      res.sendStatus(200)
    }))
    app.get('/files/*key', ah(async (req, res) => {
      const key = req.params.key.join('/')
      if (!storage.verify('GET', key, req.query.exp, req.query.sig) || !(await storage.head(key))) return res.sendStatus(404)
      storage.readStream(key).pipe(res)
    }))
  }

  // transcripts of long lessons carry word timestamps: allow more for that one route
  const jsonSmall = express.json({ limit: '256kb' }), jsonTranscript = express.json({ limit: '3mb' })
  const jsonImages = express.json({ limit: '9mb' }) // reference screenshots (base64) for /ideas/reference
  app.use((req, res, next) => (req.method === 'PATCH' && req.path.endsWith('/transcript') ? jsonTranscript
    : req.method === 'POST' && req.path === '/ideas/reference' ? jsonImages : jsonSmall)(req, res, next))
  app.use(cookieParser())
  app.use(loadUser)

  // ---- auth -----------------------------------------------------------------
  const authLimit = rateLimit({ windowMs: 60_000, limit: config.AUTH_RATE_LIMIT, standardHeaders: 'draft-8', legacyHeaders: false })
  app.post('/auth/telegram/webapp', authLimit, ah(async (req, res) => {
    const { initData } = body(z.object({ initData: z.string().max(4096) }), req)
    const tg = verifyInitData(initData, config.TELEGRAM_BOT_TOKEN)
    if (!tg) throw new HttpError(401, 'bad_telegram', 'Telegram ma\'lumoti tasdiqlanmadi')
    const u = await users.upsertTelegram(tg, { refCode: tg.start_param?.replace(/^ref_/, '') })
    res.json({ ...(await users.publicMe(u)), token: setSession(res, u) })
  }))
  app.post('/auth/telegram/widget', authLimit, ah(async (req, res) => {
    const { ref, ...data } = body(z.object({ id: z.coerce.number(), first_name: z.string().optional(), last_name: z.string().optional(),
      username: z.string().optional(), photo_url: z.string().optional(), auth_date: z.coerce.number(), hash: z.string(), ref: z.string().optional() }), req)
    const tg = verifyLoginWidget(data, config.TELEGRAM_BOT_TOKEN)
    if (!tg) throw new HttpError(401, 'bad_telegram', 'Telegram ma\'lumoti tasdiqlanmadi')
    const u = await users.upsertTelegram(tg, { refCode: ref })
    res.json({ ...(await users.publicMe(u)), token: setSession(res, u) })
  }))
  if (config.NODE_ENV !== 'production') {
    // Local development without a bot: sign in as a fake Telegram user.
    app.post('/auth/dev', authLimit, ah(async (req, res) => {
      const { id, first_name } = body(z.object({ id: z.number().int().positive().default(1001), first_name: z.string().default('Sinovchi') }), req)
      const u = await users.upsertTelegram({ id, first_name })
      res.json({ ...(await users.publicMe(u)), token: setSession(res, u) })
    }))
  }
  app.post('/auth/logout', (_req, res) => { clearSession(res); res.sendStatus(204) })

  app.get('/me', ah(async (req, res) => res.json(req.user ? await users.publicMe(req.user) : null)))
  app.patch('/me', requireUser, ah(async (req, res) => {
    const { language } = body(z.object({ language: z.enum(['uz', 'uz_cyrl', 'ru', 'en']) }), req)
    const u = await one('update users set language=$2 where id=$1 returning *', [req.user.id, language])
    res.json(await users.publicMe(u))
  }))
  app.delete('/me', requireUser, ah(async (req, res) => {
    body(z.object({ confirm: z.literal(true) }), req)
    await users.deleteAccount(req.user.id)
    clearSession(res)
    res.sendStatus(204)
  }))

  // ---- catalogue ------------------------------------------------------------------
  app.get('/types', ah(async (_req, res) => res.json((await q(`select code as id, aspect, is_active from montage_types order by sort`)).rows)))
  app.get('/styles', ah(async (req, res) => {
    const type = typeof req.query.type === 'string' ? req.query.type : null
    res.json((await q(`select slug as id, type_code as type, name, description as about, credit_cost as cost, cost_unit, supports_voice as voice,
                       case when type_code='youtube' then '16:9' else '9:16' end as aspect
                       from styles where is_active and ($1::text is null or type_code=$1) order by sort`, [type])).rows)
  }))
  app.get('/packages', ah(async (_req, res) => res.json(await pay.listPackages())))

  // ---- montages -----------------------------------------------------------------------
  const id = (req) => {
    const v = String(req.params.id)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) throw notFound('Topilmadi')
    return v
  }
  app.post('/montages', requireUser, ah(async (req, res) => {
    const b = body(z.object({
      styleId: z.string().max(40), title: z.string().max(120).optional(), channel: z.enum(['web', 'telegram', 'ios', 'android', 'desktop']).default('web'),
      parts: z.array(z.object({ role: z.enum(['hook', 'main', 'cta', 'ref']).default('main'), media: z.enum(['video', 'voice']).default('video'),
        mime: z.string().max(40), size: z.number().int().positive(), name: z.string().max(200).optional() })).min(1).max(11)
        .refine((ps) => ps.filter((p) => p.role === 'ref').length <= 1 && ps.some((p) => p.role !== 'ref'), 'one reference at most, and the video itself'),
    }), req)
    res.status(201).json(await montages.create(req.user.id, { styleSlug: b.styleId, parts: b.parts, channel: b.channel, title: b.title }))
  }))
  app.post('/montages/:id/uploaded', requireUser, ah(async (req, res) => res.json(montages.toPublic(await montages.markUploaded(req.user.id, id(req))))))
  app.get('/montages', requireUser, ah(async (req, res) => res.json((await montages.list(req.user.id)).map(montages.toPublic))))
  app.get('/montages/:id', requireUser, ah(async (req, res) => {
    const m = montages.toPublic(await montages.getOwned(req.user.id, id(req)))
    if (m.status === 'queued') {
      m.queue = (await one(`select count(*)::int as n from montages where status in ('queued','rendering') and approved_at < $1`, [m.approvedAt])).n
    }
    res.json(m)
  }))
  app.patch('/montages/:id/transcript', requireUser, ah(async (req, res) => {
    const { transcript } = body(z.object({ transcript: z.array(z.object({
      time: z.string().max(12), start_ms: z.number().int().nonnegative(), end_ms: z.number().int().nonnegative(),
      text: z.string().max(2000), cut: z.union([z.string().max(60), z.literal(false)]).nullable().optional() /* false = restored by the user */, words: z.array(z.any()).max(2000).optional() })).max(2000) }), req)
    res.json(montages.toPublic(await montages.saveTranscript(req.user.id, id(req), transcript)))
  }))
  app.patch('/montages/:id/options', requireUser, ah(async (req, res) => {
    const o = body(z.object({ script: z.enum(['latin', 'cyrillic']).optional(),
      caption: z.object({ look: z.enum(Object.keys(CAPTION_LOOKS)), pos: z.enum(CAPTION_POS), size: z.enum(Object.keys(CAPTION_SIZE)), on: z.boolean().optional() }).optional(), music: z.enum(MUSIC).optional(),
      clips: z.array(z.number().int().min(0).max(19)).max(20).optional() })
      .refine((x) => x.script || x.caption || x.music || x.clips, 'empty'), req)
    res.json(montages.toPublic(await montages.setOptions(req.user.id, id(req), o)))
  }))
  app.post('/montages/:id/approve', requireUser, ah(async (req, res) => res.json(montages.toPublic(await montages.approve(req.user.id, id(req))))))
  app.post('/montages/:id/cancel', requireUser, ah(async (req, res) => { await montages.cancel(req.user.id, id(req)); res.sendStatus(204) }))
  app.post('/montages/:id/fix', requireUser, ah(async (req, res) => {
    res.status(201).json(montages.toPublic(await montages.requestFix(req.user.id, id(req))))
  }))
  app.get('/montages/:id/download', requireUser, ah(async (req, res) => {
    const m = await montages.getOwned(req.user.id, id(req))
    if (m.status !== 'done' || !m.output_key) throw notFound('Video hali tayyor emas')
    const clip = req.query.clip === undefined ? null : Number(req.query.clip)
    if (clip !== null) { // one clip of a podcast
      const o = Number.isInteger(clip) ? m.edit_plan?.outputs?.[clip] : null
      if (!o) throw notFound('Bunday klip yo\'q')
      return res.json({ url: await storage.getUrl(o.key, `${m.title || 'podkast'} - ${clip + 1}-klip.mp4`) })
    }
    res.json({ url: await storage.getUrl(m.output_key, `${m.title || 'montaj'}.mp4`) })
  }))
  app.get('/montages/:id/srt', requireUser, ah(async (req, res) => {
    const m = await montages.getOwned(req.user.id, id(req))
    if (!m.transcript) throw notFound('Matn hali yo\'q')
    if (req.query.clip !== undefined) {
      const o = m.edit_plan?.outputs?.[Number(req.query.clip)]
      if (!o?.srt) throw notFound('Bunday klip yo\'q')
      return res.json({ url: await storage.getUrl(o.srt, `${m.title || 'podkast'} - ${Number(req.query.clip) + 1}-klip.srt`) })
    }
    res.set('content-type', 'application/x-subrip; charset=utf-8')
    res.attachment(`${(m.title || 'montaj').replace(/[^\p{L}\p{N} _-]/gu, '')}.srt`)
    res.send(toSrt(m.transcript, m.edit_plan?.script ?? 'latin'))
  }))

  // ---- SMM: Instagram account, post queue, weekly slots ------------------------------------
  // OAuth state = userId.time.nonce.hmac; the nonce also sits in an httpOnly cookie of the browser that started the
  // connect, so a link made by someone else (their state, no cookie here) cannot attach this person's Instagram to them
  const igSign = (u, t, n) => createHmac('sha256', config.JWT_SECRET).update(`ig:${u}.${t}.${n}`).digest()
  const IG_COOKIE = 'ig_nonce'
  const igCookieOpts = { httpOnly: true, sameSite: 'lax', secure: config.NODE_ENV === 'production', path: '/social/instagram', maxAge: 15 * 60_000 }
  const igUser = (state, nonceCookie) => {
    const [u, t, n, sig] = String(state ?? '').split('.')
    if (!u || !t || !n || !sig || !nonceCookie || n !== nonceCookie || Date.now() - parseInt(t, 36) > 15 * 60_000) return null
    const want = igSign(u, t, n), got = Buffer.from(sig, 'base64url')
    return got.length === want.length && timingSafeEqual(got, want) ? u : null
  }
  app.get('/social/instagram', requireUser, ah(async (req, res) => res.json(await posts.account(req.user.id))))
  app.post('/social/instagram/connect', requireUser, ah(async (req, res) => {
    const t = Date.now().toString(36), n = randomBytes(16).toString('base64url')
    res.cookie(IG_COOKIE, n, igCookieOpts)
    res.json({ url: instagram.authorizeUrl(`${req.user.id}.${t}.${n}.${igSign(req.user.id, t, n).toString('base64url')}`) })
  }))
  app.get('/social/instagram/callback', ah(async (req, res) => {
    const userId = igUser(req.query.state, req.cookies?.[IG_COOKIE])
    res.clearCookie(IG_COOKIE, { path: igCookieOpts.path }) // one use
    if (!userId || !req.query.code) return res.redirect(`${config.WEB_ORIGIN}/app/smm?ig=error`)
    try { await posts.saveAccount(userId, await instagram.exchange(String(req.query.code))); res.redirect(`${config.WEB_ORIGIN}/app/smm?ig=ok`) }
    catch (e) { console.error('[instagram] connect', e.message); res.redirect(`${config.WEB_ORIGIN}/app/smm?ig=error`) }
  }))
  app.delete('/social/instagram', requireUser, ah(async (req, res) => { await posts.disconnect(req.user.id); res.sendStatus(204) }))
  app.get('/social/slots', requireUser, ah(async (req, res) => res.json(await posts.getSlots(req.user.id))))
  app.put('/social/slots', requireUser, ah(async (req, res) => {
    const { slots } = body(z.object({ slots: z.array(z.object({ dow: z.number().int().min(0).max(6), minute: z.number().int().min(0).max(1439) })).max(28) }), req)
    res.json(await posts.setSlots(req.user.id, slots))
  }))
  app.get('/posts', requireUser, ah(async (req, res) => res.json((await posts.list(req.user.id)).map(posts.toPublic))))
  app.post('/posts', requireUser, ah(async (req, res) => {
    const b = body(z.object({ montageId: z.string().max(40), clip: z.number().int().min(0).max(19).nullable().optional(), caption: z.string().max(2200).optional() }), req)
    res.status(201).json(posts.toPublic(await posts.fromMontage(req.user.id, b.montageId, { clip: b.clip ?? null, caption: b.caption })))
  }))
  app.get('/smm/profile', requireUser, ah(async (req, res) => res.json(await ideas.getProfile(req.user.id))))
  app.put('/smm/profile', requireUser, ah(async (req, res) => {
    const b = body(z.object({ niche: z.string().max(300).default(''), audience: z.string().max(300).default(''), tone: z.string().max(200).default(''),
      offer: z.string().max(300).default(''), autopilot: z.boolean().default(false) }), req)
    res.json(await ideas.setProfile(req.user.id, b))
  }))
  app.get('/ideas', requireUser, ah(async (req, res) => res.json((await ideas.list(req.user.id)).map(ideas.toPublic))))
  app.post('/ideas', requireUser, rateLimit({ windowMs: 60_000, limit: 3, keyGenerator: (req) => req.user.id, standardHeaders: 'draft-8', legacyHeaders: false }), ah(async (req, res) => {
    const b = body(z.object({ count: z.number().int().min(1).max(8).default(5), notes: z.string().max(3000).default(''), lang: z.enum(['uz', 'ru', 'en']).default('uz') }), req)
    res.status(201).json((await ideas.generate(req.user.id, b)).map(ideas.toPublic))
  }))
  app.post('/ideas/reference', requireUser, rateLimit({ windowMs: 60_000, limit: 3, keyGenerator: (req) => req.user.id, standardHeaders: 'draft-8', legacyHeaders: false }), ah(async (req, res) => {
    const b = body(z.object({
      images: z.array(z.object({ media_type: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().max(2_000_000).regex(/^[A-Za-z0-9+/=]+$/) })).max(10).default([]),
      links: z.array(z.string().url().max(500)).max(5).default([]), notes: z.string().max(2000).default(''),
      lang: z.enum(['uz', 'ru', 'en']).default('uz'), format: z.enum(['carousel', 'reel']).default('carousel') }), req)
    res.status(201).json(ideas.toPublic(await ideas.fromReference(req.user.id, b)))
  }))
  app.post('/ideas/:id/translate', requireUser, ah(async (req, res) => {
    const { lang } = body(z.object({ lang: z.enum(['uz', 'ru', 'en']) }), req)
    res.status(201).json(ideas.toPublic(await ideas.translate(req.user.id, id(req), lang)))
  }))
  app.post('/ideas/:id/carousel', requireUser, ah(async (req, res) => {
    const { theme } = body(z.object({ theme: z.enum(Object.keys(THEMES)).default('oq') }), req)
    res.status(201).json(posts.toPublic(await ideas.toCarousel(req.user.id, id(req), { theme })))
  }))
  app.delete('/ideas/:id', requireUser, ah(async (req, res) => { await ideas.dismiss(req.user.id, id(req)); res.sendStatus(204) }))
  app.post('/carousels', requireUser, rateLimit({ windowMs: 60_000, limit: 10, keyGenerator: (req) => req.user.id, standardHeaders: 'draft-8', legacyHeaders: false }), ah(async (req, res) => {
    const b = body(z.object({ title: z.string().min(1).max(120), theme: z.enum(Object.keys(THEMES)).default('oq'),
      slides: z.array(z.object({ title: z.string().max(80).default(''), text: z.string().max(300).default('') }).refine((s) => s.title || s.text, 'empty slide')).min(2).max(8),
      handle: z.string().max(40).optional(), cta: z.string().max(80).optional(), caption: z.string().max(2200).optional() }), req)
    res.status(201).json(posts.toPublic(await posts.createCarousel(req.user.id, b)))
  }))
  app.patch('/posts/:id', requireUser, ah(async (req, res) => {
    const { caption } = body(z.object({ caption: z.string().max(2200) }), req)
    res.json(posts.toPublic(await posts.setCaption(req.user.id, id(req), caption)))
  }))
  app.post('/posts/:id/approve', requireUser, ah(async (req, res) => {
    const { when } = body(z.object({ when: z.union([z.enum(['now', 'slot']), z.string().datetime({ offset: true })]).default('slot') }), req)
    res.json(posts.toPublic(await posts.approve(req.user.id, id(req), when)))
  }))
  app.post('/posts/:id/cancel', requireUser, ah(async (req, res) => res.json(posts.toPublic(await posts.cancel(req.user.id, id(req))))))
  app.get('/posts/:id/media/:n', requireUser, ah(async (req, res) => {
    const p = await posts.get(req.user.id, id(req))
    const m = p.media[Number(req.params.n)]
    if (!m) throw notFound()
    res.json({ url: await storage.getUrl(m.key) })
  }))

  // ---- billing ------------------------------------------------------------------------------
  app.get('/payments', requireUser, ah(async (req, res) => res.json(await pay.listForUser(req.user.id))))
  app.post('/payments', requireUser, rateLimit({ windowMs: 60_000, limit: 10, keyGenerator: (req) => req.user.id, standardHeaders: 'draft-8', legacyHeaders: false }), ah(async (req, res) => {
    const b = body(z.object({ packageSlug: z.string().max(40), provider: z.enum(['click', 'payme', 'uzum']) }), req)
    if (b.provider === 'uzum') throw bad('provider_soon', 'Uzum orqali to\'lov tez orada')
    const r = await pay.createPayment(req.user.id, b)
    res.status(201).json({ payment: { id: r.payment.id, status: r.payment.status, amount: r.payment.amount_tiyin }, payUrl: r.payUrl })
  }))
  if (config.NODE_ENV !== 'production' && config.PAYMENT_TEST_MODE) {
    app.post('/payments/:id/test-complete', requireUser, ah(async (req, res) => {
      const p = await one('select id from payments where id=$1 and user_id=$2', [id(req), req.user.id])
      if (!p) throw notFound()
      await pay.testComplete(p.id)
      res.json({ ok: true })
    }))
  }

  // ---- errors ------------------------------------------------------------------------------------
  app.use((_req, _res, next) => next(new HttpError(404, 'not_found', 'Yo\'l topilmadi')))
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message })
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: 'So\'rov juda katta' })
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid', message: 'JSON xato' })
    console.error(`[api] ${req.method} ${req.path}`, err) // no bodies/tokens in logs
    if (req.path.startsWith('/webhooks/')) alertAdmins(`To'lov/webhook xatosi: ${req.method} ${req.path}: ${err.message}`.slice(0, 500))
    res.status(500).json({ error: 'server', message: 'Serverda xato. Birozdan keyin urinib ko\'ring.' })
  })
  return app
}

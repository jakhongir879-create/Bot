// Telegram bot: entry point + the core loop in chat for small videos.
import { Bot, InlineKeyboard, InputFile, webhookCallback } from 'grammy'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { config } from './config.js'
import { q, one, tx } from './db.js'
import * as credits from './services/credits.js'
import * as users from './services/users.js'
import * as montages from './services/montages.js'
import * as posts from './services/posts.js'
import * as ideas from './services/ideas.js'
import { storage } from './storage/index.js'
import { enqueue } from './queue.js'
import { tr } from './i18n.js'
import { telegramClientOptions } from './telegram-client.js'
import { approvalKeyboard, captionKeyboard, captionOf, CAPTION_NAMES, MUSIC_NAMES, musicOf } from './jobs/notify.js'

const BOT_DOWNLOAD_MAX = 20 * 1024 * 1024 // Bot API getFile limit
const appUrl = (p = '/app') => `${config.WEB_ORIGIN}${p}`
const pending = new Map() // telegram user id -> {fileId, mime, size, name} (single instance; fine for the MVP)
const refs = new Map()    // telegram user id -> reference reel {fileId, mime, size}, used by the next montage
const CAROUSEL_CAPTION = /^\s*#?(carousel|karusel|карусель)/iu
const REF_CAPTION = /^\s*#?(namuna|намуна|образец|reference)(?![\p{L}])/iu

export function createBot() {
  const bot = new Bot(config.TELEGRAM_BOT_TOKEN, { client: telegramClientOptions })
  const me = async (ctx) => users.upsertTelegram(ctx.from, { refCode: ctx.match?.startsWith?.('ref_') ? ctx.match.slice(4) : undefined })

  bot.command('start', async (ctx) => {
    const u = await me(ctx)
    const t = (k, v) => tr(u.language, k, v)
    await ctx.reply(
      t("Salom! Men videongizni montaj qilib beraman: pauza va «ee»larni kesaman, o'zbekcha subtitr va musiqa qo'yaman.") + '\n\n' +
      t("1) Videoni shu yerga yuboring (20 MB gacha) yoki ilovani oching.\n2) Matnni tekshirib tasdiqlang.\n3) Tayyor videoni oling.") + '\n\n' +
      t("🎯 Biror reelsdek bo'lsin desangiz, o'shani «namuna» izohi bilan oldin yuboring."),
      { reply_markup: new InlineKeyboard().webApp(t('📱 Ilovani ochish'), appUrl()) })
  })
  bot.command('balans', async (ctx) => {
    const u = await me(ctx)
    const p = await users.publicMe(u)
    await ctx.reply(tr(u.language, 'Balans: {n} ⚡', { n: p.balance }), { reply_markup: new InlineKeyboard().webApp(tr(u.language, "To'ldirish"), appUrl('/app/balans')) })
  })

  // ---- carousel from a liked post: photos captioned "carousel" (an album or single screenshots) ----------------
  const albums = new Map() // media_group_id -> { ctx, fileIds, caption, timer }: Telegram sends an album as separate messages
  async function fileBase64(fileId) {
    const f = await bot.api.getFile(fileId)
    const r = await fetch(`https://api.telegram.org/file/bot${config.TELEGRAM_BOT_TOKEN}/${f.file_path}`)
    if (!r.ok) throw new Error(`telegram file ${r.status}`)
    return Buffer.from(await r.arrayBuffer()).toString('base64')
  }
  async function carouselFromPhotos(ctx, fileIds, caption) {
    const u = await me(ctx)
    const t = (k, v) => tr(u.language, k, v)
    if (!CAROUSEL_CAPTION.test(caption)) {
      return ctx.reply(t("Yoqqan carousel'dan o'zingizniki kerakmi? Skrinshotlarni «carousel» izohi bilan yuboring: biznesingizga moslab, slaydlarni chizib beraman."))
    }
    if (!(await ideas.getProfile(u.id)).niche.trim()) {
      return ctx.reply(t("Avval biznesingiz haqida yozing: SMM → Sozlamalar."), { reply_markup: new InlineKeyboard().webApp(t("📱 SMM bo'limi"), appUrl('/app/smm?tab=settings')) })
    }
    const wait = await ctx.reply(t("⏳ Namunani o'qiyapman va biznesingizga moslab yozyapman, bir daqiqagacha…"))
    const dir = await mkdtemp(path.join(tmpdir(), 'tgcar-'))
    try {
      const images = await Promise.all(fileIds.slice(0, 10).map(async (id) => ({ media_type: 'image/jpeg', data: await fileBase64(id) })))
      const idea = await ideas.fromReference(u.id, { images, notes: caption.replace(CAROUSEL_CAPTION, '').trim(), lang: u.language === 'ru' ? 'ru' : 'uz' })
      const post = await ideas.toCarousel(u.id, idea.id)
      const row = await one('select media, caption from posts where id=$1', [post.id])
      const files = []
      for (const [i, m] of row.media.entries()) { const f = path.join(dir, `s${i}.jpg`); await storage.download(m.key, f); files.push(f) }
      await ctx.replyWithMediaGroup(files.map((f) => ({ type: 'photo', media: new InputFile(f) })))
      const note = idea.source_note ? `\n\n${t('Manba')}: ${idea.source_note}` : ''
      await ctx.reply(`${row.caption.slice(0, 900)}${note}`.slice(0, 4000), { reply_markup: new InlineKeyboard()
        .text(t("✅ Jadval bo'yicha"), `pa:${post.id}:slot`).text(t('🚀 Hozir'), `pa:${post.id}:now`).text('❌', `px:${post.id}`).row()
        .webApp(t("✏️ Matnni o'zgartirish"), appUrl(`/app/smm?post=${post.id}`)) })
      await ctx.api.deleteMessage(ctx.chat.id, wait.message_id).catch(() => {})
    } catch (e) {
      await ctx.reply(`❗️ ${t(e.status ? e.message : "Xato yuz berdi, qayta urinib ko'ring.")}`)
      if (!e.status) console.error('[bot] carousel', e)
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
  bot.on('message:photo', async (ctx) => {
    const sizes = ctx.message.photo
    const best = (sizes.filter((p) => p.width <= 1280).at(-1) ?? sizes.at(-1)).file_id
    const g = ctx.message.media_group_id
    if (!g) return carouselFromPhotos(ctx, [best], ctx.message.caption ?? '')
    let a = albums.get(g)
    if (!a) { a = { ctx, fileIds: [], caption: '' }; albums.set(g, a) }
    a.fileIds.push(best)
    if (ctx.message.caption) a.caption = ctx.message.caption
    clearTimeout(a.timer)
    a.timer = setTimeout(() => { albums.delete(g); carouselFromPhotos(a.ctx, a.fileIds, a.caption).catch((e) => console.error('[bot] album', e)) },
      Number(process.env.BOT_ALBUM_WAIT_MS ?? 2500))
  })
  bot.callbackQuery(/^pa:([0-9a-f-]{36}):(slot|now)$/, async (ctx) => {
    const u = await me(ctx)
    const t = (k, v) => tr(u.language, k, v)
    try {
      if (!(await posts.account(u.id)).connected) {
        await ctx.answerCallbackQuery()
        return ctx.reply(t('Avval Instagram akkauntini ulang: SMM bo\'limi → «Ulash».'), { reply_markup: new InlineKeyboard().webApp(t("📱 SMM bo'limi"), appUrl('/app/smm?tab=settings')) })
      }
      const p = await posts.approve(u.id, ctx.match[1], ctx.match[2])
      await ctx.answerCallbackQuery({ text: t("Navbatga qo'shildi") })
      await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {})
      await ctx.reply(t("📲 Instagram navbatida: {when}. Matnini SMM bo'limida o'zgartirsangiz bo'ladi.", { when: new Date(p.scheduled_at).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' }) }))
    } catch (e) { await ctx.answerCallbackQuery({ text: tr(u.language, e.status ? e.message : 'Xato'), show_alert: true }) }
  })
  bot.callbackQuery(/^px:([0-9a-f-]{36})$/, async (ctx) => {
    const u = await me(ctx)
    try { await posts.cancel(u.id, ctx.match[1]); await ctx.answerCallbackQuery({ text: tr(u.language, 'Bekor qilindi') }); await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {}) }
    catch (e) { await ctx.answerCallbackQuery({ text: tr(u.language, e.status ? e.message : 'Xato'), show_alert: true }) }
  })

  bot.on(['message:video', 'message:document', 'message:voice'], async (ctx) => {
    const u = await me(ctx)
    const t = (k, v) => tr(u.language, k, v)
    const v = ctx.message.video ?? ctx.message.document ?? ctx.message.voice
    const mime = v.mime_type ?? (ctx.message.voice ? 'audio/ogg' : '')
    if (!/^(video\/(mp4|quicktime)|audio\/ogg)$/.test(mime)) return ctx.reply(t('Faqat MP4/MOV video yoki ovozli xabar yuboring.'))
    if ((v.file_size ?? 0) > BOT_DOWNLOAD_MAX) {
      return ctx.reply(t('Video 20 MB dan katta: Telegram botga bunday faylni bera olmaydi. Ilova orqali yuklang 👇'),
        { reply_markup: new InlineKeyboard().webApp(t('📤 Ilovada yuklash'), appUrl()) })
    }
    const voice = !!ctx.message.voice
    // a video sent with the caption "namuna": the look to copy, not a video to edit
    if (!voice && REF_CAPTION.test(ctx.message.caption ?? '')) {
      refs.set(ctx.from.id, { fileId: v.file_id, mime, size: v.file_size ?? 1 })
      return ctx.reply(t("🎯 Namuna saqlandi: subtitr joyi, rangi va montaj tempini shundan olaman. Endi o'z videongizni yuboring.") + '\n' + t('Bekor qilish: /namuna_yoq'))
    }
    pending.set(ctx.from.id, { fileId: v.file_id, mime, size: v.file_size ?? 1, name: v.file_name ?? (voice ? 'ovozli xabar' : 'video'), voice })
    const styles = (await q(`select slug, name, credit_cost, cost_unit from styles where is_active and type_code <> 'blog' ${voice ? 'and supports_voice' : ''} order by sort`)).rows
    const kb = new InlineKeyboard()
    styles.forEach((s, i) => { if (i) kb.row(); kb.text(`${t(s.name)} · ${s.credit_cost} ⚡${s.cost_unit === 'minute' ? t('/daq') : ''}`, `st:${s.slug}`) })
    await ctx.reply(t('Qaysi uslubda montaj qilay?') + (refs.has(ctx.from.id) && !voice ? `\n${t('🎯 Namuna hisobga olinadi.')}` : ''), { reply_markup: kb })
  })

  bot.command(['namuna', 'namuna_yoq'], async (ctx) => {
    const u = await me(ctx)
    const t = (k) => tr(u.language, k)
    if (ctx.message.text.startsWith('/namuna_yoq')) { refs.delete(ctx.from.id); return ctx.reply(t("Namuna olib tashlandi.")) }
    await ctx.reply(t("Yoqqan reelsingizni «namuna» izohi bilan yuboring: subtitr joyi, rangi va montaj tempini shundan olaman. Keyin o'z videongizni yuboring."))
  })

  bot.callbackQuery(/^st:([a-z0-9-]+)$/, async (ctx) => {
    const u = await me(ctx)
    const t = (k, v) => tr(u.language, k, v)
    const p = pending.get(ctx.from.id)
    if (!p) return ctx.answerCallbackQuery({ text: t('Videoni qayta yuboring'), show_alert: true })
    pending.delete(ctx.from.id)
    await ctx.answerCallbackQuery()
    let id
    const ref = !p.voice ? refs.get(ctx.from.id) : null
    try {
      ;({ id } = await montages.create(u.id, { styleSlug: ctx.match[1], channel: 'telegram', title: p.name,
        parts: [{ mime: p.mime, size: p.size, media: p.voice ? 'voice' : 'video' }, ...(ref ? [{ role: 'ref', mime: ref.mime, size: ref.size }] : [])] }))
      const dir = await mkdtemp(path.join(tmpdir(), 'tgin-'))
      try {
        for (const [ord, src] of [[0, p], ...(ref ? [[1, ref]] : [])]) {
          const file = await ctx.api.getFile(src.fileId)
          const r = await fetch(`https://api.telegram.org/file/bot${config.TELEGRAM_BOT_TOKEN}/${file.file_path}`)
          if (!r.ok) throw new Error(`telegram file ${r.status}`)
          const f = path.join(dir, `in-${ord}`)
          await writeFile(f, Buffer.from(await r.arrayBuffer()))
          const part = await one('select file_key from montage_parts where montage_id=$1 and ord=$2', [id, ord])
          await storage.upload(part.file_key, f, src.mime)
        }
      } finally { await rm(dir, { recursive: true, force: true }) }
      if (ref) refs.delete(ctx.from.id) // one reference, one montage
      await montages.markUploaded(u.id, id)
      await ctx.editMessageText(t('⏳ Qabul qildim. Nutqni matnga aylantiryapman, bir-ikki daqiqa…'))
    } catch (e) {
      if (id) await montages.cancel(u.id, id).catch(() => {}) // do not leave a draft that blocks the 3-active limit
      await ctx.editMessageText(`❗️ ${t(e.status ? e.message : "Xato yuz berdi, qayta urinib ko'ring.")}`)
      if (!e.status) console.error('[bot] create', e)
    }
  })

  bot.callbackQuery(/^ap:([0-9a-f-]{36})$/, async (ctx) => {
    const u = await me(ctx)
    const t = (k, v) => tr(u.language, k, v)
    try {
      const m = await montages.approve(u.id, ctx.match[1])
      await ctx.answerCallbackQuery({ text: t('Montaj boshlandi') })
      if (m.status === 'queued' || m.status === 'rendering') await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {})
      await ctx.reply(t("🎬 Montaj boshlandi. Tayyor bo'lganda shu yerga yuboraman."))
    } catch (e) {
      if (e.code === 'no_credits') {
        await ctx.answerCallbackQuery()
        await ctx.reply(t("Kredit yetarli emas. To'ldiring, keyin «Tasdiqlash»ni qayta bosing."), { reply_markup: new InlineKeyboard().webApp(t("💳 To'ldirish"), appUrl('/app/balans')) })
      } else { await ctx.answerCallbackQuery({ text: t(e.message ?? 'Xato'), show_alert: true }) }
    }
  })

  // ---- caption look menu on the approval message ----------------------------------------
  const captionMenu = async (ctx, id, patch) => {
    const u = await me(ctx)
    try {
      if (patch) {
        const m0 = await montages.getOwned(u.id, id)
        await montages.setOptions(u.id, id, { caption: { ...captionOf(m0), ...patch } })
      }
      const m = await montages.getOwned(u.id, id)
      if (m.status !== 'awaiting_approval') throw Object.assign(new Error("Sozlamani endi o'zgartirib bo'lmaydi"), { status: 409 })
      await ctx.answerCallbackQuery()
      await ctx.editMessageReplyMarkup({ reply_markup: patch === null ? approvalKeyboard(m, u.language) : captionKeyboard(m, u.language) }).catch(() => {})
    } catch (e) {
      await ctx.answerCallbackQuery({ text: tr(u.language, e.status ? e.message : 'Xato'), show_alert: true })
    }
  }
  const ID = '([0-9a-f-]{36})'
  bot.callbackQuery(new RegExp(`^cs:${ID}$`), (ctx) => captionMenu(ctx, ctx.match[1]))
  bot.callbackQuery(new RegExp(`^co:${ID}:([01])$`), (ctx) => captionMenu(ctx, ctx.match[1], { on: ctx.match[2] === '1' }))
  // music: each tap switches to the next track (sokin → quvnoq → ilhom → yo'q)
  bot.callbackQuery(new RegExp(`^mu:${ID}$`), async (ctx) => {
    const u = await me(ctx)
    try {
      const m0 = await montages.getOwned(u.id, ctx.match[1])
      const order = Object.keys(MUSIC_NAMES)
      await montages.setOptions(u.id, m0.id, { music: order[(order.indexOf(musicOf(m0)) + 1) % order.length] })
      const m = await montages.getOwned(u.id, m0.id)
      await ctx.answerCallbackQuery({ text: `🎵 ${tr(u.language, MUSIC_NAMES[musicOf(m)])}` })
      await ctx.editMessageReplyMarkup({ reply_markup: approvalKeyboard(m, u.language) }).catch(() => {})
    } catch (e) {
      await ctx.answerCallbackQuery({ text: tr(u.language, e.status ? e.message : 'Xato'), show_alert: true })
    }
  })
  // podcast: include/exclude one suggested clip
  bot.callbackQuery(new RegExp(`^ck:${ID}:(\\d{1,2})$`), async (ctx) => {
    const u = await me(ctx)
    try {
      const m0 = await montages.getOwned(u.id, ctx.match[1])
      const i = Number(ctx.match[2])
      const sel = (m0.edit_plan?.clips ?? []).map((c, k) => (k === i ? !c.selected : !!c.selected))
      await montages.setOptions(u.id, m0.id, { clips: sel.flatMap((on, k) => (on ? [k] : [])) })
      const m = await montages.getOwned(u.id, m0.id)
      await ctx.answerCallbackQuery()
      await ctx.editMessageReplyMarkup({ reply_markup: approvalKeyboard(m, u.language) }).catch(() => {})
    } catch (e) {
      await ctx.answerCallbackQuery({ text: tr(u.language, e.status ? e.message : 'Xato'), show_alert: true })
    }
  })
  // one tap on a finished video: a post at the next free slot of the weekly plan (or now, with no plan)
  bot.callbackQuery(new RegExp(`^ig:${ID}(?::(\\d{1,2}))?$`), async (ctx) => {
    const u = await me(ctx)
    const t = (k, v) => tr(u.language, k, v)
    try {
      if (!(await posts.account(u.id)).connected) {
        await ctx.answerCallbackQuery()
        return ctx.reply(t('Avval Instagram akkauntini ulang: SMM bo\'limi → «Ulash».'), { reply_markup: new InlineKeyboard().webApp(t('📱 SMM bo\'limi'), appUrl('/app/smm')) })
      }
      const clip = ctx.match[2] === undefined ? null : Number(ctx.match[2])
      const p = await posts.approve(u.id, (await posts.fromMontage(u.id, ctx.match[1], { clip })).id, 'slot')
      await ctx.answerCallbackQuery({ text: t('Navbatga qo\'shildi') })
      await ctx.reply(p.status === 'published' ? t('Bu video allaqachon chiqqan.')
        : t('📲 Instagram navbatida: {when}. Matnini SMM bo\'limida o\'zgartirsangiz bo\'ladi.', { when: new Date(p.scheduled_at).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' }) }),
        { reply_markup: new InlineKeyboard().webApp(t('📱 SMM bo\'limi'), appUrl(`/app/smm?post=${p.id}`)) })
    } catch (e) {
      await ctx.answerCallbackQuery({ text: tr(u.language, e.status ? e.message : 'Xato'), show_alert: true })
    }
  })
  bot.callbackQuery(new RegExp(`^cb:${ID}$`), (ctx) => captionMenu(ctx, ctx.match[1], null))
  bot.callbackQuery(new RegExp(`^cl:${ID}:(${Object.keys(CAPTION_NAMES.look).join('|')})$`), (ctx) => captionMenu(ctx, ctx.match[1], { look: ctx.match[2] }))
  bot.callbackQuery(new RegExp(`^cp:${ID}:(${Object.keys(CAPTION_NAMES.pos).join('|')})$`), (ctx) => captionMenu(ctx, ctx.match[1], { pos: ctx.match[2] }))
  bot.callbackQuery(new RegExp(`^cz:${ID}:(${Object.keys(CAPTION_NAMES.size).join('|')})$`), (ctx) => captionMenu(ctx, ctx.match[1], { size: ctx.match[2] }))

  // ---- admin commands (users.is_admin = ADMIN_TELEGRAM_IDS) ----------------------------------
  bot.command('kredit', async (ctx) => {
    const admin = await me(ctx)
    if (!admin.is_admin) return // silent for everyone else
    const [tgId, amount, days = '30'] = (ctx.match ?? '').trim().split(/\s+/)
    const n = Number(amount), d = Number(days)
    if (!/^\d+$/.test(tgId ?? '') || !Number.isInteger(n) || n <= 0 || n > 10000 || !Number.isInteger(d) || d <= 0 || d > 365) {
      return ctx.reply('Foydalanish: /kredit <telegram_id> <miqdor 1–10000> [kun, standart 30]')
    }
    const target = await one('select id, telegram_id, language, first_name from users where telegram_id=$1', [tgId])
    if (!target) return ctx.reply(`Foydalanuvchi ${tgId} topilmadi: u avval botga /start yozishi kerak.`)
    await tx((c) => credits.grant(c, { userId: target.id, source: 'admin', amount: n, validDays: d, note: `admin ${ctx.from.id}` }))
    const bal = await users.publicMe(target)
    await ctx.reply(`✅ ${target.first_name ?? tgId} (${tgId}): +${n} ⚡, ${d} kun. Balans: ${bal.balance} ⚡`)
    await ctx.api.sendMessage(target.telegram_id, tr(target.language, "🎁 Hisobingizga {n} ⚡ qo'shildi. Balans: {b} ⚡", { n, b: bal.balance }),
      { reply_markup: new InlineKeyboard().webApp(tr(target.language, 'Yangi montaj'), appUrl()) }).catch(() => {})
  })

  bot.command('stat', async (ctx) => {
    const admin = await me(ctx)
    if (!admin.is_admin) return
    const row = async (since) => one(`select
        (select count(*) from users where created_at > now() - $1::interval)::int as users,
        (select count(*) from montages where created_at > now() - $1::interval and fix_of is null)::int as uploads,
        (select count(*) from montages where approved_at > now() - $1::interval)::int as approved,
        (select count(*) from montages where finished_at > now() - $1::interval)::int as done,
        (select count(*) from montages where status='failed' and updated_at > now() - $1::interval)::int as failed,
        (select count(*) from payments where status='paid' and paid_at > now() - $1::interval)::int as payments,
        (select coalesce(sum(amount_tiyin),0)::bigint / 100 from payments where status='paid' and paid_at > now() - $1::interval) as som`, [since])
    const fmt = (r) => `👤 ${r.users} · ⬆️ ${r.uploads} · ✅ ${r.approved} · 🎬 ${r.done} · ❌ ${r.failed} · 💳 ${r.payments} (${new Intl.NumberFormat('ru-RU').format(r.som).replace(/\u00a0/g, ' ')} so'm)`
    const [day, week] = [await row('24 hours'), await row('7 days')]
    await ctx.reply(`📊 24 soat: ${fmt(day)}\n📊 7 kun: ${fmt(week)}\n\n👤 yangi · ⬆️ yuklangan · ✅ tasdiqlangan · 🎬 tayyor · ❌ chiqmagan · 💳 to'lovlar`)
  })

  bot.catch((err) => console.error('[bot]', err.error?.message ?? err.message))
  return bot
}

export async function startBot() {
  if (config.BOT_MODE === 'off') return {}
  const bot = createBot()
  await bot.api.setMyCommands([{ command: 'start', description: 'Boshlash' }, { command: 'balans', description: 'Balans' }, { command: 'namuna', description: 'Namuna (yoqqan reels)' }])
  await bot.api.setMyCommands([{ command: 'start', description: tr('ru', 'Boshlash') }, { command: 'balans', description: tr('ru', 'Balans') }, { command: 'namuna', description: tr('ru', 'Namuna (yoqqan reels)') }], { language_code: 'ru' })
  if (config.BOT_MODE === 'webhook') {
    await bot.api.setWebhook(`${config.API_PUBLIC_URL}/webhooks/telegram`, { secret_token: config.TELEGRAM_WEBHOOK_SECRET, drop_pending_updates: false })
    return { bot, telegramWebhook: webhookCallback(bot, 'express') }
  }
  await bot.api.deleteWebhook()
  bot.start({ drop_pending_updates: true, onStart: (i) => console.log(`[bot] @${i.username} polling`) })
  return { bot }
}

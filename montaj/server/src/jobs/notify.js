// Messages to the user in Telegram. Our own wording.
import { Api, InputFile, InlineKeyboard } from 'grammy'
import { stat, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { config } from '../config.js'
import { storage } from '../storage/index.js'
import { tr } from '../i18n.js'
import { priceOf, selectedClips } from '../services/montages.js'
import { telegramClientOptions } from '../telegram-client.js'

let api
const tg = () => (api ??= new Api(config.TELEGRAM_BOT_TOKEN, telegramClientOptions))
/** Tests only: swap in an Api whose calls are intercepted. */
export function _setApi(a) { api = a }
const som = (tiyin) => new Intl.NumberFormat('ru-RU').format(tiyin / 100).replace(/\u00a0/g, ' ')
const day = (d) => new Date(d).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' })

export async function sendReceipt(p) {
  const t = (k, v) => tr(p.language, k, v)
  const provider = p.provider === 'payme' ? 'Payme' : p.provider === 'click' ? 'Click' : p.provider
  await tg().sendMessage(p.telegram_id,
    t("✅ To'lov qabul qilindi: {pkg}, {sum} so'm ({provider}).", { pkg: t(p.package_name), sum: som(p.amount_tiyin), provider }) + '\n' +
    (p.expires_at ? t("Hisobingizga {n} ⚡ qo'shildi, {date} gacha amal qiladi.", { n: p.credits, date: day(p.expires_at) }) : t("Hisobingizga {n} ⚡ qo'shildi.", { n: p.credits })) +
    '\n' + t('Balans: {n} ⚡', { n: p.balance }) + '\n\n' + t("To'lov raqami: {id}", { id: p.id.slice(0, 8) }),
    { reply_markup: new InlineKeyboard().webApp(t('Yangi montaj'), appUrl('/app')) })
}

export async function sendAdmin(text) {
  for (const id of config.adminIds) await tg().sendMessage(id, `⚠️ ${text}`).catch((e) => console.error('[admin alert]', e.message))
}
const appUrl = (p) => `${config.WEB_ORIGIN}${p}`
const TG_UPLOAD_MAX = 49 * 1024 * 1024

export const CAPTION_NAMES = {
  look: { klassik: 'Klassik', sariq: 'Sariq', blok: 'Qora fon', yashil: 'Yashil', kuchli: 'Katta harf' },
  pos: { tepa: 'Tepada', orta: "O'rtada", past: 'Pastda' },
  size: { s: 'Kichik', m: "O'rta", l: 'Katta' },
}
export const MUSIC_NAMES = { sokin: 'Sokin', quvnoq: 'Quvnoq', ilhom: 'Ilhom', yoq: "Yo'q" }
export const musicOf = (m) => m.edit_plan?.music ?? m.style_config?.music ?? 'yoq'
export const captionOf = (m) => ({ look: 'klassik', pos: 'past', size: 'm', on: !['dars', 'vlog'].includes(m.style_slug), ...(m.edit_plan?.caption ?? {}) })
const costOf = (m) => m.credit_cost ?? priceOf(m.style_cost, m.cost_unit, m.duration_ms, selectedClips(m).length)
const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
/** "1) 0:42–1:20 · Nega ko'pchilik…" per suggested clip. */
export const clipLines = (m) => (m.edit_plan?.clips ?? []).map((c, i) => `${i + 1}) ${mmss(c.start_ms)}–${mmss(c.end_ms)} · ${c.title}`).join('\n')

/** m: a montage row with style_slug, style_cost, cost_unit, duration_ms, edit_plan. */
export function approvalKeyboard(m, lang = m.language) {
  const t = (k, v) => tr(lang, k, v)
  const kb = new InlineKeyboard()
  const clips = m.edit_plan?.clips ?? []
  if (clips.length) { // podcast: tap a number to include/exclude that clip
    clips.forEach((c, i) => kb.text(`${c.selected ? '✅' : '⬜'} ${i + 1}`, `ck:${m.id}:${i}`))
    kb.row()
  }
  kb.text(t('✅ Tasdiqlash ({n} ⚡)', { n: costOf(m) }), `ap:${m.id}`).row()
  const c = captionOf(m)
  kb.text(`🎵 ${t('Musiqa')}: ${t(MUSIC_NAMES[musicOf(m)])}`, `mu:${m.id}`).row()
  kb.text(c.on ? `🎨 ${t('Subtitr')}: ${t(CAPTION_NAMES.look[c.look])}, ${t(CAPTION_NAMES.pos[c.pos]).toLowerCase()}` : `🎨 ${t("Subtitr: yo'q")}`, `cs:${m.id}`).row()
  return kb.webApp(t('✏️ Matnni tahrirlash'), appUrl(`/app/montaj/${m.id}`))
}

/** The caption menu: callback data cl:/cp:/cz:<id>:<value>, back with cb:<id>. */
export function captionKeyboard(m, lang = m.language) {
  const t = (k) => tr(lang, k)
  const c = captionOf(m)
  const kb = new InlineKeyboard()
  const row = (key, code, entries) => { for (const [v, name] of entries) kb.text(`${c[key] === v ? '✓ ' : ''}${t(name)}`, `${code}:${m.id}:${v}`); kb.row() }
  kb.text(`${c.on ? '✓ ' : ''}${t('Subtitr bor')}`, `co:${m.id}:1`).text(`${c.on ? '' : '✓ '}${t('Subtitrsiz')}`, `co:${m.id}:0`).row()
  if (!c.on) return kb.text(t('⬅️ Orqaga'), `cb:${m.id}`)
  const looks = Object.entries(CAPTION_NAMES.look)
  row('look', 'cl', looks.slice(0, 3)); row('look', 'cl', looks.slice(3))
  row('pos', 'cp', Object.entries(CAPTION_NAMES.pos))
  row('size', 'cz', Object.entries(CAPTION_NAMES.size))
  return kb.text(t('⬅️ Orqaga'), `cb:${m.id}`)
}

/** Autopilot: new drafts are waiting for the owner's approval. */
export async function sendSmm(u, { drafts = 0, reels = 0 }) {
  const t = (k, v) => tr(u.language, k, v)
  const lines = [t('🤖 SMM: yangi kontent tayyor.'), drafts ? t('📌 {n} ta carousel tasdiqlashni kutyapti.', { n: drafts }) : '',
    reels ? t('🎬 {n} ta reels ssenariysi: suratga olib yuboring.', { n: reels }) : ''].filter(Boolean)
  await tg().sendMessage(u.telegram_id, lines.join('\n'), { reply_markup: new InlineKeyboard().webApp(t("📱 SMM bo'limi"), appUrl('/app/smm')) })
}

export async function notifyUser(m, kind) {
  const chat = m.telegram_id
  const t = (k, v) => tr(m.language, k, v)
  const title = `«${m.title}»`
  if (kind === 'awaiting_approval') {
    if (m.edit_plan?.clips?.length) {
      await tg().sendMessage(chat,
        `${t('🎙 {title}: {n} ta klip topildi.', { title, n: m.edit_plan.clips.length })}\n\n${clipLines(m)}\n\n${t("Kerakli kliplarni belgilang (✅), keyin tasdiqlang. Har bir klip alohida reels bo'ladi.")}`,
        { reply_markup: approvalKeyboard(m) })
      return
    }
    const kept = (m.transcript ?? []).filter((s) => !s.cut).map((s) => s.text)
    const preview = kept.join(' ').slice(0, 700)
    const cuts = (m.transcript ?? []).filter((s) => s.cut).length
    await tg().sendMessage(chat,
      `${t('📝 {title} matnga aylantirildi.', { title })}\n\n${preview}${preview.length >= 700 ? '…' : ''}\n\n${t('✂️ Kesiladigan joylar: {n} ta.', { n: cuts })}\n${t("Xato so'z bo'lsa, tahrirlang. Hammasi to'g'ri bo'lsa, tasdiqlang.")}`,
      { reply_markup: approvalKeyboard(m) })
    return
  }
  if (kind === 'failed') {
    const refunded = m.status === 'failed' && m.approved_at
    const tooLong = /^Video (\d+) daqiqa: bu tur uchun (\d+) daqiqagacha/.exec(m.error ?? '')
    await tg().sendMessage(chat, `${t('😔 {title} montaji chiqmadi.', { title })}${refunded ? ' ' + t('Kreditlar hisobingizga qaytarildi.') : ''}\n` +
      (tooLong ? t('Video {n} daqiqa: bu tur uchun {max} daqiqagacha.', { n: tooLong[1], max: tooLong[2] })
        : /^Klip uchun/.test(m.error ?? '') ? t('Klip uchun yetarli gap topilmadi: kamida 20 soniyalik uzluksiz suhbat kerak')
          : t("Qayta urinib ko'ring yoki qo'llab-quvvatlashga yozing.")))
    return
  }
  if (kind === 'done') {
    const dir = await mkdtemp(path.join(tmpdir(), 'tg-'))
    try {
      // a podcast: one video per clip; otherwise the single montage
      const outputs = Object.entries(m.edit_plan?.outputs ?? {}).sort((a, b) => a[0] - b[0])
      const items = outputs.length
        ? outputs.map(([i, o]) => ({ key: o.key, name: `${m.title} - ${Number(i) + 1}-klip`, ig: `ig:${m.id}:${i}`,
          caption: t('✅ {n}-klip: {clip}', { n: Number(i) + 1, clip: m.edit_plan.clips?.[i]?.title ?? '' }) }))
        : [{ key: m.output_key, name: m.title, ig: `ig:${m.id}`, caption: t('✅ {title} tayyor ({style}). Video 7 kun saqlanadi.', { title, style: m.style_name }) }]
      for (const [k, it] of items.entries()) {
        const f = path.join(dir, `out-${k}.mp4`)
        await storage.download(it.key, f)
        // every video (each podcast clip too) gets its own Instagram button; the last one also opens the app
        const own = new InlineKeyboard().text(t('📲 Instagramga'), it.ig)
        const opts = { reply_markup: k === items.length - 1 ? own.row().webApp(t('Ochish'), appUrl(`/app/montaj/${m.id}`)) : own }
        if ((await stat(f)).size <= TG_UPLOAD_MAX) {
          await tg().sendVideo(chat, new InputFile(f, `${it.name}.mp4`), { caption: it.caption, supports_streaming: true, ...opts })
        } else {
          await tg().sendMessage(chat, `${it.caption}\n${t('Fayl Telegram uchun katta: ilovadan yuklab oling.')}`, opts)
        }
      }
      if (outputs.length) await tg().sendMessage(chat, t('Kliplar 7 kun saqlanadi.'))
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
}

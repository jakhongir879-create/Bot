// Messages to the user in Telegram. Our own wording.
import { Api, InputFile, InlineKeyboard } from 'grammy'
import { stat, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { config } from '../config.js'
import { storage } from '../storage/index.js'
import { tr } from '../i18n.js'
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

export function approvalKeyboard(m) {
  return new InlineKeyboard()
    .text(tr(m.language, '✅ Tasdiqlash ({n} ⚡)', { n: m.credit_cost }), `ap:${m.id}`).row()
    .webApp(tr(m.language, '✏️ Matnni tahrirlash'), appUrl(`/app/montaj/${m.id}`))
}

export async function notifyUser(m, kind) {
  const chat = m.telegram_id
  const t = (k, v) => tr(m.language, k, v)
  const title = `«${m.title}»`
  if (kind === 'awaiting_approval') {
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
      (tooLong ? t('Video {n} daqiqa: bu tur uchun {max} daqiqagacha.', { n: tooLong[1], max: tooLong[2] }) : t("Qayta urinib ko'ring yoki qo'llab-quvvatlashga yozing.")))
    return
  }
  if (kind === 'done') {
    const kb = new InlineKeyboard().webApp(t('Ochish'), appUrl(`/app/montaj/${m.id}`))
    const dir = await mkdtemp(path.join(tmpdir(), 'tg-'))
    try {
      const f = path.join(dir, 'montaj.mp4')
      await storage.download(m.output_key, f)
      const caption = t('✅ {title} tayyor ({style}). Video 7 kun saqlanadi.', { title, style: m.style_name })
      if ((await stat(f)).size <= TG_UPLOAD_MAX) {
        await tg().sendVideo(chat, new InputFile(f, `${m.title}.mp4`), { caption, supports_streaming: true, reply_markup: kb })
      } else {
        await tg().sendMessage(chat, `${caption}\n${t('Fayl Telegram uchun katta: ilovadan yuklab oling.')}`, { reply_markup: kb })
      }
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
}

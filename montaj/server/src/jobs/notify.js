// Messages to the user in Telegram. Our own wording.
import { Api, InputFile, InlineKeyboard } from 'grammy'
import { stat, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { config } from '../config.js'
import { storage } from '../storage/index.js'

let api
const tg = () => (api ??= new Api(config.TELEGRAM_BOT_TOKEN))
/** Tests only: swap in an Api whose calls are intercepted. */
export function _setApi(a) { api = a }
const som = (tiyin) => new Intl.NumberFormat('ru-RU').format(tiyin / 100).replace(/\u00a0/g, ' ')
const day = (d) => new Date(d).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' })

export async function sendReceipt(p) {
  await tg().sendMessage(p.telegram_id,
    `✅ To'lov qabul qilindi: ${p.package_name}, ${som(p.amount_tiyin)} so'm (${p.provider === 'payme' ? 'Payme' : p.provider === 'click' ? 'Click' : p.provider}).\n` +
    `Hisobingizga ${p.credits} ⚡ qo'shildi${p.expires_at ? `, ${day(p.expires_at)} gacha amal qiladi` : ''}.\nBalans: ${p.balance} ⚡\n\nTo'lov raqami: ${p.id.slice(0, 8)}`,
    { reply_markup: new InlineKeyboard().webApp('Yangi montaj', appUrl('/app')) })
}

export async function sendAdmin(text) {
  for (const id of config.adminIds) await tg().sendMessage(id, `⚠️ ${text}`).catch((e) => console.error('[admin alert]', e.message))
}
const appUrl = (p) => `${config.WEB_ORIGIN}${p}`
const TG_UPLOAD_MAX = 49 * 1024 * 1024

export function approvalKeyboard(m) {
  return new InlineKeyboard()
    .text(`✅ Tasdiqlash (${m.credit_cost} ⚡)`, `ap:${m.id}`).row()
    .webApp('✏️ Matnni tahrirlash', appUrl(`/app/montaj/${m.id}`))
}

export async function notifyUser(m, kind) {
  const chat = m.telegram_id
  if (kind === 'awaiting_approval') {
    const kept = (m.transcript ?? []).filter((s) => !s.cut).map((s) => s.text)
    const preview = kept.join(' ').slice(0, 700)
    const cuts = (m.transcript ?? []).filter((s) => s.cut).length
    await tg().sendMessage(chat,
      `📝 «${m.title}» matnga aylantirildi.\n\n${preview}${preview.length >= 700 ? '…' : ''}\n\n✂️ Kesiladigan joylar: ${cuts} ta.\nXato so'z bo'lsa, tahrirlang. Hammasi to'g'ri bo'lsa, tasdiqlang.`,
      { reply_markup: approvalKeyboard(m) })
    return
  }
  if (kind === 'failed') {
    const refunded = m.status === 'failed' && m.approved_at
    await tg().sendMessage(chat, `😔 «${m.title}» montaji chiqmadi.${refunded ? ' Kreditlar hisobingizga qaytarildi.' : ''}\n${m.error?.startsWith('Video ') ? m.error : 'Qayta urinib ko\'ring yoki @support ga yozing.'}`)
    return
  }
  if (kind === 'done') {
    const kb = new InlineKeyboard().webApp('Ochish', appUrl(`/app/montaj/${m.id}`))
    const dir = await mkdtemp(path.join(tmpdir(), 'tg-'))
    try {
      const f = path.join(dir, 'montaj.mp4')
      await storage.download(m.output_key, f)
      const caption = `✅ «${m.title}» tayyor (${m.style_name}). Video 7 kun saqlanadi.`
      if ((await stat(f)).size <= TG_UPLOAD_MAX) {
        await tg().sendVideo(chat, new InputFile(f, `${m.title}.mp4`), { caption, supports_streaming: true, reply_markup: kb })
      } else {
        await tg().sendMessage(chat, `${caption}\nFayl Telegram uchun katta: ilovadan yuklab oling.`, { reply_markup: kb })
      }
    } finally { await rm(dir, { recursive: true, force: true }) }
  }
}

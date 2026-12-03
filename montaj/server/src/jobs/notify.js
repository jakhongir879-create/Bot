// Messages to the user in Telegram. Our own wording.
import { Api, InputFile, InlineKeyboard } from 'grammy'
import { stat, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { config } from '../config.js'
import { storage } from '../storage/index.js'

let api
const tg = () => (api ??= new Api(config.TELEGRAM_BOT_TOKEN))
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

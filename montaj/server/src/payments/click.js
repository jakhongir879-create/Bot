// Click SHOP API (prepare / complete). Docs: docs.click.uz. Verify in Click's test environment before going live.
import { createHash, timingSafeEqual } from 'node:crypto'
import { tx } from '../db.js'
import { config } from '../config.js'
import { markPaid } from './service.js'

const md5 = (s) => createHash('md5').update(s).digest('hex')
const eq = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

export function sign(b, action) {
  const prep = action === 1 ? (b.merchant_prepare_id ?? '') : ''
  return md5(`${b.click_trans_id}${b.service_id}${config.CLICK_SECRET_KEY}${b.merchant_trans_id}${prep}${b.amount}${action}${b.sign_time}`)
}

/** action 0 = prepare, 1 = complete. Returns Click's response body. */
export async function handle(b, action) {
  const base = { click_trans_id: b.click_trans_id, merchant_trans_id: b.merchant_trans_id }
  const reply = (error, error_note, extra = {}) => ({ ...base, error, error_note, ...extra })
  if (!config.CLICK_SECRET_KEY || !b.sign_string || !eq(String(b.sign_string), sign(b, action))) return reply(-1, 'SIGN CHECK FAILED')
  if (Number(b.action) !== action) return reply(-3, 'Action not found')
  if (!/^[0-9a-f-]{36}$/i.test(b.merchant_trans_id ?? '')) return reply(-5, 'Order not found')

  return tx(async (c) => {
    const p = (await c.query(`select * from payments where id=$1 and provider='click' for update`, [b.merchant_trans_id])).rows[0]
    if (!p) return reply(-5, 'Order not found')
    if (Math.round(Number(b.amount) * 100) !== p.amount_tiyin) return reply(-2, 'Incorrect amount')
    if (action === 0) {
      if (p.status === 'paid') return reply(-4, 'Already paid')
      if (p.status === 'cancelled') return reply(-9, 'Transaction cancelled')
      await c.query(`update payments set provider_txn_id=$2, raw = raw || $3 where id=$1`, [p.id, String(b.click_trans_id), { click: { prepared_at: Date.now() } }])
      return reply(0, 'Success', { merchant_prepare_id: p.id })
    }
    if (String(b.merchant_prepare_id) !== p.id) return reply(-6, 'Transaction not found')
    if (p.status === 'paid') return reply(-4, 'Already paid', { merchant_confirm_id: p.id })
    if (Number(b.error) < 0) {
      await c.query(`update payments set status='cancelled', raw = raw || $2 where id=$1`, [p.id, { click: { error: b.error, note: b.error_note } }])
      return reply(-9, 'Transaction cancelled')
    }
    await markPaid(c, p.id, { providerTxnId: String(b.click_trans_id), raw: { click: { completed_at: Date.now() } } })
    return reply(0, 'Success', { merchant_confirm_id: p.id })
  })
}

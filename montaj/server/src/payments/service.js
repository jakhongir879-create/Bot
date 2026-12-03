import { q, one, tx } from '../db.js'
import { bad, notFound, conflict } from '../errors.js'
import { config } from '../config.js'
import * as credits from '../services/credits.js'
import { enqueue, alertAdmins } from '../queue.js'

export async function listPackages() {
  return (await q(`select slug, name, kind, credits, price_tiyin, valid_days, queue_priority, free_fixes from packages where is_active order by sort`)).rows
}

export async function createPayment(userId, { packageSlug, provider }) {
  const pkg = await one(`select * from packages where slug=$1 and is_active`, [packageSlug])
  if (!pkg) throw bad('bad_package', 'Paket topilmadi')
  if (pkg.kind === 'trial') {
    if (await one('select 1 from trial_uses where user_id=$1', [userId])) throw conflict('trial_used', 'Sinov montaji har hisobga bir marta beriladi')
    // one open trial payment per account: reuse it (same provider) or replace it if the provider never started it
    const open = await one(`select p.* from payments p join packages k on k.id=p.package_id where p.user_id=$1 and k.kind='trial' and p.status='pending'`, [userId])
    if (open && open.provider === provider) return { payment: open, payUrl: payUrl(open) }
    if (open && open.provider_txn_id) throw conflict('trial_pending', 'Sinov to\'lovi allaqachon boshlangan. Avvalgi to\'lovni yakunlang.')
    if (open) await q(`update payments set status='cancelled' where id=$1 and status='pending' and provider_txn_id is null`, [open.id])
  }
  const p = await one(`insert into payments (user_id, package_id, provider, amount_tiyin) values ($1,$2,$3,$4) returning *`,
    [userId, pkg.id, provider, pkg.price_tiyin])
  return { payment: p, payUrl: payUrl(p) }
}

function payUrl(p) {
  if (p.provider === 'payme' && config.PAYME_MERCHANT_ID) {
    const params = Buffer.from(`m=${config.PAYME_MERCHANT_ID};ac.payment_id=${p.id};a=${p.amount_tiyin};c=${config.WEB_ORIGIN}/app/balans?paid=${p.id}`).toString('base64')
    return `https://${config.PAYMENT_TEST_MODE ? 'checkout.test.paycom.uz' : 'checkout.paycom.uz'}/${params}`
  }
  if (p.provider === 'click' && config.CLICK_SERVICE_ID) {
    const u = new URL('https://my.click.uz/services/pay')
    u.search = new URLSearchParams({ service_id: config.CLICK_SERVICE_ID, merchant_id: config.CLICK_MERCHANT_ID, amount: String(p.amount_tiyin / 100),
      transaction_param: p.id, return_url: `${config.WEB_ORIGIN}/app/balans?paid=${p.id}` }).toString()
    return u.toString()
  }
  return null // provider not configured: only the test-complete route works (non-production)
}

/** Marks a payment paid and grants its lot. Safe to call many times. Returns true the first time. */
export async function markPaid(c, paymentId, { providerTxnId, raw } = {}) {
  const p = (await c.query(`select p.*, k.credits, k.kind, k.valid_days, k.queue_priority from payments p join packages k on k.id=p.package_id
                            where p.id=$1 for update of p`, [paymentId])).rows[0]
  if (!p) throw notFound('To\'lov topilmadi')
  if (p.status === 'paid') return false
  await c.query(`update payments set status='paid', paid_at=now(), provider_txn_id=coalesce($2, provider_txn_id), raw = raw || $3 where id=$1`,
    [paymentId, providerTxnId ?? null, raw ?? {}])
  const trial = p.kind === 'trial'
  if (trial) {
    const ins = await c.query('insert into trial_uses (user_id, payment_id) values ($1,$2) on conflict (user_id) do nothing', [p.user_id, paymentId])
    // a second paid trial should not happen; the money is in, so credit it and tell the admins to refund
    if (!ins.rowCount) alertAdmins(`Ikkinchi sinov to'lovi: payment ${paymentId}. Qaytarishni ko'rib chiqing.`)
  }
  await credits.grant(c, { userId: p.user_id, kind: p.kind === 'subtitle' ? 'subtitle' : 'montage', source: trial ? 'trial' : 'purchase',
    paymentId, amount: p.credits, validDays: p.valid_days, priority: p.queue_priority, note: `package ${p.package_id}` })
  // receipt in Telegram; sent after a short delay and only if the payment is still paid then
  await enqueue('notify', { kind: 'payment', paymentId }, { singletonKey: `pay-${paymentId}`, startAfter: 5 }).catch((e) => console.error('[receipt]', e.message))
  return true
}

export async function listForUser(userId) {
  return (await q(`select p.id, k.slug as package_slug, k.name as package_name, p.provider, p.amount_tiyin, p.status, p.created_at, p.paid_at
                   from payments p join packages k on k.id=p.package_id where p.user_id=$1 order by p.created_at desc limit 50`, [userId])).rows
}

export const testComplete = (paymentId) => tx((c) => markPaid(c, paymentId, { raw: { test: true } }))

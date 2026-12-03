// Payme Merchant API (JSON-RPC 2.0). Docs: developer.help.paycom.uz. Verify every case in the Payme sandbox before going live.
import { timingSafeEqual } from 'node:crypto'
import { tx, one, q } from '../db.js'
import { config } from '../config.js'
import { markPaid } from './service.js'

const TIMEOUT_MS = 12 * 3600 * 1000
const E = {
  auth: { code: -32504, message: 'Insufficient privilege' },
  method: { code: -32601, message: 'Method not found' },
  parse: { code: -32700, message: 'Parse error' },
  amount: { code: -31001, message: { uz: 'Noto\'g\'ri summa', ru: 'Неверная сумма', en: 'Wrong amount' } },
  notFoundTx: { code: -31003, message: { uz: 'Tranzaksiya topilmadi', ru: 'Транзакция не найдена', en: 'Transaction not found' } },
  cantCancel: { code: -31007, message: { uz: 'Bekor qilib bo\'lmaydi', ru: 'Невозможно отменить', en: 'Cannot cancel' } },
  cantPerform: { code: -31008, message: { uz: 'Bajarib bo\'lmaydi', ru: 'Невозможно выполнить', en: 'Cannot perform' } },
  account: { code: -31050, message: { uz: 'Buyurtma topilmadi', ru: 'Заказ не найден', en: 'Order not found' }, data: 'payment_id' },
}
const err = (id, e) => ({ jsonrpc: '2.0', id, error: e })
const ok = (id, result) => ({ jsonrpc: '2.0', id, result })

export function authorized(header) {
  if (!config.PAYME_KEY || !header?.startsWith('Basic ')) return false
  const got = Buffer.from(header.slice(6), 'base64').toString()
  const want = `Paycom:${config.PAYME_KEY}`
  return got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want))
}

const st = (p) => p.raw?.payme ?? null
const view = (p) => {
  const s = st(p)
  return { create_time: s.create_time, perform_time: s.perform_time ?? 0, cancel_time: s.cancel_time ?? 0,
    transaction: p.id, state: s.state, reason: s.reason ?? null }
}

async function findOrder(account) {
  const id = account?.payment_id
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null
  return one(`select * from payments where id=$1 and provider='payme'`, [id])
}

export async function handle(body, authHeader) {
  const { id, method, params } = body ?? {}
  if (!authorized(authHeader)) return err(id, E.auth)
  if (!method) return err(id, E.parse)
  switch (method) {
    case 'CheckPerformTransaction': {
      const p = await findOrder(params?.account)
      if (!p || p.status !== 'pending') return err(id, E.account)
      if (Number(params.amount) !== p.amount_tiyin) return err(id, E.amount)
      return ok(id, { allow: true })
    }
    case 'CreateTransaction': {
      return tx(async (c) => {
        const byTx = (await c.query(`select * from payments where provider='payme' and provider_txn_id=$1 for update`, [params.id])).rows[0]
        if (byTx) {
          if (st(byTx).state !== 1) return err(id, E.cantPerform)
          return ok(id, { create_time: st(byTx).create_time, transaction: byTx.id, state: 1 })
        }
        const p = await findOrder(params?.account)
        if (!p) return err(id, E.account)
        const locked = (await c.query('select * from payments where id=$1 for update', [p.id])).rows[0]
        if (locked.status !== 'pending' || locked.provider_txn_id) return err(id, { ...E.account, code: -31051 }) // order busy with another transaction
        if (Number(params.amount) !== locked.amount_tiyin) return err(id, E.amount)
        const payme = { id: params.id, create_time: Date.now(), state: 1 }
        await c.query(`update payments set provider_txn_id=$2, raw = raw || $3 where id=$1`, [p.id, params.id, { payme }])
        return ok(id, { create_time: payme.create_time, transaction: p.id, state: 1 })
      })
    }
    case 'PerformTransaction': {
      return tx(async (c) => {
        const p = (await c.query(`select * from payments where provider='payme' and provider_txn_id=$1 for update`, [params.id])).rows[0]
        if (!p) return err(id, E.notFoundTx)
        const s = st(p)
        if (s.state === 2) return ok(id, { transaction: p.id, perform_time: s.perform_time, state: 2 })
        if (s.state !== 1) return err(id, E.cantPerform)
        if (Date.now() - s.create_time > TIMEOUT_MS) {
          const payme = { ...s, state: -1, reason: 4, cancel_time: Date.now() }
          await c.query(`update payments set status='cancelled', raw = raw || $2 where id=$1`, [p.id, { payme }])
          return err(id, E.cantPerform)
        }
        const payme = { ...s, state: 2, perform_time: Date.now() }
        await c.query(`update payments set raw = raw || $2 where id=$1`, [p.id, { payme }])
        await markPaid(c, p.id, { providerTxnId: params.id })
        return ok(id, { transaction: p.id, perform_time: payme.perform_time, state: 2 })
      })
    }
    case 'CancelTransaction': {
      return tx(async (c) => {
        const p = (await c.query(`select * from payments where provider='payme' and provider_txn_id=$1 for update`, [params.id])).rows[0]
        if (!p) return err(id, E.notFoundTx)
        const s = st(p)
        if (s.state === -1 || s.state === -2) return ok(id, { transaction: p.id, cancel_time: s.cancel_time, state: s.state })
        if (s.state === 2) return err(id, E.cantCancel) // credits already granted; refunds go through support
        const payme = { ...s, state: -1, reason: params.reason ?? null, cancel_time: Date.now() }
        await c.query(`update payments set status='cancelled', raw = raw || $2 where id=$1`, [p.id, { payme }])
        return ok(id, { transaction: p.id, cancel_time: payme.cancel_time, state: -1 })
      })
    }
    case 'CheckTransaction': {
      const p = await one(`select * from payments where provider='payme' and provider_txn_id=$1`, [params.id])
      if (!p) return err(id, E.notFoundTx)
      return ok(id, view(p))
    }
    case 'GetStatement': {
      const rows = (await q(
        `select * from payments where provider='payme' and (raw->'payme'->>'create_time')::bigint between $1 and $2 order by created_at`,
        [params.from, params.to])).rows
      return ok(id, { transactions: rows.map((p) => ({ id: st(p).id, time: st(p).create_time, amount: p.amount_tiyin,
        account: { payment_id: p.id }, ...view(p), transaction: p.id })) })
    }
    default:
      return err(id, E.method)
  }
}

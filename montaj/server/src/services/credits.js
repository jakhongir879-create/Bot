// Credits = expiring lots + an append-only ledger. All functions take a client inside a transaction.
import { conflict } from '../errors.js'

const ACTIVE = `remaining > 0 and (expires_at is null or expires_at > now())`

export async function balance(c, userId, kind = 'montage') {
  const r = await c.query(`select coalesce(sum(remaining),0)::int as n, coalesce(max(priority),0)::int as p
                           from credit_lots where user_id=$1 and kind=$2 and ${ACTIVE}`, [userId, kind])
  return { credits: r.rows[0].n, priority: r.rows[0].p }
}

export async function grant(c, { userId, kind = 'montage', source, paymentId = null, amount, validDays = 30, priority = 0, note }) {
  const lot = await c.query(
    `insert into credit_lots (user_id, kind, source, payment_id, granted, remaining, priority, expires_at)
     values ($1,$2,$3,$4,$5,$5,$6, case when $7::int is null then null else now() + make_interval(days => $7::int) end)
     on conflict (payment_id) where payment_id is not null do nothing
     returning id`, [userId, kind, source, paymentId, amount, priority, validDays])
  if (!lot.rows[0]) return null // this payment was already credited
  await c.query(`insert into credit_ledger (user_id, lot_id, delta, reason, note) values ($1,$2,$3,'grant',$4)`, [userId, lot.rows[0].id, amount, note ?? source])
  return lot.rows[0].id
}

/** Takes `amount` from the lots that expire first. Throws 409 no_credits. */
export async function charge(c, userId, amount, { montageId = null, brollId = null, kind = 'montage' } = {}) {
  if (amount <= 0) return
  const lots = (await c.query(
    `select id, remaining from credit_lots where user_id=$1 and kind=$2 and ${ACTIVE}
     order by expires_at asc nulls last, created_at asc for update`, [userId, kind])).rows
  if (lots.reduce((s, l) => s + l.remaining, 0) < amount) throw conflict('no_credits', 'Kredit yetarli emas')
  let left = amount
  for (const l of lots) {
    if (!left) break
    const take = Math.min(left, l.remaining)
    await c.query('update credit_lots set remaining = remaining - $2 where id=$1', [l.id, take])
    await c.query(`insert into credit_ledger (user_id, lot_id, delta, reason, montage_id, broll_id) values ($1,$2,$3,'charge',$4,$5)`,
      [userId, l.id, -take, montageId, brollId])
    left -= take
  }
}

/** Gives back everything charged for a montage, once. Expired lots get a fresh 30-day lot instead. */
export async function refundMontage(c, montageId) {
  await c.query('select pg_advisory_xact_lock(hashtext($1))', [montageId])
  const already = await c.query(`select 1 from credit_ledger where montage_id=$1 and reason='refund' limit 1`, [montageId])
  if (already.rowCount) return 0
  const rows = (await c.query(
    `select l.user_id, l.lot_id, -l.delta as amount, cl.kind, (cl.expires_at is not null and cl.expires_at <= now()) as expired
     from credit_ledger l join credit_lots cl on cl.id = l.lot_id
     where l.montage_id=$1 and l.reason='charge'`, [montageId])).rows
  let total = 0
  for (const r of rows) {
    if (r.expired) {
      const lot = await grant(c, { userId: r.user_id, kind: r.kind, source: 'bonus', amount: r.amount, note: 'refund (lot expired)' })
      await c.query(`update credit_ledger set reason='refund', montage_id=$2 where lot_id=$1 and reason='grant'`, [lot, montageId])
    } else {
      await c.query('update credit_lots set remaining = remaining + $2 where id=$1', [r.lot_id, r.amount])
      await c.query(`insert into credit_ledger (user_id, lot_id, delta, reason, montage_id) values ($1,$2,$3,'refund',$4)`, [r.user_id, r.lot_id, r.amount, montageId])
    }
    total += r.amount
  }
  return total
}

/** Hourly: zero out expired lots, with a ledger line for what was lost. */
export async function expireLots(c) {
  const r = await c.query(
    `with old as (select id, user_id, remaining from credit_lots where remaining > 0 and expires_at <= now() for update),
          upd as (update credit_lots cl set remaining = 0 from old where cl.id = old.id returning old.id, old.user_id, old.remaining)
     insert into credit_ledger (user_id, lot_id, delta, reason) select user_id, id, -remaining, 'expire' from upd`)
  return r.rowCount
}

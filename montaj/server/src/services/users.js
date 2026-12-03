import { q, one, tx } from '../db.js'
import { config } from '../config.js'
import { storage } from '../storage/index.js'
import * as credits from './credits.js'

export const WELCOME_CREDITS = 0 // the first real reels is the paid trial (see /replica-launch)

export async function upsertTelegram(tg, { refCode } = {}) {
  return tx(async (c) => {
    const ref = refCode ? (await c.query('select id from users where ref_code=$1', [refCode])).rows[0]?.id ?? null : null
    const r = await c.query(
      `insert into users (telegram_id, first_name, username, language, referred_by, is_admin)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (telegram_id) do update set first_name=excluded.first_name, username=excluded.username,
         is_admin = users.is_admin or excluded.is_admin
       returning *, (xmax = 0) as created`,
      [tg.id, tg.first_name ?? null, tg.username ?? null, tg.language_code === 'ru' ? 'ru' : 'uz', ref, config.adminIds.has(String(tg.id))])
    const u = r.rows[0]
    if (u.created && WELCOME_CREDITS > 0) await credits.grant(c, { userId: u.id, source: 'bonus', amount: WELCOME_CREDITS, note: 'welcome' })
    return u
  })
}

export async function publicMe(user) {
  const bal = await one(`select coalesce(sum(remaining) filter (where kind='montage'),0)::int as montage,
                                coalesce(sum(remaining) filter (where kind='subtitle'),0)::int as subtitle,
                                min(expires_at) filter (where kind='montage') as next_expiry
                         from credit_lots where user_id=$1 and remaining>0 and (expires_at is null or expires_at>now())`, [user.id])
  const trial = await one('select 1 as used from trial_uses where user_id=$1', [user.id])
  const active = await one(`select count(*)::int as n from montages where user_id=$1 and status in ('uploading','transcribing','awaiting_approval','queued','rendering')`, [user.id])
  return { id: user.id, firstName: user.first_name, username: user.username, language: user.language, refCode: user.ref_code,
    isAdmin: user.is_admin, trialAvailable: !trial, balance: bal.montage, subtitleMinutes: bal.subtitle, nextExpiry: bal.next_expiry, activeMontages: active.n }
}

export async function deleteAccount(userId) {
  const keys = (await q(`select p.file_key as k from montage_parts p join montages m on m.id=p.montage_id where m.user_id=$1
                         union select output_key from montages where user_id=$1 and output_key is not null
                         union select srt_key from montages where user_id=$1 and srt_key is not null
                         union select edit_plan->>'source_key' from montages where user_id=$1 and edit_plan ? 'source_key'
                         union select o.value->>'key' from montages m, jsonb_each(coalesce(m.edit_plan->'outputs','{}'::jsonb)) o where m.user_id=$1
                         union select o.value->>'srt' from montages m, jsonb_each(coalesce(m.edit_plan->'outputs','{}'::jsonb)) o where m.user_id=$1`, [userId])).rows.map((r) => r.k).filter(Boolean)
  await q('delete from users where id=$1', [userId]) // cascades montages, lots, ledger; payments are anonymised
  await Promise.allSettled(keys.map((k) => storage.remove(k)))
}

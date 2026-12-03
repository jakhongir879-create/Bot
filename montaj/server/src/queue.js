// pg-boss on the same Postgres: no Redis.
import { PgBoss } from 'pg-boss'
import { createHash } from 'node:crypto'
import { config } from './config.js'

export const QUEUES = ['transcribe', 'render', 'notify', 'expire-credits', 'cleanup-files', 'stuck-montages', 'publish-posts', 'refresh-ig-tokens', 'smm-autopilot']
let boss
export async function getBoss() {
  if (boss) return boss
  boss = new PgBoss({ connectionString: config.DATABASE_URL })
  boss.on('error', (e) => console.error('[pg-boss]', e.message))
  await boss.start()
  for (const q of QUEUES) await boss.createQueue(q).catch(() => {})
  return boss
}
export async function enqueue(name, data, opts = {}) {
  const b = await getBoss()
  return b.send(name, data, { retryLimit: 2, retryDelay: 30, retryBackoff: true, ...opts })
}
/** Telegram alert to the admins (ADMIN_TELEGRAM_IDS). The same text is sent at most once per 10 minutes. Never throws. */
export async function alertAdmins(text) {
  try {
    const key = 'adm-' + createHash('sha1').update(String(text)).digest('hex').slice(0, 16)
    await enqueue('notify', { kind: 'admin', text: String(text).slice(0, 3500) }, { singletonKey: key, singletonSeconds: 600 })
  } catch (e) { console.error('[alert]', e.message) }
}
export async function stopBoss() { if (boss) { await boss.stop({ graceful: true, timeout: 5000 }); boss = undefined } }

// pg-boss on the same Postgres: no Redis.
import { PgBoss } from 'pg-boss'
import { config } from './config.js'

export const QUEUES = ['transcribe', 'render', 'notify', 'expire-credits', 'cleanup-files', 'stuck-montages']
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
export async function stopBoss() { if (boss) { await boss.stop({ graceful: true, timeout: 5000 }); boss = undefined } }

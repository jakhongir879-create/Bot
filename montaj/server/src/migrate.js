// Runs migrations/*.sql in name order, once each, inside a transaction.
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { pool } from './db.js'

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations')

export async function migrate({ log = console.log } = {}) {
  const c = await pool.connect()
  try {
    await c.query('select pg_advisory_lock(727001)')
    await c.query('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())')
    const done = new Set((await c.query('select name from schema_migrations')).rows.map((r) => r.name))
    for (const f of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(f)) continue
      const sql = await readFile(path.join(dir, f), 'utf8')
      await c.query('begin')
      try {
        await c.query(sql)
        await c.query('insert into schema_migrations (name) values ($1)', [f])
        await c.query('commit')
        log(`migrated ${f}`)
      } catch (e) {
        await c.query('rollback')
        throw new Error(`${f}: ${e.message}`)
      }
    }
  } finally {
    await c.query('select pg_advisory_unlock(727001)').catch(() => {})
    c.release()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  migrate().then(() => pool.end()).catch((e) => { console.error(e.message); process.exit(1) })
}

// Test env: must be set before any src/ import.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL ??= 'postgres://postgres@localhost:54329/montaj_test'
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123'
process.env.TELEGRAM_BOT_TOKEN = '123456:TEST-TOKEN'
process.env.STORAGE_DRIVER = 'local'
process.env.LOCAL_STORAGE_DIR = mkdtempSync(path.join(tmpdir(), 'montaj-test-'))
process.env.STT_DRIVER = 'fake'
process.env.PAYMENT_TEST_MODE = 'true'
process.env.PAYME_KEY = 'payme-test-key'
process.env.PAYME_MERCHANT_ID = 'merchant-test'
process.env.CLICK_SECRET_KEY = 'click-secret'
process.env.CLICK_SERVICE_ID = '111'
process.env.CLICK_MERCHANT_ID = '222'

const { pool } = await import('../src/db.js')
const { migrate } = await import('../src/migrate.js')
const { createApp } = await import('../src/app.js')

export async function resetDb() {
  await pool.query('drop schema if exists public cascade; create schema public; drop schema if exists pgboss cascade')
  await migrate({ log: () => {} })
}

export async function startServer() {
  const app = createApp()
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)) })
  const base = `http://127.0.0.1:${server.address().port}`
  process.env.API_PUBLIC_URL = base
  const { config } = await import('../src/config.js')
  config.API_PUBLIC_URL = base // local storage URLs point at this test server
  return { base, close: () => new Promise((r) => server.close(r)) }
}

/** A tiny cookie-keeping client. */
export function client(base) {
  let cookie = ''
  const call = async (method, p, body, headers = {}) => {
    const r = await fetch(base + p, {
      method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
    })
    const sc = r.headers.get('set-cookie')
    if (sc) cookie = sc.split(';')[0]
    const ct = r.headers.get('content-type') ?? ''
    return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text() }
  }
  return {
    get: (p, h) => call('GET', p, undefined, h), post: (p, b, h) => call('POST', p, b ?? {}, h), patch: (p, b) => call('PATCH', p, b),
    del: (p, b) => call('DELETE', p, b ?? {}), raw: call,
  }
}

export { pool }

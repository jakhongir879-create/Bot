// Telegram auth checks, per core.telegram.org/bots/webapps and /widgets/login.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto'

const MAX_AGE_S = 24 * 3600

function safeEq(a, b) {
  const x = Buffer.from(a, 'hex'), y = Buffer.from(b, 'hex')
  return x.length === y.length && timingSafeEqual(x, y)
}
function checkString(entries) {
  return entries.filter(([k]) => k !== 'hash').sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n')
}
function fresh(authDate, now) {
  const t = Number(authDate)
  return Number.isFinite(t) && now / 1000 - t < MAX_AGE_S && t - now / 1000 < 60
}

/** Mini App initData (query string). Returns the Telegram user or null. */
export function verifyInitData(initData, botToken, now = Date.now()) {
  if (!initData || !botToken) return null
  const params = new URLSearchParams(initData)
  const hash = params.get('hash')
  if (!hash) return null
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const calc = createHmac('sha256', secret).update(checkString([...params.entries()])).digest('hex')
  if (!safeEq(calc, hash) || !fresh(params.get('auth_date'), now)) return null
  try {
    const u = JSON.parse(params.get('user') ?? 'null')
    return u?.id ? { id: u.id, first_name: u.first_name, username: u.username, language_code: u.language_code, start_param: params.get('start_param') } : null
  } catch { return null }
}

/** Login Widget payload (object). Returns the Telegram user or null. */
export function verifyLoginWidget(data, botToken, now = Date.now()) {
  if (!data?.hash || !botToken) return null
  const secret = createHash('sha256').update(botToken).digest()
  const entries = Object.entries(data).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])
  const calc = createHmac('sha256', secret).update(checkString(entries)).digest('hex')
  if (!safeEq(calc, String(data.hash)) || !fresh(data.auth_date, now)) return null
  return { id: Number(data.id), first_name: data.first_name, username: data.username }
}

/** Test helper: builds a valid initData string (used by tests only). */
export function signInitData(fields, botToken) {
  const entries = Object.entries(fields).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const hash = createHmac('sha256', secret).update(checkString(entries)).digest('hex')
  return new URLSearchParams([...entries, ['hash', hash]]).toString()
}
export function signLoginWidget(fields, botToken) {
  const entries = Object.entries(fields).map(([k, v]) => [k, String(v)])
  const secret = createHash('sha256').update(botToken).digest()
  return { ...fields, hash: createHmac('sha256', secret).update(checkString(entries)).digest('hex') }
}

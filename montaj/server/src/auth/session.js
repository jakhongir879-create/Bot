import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { one } from '../db.js'
import { HttpError } from '../errors.js'

const COOKIE = 'mt_session'
const TTL_S = 30 * 24 * 3600

export function setSession(res, user) {
  const token = jwt.sign({ sub: user.id, v: 1 }, config.JWT_SECRET, { expiresIn: TTL_S, algorithm: 'HS256' })
  res.cookie(COOKIE, token, {
    httpOnly: true, secure: config.NODE_ENV === 'production', sameSite: config.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: TTL_S * 1000, path: '/',
  })
  return token
}
export function clearSession(res) { res.clearCookie(COOKIE, { path: '/' }) }

/** Loads req.user from the cookie (or Bearer for the Mini App). */
export async function loadUser(req, _res, next) {
  try {
    const raw = req.cookies?.[COOKIE] ?? req.get('authorization')?.replace(/^Bearer /, '')
    if (raw) {
      const p = jwt.verify(raw, config.JWT_SECRET, { algorithms: ['HS256'] })
      const u = await one('select * from users where id = $1 and blocked_at is null', [p.sub])
      if (u) req.user = u
    }
  } catch { /* invalid/expired token: anonymous */ }
  next()
}

export function requireUser(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'unauthorized', 'Avval tizimga kiring'))
  next()
}
export function requireAdmin(req, _res, next) {
  if (!req.user?.is_admin) return next(new HttpError(403, 'forbidden', 'Faqat admin'))
  next()
}

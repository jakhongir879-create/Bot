// Tokens of connected accounts are stored encrypted (AES-256-GCM, key derived from JWT_SECRET).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { config } from '../config.js'

const key = () => createHash('sha256').update(`token-enc:${config.JWT_SECRET}`).digest()
export function seal(text) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([c.update(String(text), 'utf8'), c.final()])
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64url')).join('.')
}
export function open(sealed) {
  const [iv, tag, data] = sealed.split('.').map((s) => Buffer.from(s, 'base64url'))
  const d = createDecipheriv('aes-256-gcm', key(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(data), d.final()]).toString('utf8')
}

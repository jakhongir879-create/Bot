// Real data layer: talks to montaj/server. Same function names and shapes as api.fake.js.
import { TYPES, STYLES, PACKAGES } from './seed.js'

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8080').replace(/\/$/, '')
const TOKEN_KEY = 'montaj.token'
let token = null
try { token = sessionStorage.getItem(TOKEN_KEY) } catch { /* storage blocked */ }
const setToken = (t) => { token = t; try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ } }

export class ApiError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status }
}

async function call(method, path, body) {
  let r
  try {
    r = await fetch(BASE + path, {
      method, credentials: 'include',
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch { throw new ApiError('network', 'Internet aloqasi yo\'q. Qayta urinib ko\'ring.') }
  if (r.status === 204) return null
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text()
  if (!r.ok) {
    if (r.status === 401) setToken(null)
    throw new ApiError(data?.error ?? 'http', data?.message ?? 'Xato yuz berdi', r.status)
  }
  return data
}

/* auth --------------------------------------------------------------------- */
const tgWebApp = () => window.Telegram?.WebApp
const signedIn = (me) => { setToken(me.token); const { token: _t, ...rest } = me; return rest }

export async function loginWithTelegram(widgetUser) {
  const initData = tgWebApp()?.initData
  if (initData) return signedIn(await call('POST', '/auth/telegram/webapp', { initData }))
  if (widgetUser) return signedIn(await call('POST', '/auth/telegram/widget', widgetUser))
  if (import.meta.env.DEV || import.meta.env.VITE_DEV_LOGIN === '1') return signedIn(await call('POST', '/auth/dev', { id: 1001, first_name: 'Sinovchi' }))
  throw new ApiError('no_telegram', 'Telegram orqali kirish tugmasidan foydalaning')
}
export async function logout() { await call('POST', '/auth/logout'); setToken(null) }
export const getMe = () => call('GET', '/me')
export const updateMe = (patch) => call('PATCH', '/me', patch)
export async function deleteMe() { await call('DELETE', '/me', { confirm: true }); setToken(null) }

/* catalogue: server data + presentation metadata kept on the client ----------------- */
export async function listTypes() {
  const server = await call('GET', '/types')
  return TYPES.map((t) => ({ ...t, disabled: !server.find((s) => s.id === t.id)?.is_active }))
}
export async function listStyles(type) {
  const list = await call('GET', `/styles${type ? `?type=${encodeURIComponent(type)}` : ''}`)
  return list.map((s) => ({ ...s, preview: STYLES.find((x) => x.id === s.id)?.preview ?? s.name }))
}
export async function listPackages() {
  const list = await call('GET', '/packages')
  return list.filter((p) => p.kind !== 'trial').map((p) => {
    const meta = PACKAGES.find((x) => x.slug === p.slug) ?? {}
    return { ...meta, slug: p.slug, name: p.name, credits: p.credits, price: p.price_tiyin / 100, validDays: p.valid_days }
  })
}

/* montages ------------------------------------------------------------------------------ */
const norm = (m) => m && ({
  ...m,
  expiresAt: m.expiresAt ? new Date(m.expiresAt).getTime() : null,
  createdAt: m.createdAt ? new Date(m.createdAt).getTime() : null,
})
const uploads = new Map()

/** One file, or parts in play order: files = [{ file, role: 'hook' | 'main' | 'cta' }]. */
export async function createMontage({ styleId, file, files, media = 'video' }) {
  const list = files ?? [{ file, role: 'main' }]
  const main = list.find((x) => x.role === 'main') ?? list.find((x) => x.role !== 'ref')
  const r = await call('POST', '/montages', { styleId, title: main.file.name,
    parts: list.map(({ file: f, role }) => ({ mime: f.type || 'video/mp4', size: f.size, name: f.name, role, media })) })
  uploads.set(r.id, r.uploads)
  return { id: r.id, status: 'uploading' }
}

function putFile(u, file, onBytes, signal) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open(u.method, u.url)
    for (const [k, v] of Object.entries(u.headers ?? {})) x.setRequestHeader(k, v)
    x.upload.onprogress = (e) => e.lengthComputable && onBytes(e.loaded)
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new ApiError('upload', 'Yuklashda xato')))
    x.onerror = () => reject(new ApiError('network', 'Yuklash uzildi. Internetni tekshiring.'))
    x.onabort = () => reject(new ApiError('aborted', 'Yuklash bekor qilindi.'))
    signal?.addEventListener('abort', () => x.abort(), { once: true })
    x.send(file)
  })
}

/** Uploads the file (or the parts, same order as createMontage) with one overall progress 0..100. */
export async function uploadMontageFile(id, fileOrFiles, onProgress, signal) {
  const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles]
  const targets = uploads.get(id) ?? []
  if (targets.length !== files.length) throw new ApiError('no_upload', 'Yuklash havolasi topilmadi, qaytadan boshlang')
  const total = files.reduce((n, f) => n + f.size, 0) || 1
  let done = 0
  for (const [i, f] of files.entries()) {
    await putFile(targets[i], f, (loaded) => onProgress?.(Math.round(((done + loaded) / total) * 100)), signal)
    done += f.size
  }
  uploads.delete(id)
  return norm(await call('POST', `/montages/${id}/uploaded`))
}

export const getMontage = async (id) => norm(await call('GET', `/montages/${encodeURIComponent(id)}`))
export const listMontages = async () => (await call('GET', '/montages')).map(norm)
export const saveTranscript = async (id, transcript) => norm(await call('PATCH', `/montages/${id}/transcript`, { transcript }))
export const setMontageOptions = async (id, options) => norm(await call('PATCH', `/montages/${id}/options`, options))
export const approveMontage = async (id) => norm(await call('POST', `/montages/${id}/approve`))
export const cancelMontage = (id) => call('POST', `/montages/${id}/cancel`)
export const requestFix = async (id) => norm(await call('POST', `/montages/${id}/fix`, {}))
export const getDownloadUrl = async (id, clip) => (await call('GET', `/montages/${id}/download${clip == null ? '' : `?clip=${clip}`}`)).url
export async function downloadSrt(id, filename) {
  const r = await fetch(`${BASE}/montages/${id}/srt`, { credentials: 'include', headers: token ? { authorization: `Bearer ${token}` } : {} })
  if (!r.ok) throw new ApiError('srt', 'Subtitr hali tayyor emas')
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: filename })
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/* billing -------------------------------------------------------------------------------- */
export async function createPayment({ packageSlug, provider }) {
  const r = await call('POST', '/payments', { packageSlug, provider })
  return { payment: r.payment, payUrl: r.payUrl }
}
export const completeTestPayment = (id) => call('POST', `/payments/${id}/test-complete`)
export async function listPayments() {
  return (await call('GET', '/payments')).map((p) => ({ id: p.id, packageSlug: p.package_slug, packageName: p.package_name, provider: p.provider,
    amount: p.amount_tiyin / 100, status: p.status, createdAt: new Date(p.created_at).getTime() }))
}

/* SMM: Instagram account, post queue, weekly slots ------------------------------------------------ */
export const getInstagram = () => call('GET', '/social/instagram')
export async function connectInstagram() { window.location.href = (await call('POST', '/social/instagram/connect')).url }
export const disconnectInstagram = () => call('DELETE', '/social/instagram')
export const getSlots = () => call('GET', '/social/slots')
export const setSlots = (slots) => call('PUT', '/social/slots', { slots })
export const listPosts = () => call('GET', '/posts')
export const createPost = ({ montageId, clip = null, caption }) => call('POST', '/posts', { montageId, clip, caption })
export const setPostCaption = (id, caption) => call('PATCH', `/posts/${id}`, { caption })
export const approvePost = (id, when = 'slot') => call('POST', `/posts/${id}/approve`, { when })
export const cancelPost = (id) => call('POST', `/posts/${id}/cancel`)
export const getPostMedia = async (id, n = 0) => (await call('GET', `/posts/${id}/media/${n}`)).url
export const createCarousel = (data) => call('POST', '/carousels', data)
export const getSmmProfile = () => call('GET', '/smm/profile')
export const setSmmProfile = (p) => call('PUT', '/smm/profile', p)
export const listIdeas = () => call('GET', '/ideas')
export const generateIdeas = ({ count = 5, notes = '', lang = 'uz' } = {}) => call('POST', '/ideas', { count, notes, lang })
export const ideaToCarousel = (id, theme = 'oq') => call('POST', `/ideas/${id}/carousel`, { theme })
export const dismissIdea = (id) => call('DELETE', `/ideas/${id}`)
export const ideaFromReference = (data) => call('POST', '/ideas/reference', data)
export const translateIdea = (id, lang) => call('POST', `/ideas/${id}/translate`, { lang })

// Data layer. FAKE implementation with the same signatures as the real API in
// replica/architecture.md. /replica-backend swaps the bodies for fetch() calls;
// no screen imports anything but these functions.
import { TYPES, STYLES, PACKAGES, TRIAL, DEMO_TRANSCRIPT, DEMO_CLIPS } from './seed.js'

const KEY = 'montaj.fake.v1'
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const uid = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2))

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* storage blocked: memory only */ }
  return { user: null, credits: 0, montages: [], payments: [] }
}
let db = load()
// VITE_DEMO_CREDITS=<pack slug>: the public demo starts with that pack already paid (once per browser)
const demoPack = PACKAGES.find((p) => p.slug === import.meta.env.VITE_DEMO_CREDITS)
if (demoPack && !db.demoSeeded) {
  db.credits += demoPack.credits
  db.payments.unshift({ id: uid(), packageSlug: demoPack.slug, provider: 'click', amount: demoPack.price, status: 'paid', createdAt: Date.now() })
  db.demoSeeded = true
  save()
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* ignore */ }
}

export class ApiError extends Error {
  constructor(code, message) { super(message); this.code = code }
}
function needUser() {
  if (!db.user) throw new ApiError('unauthorized', 'Avval tizimga kiring')
  return db.user
}

/* auth ------------------------------------------------------------------- */
export async function loginWithTelegram() {
  await wait(400)
  db.user ??= { id: uid(), firstName: 'Mehmon', language: 'uz', refCode: uid().slice(0, 8), createdAt: Date.now() }
  save()
  return getMe()
}
export async function logout() { await wait(100); db.user = null; save() }
export async function getMe() {
  await wait(80)
  if (!db.user) return null
  return { ...db.user, balance: db.credits, trialAvailable: !db.trialUsed, activeMontages: db.montages.filter(isActive).length }
}
export async function updateMe(patch) { await wait(); Object.assign(needUser(), patch); save(); return getMe() }
export async function deleteMe() { await wait(500); db = { user: null, credits: 0, montages: [], payments: [] }; save() }

/* catalogue ------------------------------------------------------------- */
export async function listTypes() { await wait(80); return TYPES }
export async function listStyles(type) { await wait(120); return STYLES.filter((s) => !type || s.type === type) }
export async function listPackages() { await wait(80); return PACKAGES }

/* montages ---------------------------------------------------------------- */
const LIMIT_ACTIVE = 3
const isActive = (m) => ['uploading', 'transcribing', 'awaiting_approval', 'queued', 'rendering'].includes(m.status)

export async function createMontage({ styleId, file, files }) {
  file ??= (files.find((x) => x.role === 'main') ?? files.find((x) => x.role !== 'ref')).file
  await wait()
  needUser()
  const style = STYLES.find((s) => s.id === styleId)
  if (!style) throw new ApiError('bad_style', 'Stil topilmadi')
  if (db.montages.filter(isActive).length >= LIMIT_ACTIVE) {
    throw new ApiError('limit', `Bir vaqtda ${LIMIT_ACTIVE} tagacha montaj. Birortasi tugashini kuting.`)
  }
  const m = {
    id: uid(), hasRef: !!files?.some((x) => x.role === 'ref'), styleId, styleSlug: style.id, styleName: style.name, music: { sof: 'sokin', sarlavha: 'quvnoq', klip: 'sokin', vlog: 'quvnoq' }[style.id] ?? 'yoq', type: style.type, cost: style.cost,
    title: (file?.name ?? 'video').replace(/\.[^.]+$/, '').slice(0, 80),
    status: 'uploading', progress: 0, createdAt: Date.now(), transcript: null,
  }
  db.montages.unshift(m); save()
  return m
}

// Simulated upload (the real one is a presigned PUT to R2 with XHR progress).
export async function uploadMontageFile(id, file, onProgress, signal) {
  for (let p = 0; p <= 100; p += 20) {
    if (signal?.aborted) throw new ApiError('aborted', 'Yuklash bekor qilindi.')
    onProgress?.(p); await wait(150)
  }
  const m = find(id); m.status = 'transcribing'; m.updatedAt = Date.now(); save()
  // fake "transcribe" job
  setTimeout(() => {
    const x = db.montages.find((y) => y.id === id)
    if (x && x.status === 'transcribing') {
      x.transcript = DEMO_TRANSCRIPT.map((s) => ({ ...s })); x.status = 'awaiting_approval'
      if (x.hasRef) { // demo: what the server reads from a reference reel
        x.reference = { captions: { on: true, pos: 'past', look: 'sariq' }, cutsPerMin: 14 }
        x.caption = { look: 'sariq', pos: 'past', size: 'm', on: true }
      }
      if (x.styleSlug === 'vlog') x.transcript = [1, 2, 3].flatMap((n) => [{ time: `0:0${n * 3}`, text: `${n}-lavha` }, { time: `0:0${n * 3 + 2}`, text: `${n}-lavha davomi`, cut: 'uzun lavha' }])
      if (x.styleSlug === 'klip') { x.clips = DEMO_CLIPS.map((c, i) => ({ ...c, i, ready: false })); x.cost = 30 * x.clips.filter((c) => c.selected).length }
      save()
    }
  }, 2500)
  return m
}

function find(id) {
  needUser()
  const m = db.montages.find((x) => x.id === id)
  if (!m) throw new ApiError('not_found', 'Montaj topilmadi')
  return m
}
export async function getMontage(id) { await wait(80); tick(find(id)); return structuredClone(find(id)) }
export async function listMontages() { await wait(120); needUser(); db.montages.forEach(tick); return structuredClone(db.montages) }

export async function saveTranscript(id, transcript) {
  await wait(150)
  const m = find(id)
  if (m.status !== 'awaiting_approval') throw new ApiError('state', 'Matnni endi o\'zgartirib bo\'lmaydi')
  m.transcript = transcript; save()
  return structuredClone(m)
}

export async function setMontageOptions(id, { script, caption, music, clips }) {
  await wait(100)
  const m = find(id)
  if (m.status !== 'awaiting_approval') throw new ApiError('state', 'Sozlamani endi o\'zgartirib bo\'lmaydi')
  if (script) m.script = script
  if (caption) m.caption = caption
  if (music) m.music = music
  if (clips && m.clips) { m.clips = m.clips.map((c, i) => ({ ...c, selected: clips.includes(i) })); m.cost = 30 * clips.length }
  save()
  return structuredClone(m)
}

export async function approveMontage(id) {
  await wait(300)
  const m = find(id)
  if (m.status !== 'awaiting_approval') return structuredClone(m) // double click: idempotent
  if (m.clips && !m.clips.some((c) => c.selected)) throw new ApiError('no_clips', 'Kamida bitta klipni tanlang')
  if (db.credits < m.cost) throw new ApiError('no_credits', 'Kredit yetarli emas')
  db.credits -= m.cost
  Object.assign(m, { status: 'queued', approvedAt: Date.now(), charged: m.cost, queue: 2 })
  save()
  return structuredClone(m)
}

export async function cancelMontage(id) {
  await wait()
  const m = find(id)
  if (!['uploading', 'transcribing', 'awaiting_approval'].includes(m.status)) throw new ApiError('state', 'Montaj boshlangan, bekor qilib bo\'lmaydi')
  m.status = 'cancelled'; save()
}

export async function requestFix(id) {
  await wait()
  const m = find(id)
  if (m.status !== 'done') throw new ApiError('state', 'Faqat tayyor videoni qayta montaj qilish mumkin')
  const open = db.montages.find((x) => x.fixOf === m.id && x.status === 'awaiting_approval')
  if (open) return structuredClone(open)
  const approvedFixes = db.montages.filter((x) => x.fixOf === m.id && x.approvedAt).length
  const fix = { ...structuredClone(m), id: uid(), fixOf: m.id, title: `${m.title.replace(/ \(qayta\)$/, '')} (qayta)`, status: 'awaiting_approval',
    approvedAt: null, createdAt: Date.now(), cost: approvedFixes === 0 ? 0 : 10, charged: 0, progress: 0 }
  db.montages.unshift(fix); save()
  return structuredClone(fix)
}

// Fake render timeline: queued 3s -> rendering 0..100% over 10s -> done (or failed for titles containing "xato").
function tick(m) {
  if (!m.approvedAt || !['queued', 'rendering'].includes(m.status)) return
  const t = (Date.now() - m.approvedAt) / 1000
  if (t < 3) { m.status = 'queued'; m.queue = t < 1.5 ? 2 : 1 }
  else if (t < 13) {
    m.status = 'rendering'; m.progress = Math.round(((t - 3) / 10) * 100)
    m.stage = m.progress < 35 ? 'Pauzalar kesilmoqda' : m.progress < 75 ? 'Subtitr qo\'yilmoqda' : 'Musiqa qo\'shilmoqda'
  } else if (/xato/i.test(m.title)) {
    m.status = 'failed'; db.credits += m.charged ?? 0; m.refunded = m.charged; m.charged = 0
  } else {
    m.status = 'done'; m.progress = 100; m.finishedAt = Date.now(); m.expiresAt = Date.now() + 7 * 864e5; m.hasOutput = true
    if (m.clips) m.clips = m.clips.map((c) => ({ ...c, ready: c.selected }))
  }
  save()
}

/* billing ----------------------------------------------------------------- */
export async function completeTestPayment(id) { return confirmFakePayment(id) }
export async function createPayment({ packageSlug, provider }) {
  await wait(400)
  needUser()
  const pkg = packageSlug === TRIAL.slug ? TRIAL : PACKAGES.find((p) => p.slug === packageSlug)
  if (!pkg) throw new ApiError('bad_package', 'Paket topilmadi')
  if (pkg === TRIAL && db.trialUsed) throw new ApiError('trial_used', 'Sinov montaji har hisobga bir marta beriladi')
  const p = { id: uid(), packageSlug, provider, amount: pkg.price, status: 'pending', createdAt: Date.now() }
  db.payments.unshift(p); save()
  // fake provider: instantly paid. Real: redirect to Click/Payme, webhook credits the lot.
  return { payment: p, payUrl: null }
}
export async function confirmFakePayment(paymentId) {
  await wait(600)
  const p = db.payments.find((x) => x.id === paymentId)
  if (!p) throw new ApiError('not_found', 'To\'lov topilmadi')
  if (p.status !== 'paid') { // idempotent, like the real webhook
    p.status = 'paid'
    const pk = p.packageSlug === TRIAL.slug ? TRIAL : PACKAGES.find((x) => x.slug === p.packageSlug)
    if (pk === TRIAL) db.trialUsed = true
    db.credits += pk.credits
    save()
  }
  return p
}
export async function listPayments() {
  await wait(80); needUser()
  return structuredClone(db.payments).map((p) => ({ ...p, packageName: p.packageSlug === TRIAL.slug ? 'Sinov' : PACKAGES.find((x) => x.slug === p.packageSlug)?.name }))
}

/* demo helper -------------------------------------------------------------- */
export function _resetFake() { db = { user: null, credits: 0, montages: [], payments: [] }; save() }

/** Demo: a finished montage plays a sample video when the demo build ships one (VITE_DEMO_VIDEO_URL). */
export async function getDownloadUrl() {
  await wait(80)
  return import.meta.env.VITE_DEMO_VIDEO_URL || null
}

/* SMM (demo): an Instagram account, a post queue and weekly slots, all in this browser ----------- */
const smm = () => (db.smm ??= { account: null, slots: [{ dow: 1, minute: 1140 }, { dow: 3, minute: 1140 }, { dow: 5, minute: 1140 }], posts: [] })
export async function getInstagram() { await wait(80); const a = smm().account; return a ? { connected: true, username: a } : { connected: false } }
export async function connectInstagram() { await wait(400); smm().account = 'sizning_sahifangiz'; save() }
export async function disconnectInstagram() { await wait(100); smm().account = null; save() }
export async function getSlots() { await wait(60); return structuredClone(smm().slots) }
export async function setSlots(slots) { await wait(150); smm().slots = slots; save(); return structuredClone(slots) }
export async function listPosts() {
  await wait(80)
  for (const p of smm().posts) if (p.status === 'scheduled' && new Date(p.scheduledAt) <= new Date()) { p.status = 'published'; p.publishedAt = new Date().toISOString(); p.permalink = 'https://www.instagram.com/' }
  save(); return structuredClone(smm().posts)
}
export async function createPost({ montageId, clip = null, caption }) {
  await wait(200)
  const m = find(montageId)
  const open = smm().posts.find((p) => p.montageId === montageId && p.clip === clip && p.status !== 'cancelled')
  if (open) return structuredClone(open)
  const p = { id: uid(), kind: 'reel', status: 'draft', montageId, clip, caption: caption ?? m.title, media: [{ type: 'video' }], createdAt: new Date().toISOString() }
  smm().posts.unshift(p); save(); return structuredClone(p)
}
export async function setPostCaption(id, caption) { await wait(100); const p = smm().posts.find((x) => x.id === id); p.caption = caption; save(); return structuredClone(p) }
function nextSlot() {
  const taken = new Set(smm().posts.filter((p) => p.status === 'scheduled').map((p) => p.scheduledAt))
  const now = Date.now() + 5 * 60_000
  for (let d = 0; d < 56; d++) {
    const day = new Date(now + d * 86_400_000)
    for (const s of [...smm().slots].sort((a, b) => a.minute - b.minute)) {
      if (s.dow !== day.getDay()) continue
      const at = new Date(day); at.setHours(Math.floor(s.minute / 60), s.minute % 60, 0, 0)
      if (at.getTime() > now && !taken.has(at.toISOString())) return at.toISOString()
    }
  }
  return new Date().toISOString()
}
export async function approvePost(id, when = 'slot') {
  await wait(200)
  if (!smm().account) throw new ApiError('no_instagram', 'Avval Instagram akkauntini ulang')
  const p = smm().posts.find((x) => x.id === id)
  p.status = 'scheduled'; p.scheduledAt = when === 'now' ? new Date().toISOString() : when === 'slot' ? nextSlot() : when
  save(); return structuredClone(p)
}
export async function cancelPost(id) { await wait(100); const p = smm().posts.find((x) => x.id === id); p.status = 'cancelled'; save(); return structuredClone(p) }
export async function getPostMedia() { return import.meta.env.VITE_DEMO_VIDEO_URL || null }
export async function createCarousel({ title, slides }) {
  await wait(500)
  const p = { id: uid(), kind: 'carousel', status: 'draft', caption: [title, '', ...slides.map((s, i) => `${i + 1}. ${s.title || s.text}`)].join('\n'),
    media: Array.from({ length: slides.length + 2 }, () => ({ type: 'image' })), createdAt: new Date().toISOString() }
  smm().posts.unshift(p); save(); return structuredClone(p)
}
export async function getSmmProfile() { await wait(60); return smm().profile ?? { niche: '', audience: '', tone: '', offer: '', autopilot: false } }
export async function setSmmProfile(p) { await wait(150); smm().profile = p; save(); return structuredClone(p) }
export async function listIdeas() { await wait(60); return structuredClone((smm().ideas ?? []).filter((i) => i.status !== 'dismissed')) }
export async function generateIdeas({ count = 4 } = {}) {
  await wait(1200)
  const n = smm().profile?.niche
  if (!n) throw new ApiError('no_profile', 'Avval sohangizni yozing: nima sotasiz, kimga')
  const made = Array.from({ length: count }, (_, k) => k % 2
    ? { id: uid(), format: 'carousel', title: `${n}: 5 ta keng tarqalgan xato`, hook: 'Siz ham shularni qilyapsizmi?', why: "Ro'yxatli carousellar ko'p saqlanadi (demo)",
      caption: "Qaysi birini qilgansiz? Izohda yozing 👇", hashtags: ['#maslahat'], scenes: [], status: 'new',
      slides: [{ title: 'Narxni yashirish', text: 'Mijoz narxni topmasa, ketadi.' }, { title: 'Kech javob', text: '1 soat — yo\'qotilgan mijoz.' }, { title: 'Chaqiriqsiz post', text: 'Oxirida nima qilishni ayting.' }] }
    : { id: uid(), format: 'reel', title: `${n}: eng ko'p beriladigan 3 savol`, hook: 'Bu 3 savolni har kuni eshitaman…', why: 'Savol-javob reelslari ko\'p saqlanadi (demo)',
      caption: 'Sizda qanday savol bor? 👇', hashtags: ['#savoljavob'], slides: [], status: 'new',
      scenes: [{ say: 'Bu 3 savolni har kuni eshitaman.', show: 'Yuz, yaqin kadr', text: '3 TA SAVOL', seconds: 3 }, { say: 'Birinchisi: narxi qancha?', show: 'Mahsulot', text: '1. Narxi?', seconds: 8 }, { say: 'Izohda yozing.', show: 'Yuz', text: 'Izohda 👇', seconds: 3 }] })
  smm().ideas = [...made, ...(smm().ideas ?? [])]; save(); return structuredClone(made)
}
export async function ideaToCarousel(id) {
  const i = smm().ideas.find((x) => x.id === id)
  const p = await createCarousel({ title: i.title, slides: i.slides })
  i.status = 'used'; i.postId = p.id; save(); return p
}
export async function dismissIdea(id) { await wait(80); smm().ideas.find((x) => x.id === id).status = 'dismissed'; save() }
export async function ideaFromReference({ images = [], links = [], lang = 'uz' }) {
  await wait(1200)
  if (!images.length && !links.length) throw new ApiError('no_reference', "Namuna rasmini yoki havolasini qo'shing")
  const i = { id: uid(), format: 'carousel', lang, origin: 'reference', status: 'new', title: "Direktda sotuvni jimgina o'ldiradigan 3 ta xato", hook: 'Mijoz yozdi, lekin sotib olmadi.',
    why: "Namunadagi «X ta xato» tuzilmasi (demo)", caption: "Shu 3 xatodan nechtasi sizda bor? 👇", hashtags: ['#sotuv'], scenes: [],
    slides: [{ title: 'Kech javob', text: 'Kim birinchi javob bersa, o\'sha sotadi.' }, { title: 'Narxni aytmaslik', text: 'Javob olmagan mijoz ketadi.' }, { title: 'Buyurtmasiz suhbat', text: 'Keyingi qadamni taklif qiling.' }],
    sourceUrl: links[0] ?? '', sourceNote: `Namuna: ${images.length} ta rasm. Tuzilma olindi, matn qayta yozildi (demo)` }
  smm().ideas = [i, ...(smm().ideas ?? [])]; save(); return structuredClone(i)
}
export async function translateIdea(id, lang) {
  await wait(800)
  const i = smm().ideas.find((x) => x.id === id)
  const tag = lang.toUpperCase()
  const t = { ...structuredClone(i), id: uid(), lang, origin: 'translation', status: 'new', postId: null, title: `[${tag}] ${i.title}`, slides: i.slides.map((x) => ({ ...x, title: `[${tag}] ${x.title}` })) }
  smm().ideas = [t, ...smm().ideas]; save(); return t
}

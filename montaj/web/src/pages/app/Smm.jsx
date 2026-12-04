// /app/smm: the SMM desk. Instagram account, the post queue (approve with one tap) and the weekly
// posting slots ("cycles"): an approved post takes the next free slot and is published on its own.
import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Camera, CalendarClock, Send, X, Check, ExternalLink, Plus, Trash2, LayoutGrid } from 'lucide-react'
import * as api from '../../data/api.js'
import { qk, useInstagram, useSlots, usePosts } from '../../data/queries.js'
import { Button, Toast, EmptyState } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'
import { IdeasTab, ProfileCard } from './SmmIdeas.jsx'
import { useT, errText } from '../../i18n/index.jsx'

const DAYS = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'] // 0 = Sunday, as the server stores it
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const PRESETS = [
  ['Har kuni 19:00', [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, minute: 19 * 60 }))],
  ['Dush, Chor, Jum 19:00', [1, 3, 5].map((dow) => ({ dow, minute: 19 * 60 }))],
  ['Ish kunlari 12:30', [1, 2, 3, 4, 5].map((dow) => ({ dow, minute: 12 * 60 + 30 }))],
]
const STATUS = { draft: 'Qoralama', scheduled: 'Navbatda', publishing: 'Chiqarilmoqda', published: 'Chiqdi', failed: 'Chiqmadi', cancelled: 'Bekor qilindi' }
const fmt = (iso) => new Date(iso).toLocaleString('uz-UZ', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function AccountCard({ msg }) {
  const t = useT(), qc = useQueryClient()
  const { data: acc, isLoading } = useInstagram()
  const [busy, setBusy] = useState(false)
  if (isLoading) return <div className="h-20 animate-pulse rounded-lg bg-surface-2" />
  return (
    <section aria-labelledby="ig-h" className="rounded-lg bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Camera className="size-6 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <h2 id="ig-h" className="font-semibold">Instagram</h2>
            <p className="truncate text-sm text-text-muted">{acc?.connected ? `@${acc.username}` : t("Ulanmagan: postlar o'zi chiqishi uchun akkauntni ulang")}</p>
          </div>
        </div>
        {acc?.connected
          ? <Button size="sm" variant="secondary" loading={busy} onClick={async () => { setBusy(true); try { await api.disconnectInstagram(); qc.invalidateQueries({ queryKey: qk.instagram }) } finally { setBusy(false) } }}>{t('Uzish')}</Button>
          : <Button size="sm" loading={busy} onClick={async () => { setBusy(true); try { await api.connectInstagram(); qc.invalidateQueries({ queryKey: qk.instagram }) } catch (e) { msg({ kind: 'error', text: errText(t, e) }) } finally { setBusy(false) } }}>{t('Ulash')}</Button>}
      </div>
    </section>
  )
}

function SlotsCard({ msg }) {
  const t = useT(), qc = useQueryClient()
  const { data: slots = [] } = useSlots()
  const [dow, setDow] = useState(1), [time, setTime] = useState('19:00')
  const save = async (next) => {
    qc.setQueryData(qk.slots, next)
    try { qc.setQueryData(qk.slots, await api.setSlots(next)) } catch (e) { msg({ kind: 'error', text: errText(t, e) }); qc.invalidateQueries({ queryKey: qk.slots }) }
  }
  const add = () => {
    const [h, m] = time.split(':').map(Number)
    const s = { dow: Number(dow), minute: h * 60 + m }
    if (!slots.some((x) => x.dow === s.dow && x.minute === s.minute)) save([...slots, s].sort((a, b) => a.dow - b.dow || a.minute - b.minute))
  }
  return (
    <section aria-labelledby="slots-h" className="rounded-lg bg-surface p-4">
      <h2 id="slots-h" className="flex items-center gap-2 font-semibold"><CalendarClock className="size-5 text-primary" aria-hidden />{t('Chiqarish jadvali')}</h2>
      <p className="mt-1 text-sm text-text-muted">{t('Tasdiqlangan post shu vaqtlarning eng yaqin bo\'shiga tushadi va o\'zi chiqadi (Toshkent vaqti).')}</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {slots.map((s) => (
          <li key={`${s.dow}-${s.minute}`} className="inline-flex items-center gap-1 rounded-pill bg-bg py-1 pl-3 pr-1 text-sm font-semibold shadow-card">
            {t(DAYS[s.dow])} {hhmm(s.minute)}
            <button type="button" aria-label={t('Olib tashlash: {part}', { part: `${t(DAYS[s.dow])} ${hhmm(s.minute)}` })} className="grid size-7 place-items-center rounded-pill text-text-muted hover:bg-surface-2" onClick={() => save(slots.filter((x) => x !== s))}><X className="size-3.5" /></button>
          </li>
        ))}
        {!slots.length && <li className="text-sm text-text-muted">{t('Jadval bo\'sh: tasdiqlangan post darhol chiqadi.')}</li>}
      </ul>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm">{t('Kun')}<br />
          <select value={dow} onChange={(e) => setDow(e.target.value)} className="mt-1 h-10 rounded-md border border-border bg-bg px-2">
            {DAYS.map((d, i) => <option key={d} value={i}>{t(d)}</option>)}
          </select>
        </label>
        <label className="text-sm">{t('Vaqt')}<br />
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="mt-1 h-10 rounded-md border border-border bg-bg px-2" />
        </label>
        <Button size="sm" variant="secondary" icon={Plus} onClick={add}>{t("Qo'shish")}</Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map(([label, s]) => <button key={label} type="button" onClick={() => save(s)} className="rounded-pill bg-surface-2 px-3 py-1 text-sm font-semibold hover:bg-border">{t(label)}</button>)}
        {slots.length > 0 && <button type="button" onClick={() => save([])} className="inline-flex items-center gap-1 rounded-pill px-3 py-1 text-sm text-text-muted hover:bg-surface-2"><Trash2 className="size-3.5" aria-hidden />{t('Tozalash')}</button>}
      </div>
    </section>
  )
}

const THEMES = [['oq', 'Oq'], ['qora', 'Qora'], ['yashil', 'Yashil']]
function CarouselForm({ msg, onDone }) {
  const t = useT(), qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [theme, setTheme] = useState('oq')
  const [slides, setSlides] = useState([{ title: '', text: '' }, { title: '', text: '' }, { title: '', text: '' }])
  const [busy, setBusy] = useState(false)
  const set = (i, patch) => setSlides((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const filled = slides.filter((s) => s.title.trim() || s.text.trim())
  async function submit(e) {
    e.preventDefault()
    if (!title.trim() || filled.length < 2) return msg({ kind: 'error', text: t('Sarlavha va kamida 2 ta bandni yozing') })
    setBusy(true)
    try {
      const p = await api.createCarousel({ title: title.trim(), theme, slides: filled.map((s) => ({ title: s.title.trim(), text: s.text.trim() })) })
      qc.invalidateQueries({ queryKey: qk.posts }); onDone(p.id)
      setTitle(''); setSlides([{ title: '', text: '' }, { title: '', text: '' }, { title: '', text: '' }])
    } catch (err) { msg({ kind: 'error', text: errText(t, err) }) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} aria-labelledby="car-h" className="rounded-lg bg-surface p-4">
      <h2 id="car-h" className="flex items-center gap-2 font-semibold"><LayoutGrid className="size-5 text-primary" aria-hidden />{t('Carousel yaratish')}</h2>
      <p className="mt-1 text-sm text-text-muted">{t("Mavzu va bandlarni yozing: slaydlarni o'zi chizadi (muqova, bandlar, oxirida chaqiruv).")}</p>
      <label className="mt-3 block text-sm font-semibold">{t('Sarlavha (muqova)')}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="mt-1 h-11 w-full rounded-md border border-border bg-bg px-3 font-normal" placeholder={t('Masalan: Telegram bot biznesga nima beradi')} />
      </label>
      <ol className="mt-3 space-y-2">
        {slides.map((s, i) => (
          <li key={i} className="flex gap-2 rounded-md border border-border bg-bg p-2">
            <span className="mt-2 w-6 shrink-0 text-center font-semibold text-primary">{i + 1}</span>
            <div className="grid min-w-0 flex-1 gap-2">
              <input value={s.title} onChange={(e) => set(i, { title: e.target.value })} maxLength={80} aria-label={t('{n}-band sarlavhasi', { n: i + 1 })} placeholder={t('Band sarlavhasi')} className="h-10 rounded-md border border-border bg-bg px-2 font-semibold" />
              <textarea value={s.text} onChange={(e) => set(i, { text: e.target.value })} maxLength={300} rows={2} aria-label={t('{n}-band matni', { n: i + 1 })} placeholder={t('Qisqa izoh (ixtiyoriy)')} className="rounded-md border border-border bg-bg p-2" />
            </div>
            {slides.length > 2 && <button type="button" aria-label={t('{n}-bandni olib tashlash', { n: i + 1 })} onClick={() => setSlides((xs) => xs.filter((_, k) => k !== i))} className="grid size-8 place-items-center rounded-md text-text-muted hover:bg-surface-2"><X className="size-4" /></button>}
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {slides.length < 8 && <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={() => setSlides((xs) => [...xs, { title: '', text: '' }])}>{t("Band qo'shish")}</Button>}
          <span className="text-sm text-text-muted">{t('Rang')}:</span>
          {THEMES.map(([id, name]) => (
            <label key={id} className={`cursor-pointer rounded-pill px-3 py-1 text-sm font-semibold ${theme === id ? 'bg-bg shadow-card' : 'bg-surface-2 text-text-muted'}`}>
              <input type="radio" name="theme" value={id} checked={theme === id} onChange={() => setTheme(id)} className="sr-only" />{t(name)}
            </label>
          ))}
        </div>
        <Button type="submit" size="sm" loading={busy}>{t('Slaydlarni yaratish')}</Button>
      </div>
    </form>
  )
}

function Thumbs({ p }) {
  const t = useT()
  const [urls, setUrls] = useState([])
  useEffect(() => { Promise.all(p.media.map((_, n) => api.getPostMedia(p.id, n).catch(() => null))).then(setUrls) }, [p.id, p.media.length])
  if (!urls.some(Boolean)) return null
  // signed links expire after a while: a broken one is fetched again once
  const refresh = (n) => api.getPostMedia(p.id, n).then((u) => setUrls((xs) => xs.map((x, k) => (k === n && u !== x ? u : x)))).catch(() => {})
  return <div tabIndex={0} role="group" aria-label={t('Slaydlar')} className="mt-2 flex gap-1 overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-primary">{urls.map((u, n) => u && <img key={n} src={u} alt="" onError={() => refresh(n)} className="h-28 w-[90px] shrink-0 rounded-md object-cover" />)}</div>
}

function PostCard({ p, focus, msg }) {
  const t = useT(), qc = useQueryClient()
  const [caption, setCaption] = useState(p.caption)
  const [busy, setBusy] = useState(false)
  const [mediaUrl, setMediaUrl] = useState()
  useEffect(() => { setCaption(p.caption) }, [p.caption])
  useEffect(() => { if (focus || p.status === 'draft') api.getPostMedia(p.id, 0).then(setMediaUrl).catch(() => {}) }, [p.id, focus, p.status])
  const editable = p.status === 'draft' || p.status === 'failed'
  const run = async (fn) => {
    setBusy(true)
    try { if (editable && caption !== p.caption) await api.setPostCaption(p.id, caption); await fn(); qc.invalidateQueries({ queryKey: qk.posts }) }
    catch (e) { msg({ kind: 'error', text: errText(t, e) }) } finally { setBusy(false) }
  }
  return (
    <li id={`post-${p.id}`} className={`rounded-lg border bg-bg p-3 ${focus ? 'border-primary' : 'border-border'}`}>
      <div className="flex gap-3">
        {mediaUrl && p.kind === 'reel' && <video src={mediaUrl} muted playsInline preload="metadata" className="aspect-[9/16] w-20 shrink-0 rounded-md bg-overlay object-cover" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`rounded-pill px-2 py-0.5 text-xs font-semibold ${p.status === 'published' ? 'bg-primary text-white' : p.status === 'failed' ? 'bg-danger text-white' : 'bg-surface-2'}`}>{t(STATUS[p.status])}</span>
            <span className="text-text-muted">{t(p.kind === 'reel' ? 'Reels' : 'Carousel')}</span>
            {p.scheduledAt && p.status === 'scheduled' && <span className="text-text-muted">· {fmt(p.scheduledAt)}</span>}
            {p.permalink && <a href={p.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline">{t('Instagramda ochish')}<ExternalLink className="size-3.5" aria-hidden /></a>}
          </p>
          {p.kind === 'carousel' && <Thumbs p={p} />}
          {editable
            ? <label className="mt-2 block text-sm font-semibold">{t('Post matni')}
                <textarea value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} rows={focus ? 6 : 3} className="mt-1 w-full rounded-md border border-border bg-bg p-2 font-normal" />
              </label>
            : <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm">{p.caption || t('(matnsiz)')}</p>}
          {p.error && <p className="mt-1 text-sm text-danger">{p.error}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {editable && <>
              <Button size="sm" icon={CalendarClock} loading={busy} onClick={() => run(() => api.approvePost(p.id, 'slot'))}>{t('Tasdiqlash: jadval bo\'yicha')}</Button>
              <Button size="sm" variant="secondary" icon={Send} disabled={busy} onClick={() => run(() => api.approvePost(p.id, 'now'))}>{t('Hozir chiqarish')}</Button>
            </>}
            {['draft', 'scheduled', 'failed'].includes(p.status) && <Button size="sm" variant="ghost" icon={X} disabled={busy} onClick={() => run(() => api.cancelPost(p.id))}>{t('Bekor qilish')}</Button>}
          </div>
        </div>
      </div>
    </li>
  )
}

const TABS = [['posts', 'Postlar'], ['ideas', "G'oyalar"], ['settings', 'Sozlamalar']]

export default function Smm() {
  const t = useT(), qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const focus = params.get('post')
  const [created, setCreated] = useState(null)
  const tab = params.get('tab') ?? (params.get('ig') ? 'settings' : 'posts')
  const go = (k) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', k); n.delete('ig'); return n }, { replace: true })
  const [msg, setMsg] = useState(params.get('ig') === 'ok' ? { kind: 'success', text: t('Instagram ulandi') } : params.get('ig') === 'error' ? { kind: 'error', text: t("Instagram ulanmadi. Qayta urinib ko'ring.") } : undefined)
  const { data: posts = [], isLoading } = usePosts()
  useEffect(() => { if (params.get('ig')) qc.invalidateQueries({ queryKey: qk.instagram }) }, [params, qc])
  useEffect(() => { const f = created ?? focus; if (f) document.getElementById(`post-${f}`)?.scrollIntoView({ block: 'center' }) }, [focus, created, posts.length, tab])
  const active = posts.filter((p) => p.status !== 'cancelled')
  const waiting = active.filter((p) => p.status === 'draft').length
  const onPost = (id) => { setCreated(id); go('posts') }
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t('SMM')} sub={t("Tayyor videolar shu yerga tushadi. Matnni tekshiring, tasdiqlang: post jadval bo'yicha Instagramga o'zi chiqadi.")} />
      {msg && <Toast kind={msg.kind}>{msg.text}</Toast>}
      <div role="tablist" aria-label={t('SMM bo\'limlari')} className="flex gap-1 rounded-pill bg-surface-2 p-1">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => go(k)}
            className={`flex-1 rounded-pill px-3 py-2 text-sm font-semibold ${tab === k ? 'bg-bg text-text shadow-card' : 'text-text-muted'}`}>
            {t(label)}{k === 'posts' && waiting > 0 && <span className="ml-1.5 rounded-pill bg-primary px-1.5 text-xs text-white">{waiting}</span>}
          </button>
        ))}
      </div>
      {tab === 'posts' && <>
        <section aria-labelledby="posts-h">
          <h2 id="posts-h" className="mb-2 font-semibold">{t('Postlar')}</h2>
          {isLoading ? <div className="h-24 animate-pulse rounded-lg bg-surface-2" />
            : active.length ? <ul className="space-y-3">{active.map((p) => <PostCard key={p.id} p={p} focus={p.id === focus || p.id === created} msg={setMsg} />)}</ul>
              : <EmptyState icon={Check} title={t("Hali post yo'q")} text={t("Tayyor video sahifasida «Instagramga chiqarish» tugmasini bosing.")} action={<Link className="font-semibold text-primary underline" to="/app/tarix">{t('Montajlarga o\'tish')}</Link>} />}
        </section>
        <CarouselForm msg={setMsg} onDone={setCreated} />
      </>}
      {tab === 'ideas' && <IdeasTab msg={setMsg} onPost={onPost} goSettings={() => go('settings')} />}
      {tab === 'settings' && <>
        <AccountCard msg={setMsg} />
        <SlotsCard msg={setMsg} />
        <ProfileCard msg={setMsg} />
      </>}
    </div>
  )
}

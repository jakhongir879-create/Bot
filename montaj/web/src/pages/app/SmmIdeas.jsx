// SMM ideas: the business profile the AI writes for, AI ideas (reel scripts to film, carousels to post in one tap)
// and the autopilot switch (fresh carousel drafts every morning, published only after approval).
import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Lightbulb, Film, LayoutGrid, X, Sparkles, Bot, ImagePlus, Languages, ExternalLink } from 'lucide-react'
import * as api from '../../data/api.js'
import { qk, useSmmProfile, useIdeas } from '../../data/queries.js'
import { Button, EmptyState } from '../../ui/index.jsx'
import { useT, errText } from '../../i18n/index.jsx'

const field = 'mt-1 w-full rounded-md border border-border bg-bg px-3 py-2 font-normal'
const LANGS = [['uz', "O'zbekcha"], ['ru', 'Ruscha'], ['en', 'Inglizcha']]

/** A screenshot -> JPEG at most 1080 px wide (base64 without the data: prefix), so a few slides fit in one request. */
async function shrink(file) {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1080 / img.width)
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) })
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return { media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.82).split(',')[1] }
}

function ReferenceForm({ msg }) {
  const t = useT(), qc = useQueryClient()
  const [files, setFiles] = useState([])
  const [links, setLinks] = useState('')
  const [notes, setNotes] = useState('')
  const [lang, setLang] = useState('uz')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const urls = links.split(/\s+/).filter((u) => /^https?:\/\//.test(u)).slice(0, 5)
    if (!files.length && !urls.length) return msg({ kind: 'error', text: t("Namuna rasmini yoki havolasini qo'shing") })
    setBusy(true)
    try {
      const images = await Promise.all(files.slice(0, 10).map(shrink))
      await api.ideaFromReference({ images, links: urls, notes, lang })
      qc.invalidateQueries({ queryKey: qk.ideas }); setFiles([]); setLinks(''); setNotes('')
      msg({ kind: 'success', text: t("Namunadan g'oya tayyor: ro'yxatning boshida") })
    } catch (err) { msg({ kind: 'error', text: errText(t, err) }) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} aria-labelledby="ref-h" className="rounded-lg bg-surface p-4">
      <h2 id="ref-h" className="flex items-center gap-2 font-semibold"><ImagePlus className="size-5 text-primary" aria-hidden />{t('Namunadan moslash')}</h2>
      <p className="mt-1 text-sm text-text-muted">{t("Yoqqan carousel (har qanday tilda) skrinshotlarini yoki havolasini bering: g'oya va tuzilmasini olib, biznesingiz uchun yangi matn yozadi. Birovning matni va rasmi ko'chirilmaydi.")}</p>
      <label className="mt-3 block text-sm font-semibold">{t('Slayd skrinshotlari (10 tagacha)')}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, 10))} className="mt-1 block w-full text-sm" />
      </label>
      {files.length > 0 && <p className="mt-1 text-sm text-text-muted">{t('{n} ta rasm tanlandi', { n: files.length })}</p>}
      <label className="mt-3 block text-sm font-semibold">{t('Yoki havolalar (har biri yangi qatorda)')}
        <textarea value={links} onChange={(e) => setLinks(e.target.value)} rows={2} maxLength={2600} className={field} placeholder="https://www.instagram.com/p/…" />
      </label>
      <p className="mt-1 text-xs text-text-muted">{t("Instagram havolalari ko'pincha yopiq bo'ladi: skrinshot ishonchliroq.")}</p>
      <label className="mt-3 block text-sm font-semibold">{t('Izoh (ixtiyoriy)')}
        <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} className={field} placeholder={t('Masalan: shu formatda, lekin aksiya haqida')} />
      </label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="text-sm font-semibold">{t('Qaysi tilda')}{' '}
          <select value={lang} onChange={(e) => setLang(e.target.value)} className="ml-1 h-10 rounded-md border border-border bg-bg px-2 font-normal">
            {LANGS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
          </select>
        </label>
        <Button type="submit" size="sm" icon={Sparkles} loading={busy}>{t('Moslashtirish')}</Button>
      </div>
      {busy && <p className="mt-2 text-sm text-text-muted" role="status">{t("Namuna o'qilmoqda va matn yozilmoqda, bir daqiqagacha…")}</p>}
    </form>
  )
}

export function ProfileCard({ msg }) {
  const t = useT(), qc = useQueryClient()
  const { data } = useSmmProfile()
  const [p, setP] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (data && !p) setP(data) }, [data, p])
  if (!p) return <div className="h-40 animate-pulse rounded-lg bg-surface-2" />
  const set = (k) => (e) => setP({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  async function save(e) {
    e.preventDefault(); setBusy(true)
    try { qc.setQueryData(qk.smmProfile, await api.setSmmProfile(p)); msg({ kind: 'success', text: t('Saqlandi') }) }
    catch (err) { msg({ kind: 'error', text: errText(t, err) }) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} aria-labelledby="prof-h" className="rounded-lg bg-surface p-4">
      <h2 id="prof-h" className="flex items-center gap-2 font-semibold"><Sparkles className="size-5 text-primary" aria-hidden />{t('Biznesingiz haqida')}</h2>
      <p className="mt-1 text-sm text-text-muted">{t("G'oyalar va matnlar shu ma'lumot asosida yoziladi.")}</p>
      <label className="mt-3 block text-sm font-semibold">{t('Soha: nima sotasiz yoki qanday xizmat')}
        <input value={p.niche} onChange={set('niche')} maxLength={300} className={field} placeholder={t('Masalan: Telegram bot yasab beramiz')} />
      </label>
      <label className="mt-3 block text-sm font-semibold">{t('Kimga (auditoriya)')}
        <input value={p.audience} onChange={set('audience')} maxLength={300} className={field} placeholder={t("Masalan: do'kon va kafe egalari, Toshkent")} />
      </label>
      <label className="mt-3 block text-sm font-semibold">{t('Postlar oxiridagi chaqiriq')}
        <input value={p.offer} onChange={set('offer')} maxLength={300} className={field} placeholder={t('Masalan: Direktga «BOT» deb yozing')} />
      </label>
      <label className="mt-3 block text-sm font-semibold">{t('Ohang')}
        <input value={p.tone} onChange={set('tone')} maxLength={200} className={field} placeholder={t("Masalan: samimiy, qisqa, hazil bilan")} />
      </label>
      <label className="mt-4 flex items-start gap-3 rounded-md bg-bg p-3 text-sm">
        <input type="checkbox" checked={p.autopilot} onChange={set('autopilot')} className="mt-0.5 size-5 shrink-0 accent-[var(--color-primary)]" />
        <span><span className="flex items-center gap-1.5 font-semibold"><Bot className="size-4" aria-hidden />{t('Avtopilot')}</span>
          <span className="text-text-muted">{t("Har kuni ertalab yangi g'oyalar topib, carousellarni tayyorlaydi va Telegram'da tasdiqlashni so'raydi. Siz tasdiqlamaguncha hech narsa chiqmaydi.")}</span></span>
      </label>
      <div className="mt-3 flex justify-end"><Button type="submit" size="sm" loading={busy}>{t('Saqlash')}</Button></div>
    </form>
  )
}

function IdeaCard({ idea, msg, onPost }) {
  const t = useT(), qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tr, setTr] = useState(null) // language being translated to
  const reel = idea.format === 'reel'
  const total = (idea.scenes ?? []).reduce((n, s) => n + (Number(s.seconds) || 0), 0)
  async function toPost() {
    setBusy(true)
    try { const p = await api.ideaToCarousel(idea.id); qc.invalidateQueries({ queryKey: qk.ideas }); qc.invalidateQueries({ queryKey: qk.posts }); onPost(p.id) }
    catch (e) { msg({ kind: 'error', text: errText(t, e) }) } finally { setBusy(false) }
  }
  return (
    <li className="rounded-lg border border-border bg-bg p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="inline-flex items-center gap-1 rounded-pill bg-surface-2 px-2 py-0.5 text-xs font-semibold">
            {reel ? <Film className="size-3.5" aria-hidden /> : <LayoutGrid className="size-3.5" aria-hidden />}{reel ? `Reels · ${total} s` : t('Carousel')}
          </span>
          <span className="rounded-pill bg-surface-2 px-2 py-0.5 text-xs font-semibold uppercase">{idea.lang ?? 'uz'}</span>
          {idea.origin === 'reference' && <span className="text-xs text-text-muted">{t('Namunadan')}</span>}
          {idea.origin === 'translation' && <span className="text-xs text-text-muted">{t('Tarjima')}</span>}
          {idea.status === 'used' && <span className="text-xs text-text-muted">{t('Postga aylandi')}</span>}
        </p>
        <button type="button" aria-label={t("G'oyani olib tashlash: {title}", { title: idea.title })} onClick={async () => { await api.dismissIdea(idea.id); qc.invalidateQueries({ queryKey: qk.ideas }) }} className="grid size-8 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface-2"><X className="size-4" /></button>
      </div>
      <h3 className="mt-1 font-semibold">{idea.title}</h3>
      {idea.hook && <p className="mt-1 text-sm"><span className="font-semibold">{t('Ilmoq')}:</span> {idea.hook}</p>}
      {idea.why && <p className="mt-1 text-sm text-text-muted">{idea.why}</p>}
      {(idea.sourceNote || idea.sourceUrl) && (
        <p className="mt-1 text-xs text-text-muted"><span className="font-semibold">{t('Manba')}:</span> {idea.sourceNote}
          {idea.sourceUrl && <> <a href={idea.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">{t('havola')}<ExternalLink className="size-3" aria-hidden /></a></>}</p>
      )}
      {open && (reel
        ? <ol className="mt-3 space-y-2 text-sm">{idea.scenes.map((s, k) => (
            <li key={k} className="rounded-md bg-surface p-2">
              <p className="font-semibold">{k + 1}. {s.text} <span className="font-normal text-text-muted">· {s.seconds} s</span></p>
              <p><span className="text-text-muted">{t('Aytiladi')}:</span> {s.say}</p>
              <p><span className="text-text-muted">{t('Kadrda')}:</span> {s.show}</p>
            </li>))}</ol>
        : <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">{idea.slides.map((s, k) => <li key={k}><span className="font-semibold">{s.title}</span>{s.text && ` — ${s.text}`}</li>)}</ol>)}
      {open && <p className="mt-3 whitespace-pre-line rounded-md bg-surface p-2 text-sm">{idea.caption}{idea.hashtags?.length ? `\n\n${idea.hashtags.join(' ')}` : ''}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{t(open ? 'Yopish' : reel ? "Ssenariyni ko'rish" : "Batafsil")}</Button>
        {!reel && idea.status !== 'used' && <Button size="sm" loading={busy} onClick={toPost}>{t('Carousel yasash')}</Button>}
        {LANGS.filter(([v]) => v !== (idea.lang ?? 'uz')).map(([v, l]) => (
          <Button key={v} size="sm" variant="ghost" icon={Languages} disabled={tr !== null} loading={tr === v}
            onClick={async () => { setTr(v); try { await api.translateIdea(idea.id, v); qc.invalidateQueries({ queryKey: qk.ideas }) } catch (e) { msg({ kind: 'error', text: errText(t, e) }) } finally { setTr(null) } }}>{t(l)}</Button>
        ))}
      </div>
    </li>
  )
}

export function IdeasTab({ msg, onPost, goSettings }) {
  const t = useT(), qc = useQueryClient()
  const { data: profile } = useSmmProfile()
  const { data: ideas = [], isLoading } = useIdeas()
  const [notes, setNotes] = useState('')
  const [lang, setLang] = useState('uz')
  const [busy, setBusy] = useState(false)
  async function generate() {
    setBusy(true)
    try { await api.generateIdeas({ count: 5, notes, lang }); qc.invalidateQueries({ queryKey: qk.ideas }); setNotes('') }
    catch (e) { msg({ kind: 'error', text: errText(t, e) }) } finally { setBusy(false) }
  }
  if (profile && !profile.niche) {
    return <EmptyState icon={Lightbulb} title={t("Avval biznesingiz haqida yozing")} text={t("G'oyalar sohangiz va mijozlaringizga qarab topiladi.")} action={<Button onClick={goSettings}>{t('Sozlamalarga o\'tish')}</Button>} />
  }
  return (
    <div className="space-y-4">
      <section aria-labelledby="gen-h" className="rounded-lg bg-surface p-4">
        <h2 id="gen-h" className="flex items-center gap-2 font-semibold"><Lightbulb className="size-5 text-primary" aria-hidden />{t("Yangi g'oyalar")}</h2>
        <p className="mt-1 text-sm text-text-muted">{t("Sohangizda hozir nima yaxshi ishlayotganini (o'zbek, rus va ingliz tilidagi top postlardan) qidirib, biznesingizga moslab reels ssenariylari va carousellar taklif qiladi.")}</p>
        <label className="mt-3 block text-sm font-semibold">{t("Izoh yoki yoqqan postlar havolasi (ixtiyoriy)")}
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={3000} rows={2} className={field} placeholder={t('Masalan: aksiya haftasi, yangi mahsulot…')} />
        </label>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="text-sm font-semibold">{t('Qaysi tilda')}{' '}
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="ml-1 h-10 rounded-md border border-border bg-bg px-2 font-normal">
              {LANGS.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
            </select>
          </label>
          <Button size="sm" icon={Sparkles} loading={busy} onClick={generate}>{t("G'oyalar topish")}</Button>
        </div>
        {busy && <p className="mt-2 text-sm text-text-muted" role="status">{t("Qidirilmoqda va yozilmoqda, bir daqiqagacha…")}</p>}
      </section>
      <ReferenceForm msg={msg} />
      {isLoading ? <div className="h-24 animate-pulse rounded-lg bg-surface-2" />
        : ideas.length ? <ul className="space-y-3">{ideas.map((i) => <IdeaCard key={i.id} idea={i} msg={msg} onPost={onPost} />)}</ul>
          : <p className="text-sm text-text-muted">{t("Hali g'oya yo'q: «G'oyalar topish»ni bosing.")}</p>}
    </div>
  )
}

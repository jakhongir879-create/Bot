// /app/montaj/:id: S06 (approve text), S07 (in progress), S08 (finished), by status.
import { useParams, useNavigate, Link } from 'react-router'
import { useState, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Download, FileText, Wrench, Film, AlertCircle, XCircle, Sparkles, Camera } from 'lucide-react'
import * as api from '../../data/api.js'
import { qk, useMontage, useMe } from '../../data/queries.js'
import { TranscriptEditor, ProgressCard, Button, EmptyState, Toast } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { forScript } from '../../lib/translit.js'
import { CaptionPicker, LOOKS } from './CaptionPicker.jsx'
import { MusicPicker, TRACKS } from './MusicPicker.jsx'
import { ClipPicker, ClipResults } from './Clips.jsx'
import { useT, errText, rich } from '../../i18n/index.jsx'

const toSec = (t) => t.split(':').reduce((a, b) => a * 60 + Number(b), 0)
const srtTime = (s) => {
  const h = String(Math.floor(s / 3600)).padStart(2, '0')
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(Math.floor(s % 60)).padStart(2, '0')
  return `${h}:${m}:${ss},000`
}
export function toSrt(transcript) {
  const kept = transcript.filter((s) => !s.cut)
  return kept.map((s, i) => {
    const start = toSec(s.time)
    const next = transcript[transcript.indexOf(s) + 1]
    const end = next ? toSec(next.time) : start + 4
    return `${i + 1}\n${srtTime(start)} --> ${srtTime(end)}\n${s.text.trim()}\n`
  }).join('\n')
}

export default function Montage() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data: m, isLoading, error } = useMontage(id)
  const { data: me } = useMe()
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState()
  const [videoUrl, setVideoUrl] = useState()
  // every option change (clips, script, captions, music) goes through one queue: saved in click order,
  // and approval waits for it, so the server never charges or renders an older choice
  const optSave = useRef(Promise.resolve())
  const optFailed = useRef(null)
  const [showLook, setShowLook] = useState(false) // captions and music: a one-line summary, opened on demand
  const saveOption = (patch, apply) => {
    optSave.current = optSave.current.then(() => api.setMontageOptions(id, patch))
      .then((r) => { optFailed.current = null; if (r && apply) qc.setQueryData(qk.montage(id), r) },
        (e) => { optFailed.current = e; setMsg({ kind: 'error', text: errText(t, e) }) })
    return optSave.current
  }
  // Transcript saves: debounced, one at a time, always the latest text (bugs W1/W2)
  const save = useRef({ timer: null, latest: null, chain: Promise.resolve() })
  const flushSave = () => {
    const s = save.current
    if (s.timer) { clearTimeout(s.timer); s.timer = null }
    if (s.latest) {
      const body = s.latest; s.latest = null
      s.chain = s.chain.then(() => api.saveTranscript(id, body)).then(() => { s.failed = null }, (e) => { s.failed = e; setMsg({ kind: 'error', text: errText(t, e) }) })
    }
    return s.chain
  }
  useEffect(() => () => { flushSave() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  // The text being edited lives here, not in the query cache: a background refetch must never
  // overwrite edits that are not saved yet. Filled once per montage, when its text arrives.
  const [draft, setDraft] = useState(null)
  useEffect(() => { setDraft(null) }, [id])
  useEffect(() => { if (draft === null && m?.status === 'awaiting_approval' && m.transcript) setDraft(m.transcript) }, [draft, m?.status, m?.transcript])
  useEffect(() => {
    if (m?.status === 'done' && m.hasOutput) api.getDownloadUrl(m.id).then(setVideoUrl).catch(() => {})
  }, [m?.id, m?.status, m?.hasOutput])
  const refresh = () => { qc.invalidateQueries({ queryKey: qk.montage(id) }); qc.invalidateQueries({ queryKey: qk.me }); qc.invalidateQueries({ queryKey: qk.montages }) }

  if (isLoading) return <div className="mx-auto max-w-2xl space-y-3" aria-busy="true"><div className="h-8 w-1/2 animate-pulse rounded-md bg-surface-2" /><div className="h-40 animate-pulse rounded-lg bg-surface-2" /></div>
  if (error) return <EmptyState icon={AlertCircle} title={t('Montaj topilmadi')} text={t('Havola eskirgan yoki bu montaj boshqa hisobga tegishli.')} action={<Button onClick={() => nav('/app')}>{t('Bosh sahifa')}</Button>} />

  const title = `${m.title} · ${t(m.styleName)}`

  async function run(fn, ok) {
    setBusy(true); setMsg(undefined)
    try { const r = await fn(); refresh(); if (ok) setMsg({ kind: 'success', text: ok }); return r }
    catch (e) { setMsg({ kind: 'error', text: errText(t, e), code: e.code }) }
    finally { setBusy(false) }
  }

  /** A post draft for this video (or one clip), opened on the SMM desk for the caption and one-tap approval. */
  const toInstagram = (clip = null) => run(async () => { const p = await api.createPost({ montageId: m.id, clip }); nav(`/app/smm?post=${p.id}`) })

  // S06 -----------------------------------------------------------------
  const cap = { look: 'klassik', pos: 'past', on: !['dars', 'vlog'].includes(m.styleSlug), ...m.caption }
  const lookSummary = cap.on
    ? `${t(LOOKS.find((l) => l.id === cap.look)?.name ?? 'Klassik')}, ${t({ tepa: 'tepada', orta: "o'rtada", past: 'pastda' }[cap.pos] ?? 'pastda')}`
    : t("yo'q")
  if (m.status === 'uploading' || m.status === 'transcribing' || m.status === 'awaiting_approval') {
    const loading = m.status !== 'awaiting_approval'
    return (
      <div className="mx-auto max-w-2xl">
        {m.type === 'blog'
          ? <PageHeader title={t('Lavhalarni tekshiring')} sub={t("Har bir videodan qisqa lavha olindi. Keraksizini kesing, kesilgan davomini kerak bo'lsa qaytaring.")} />
          : <PageHeader title={t('Matnni tekshiring')} sub={t("Subtitr va ekrandagi yozuvlar shu matndan olinadi. Xato so'zni tuzating, kesilgan bo'lakni kerak bo'lsa qaytaring.")} />}
        {msg && <div className="mb-3"><Toast kind={msg.kind}>{msg.text}{msg.code === 'no_credits' && <> · <Link className="underline" to="/app/balans">{t("To'ldirish")}</Link></>}</Toast></div>}
        {!loading && m.clips?.length > 0 && (
          <ClipPicker clips={m.clips} cost={m.cost}
            onChange={(idx) => { // one PATCH at a time, in click order: the last choice always lands last
              saveOption({ clips: idx }, true) // the reply carries the new price
            }} />
        )}
        {!loading && (
          <fieldset className="mb-4 rounded-lg bg-surface p-4">
            <legend className="sr-only">{t('Subtitr yozuvi')}</legend>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-semibold" aria-hidden>{t('Subtitr yozuvi')}</span>
              <RadioGroup.Root aria-label={t('Subtitr yozuvi')} value={m.script ?? 'latin'} className="inline-flex rounded-pill bg-surface-2 p-0.5"
                onValueChange={(script) => {
                  qc.setQueryData(qk.montage(id), { ...m, script })
                  saveOption({ script })
                }}>
                {[['latin', t('Lotin')], ['cyrillic', 'Кирилл']].map(([v, l]) => (
                  <RadioGroup.Item key={v} value={v} className="rounded-pill px-3 py-1 text-sm font-semibold text-text-muted data-[state=checked]:bg-bg data-[state=checked]:text-text data-[state=checked]:shadow-card">{l}</RadioGroup.Item>
                ))}
              </RadioGroup.Root>
            </div>
            {m.script === 'cyrillic' && (draft ?? m.transcript ?? []).find((s) => !s.cut) && (
              <p className="mt-2 text-sm text-text-muted">{rich(t('Videoda shunday chiqadi: {sample}. Matnni lotinda tahrirlayvering.'), { sample: <span lang="uz-Cyrl" className="font-semibold text-text">«{forScript((draft ?? m.transcript ?? []).find((s) => !s.cut).text, 'cyrillic')}»</span> })}</p>
            )}
            {m.reference && (
              <p className="mt-4 flex gap-2 rounded-md bg-bg p-3 text-sm" role="status">
                <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
                <span>{m.reference.captions?.on
                  ? t("Namunadan olindi: subtitr {pos}, {look}; montaj tempi {pace}. Pastda o'zgartirsangiz bo'ladi.", {
                    pos: t({ tepa: 'tepada', orta: "o'rtada", past: 'pastda' }[m.reference.captions.pos]),
                    look: t(m.reference.captions.look === 'sariq' ? 'sariq' : 'oq'),
                    pace: t(m.reference.cutsPerMin >= 20 ? 'tez' : m.reference.cutsPerMin >= 8 ? "o'rtacha" : 'sokin') })
                  : t("Namunada subtitr topilmadi, shuning uchun subtitr o'chirildi. Pastda yoqsangiz bo'ladi.")}</span>
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="min-w-0 text-sm">
                <span className="font-semibold">{t('Subtitr')}:</span> {lookSummary}
                <span className="text-text-muted"> · </span>
                <span className="font-semibold">{t('Musiqa')}:</span> {t(TRACKS.find(([v]) => v === (m.music ?? 'yoq'))?.[1] ?? "Yo'q")}
              </p>
              <Button size="sm" variant="secondary" aria-expanded={showLook} aria-controls="look-panel" onClick={() => setShowLook((v) => !v)}>
                {t(showLook ? 'Yopish' : "O'zgartirish")}
              </Button>
            </div>
            {showLook && (
              <div id="look-panel">
              {(
                <CaptionPicker value={m.caption} defaultOn={!['dars', 'vlog'].includes(m.styleSlug)}
                  sample={forScript((draft ?? m.transcript ?? []).find((s) => !s.cut)?.text ?? '', m.script ?? 'latin') || undefined}
                  onChange={(caption) => {
                    qc.setQueryData(qk.montage(id), { ...m, caption })
                    saveOption({ caption })
                  }} />
              )}
              <MusicPicker value={m.music}
                onChange={(music) => {
                  qc.setQueryData(qk.montage(id), { ...m, music })
                  saveOption({ music })
                }} />
              </div>
            )}
          </fieldset>
        )}
        <TranscriptEditor
          loading={loading}
          loadingText={m.type === 'blog' ? 'Lavhalar tayyorlanmoqda…' : undefined}
          stickyFooter
          segments={draft ?? m.transcript ?? []}
          cost={m.cost}
          balance={me?.balance ?? 0}
          onChange={(i, seg) => {
            const next = (draft ?? m.transcript).map((s, j) => (j === i ? seg : s))
            setDraft(next)
            save.current.latest = next
            clearTimeout(save.current.timer)
            save.current.timer = setTimeout(flushSave, 700)
          }}
          onApprove={() => run(async () => {
            await flushSave()
            await optSave.current
            if (optFailed.current) throw optFailed.current // never approve a choice the server does not have
            if (save.current.failed) throw save.current.failed // never approve text the server does not have
            return api.approveMontage(id)
          })}
        />
        {!loading && me && me.balance < m.cost && (
          <p className="mt-3 text-sm text-danger">{rich(t("Kredit yetarli emas. {topup}, matn saqlanib turadi."), { topup: <Link className="font-semibold underline" to="/app/balans">{t("Balansni to'ldiring")}</Link> })}</p>
        )}
        <button type="button" disabled={busy} onClick={() => run(async () => { await api.cancelMontage(id); nav('/app') })} className="mt-4 text-sm font-semibold text-text-muted underline">{t('Bekor qilish (kredit yechilmaydi)')}</button>
      </div>
    )
  }

  // S07 ----------------------------------------------------------------------
  if (m.status === 'queued' || m.status === 'rendering' || m.status === 'failed') {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title={t(m.status === 'failed' ? 'Montaj chiqmadi' : 'Montaj qilinmoqda')} sub={t(m.status === 'failed' ? 'Bu bizning tomondagi xato. Kreditlaringiz qaytarildi.' : 'Sahifani yopsangiz ham bo\'ladi: tayyor bo\'lganda Telegram\'ga yozamiz.')} />
        <ProgressCard title={title} status={m.status} progress={m.progress} stage={m.stage} queue={m.queue} />
        {m.status === 'failed' && <Button onClick={() => nav('/app')}>{t('Qayta urinish')}</Button>}
      </div>
    )
  }

  // S08 -----------------------------------------------------------------------
  if (m.status === 'done') {
    if (m.clips?.some((c) => c.ready)) {
      const daysLeft = Math.max(0, Math.ceil((m.expiresAt - Date.now()) / 864e5))
      return (
        <div className="mx-auto max-w-4xl">
          <PageHeader back="/app/tarix" title={t('Kliplar tayyor')} sub={`${title}. ` + t("Yana {n} kun saqlanadi, keyin o'chiriladi: yuklab oling.", { n: daysLeft })} />
          {msg && <div className="mb-3"><Toast kind={msg.kind}>{msg.text}</Toast></div>}
          <ClipResults m={m} onInstagram={toInstagram} />
        </div>
      )
    }
    const srtUrl = !api.downloadSrt && m.transcript ? URL.createObjectURL(new Blob([toSrt(m.transcript)], { type: 'application/x-subrip' })) : null
    const daysLeft = Math.max(0, Math.ceil((m.expiresAt - Date.now()) / 864e5))
    return (
      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-[minmax(0,320px)_1fr]">
        <div className={`relative mx-auto w-full overflow-hidden rounded-lg bg-overlay ${m.type === 'youtube' ? 'aspect-video' : 'aspect-[9/16] max-w-[260px] md:max-w-none'}`}>
          {videoUrl ? (
            <video src={videoUrl} controls playsInline preload="metadata" className="absolute inset-0 size-full object-contain" aria-label={t('{title} videosi', { title })}
              onError={() => api.getDownloadUrl(m.id).then((u) => u && u !== videoUrl && setVideoUrl(u)).catch(() => {})} />
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-gradient-to-b from-surface-2 to-border text-center">
              <div><Film className="mx-auto size-10 text-text-muted" aria-hidden /><p className="mt-2 px-6 text-sm text-text-muted">{t(api.isFake ? 'Demo rejim: haqiqiy video server bilan chiqadi' : 'Video yuklanmoqda…')}</p></div>
            </div>
          )}
        </div>
        <div>
          <PageHeader back="/app/tarix" title={t('Video tayyor')} sub={`${title}. ` + t("Yana {n} kun saqlanadi, keyin o'chiriladi: yuklab oling.", { n: daysLeft })} />
          {msg && <div className="mb-3"><Toast kind={msg.kind}>{msg.text}</Toast></div>}
          <div className="flex flex-wrap gap-2">
            <Button icon={Download} disabled={!videoUrl} onClick={async () => { window.location.href = await api.getDownloadUrl(m.id) }}>{t('Yuklab olish')}</Button>
            {srtUrl && <a href={srtUrl} download={`${m.title}.srt`} className="inline-flex h-10 items-center gap-2 rounded-md bg-surface-2 px-4 text-sm font-semibold hover:bg-border"><FileText className="size-4" aria-hidden />{t('Subtitr (.srt)')}</a>}
            {api.downloadSrt && <Button variant="secondary" icon={FileText} onClick={() => api.downloadSrt(m.id, `${m.title}.srt`).catch((e) => setMsg({ kind: 'error', text: errText(t, e) }))}>{t('Subtitr (.srt)')}</Button>}
            <Button variant="secondary" icon={Camera} loading={busy} onClick={() => toInstagram()}>{t('Instagramga chiqarish')}</Button>
          </div>
          <section aria-labelledby="fix-h" className="mt-6 rounded-lg bg-surface p-4">
            <h2 id="fix-h" className="flex items-center gap-2 font-semibold"><Wrench className="size-4" aria-hidden />{t("Nimanidir o'zgartirmoqchimisiz?")}</h2>
            <p className="mt-1 text-sm text-text-muted">{t("Matndagi xato, subtitr ko'rinishi va joyi, musiqa, lotin yoki kirill: hammasini qayta ochib o'zgartirasiz, video qayta montaj qilinadi. Bu videoning birinchi qayta montaji bepul, keyingilari 10 ⚡. Kredit faqat tasdiqlaganingizda yechiladi.")}</p>
            <Button className="mt-3" variant="secondary" loading={busy}
              onClick={async () => { const f = await run(() => api.requestFix(id)); if (f) nav(`/app/montaj/${f.id}`) }}>
              {t("O'zgartirib qayta montaj qilish")}
            </Button>
          </section>
        </div>
      </div>
    )
  }

  // cancelled / expired
  return <EmptyState icon={XCircle} title={t(m.status === 'expired' ? 'Video muddati tugagan' : 'Montaj bekor qilingan')} text={t(m.status === 'expired' ? 'Videolar 7 kun saqlanadi.' : 'Kredit yechilmagan.')} action={<Button onClick={() => nav('/app')}>{t('Yangi montaj')}</Button>} />
}

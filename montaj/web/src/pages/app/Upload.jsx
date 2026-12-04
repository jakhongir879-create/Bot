// S05 Upload: validates type, size and length on the device before anything is sent.
import { useParams, useNavigate } from 'react-router'
import { useState, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Lightbulb, X, Film, Sparkles } from 'lucide-react'
import * as RadioGroup from '@radix-ui/react-radio-group'
import * as api from '../../data/api.js'
import { qk, useStyles } from '../../data/queries.js'
import { Dropzone, Button } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'
import { useT, errText } from '../../i18n/index.jsx'

const MAX_SEC = { reels: 180, youtube: 1800, subtitle: 1800, podcast: 5400, blog: 600 } // same limits as the server
const MAX_BYTES = 500 * 1024 * 1024
const OK_TYPES = ['video/mp4', 'video/quicktime']

function videoDuration(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    const url = URL.createObjectURL(file)
    // detach the element before revoking: revoking while it still reads (a big file) logs ERR_FILE_NOT_FOUND
    const done = (d) => { v.onloadedmetadata = v.onerror = null; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); resolve(d) }
    v.onloadedmetadata = () => done(v.duration)
    v.onerror = () => done(null) // unknown: the server re-checks with ffprobe
    v.src = url
  })
}

const ROLES = [['hook', 'Hook (boshlanishi)', 'ixtiyoriy'], ['main', 'Asosiy qism', 'majburiy'], ['cta', 'CTA (yakuni)', 'ixtiyoriy']]

export default function Upload() {
  const { type, style } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data: styles } = useStyles(type)
  const chosen = styles?.find((s) => s.id === style)
  const [state, setState] = useState('empty')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState()
  const [fileName, setFileName] = useState()
  const [mode, setMode] = useState('single') // 'single' | 'parts' (reels only)
  const [parts, setParts] = useState({}) // role -> { file, sec }
  const [refFile, setRefFile] = useState(null) // optional reference reel: we copy its caption look and pace
  const abortRef = useRef(null)
  const t = useT()
  const max = MAX_SEC[type] ?? MAX_SEC.reels
  const tooLong = (sec) => t(type === 'youtube' ? "Video {n} daqiqa. YouTube dars uchun 30 daqiqagacha bo'lishi kerak." : type === 'subtitle' ? "Video {n} daqiqa. 30 daqiqagacha bo'lishi kerak." : type === 'podcast' ? "Video {n} daqiqa. 90 daqiqagacha bo'lishi kerak." : "Video {n} daqiqa. Reels uchun 3 daqiqagacha bo'lishi kerak.", { n: Math.ceil(sec / 60) })

  /** Type and size checks for one file; returns its duration (seconds, or null if unknown) or throws a message. */
  async function check(file) {
    if (!OK_TYPES.includes(file.type) && !/\.(mp4|mov)$/i.test(file.name)) throw t('Faqat MP4 yoki MOV fayl qabul qilinadi.')
    if (file.size > MAX_BYTES) throw t('Fayl 500 MB dan katta. Sifatini pasaytirib qayta yuklang.')
    return videoDuration(file)
  }

  /** list = [{ file, role }] in play order */
  async function start(list) {
    if (refFile) list = [...list, { file: refFile, role: 'ref' }]
    let m
    const ctrl = new AbortController(); abortRef.current = ctrl
    try {
      const main = list.find((x) => x.role === 'main') ?? list[0]
      setFileName(list.length > 1 ? t('{n} ta qism', { n: list.length }) + ` · ${main.file.name}` : main.file.name); setState('uploading')
      m = await api.createMontage({ styleId: style, files: list })
      await api.uploadMontageFile(m.id, list.map((x) => x.file), setProgress, ctrl.signal)
      setState('done')
      qc.invalidateQueries({ queryKey: qk.montages }); qc.invalidateQueries({ queryKey: qk.me })
      nav(`/app/montaj/${m.id}`)
    } catch (e) {
      if (m) api.cancelMontage(m.id).catch(() => {}) // a failed draft must not block the 3-active limit
      setState('empty'); setProgress(0)
      setError(ctrl.signal.aborted ? t('Yuklash bekor qilindi.') : errText(t, e))
    } finally { abortRef.current = null }
  }

  async function onFiles(files) {
    if (type === 'blog') return onVlogFiles([...(files ?? [])])
    const file = files?.[0]
    if (!file) return
    setError(undefined)
    try {
      const sec = await check(file)
      if (sec && sec > max) return setError(tooLong(sec))
    } catch (msg) { return setError(msg) }
    await start([{ file, role: 'main' }])
  }

  /** Vlog: up to 10 clips in the order picked, 10 minutes in all. */
  async function onVlogFiles(list) {
    if (!list.length) return
    setError(undefined)
    if (list.length > 10) return setError(t('Vlog uchun 10 tagacha video tanlang.'))
    let total = 0
    try { for (const f of list) total += (await check(f)) ?? 0 } catch (msg) { return setError(msg) }
    if (total > max) return setError(t("Videolar jami {n} daqiqa. Vlog uchun 10 daqiqagacha bo'lishi kerak.", { n: Math.ceil(total / 60) }))
    await start(list.map((file) => ({ file, role: 'main' })))
  }

  async function onRef(file) {
    setError(undefined)
    if (!file) return setRefFile(null)
    try {
      const sec = await check(file)
      if (sec && sec > 180) return setError(t("Namuna video 3 daqiqagacha bo'lsin."))
      setRefFile(file)
    } catch (msg) { setError(msg) }
  }

  async function onPart(role, file) {
    setError(undefined)
    if (!file) return setParts(({ [role]: _, ...rest }) => rest)
    try { const sec = await check(file); setParts((p) => ({ ...p, [role]: { file, sec } })) } catch (msg) { setError(msg) }
  }
  const partsTotal = Object.values(parts).reduce((n, p) => n + (p.sec ?? 0), 0)
  async function uploadParts() {
    if (!parts.main) return setError(t('Asosiy qismni tanlang.'))
    if (partsTotal > max) return setError(t("Qismlar jami {n} daqiqa. Reels uchun 3 daqiqagacha bo'lishi kerak.", { n: Math.ceil(partsTotal / 60) }))
    await start(ROLES.filter(([r]) => parts[r]).map(([role]) => ({ file: parts[role].file, role })))
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader back={`/app/yangi/${type}`} step={t('{n}-qadam · 3', { n: 3 })} title={t('Videoni yuklang')} sub={chosen ? t("Uslub: {name}. Xato, pauza va takrorlar bo'lsa ham mayli, ularni kesamiz.", { name: t(chosen.name) }) : undefined} />
      {type === 'reels' && state === 'empty' && (
        <RadioGroup.Root aria-label={t('Qanday yuklaysiz?')} value={mode} onValueChange={(v) => { setMode(v); setError(undefined) }} className="mb-4 inline-flex rounded-pill bg-surface-2 p-0.5">
          {[['single', t('Bitta video')], ['parts', t('Qismlar bilan')]].map(([v, l]) => (
            <RadioGroup.Item key={v} value={v} className="rounded-pill px-4 py-1.5 text-sm font-semibold text-text-muted data-[state=checked]:bg-bg data-[state=checked]:text-text data-[state=checked]:shadow-card">{l}</RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      )}
      {state === 'empty' && type !== 'podcast' && type !== 'blog' && (
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-dashed border-border p-3">
          <Sparkles className="size-5 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{t('Namuna video')} <span className="font-normal text-text-muted">· {t('ixtiyoriy')}</span></p>
            <p className="truncate text-sm text-text-muted">{refFile ? refFile.name : t("Yoqqan reelsingizni qo'shing: subtitr joyi, rangi va montaj tempini shundan olamiz.")}</p>
          </div>
          {refFile
            ? <button type="button" className="rounded-sm p-1 text-text-muted hover:bg-surface-2" aria-label={t('Namunani olib tashlash')} onClick={() => onRef(null)}><X className="size-4" /></button>
            : <label className="cursor-pointer rounded-md bg-surface-2 px-3 py-1.5 text-sm font-semibold hover:bg-border">
                {t('Tanlash')}<input type="file" accept="video/mp4,video/quicktime" className="sr-only" data-ref aria-label={t('Namuna video')} onChange={(e) => onRef(e.target.files?.[0])} />
              </label>}
        </div>
      )}
      {mode === 'parts' && state === 'empty' ? (
        <section aria-labelledby="parts-h" className="space-y-3">
          <h2 id="parts-h" className="text-sm text-text-muted">{t("Hook, asosiy qism va CTA alohida yozilgan bo'lsa, hammasini tanlang: ketma-ket ulab bitta reels qilamiz.")}</h2>
          {ROLES.map(([role, label, need]) => (
            <div key={role} className="flex items-center gap-3 rounded-lg border border-border p-3">
              <Film className="size-5 shrink-0 text-text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t(label)} <span className="font-normal text-text-muted">· {t(need)}</span></p>
                <p className="truncate text-sm text-text-muted">{parts[role] ? `${parts[role].file.name}${parts[role].sec ? ` · ${Math.round(parts[role].sec)} s` : ''}` : t('Tanlanmagan')}</p>
              </div>
              {parts[role]
                ? <button type="button" className="rounded-sm p-1 text-text-muted hover:bg-surface-2" aria-label={t('Olib tashlash: {part}', { part: t(label) })} onClick={() => onPart(role, null)}><X className="size-4" /></button>
                : <label className="cursor-pointer rounded-md bg-surface-2 px-3 py-1.5 text-sm font-semibold hover:bg-border">
                    {t('Tanlash')}<input type="file" accept="video/mp4,video/quicktime" className="sr-only" aria-label={t(label)} onChange={(e) => onPart(role, e.target.files?.[0])} />
                  </label>}
            </div>
          ))}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-text-muted">{partsTotal > 0 && t('Jami: {n} s', { n: Math.round(partsTotal) })}</span>
            <Button onClick={uploadParts} disabled={!parts.main}>{t('Yuklash')}</Button>
          </div>
        </section>
      ) : (
        <Dropzone state={state} progress={progress} fileName={fileName} error={error} onFiles={onFiles} onCancel={() => abortRef.current?.abort()} multiple={type === 'blog'}
          hint={type === 'reels' ? 'MP4 yoki MOV · 3 daqiqagacha' : type === 'podcast' ? 'MP4 yoki MOV · 90 daqiqagacha' : type === 'blog' ? 'Bir nechta video birdaniga · 10 tagacha' : 'MP4 yoki MOV · 30 daqiqagacha'} />
      )}
      <aside className="mt-5 flex gap-3 rounded-lg bg-surface p-4 text-sm">
        <Lightbulb className="size-5 shrink-0 text-credit" aria-hidden />
        <div>
          <p className="font-semibold">{t('Yaxshi natija uchun')}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-text-muted">
            <li>{t("Telefonni tik ushlang, yuzingiz yorug' tomonda bo'lsin.")}</li>
            <li>{t('Birinchi gapdan asosiy fikrni ayting: salomlashish shart emas.')}</li>
            <li>{t("Mikrofon yaqin bo'lsa, subtitr aniqroq chiqadi.")}</li>
          </ul>
        </div>
      </aside>
    </div>
  )
}

// S05 Upload: validates type, size and length on the device before anything is sent.
import { useParams, useNavigate } from 'react-router'
import { useState, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Lightbulb } from 'lucide-react'
import * as api from '../../data/api.js'
import { qk, useStyles } from '../../data/queries.js'
import { Dropzone } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'
import { useT, errText } from '../../i18n/index.jsx'

const MAX_SEC = { reels: 180, youtube: 1800 } // same limits as the server
const MAX_BYTES = 500 * 1024 * 1024
const OK_TYPES = ['video/mp4', 'video/quicktime']

function videoDuration(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(v.duration) }
    v.onerror = () => resolve(null) // unknown: the server re-checks with ffprobe
    v.src = URL.createObjectURL(file)
  })
}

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
  const abortRef = useRef(null)
  const t = useT()

  async function onFiles(files) {
    const file = files?.[0]
    if (!file) return
    setError(undefined)
    if (!OK_TYPES.includes(file.type) && !/\.(mp4|mov)$/i.test(file.name)) return setError(t('Faqat MP4 yoki MOV fayl qabul qilinadi.'))
    if (file.size > MAX_BYTES) return setError(t('Fayl 500 MB dan katta. Sifatini pasaytirib qayta yuklang.'))
    const sec = await videoDuration(file)
    const max = MAX_SEC[type] ?? MAX_SEC.reels
    if (sec && sec > max) return setError(t(type === 'youtube' ? "Video {n} daqiqa. YouTube dars uchun 30 daqiqagacha bo'lishi kerak." : "Video {n} daqiqa. Reels uchun 3 daqiqagacha bo'lishi kerak.", { n: Math.ceil(sec / 60) }))
    let m
    const ctrl = new AbortController(); abortRef.current = ctrl
    try {
      setFileName(file.name); setState('uploading')
      m = await api.createMontage({ styleId: style, file })
      await api.uploadMontageFile(m.id, file, setProgress, ctrl.signal)
      setState('done')
      qc.invalidateQueries({ queryKey: qk.montages }); qc.invalidateQueries({ queryKey: qk.me })
      nav(`/app/montaj/${m.id}`)
    } catch (e) {
      if (m) api.cancelMontage(m.id).catch(() => {}) // a failed draft must not block the 3-active limit
      setState('empty'); setProgress(0)
      setError(ctrl.signal.aborted ? t('Yuklash bekor qilindi.') : errText(t, e))
    } finally { abortRef.current = null }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader back={`/app/yangi/${type}`} step={t('{n}-qadam · 3', { n: 3 })} title={t('Videoni yuklang')} sub={chosen ? t("Uslub: {name}. Xato, pauza va takrorlar bo'lsa ham mayli, ularni kesamiz.", { name: t(chosen.name) }) : undefined} />
      <Dropzone state={state} progress={progress} fileName={fileName} error={error} onFiles={onFiles} onCancel={() => abortRef.current?.abort()} hint={type === 'youtube' ? 'MP4 yoki MOV · 30 daqiqagacha' : 'MP4 yoki MOV · 3 daqiqagacha'} />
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

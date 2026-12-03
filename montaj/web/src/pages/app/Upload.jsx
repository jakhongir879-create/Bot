// S05 Upload: validates type, size and length on the device before anything is sent.
import { useParams, useNavigate } from 'react-router'
import { useState, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Lightbulb } from 'lucide-react'
import * as api from '../../data/api.js'
import { qk, useStyles } from '../../data/queries.js'
import { Dropzone } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'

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

  async function onFiles(files) {
    const file = files?.[0]
    if (!file) return
    setError(undefined)
    if (!OK_TYPES.includes(file.type) && !/\.(mp4|mov)$/i.test(file.name)) return setError('Faqat MP4 yoki MOV fayl qabul qilinadi.')
    if (file.size > MAX_BYTES) return setError('Fayl 500 MB dan katta. Sifatini pasaytirib qayta yuklang.')
    const sec = await videoDuration(file)
    const max = MAX_SEC[type] ?? MAX_SEC.reels
    if (sec && sec > max) return setError(`Video ${Math.ceil(sec / 60)} daqiqa. ${type === 'youtube' ? 'YouTube dars uchun 30' : 'Reels uchun 3'} daqiqagacha bo'lishi kerak.`)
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
      setError(ctrl.signal.aborted ? 'Yuklash bekor qilindi.' : e.message || 'Yuklashda xato. Internetni tekshirib, qayta urinib ko\'ring.')
    } finally { abortRef.current = null }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader back={`/app/yangi/${type}`} step="3-qadam · 3" title="Videoni yuklang" sub={chosen ? `Uslub: ${chosen.name}. Xato, pauza va takrorlar bo'lsa ham mayli, ularni kesamiz.` : undefined} />
      <Dropzone state={state} progress={progress} fileName={fileName} error={error} onFiles={onFiles} onCancel={() => abortRef.current?.abort()} />
      <aside className="mt-5 flex gap-3 rounded-lg bg-surface p-4 text-sm">
        <Lightbulb className="size-5 shrink-0 text-credit" aria-hidden />
        <div>
          <p className="font-semibold">Yaxshi natija uchun</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-text-muted">
            <li>Telefonni tik ushlang, yuzingiz yorug' tomonda bo'lsin.</li>
            <li>Birinchi gapdan asosiy fikrni ayting: salomlashish shart emas.</li>
            <li>Mikrofon yaqin bo'lsa, subtitr aniqroq chiqadi.</li>
          </ul>
        </div>
      </aside>
    </div>
  )
}

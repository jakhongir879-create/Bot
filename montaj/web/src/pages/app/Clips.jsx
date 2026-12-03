// Podcast clips: pick the suggested clips on S06, watch and download each one on S08.
import { useEffect, useState } from 'react'
import { Download, Film, Camera } from 'lucide-react'
import * as api from '../../data/api.js'
import { Button, CreditBadge } from '../../ui/index.jsx'
import { useT } from '../../i18n/index.jsx'

const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

export function ClipPicker({ clips, cost, onChange }) {
  const t = useT()
  // local choice wins until the server has it: a background refetch must not flip the boxes back
  const server = clips.map((c) => !!c.selected)
  const [sel, setSel] = useState(null)
  useEffect(() => { if (sel && sel.every((v, i) => v === server[i])) setSel(null) }, [sel, server.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = sel ?? server
  const chosen = shown.filter(Boolean).length
  const toggle = (i) => {
    const next = shown.map((v, k) => (k === i ? !v : v))
    setSel(next)
    onChange(next.flatMap((on, k) => (on ? [k] : [])))
  }
  return (
    <section aria-labelledby="clips-h" className="mb-4 rounded-lg bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="clips-h" className="font-semibold">{t('Topilgan kliplar')}</h2>
        <p className="flex items-center gap-1.5 text-sm text-text-muted">{t('{n} ta tanlandi', { n: chosen })} · <CreditBadge value={cost} /></p>
      </div>
      <p className="mt-1 text-sm text-text-muted">{t("Har bir klip alohida vertikal reels bo'ladi: subtitr, musiqa, pauzalar kesilgan.")}</p>
      <ul className="mt-3 space-y-2">
        {clips.map((c, i) => (
          <li key={i}>
            <label className={`flex cursor-pointer gap-3 rounded-md border p-3 ${shown[i] ? 'border-primary bg-bg' : 'border-border'}`}>
              <input type="checkbox" checked={shown[i]} onChange={() => toggle(i)} className="mt-1 size-5 shrink-0 accent-[var(--color-primary)]" />
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2 font-semibold">
                  <span>{t('{n}-klip', { n: i + 1 })}</span>
                  <span className="text-sm font-normal tabular-nums text-text-muted">{mmss(c.start_ms)}–{mmss(c.end_ms)} · {t('{n} soniya', { n: Math.round((c.end_ms - c.start_ms) / 1000) })}</span>
                </span>
                <span className="mt-1 block text-sm text-text-muted">{c.text}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {!chosen && <p className="mt-3 text-sm text-danger">{t('Kamida bitta klipni tanlang')}</p>}
    </section>
  )
}

function ClipCard({ id, clip, title, onInstagram }) {
  const t = useT()
  const [url, setUrl] = useState()
  useEffect(() => { api.getDownloadUrl(id, clip.i).then(setUrl).catch(() => {}) }, [id, clip.i])
  const name = t('{n}-klip', { n: clip.i + 1 })
  return (
    <li className="overflow-hidden rounded-lg bg-surface">
      <div className="relative aspect-[9/16] bg-overlay">
        {url ? <video src={url} controls playsInline preload="metadata" className="absolute inset-0 size-full object-contain" aria-label={`${title}: ${name}`} />
          : <div className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-text-muted"><div><Film className="mx-auto size-8" aria-hidden /><p className="mt-2">{t(api.isFake ? 'Demo rejim: haqiqiy video server bilan chiqadi' : 'Video yuklanmoqda…')}</p></div></div>}
      </div>
      <div className="p-3">
        <p className="font-semibold">{name}</p>
        <p className="line-clamp-2 text-sm text-text-muted">{clip.title}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={Download} disabled={!url} onClick={async () => { window.location.href = await api.getDownloadUrl(id, clip.i) }}>{t('Yuklab olish')}</Button>
          {onInstagram && <Button size="sm" variant="secondary" icon={Camera} aria-label={`${name}: ${t('Instagramga chiqarish')}`} onClick={() => onInstagram(clip.i)}>Instagram</Button>}
        </div>
      </div>
    </li>
  )
}

export function ClipResults({ m, onInstagram }) {
  const ready = (m.clips ?? []).map((c, i) => ({ ...c, i: c.i ?? i })).filter((c) => c.ready)
  return <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{ready.map((c) => <ClipCard key={c.i} id={m.id} clip={c} title={m.title} onInstagram={onInstagram} />)}</ul>
}

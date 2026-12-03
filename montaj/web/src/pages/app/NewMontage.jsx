// S03 Home / new montage: pick a montage type.
import { useNavigate } from 'react-router'
import { useState } from 'react'
import { Wand2 } from 'lucide-react'
import { useTypes, useMe, useMontages } from '../../data/queries.js'
import { TypeCardGroup, Button, ProgressCard } from '../../ui/index.jsx'
import { ICONS } from '../../layout/icons.js'
import { PageHeader } from '../../layout/PageHeader.jsx'
import { useT } from '../../i18n/index.jsx'
import { Link } from 'react-router'

export default function NewMontage() {
  const nav = useNavigate()
  const { data: me } = useMe()
  const { data: types, isLoading, isError, refetch } = useTypes()
  const { data: montages } = useMontages()
  const [type, setType] = useState('reels')
  const t = useT()
  const active = (montages ?? []).filter((m) => ['transcribing', 'awaiting_approval', 'queued', 'rendering'].includes(m.status))

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader step={t('{n}-qadam · 3', { n: 1 })} title={t('Salom, {name}! Qanday video kerak?', { name: me?.firstName ?? '' })} sub={t('Turini tanlang, keyin uslubini. Qolganini biz qilamiz.')} />

      {active.length > 0 && (
        <section aria-labelledby="active-h" className="mb-6 space-y-2">
          <h2 id="active-h" className="text-sm font-semibold text-text-muted">{t('Jarayonda')}</h2>
          {active.map((m) => (
            <Link key={m.id} to={`/app/montaj/${m.id}`} className="block rounded-lg focus-visible:outline-2">
              {m.status === 'awaiting_approval'
                ? <div className="rounded-lg border-2 border-accent bg-accent-soft p-4 font-semibold">{m.title} · {t('matnni tasdiqlash kutilmoqda')} →</div>
                : <ProgressCard live={false} title={`${m.title} · ${t(m.styleName)}`} status={m.status} progress={m.progress} stage={m.stage} queue={m.queue} />}
            </Link>
          ))}
        </section>
      )}

      {isLoading && <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-surface-2" />)}</div>}
      {isError && <p className="text-danger">{t('Turlar yuklanmadi.')} <button className="underline" onClick={() => refetch()}>{t('Qayta urinish')}</button></p>}
      {types && (
        <TypeCardGroup label="Montaj turi" value={type} onChange={setType}
          items={types.map((x) => ({ ...x, icon: ICONS[x.icon] }))} />
      )}
      <div className="mt-6 md:max-w-xs">
        <Button size="lg" icon={Wand2} onClick={() => nav(`/app/yangi/${type}`)} disabled={!type}>{t('Uslubni tanlash')}</Button>
      </div>
    </div>
  )
}

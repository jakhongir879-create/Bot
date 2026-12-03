// S16 History.
import { Link, useNavigate } from 'react-router'
import { Plus } from 'lucide-react'
import { useMontages } from '../../data/queries.js'
import { ProgressCard, EmptyState, Button } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'

const LABEL = { awaiting_approval: 'Matn tasdiqlanishi kerak', transcribing: 'Matnga aylantirilmoqda', uploading: 'Yuklanmoqda', cancelled: 'Bekor qilingan' }

export default function History() {
  const nav = useNavigate()
  const { data, isLoading, isError, refetch } = useMontages()
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Montajlar" sub="Tayyor videolar 7 kun saqlanadi." />
      {isLoading && <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-surface-2" />)}</div>}
      {isError && <p className="text-danger">Ro'yxat yuklanmadi. <button className="underline" onClick={() => refetch()}>Qayta urinish</button></p>}
      {data?.length === 0 && <EmptyState title="Hali montaj yo'q" text="Birinchi videongizni yuklang, qolganini biz qilamiz." action={<Button icon={Plus} onClick={() => nav('/app')}>Yangi montaj</Button>} />}
      <ul className="space-y-2">
        {data?.map((m) => (
          <li key={m.id}>
            <Link to={`/app/montaj/${m.id}`} className="block rounded-lg hover:opacity-90">
              {LABEL[m.status]
                ? <div className="flex items-center justify-between gap-3 rounded-lg bg-surface p-4"><span className="min-w-0 truncate font-semibold">{m.title} · {m.styleName}</span><span className="shrink-0 text-sm text-text-muted">{LABEL[m.status]}</span></div>
                : <ProgressCard live={false} title={`${m.title} · ${m.styleName}`} status={m.status} progress={m.progress} stage={m.stage} queue={m.queue} />}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

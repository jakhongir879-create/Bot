// S04 Pick a style.
import { useParams, useNavigate } from 'react-router'
import { useState, useEffect } from 'react'
import { useStyles, useMe } from '../../data/queries.js'
import { StyleCardGroup, Button, EmptyState, CreditBadge } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'

export default function PickStyle() {
  const { type } = useParams()
  const nav = useNavigate()
  const { data: me } = useMe()
  const { data: styles, isLoading } = useStyles(type)
  const [style, setStyle] = useState()
  useEffect(() => { if (styles?.length && !style) setStyle(styles[0].id) }, [styles, style])
  const chosen = styles?.find((s) => s.id === style)

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back="/app" step="2-qadam · 3" title="Uslubni tanlang" sub="Har bir uslubning narxi kartada. Kredit faqat matnni tasdiqlaganingizda yechiladi." />
      {isLoading && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="aspect-[9/16] animate-pulse rounded-lg bg-surface-2" />)}</div>}
      {styles?.length === 0 && <EmptyState title="Bu tur uchun uslub hali yo'q" text="Tez orada qo'shamiz. Hozircha boshqa turni tanlang." />}
      {styles?.length > 0 && (
        <>
          <StyleCardGroup label="Uslub" items={styles} value={style} onChange={setStyle} />
          {chosen && (
            <div className="mt-5 rounded-lg bg-surface p-4">
              <p className="flex items-center gap-2 font-semibold">{chosen.name} <CreditBadge value={chosen.cost} /></p>
              <p className="mt-1 text-sm text-text-muted">{chosen.about}</p>
              {me && me.balance < chosen.cost && <p className="mt-2 text-sm text-danger">Balansingiz {me.balance} kredit. Montajdan oldin to'ldirasiz, yuklashni hozir boshlayvering.</p>}
            </div>
          )}
          <div className="mt-5 md:max-w-xs">
            <Button size="lg" onClick={() => nav(`/app/yangi/${type}/${style}`)} disabled={!style}>Video yuklash</Button>
          </div>
        </>
      )}
    </div>
  )
}

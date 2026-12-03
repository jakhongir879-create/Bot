// S04 Pick a style.
import { useParams, useNavigate } from 'react-router'
import { useState, useEffect } from 'react'
import { useStyles, useMe } from '../../data/queries.js'
import { StyleCardGroup, Button, EmptyState, CreditBadge } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'
import { useT } from '../../i18n/index.jsx'

export default function PickStyle() {
  const { type } = useParams()
  const nav = useNavigate()
  const { data: me } = useMe()
  const { data: styles, isLoading } = useStyles(type)
  const [style, setStyle] = useState()
  const t = useT()
  useEffect(() => { if (styles?.length && !style) setStyle(styles[0].id) }, [styles, style])
  const chosen = styles?.find((s) => s.id === style)

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back="/app" step={t('{n}-qadam · 3', { n: 2 })} title={t('Uslubni tanlang')} sub={t('Har bir uslubning narxi kartada. Kredit faqat matnni tasdiqlaganingizda yechiladi.')} />
      {isLoading && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="aspect-[9/16] animate-pulse rounded-lg bg-surface-2" />)}</div>}
      {styles?.length === 0 && <EmptyState title={t("Bu tur uchun uslub hali yo'q")} text={t("Tez orada qo'shamiz. Hozircha boshqa turni tanlang.")} />}
      {styles?.length > 0 && (
        <>
          <StyleCardGroup label="Uslub" items={styles} value={style} onChange={setStyle} />
          {chosen && (
            <div className="mt-5 rounded-lg bg-surface p-4">
              <p className="flex items-center gap-2 font-semibold">{t(chosen.name)} <CreditBadge value={chosen.cost} />{chosen.cost_unit === 'minute' && <span className="text-sm font-normal text-text-muted">{t('har daqiqa uchun')}</span>}{chosen.cost_unit === 'clip' && <span className="text-sm font-normal text-text-muted">{t('har klip uchun')}</span>}</p>
              <p className="mt-1 text-sm text-text-muted">{t(chosen.about)}</p>
              {me && me.balance < chosen.cost && <p className="mt-2 text-sm text-danger">{t("Balansingiz {n} kredit. Montajdan oldin to'ldirasiz, yuklashni hozir boshlayvering.", { n: me.balance })}</p>}
            </div>
          )}
          <div className="mt-5 md:max-w-xs">
            <Button size="lg" onClick={() => nav(`/app/yangi/${type}/${style}`)} disabled={!style}>{t('Video yuklash')}</Button>
          </div>
        </>
      )}
    </div>
  )
}

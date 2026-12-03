// S18 Profile / settings (+ link to S17 referrals).
import { useState } from 'react'
import { useNavigate, Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { LogOut, Trash2, Gift, ChevronRight } from 'lucide-react'
import * as api from '../../data/api.js'
import { qk, useMe } from '../../data/queries.js'
import { Button, LanguageSwitcher } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'
import { useI18n } from '../../i18n/index.jsx'

export default function Profile() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data: me } = useMe()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const { t, lang, setLang } = useI18n()
  const done = () => { qc.clear(); nav('/') }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader title={t('Profil')} sub={me?.firstName} />
      <section className="flex items-center justify-between gap-3 rounded-lg bg-surface p-4">
        <span className="font-semibold" id="lang-l">{t('Interfeys tili')}</span>
        <LanguageSwitcher value={lang} onChange={async (language) => { setLang(language); await api.updateMe({ language }); qc.invalidateQueries({ queryKey: qk.me }) }} />
      </section>

      <Link to="/app/taklif" className="flex items-center gap-3 rounded-lg bg-surface p-4 font-semibold hover:bg-surface-2">
        <Gift className="size-5 text-accent" aria-hidden /><span className="flex-1">{t("Do'stni taklif qilish")}</span><ChevronRight className="size-4 text-text-muted" aria-hidden />
      </Link>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={LogOut} onClick={async () => { await api.logout(); done() }}>{t('Chiqish')}</Button>
        <Button variant="ghost" icon={Trash2} className="text-danger" onClick={() => setConfirm(true)}>{t("Hisobni o'chirish")}</Button>
      </div>

      {confirm && (
        <div role="alertdialog" aria-labelledby="del-h" aria-describedby="del-d" className="rounded-lg border-2 border-danger bg-danger-soft p-4">
          <h2 id="del-h" className="font-bold text-danger">{t("Hisobni butunlay o'chiraymi?")}</h2>
          <p id="del-d" className="mt-1 text-sm">{t("Videolar, montajlar va qolgan kreditlar o'chadi. Buni qaytarib bo'lmaydi.")}</p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" loading={busy} onClick={async () => { setBusy(true); await api.deleteMe(); done() }}>{t("Ha, o'chirish")}</Button>
            <Button variant="secondary" onClick={() => setConfirm(false)} autoFocus>{t("Yo'q")}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

import { NavLink, Outlet, Navigate, useLocation, Link } from 'react-router'
import { useEffect, useRef } from 'react'
import { Plus, History, Zap, User, WifiOff, Megaphone } from 'lucide-react'
import { useMe, qk } from '../data/queries.js'
import { useQueryClient } from '@tanstack/react-query'
import * as api from '../data/api.js'
import { CreditBadge, EmptyState, Button } from '../ui/index.jsx'
import { useT, useI18n } from '../i18n/index.jsx'
import { Logo } from './Logo.jsx'

const TABS = [
  { to: '/app', end: true, label: 'Yangi', icon: Plus },
  { to: '/app/tarix', label: 'Tarix', icon: History },
  { to: '/app/smm', label: 'SMM', icon: Megaphone },
  { to: '/app/balans', label: 'Balans', icon: Zap },
  { to: '/app/profil', label: 'Profil', icon: User },
]

export default function AppLayout() {
  const { data: me, isLoading, isFetching, isError, error, refetch } = useMe()
  const t = useT()
  const { lang, setLang, explicit } = useI18n()
  const qc = useQueryClient()
  // A language picked on this device wins and is saved to the account; otherwise the account's language is used.
  useEffect(() => {
    if (!me?.language || me.language === lang) return
    if (explicit) api.updateMe({ language: lang }).then(() => qc.invalidateQueries({ queryKey: qk.me })).catch(() => {})
    else if (['uz', 'uz_cyrl', 'ru'].includes(me.language)) setLang(me.language, { source: 'account' })
  }, [me?.language, lang, explicit]) // eslint-disable-line react-hooks/exhaustive-deps
  const loc = useLocation()
  // After a route change, move focus to the new page's heading so keyboard and screen reader users
  // are told where they are (bug B5). Skipped on the first load.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const t = setTimeout(() => {
      const h = document.querySelector('main h1')
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: false }) }
    }, 0)
    return () => clearTimeout(t)
  }, [loc.pathname])
  if (isLoading || (!me && isFetching)) return <div className="grid min-h-screen place-items-center text-text-muted" role="status">{t('Yuklanmoqda…')}</div>
  // A network or server error is not "signed out": say so and let the user retry (bug B3)
  if (isError && me === undefined) {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <EmptyState icon={WifiOff} title={t(error?.code === 'network' ? 'Internet aloqasi yo\'q' : 'Server javob bermadi')}
          text={t("Aloqa tiklangach, qayta urinib ko'ring. Kiritgan ma'lumotlaringiz saqlanib qoladi.")}
          action={<Button onClick={() => refetch()}>{t('Qayta urinish')}</Button>} />
      </main>
    )
  }
  if (!me) return <Navigate to={`/kirish?next=${encodeURIComponent(loc.pathname)}`} replace />
  return (
    <div className="min-h-screen bg-bg pb-16 md:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-bg focus:px-3 focus:py-2">{t("Asosiy qismga o'tish")}</a>
      <header className="sticky top-0 z-20 border-b border-border bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[var(--layout-site-max)] items-center justify-between gap-3 px-4">
          <Link to="/app"><Logo /></Link>
          <nav aria-label={t('Asosiy')} className="hidden md:block">
            <ul className="flex gap-1">
              {TABS.map((tab) => (
                <li key={tab.to}>
                  <NavLink to={tab.to} end={tab.end} className={({ isActive }) =>
                    `rounded-md px-3 py-2 text-sm font-semibold ${isActive ? 'bg-accent-soft text-accent' : 'text-text-muted hover:bg-surface'}`}>
                    {t(tab.label)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <Link to="/app/balans" aria-label={t('Balans: {n} kredit', { n: me.balance })}><CreditBadge value={me.balance} low={me.balance < 15} /></Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[var(--layout-site-max)] px-4 py-6">
        <Outlet />
      </main>
      <nav aria-label={t('Pastki menyu')} className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-bg md:hidden">
        <ul className="grid h-16 grid-cols-4">
          {TABS.map(({ to, end, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={({ isActive }) =>
                `flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-accent' : 'text-text-muted'}`}>
                <Icon className="size-5" aria-hidden />{t(label)}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

import { NavLink, Outlet, Navigate, useLocation, Link } from 'react-router'
import { useEffect, useRef } from 'react'
import { Plus, History, Zap, User, WifiOff } from 'lucide-react'
import { useMe } from '../data/queries.js'
import { CreditBadge, EmptyState, Button } from '../ui/index.jsx'
import { Logo } from './Logo.jsx'

const TABS = [
  { to: '/app', end: true, label: 'Yangi', icon: Plus },
  { to: '/app/tarix', label: 'Tarix', icon: History },
  { to: '/app/balans', label: 'Balans', icon: Zap },
  { to: '/app/profil', label: 'Profil', icon: User },
]

export default function AppLayout() {
  const { data: me, isLoading, isFetching, isError, error, refetch } = useMe()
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
  if (isLoading || (!me && isFetching)) return <div className="grid min-h-screen place-items-center text-text-muted" role="status">Yuklanmoqda…</div>
  // A network or server error is not "signed out": say so and let the user retry (bug B3)
  if (isError && me === undefined) {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <EmptyState icon={WifiOff} title={error?.code === 'network' ? 'Internet aloqasi yo\'q' : 'Server javob bermadi'}
          text="Aloqa tiklangach, qayta urinib ko'ring. Kiritgan ma'lumotlaringiz saqlanib qoladi."
          action={<Button onClick={() => refetch()}>Qayta urinish</Button>} />
      </main>
    )
  }
  if (!me) return <Navigate to={`/kirish?next=${encodeURIComponent(loc.pathname)}`} replace />
  return (
    <div className="min-h-screen bg-bg pb-16 md:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-bg focus:px-3 focus:py-2">Asosiy qismga o'tish</a>
      <header className="sticky top-0 z-20 border-b border-border bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[var(--layout-site-max)] items-center justify-between gap-3 px-4">
          <Link to="/app"><Logo /></Link>
          <nav aria-label="Asosiy" className="hidden md:block">
            <ul className="flex gap-1">
              {TABS.map((t) => (
                <li key={t.to}>
                  <NavLink to={t.to} end={t.end} className={({ isActive }) =>
                    `rounded-md px-3 py-2 text-sm font-semibold ${isActive ? 'bg-accent-soft text-accent' : 'text-text-muted hover:bg-surface'}`}>
                    {t.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <Link to="/app/balans" aria-label={`Balans: ${me.balance} kredit`}><CreditBadge value={me.balance} low={me.balance < 15} /></Link>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[var(--layout-site-max)] px-4 py-6">
        <Outlet />
      </main>
      <nav aria-label="Pastki menyu" className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-bg md:hidden">
        <ul className="grid h-16 grid-cols-4">
          {TABS.map(({ to, end, label, icon: Icon }) => (
            <li key={to}>
              <NavLink to={to} end={end} className={({ isActive }) =>
                `flex h-full flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-accent' : 'text-text-muted'}`}>
                <Icon className="size-5" aria-hidden />{label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

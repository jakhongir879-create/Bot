// S02 Sign in. Real: Telegram Login Widget (web) / initData (Mini App) -> POST /auth/telegram/*.
import { useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Send, Phone } from 'lucide-react'
import * as api from '../data/api.js'
import { qk } from '../data/queries.js'
import { Button, Toast } from '../ui/index.jsx'
import { Logo } from '../layout/Logo.jsx'

export default function SignIn() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState()
  const next = sp.get('next')?.startsWith('/app') ? sp.get('next') : '/app'

  async function tg() {
    setBusy(true); setErr(undefined)
    try { const me = await api.loginWithTelegram(); qc.setQueryData(qk.me, me); nav(next, { replace: true }) }
    catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-lg bg-bg p-6 shadow-pop">
        <Link to="/" aria-label="Bosh sahifa"><Logo /></Link>
        <h1 className="mt-6 text-xl font-extrabold">Kirish</h1>
        <p className="mt-1 text-sm text-text-muted">Bitta hisob: sayt, Telegram bot va ilovada balansingiz bir xil.</p>
        {err && <div className="mt-4"><Toast kind="error">{err}</Toast></div>}
        <div className="mt-6 space-y-2">
          <Button size="lg" icon={Send} loading={busy} onClick={tg}>Telegram orqali kirish</Button>
          <Button size="lg" variant="secondary" icon={Phone} disabled>Telefon raqam bilan (tez orada)</Button>
        </div>
        <p className="mt-6 text-xs text-text-muted">Kirish orqali <a className="underline" href="#oferta">foydalanish shartlari</a> va <a className="underline" href="#maxfiylik">maxfiylik siyosati</a>ga rozilik bildirasiz.</p>
      </div>
    </main>
  )
}

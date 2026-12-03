// S15 Balance / packages (+ the one-time trial).
import { useState } from 'react'
import { useQueryClient, useQuery } from '@tanstack/react-query'
import * as RadioGroup from '@radix-ui/react-radio-group'
import { Sparkles } from 'lucide-react'
import * as api from '../../data/api.js'
import { qk, usePackages, useMe } from '../../data/queries.js'
import { PricingCard, CreditBadge, Toast, Button } from '../../ui/index.jsx'
import { PageHeader } from '../../layout/PageHeader.jsx'
import { formatSom, TRIAL, REELS_COST } from '../../data/seed.js'

const PROVIDERS = [['click', 'Click'], ['payme', 'Payme'], ['uzum', 'Uzum']]

export default function Balance() {
  const qc = useQueryClient()
  const { data: me } = useMe()
  const { data: pkgs } = usePackages()
  const { data: payments } = useQuery({ queryKey: qk.payments, queryFn: api.listPayments })
  const [provider, setProvider] = useState('click')
  const [buying, setBuying] = useState()
  const [msg, setMsg] = useState()

  async function buy(slug) {
    setBuying(slug); setMsg(undefined)
    try {
      const { payment, payUrl } = await api.createPayment({ packageSlug: slug, provider })
      if (payUrl) { window.location.href = payUrl; return } // Click/Payme page; the webhook adds the credits
      await api.completeTestPayment(payment.id) // test mode only (no merchant keys yet)
      qc.invalidateQueries({ queryKey: qk.me }); qc.invalidateQueries({ queryKey: qk.payments })
      setMsg({ kind: 'success', text: 'To\'lov qabul qilindi, kreditlar hisobingizda.' })
    } catch (e) { setMsg({ kind: 'error', text: e.message }) } finally { setBuying(undefined) }
  }

  return (
    <div>
      <PageHeader title="Balans" sub="Obuna yo'q, kartangizdan o'zi hech narsa yechilmaydi. Kreditlar 90 kun amal qiladi. Montaj chiqmasa kredit qaytadi." />
      <p className="mb-6 flex items-center gap-2 text-lg font-semibold">Hozir: <CreditBadge value={me?.balance ?? 0} /></p>
      {msg && <div className="mb-4 max-w-md"><Toast kind={msg.kind}>{msg.text}</Toast></div>}

      <fieldset className="mb-6">
        <legend className="mb-2 text-sm font-semibold">To'lov usuli</legend>
        <RadioGroup.Root value={provider} onValueChange={setProvider} className="flex flex-wrap gap-2" aria-label="To'lov usuli">
          {PROVIDERS.map(([v, l]) => (
            <RadioGroup.Item key={v} value={v} className="rounded-md border border-border-input px-4 py-2 text-sm font-semibold data-[state=checked]:border-2 data-[state=checked]:border-accent data-[state=checked]:bg-accent-soft">{l}</RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      </fieldset>

      {me?.trialAvailable && (
        <section aria-labelledby="trial-h" className="mb-8 flex flex-col gap-4 rounded-lg border-2 border-accent bg-accent-soft p-5 sm:flex-row sm:items-center">
          <Sparkles className="size-8 shrink-0 text-accent" aria-hidden />
          <div className="flex-1">
            <h2 id="trial-h" className="text-lg font-bold">Birinchi video: {formatSom(TRIAL.price)} so'm</h2>
            <p className="text-sm">{TRIAL.credits} ⚡: istalgan bitta reels uchun yetadi. Suv belgisiz, to'liq sifatda. Har hisobga bir marta.</p>
          </div>
          <Button loading={buying === TRIAL.slug} onClick={() => buy(TRIAL.slug)}>{formatSom(TRIAL.price)} so'mga sinash</Button>
        </section>
      )}

      <div className="grid gap-5 pt-3 sm:grid-cols-2 lg:grid-cols-3">
        {pkgs?.map((p) => (
          <PricingCard key={p.slug} name={p.name} who={p.who} credits={p.credits} price={formatSom(p.price)} validDays={p.validDays}
            perReels={formatSom(Math.round(p.price / (p.credits / REELS_COST)))} perks={p.perks} badge={p.badge}
            highlighted={p.highlighted} loading={buying === p.slug} onBuy={() => buy(p.slug)} />
        ))}
      </div>
      <p className="mt-3 text-xs text-text-muted">«Reels» narxi Sof uslubi ({REELS_COST} ⚡) bo'yicha. Narx har montajdan oldin ko'rsatiladi.</p>

      {payments?.length > 0 && (
        <section aria-labelledby="pay-h" className="mt-8 max-w-xl">
          <h2 id="pay-h" className="mb-2 text-lg font-bold">To'lovlar</h2>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <span>{new Date(p.createdAt).toLocaleDateString('uz-UZ')} · {p.packageSlug} · {p.provider}</span>
                <span className={p.status === 'paid' ? 'text-success' : 'text-text-muted'}>{formatSom(p.amount)} so'm</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

// UI primitives. Spec: replica/design/components.md. Only token classes (no raw hex).
import { useId, useRef, useState } from 'react'
import * as RadioGroup from '@radix-ui/react-radio-group'
import * as Accordion from '@radix-ui/react-accordion'
import { useT, useI18n, LANGS as UI_LANGS } from '../i18n/index.jsx'
import {
  Loader2, Zap, Upload, X, CheckCircle2, AlertCircle, ChevronDown, Film, Clock, Inbox, Mic,
} from 'lucide-react'

const cx = (...a) => a.filter(Boolean).join(' ')

/* Button ------------------------------------------------------------------ */
const BTN_VARIANT = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'bg-surface-2 text-text hover:bg-border',
  ghost: 'bg-transparent text-accent hover:bg-accent-soft',
  danger: 'bg-danger text-on-accent hover:opacity-90',
}
const BTN_SIZE = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2 w-full',
}
export function Button({ variant = 'primary', size = 'md', loading = false, disabled, icon: Icon, children, className, ...rest }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center rounded-md font-semibold transition-colors duration-[var(--motion-fast)]',
        'active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50',
        BTN_VARIANT[variant], BTN_SIZE[size], className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </button>
  )
}

/* CreditBadge ---------------------------------------------------------------- */
export function CreditBadge({ value, low = false, className }) {
  const t = useT()
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-xs font-semibold',
        low ? 'bg-danger-soft text-danger' : 'bg-credit-soft text-credit', className,
      )}
    >
      <Zap className="size-3" aria-hidden fill="currentColor" />
      {value}<span className="sr-only"> {t('kredit')}</span>
    </span>
  )
}

/* TypeCard group ----------------------------------------------------------- */
export function TypeCardGroup({ items, value, onChange, label }) {
  const t = useT()
  return (
    <RadioGroup.Root value={value} onValueChange={onChange} aria-label={t(label)} className="grid gap-3 sm:grid-cols-2">
      {items.map(({ id, icon: Icon, title, hint, from, disabled }) => (
        <RadioGroup.Item
          key={id}
          value={id}
          disabled={disabled}
          className={cx(
            'flex items-start gap-3 rounded-lg border bg-surface p-4 text-left transition-colors',
            'border-border hover:border-accent data-[state=checked]:border-2 data-[state=checked]:border-accent data-[state=checked]:bg-accent-soft',
            'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border',
          )}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-bg text-accent"><Icon className="size-5" aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-2">
              <span className="font-semibold">{t(title)}</span>
              {disabled ? <span className="text-xs text-text-muted">{t('tez orada')}</span> : from != null && <CreditBadge value={from} />}
            </span>
            <span className="mt-0.5 block text-sm text-text-muted">{t(hint)}</span>
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}

/* StyleCard group ---------------------------------------------------------- */
export function StyleCardGroup({ items, value, onChange, label }) {
  const t = useT()
  return (
    <RadioGroup.Root value={value} onValueChange={onChange} aria-label={t(label)} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((s) => (
        <RadioGroup.Item
          key={s.id}
          value={s.id}
          className="group overflow-hidden rounded-lg bg-surface text-left shadow-card outline-none ring-accent data-[state=checked]:ring-2 focus-visible:ring-2"
        >
          <span className={cx('relative block bg-overlay', s.aspect === '16:9' ? 'aspect-video' : 'aspect-[9/16]')}>
            {/* Placeholder poster: our own sample videos are rendered later in replica-build */}
            <span aria-hidden className="absolute inset-0 grid place-items-center bg-gradient-to-b from-surface-2 to-border">
              <Film className={cx('text-text-muted', s.aspect === '16:9' ? 'size-5 -translate-y-3' : 'size-8')} />
            </span>
            <span aria-hidden lang="uz" className={cx('absolute inset-x-3', s.aspect === '16:9' ? 'bottom-2' : 'bottom-6')} ><span className="block rounded-sm bg-overlay/70 px-2 py-1 text-center font-display text-sm font-extrabold text-white">
              {s.preview}
            </span></span>
          </span>
          <span className="flex items-center justify-between gap-2 p-3">
            <span className="font-semibold">{s.name}</span>
            <CreditBadge value={s.cost} />
          </span>
          {s.voice && (
            <span className="mx-3 mb-3 inline-flex items-center gap-1 rounded-pill bg-bg px-2 py-0.5 text-xs text-text-muted">
              <Mic className="size-3" aria-hidden /> {t('ovozli xabardan ham')}
            </span>
          )}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}

/* Dropzone ---------------------------------------------------------------- */
export function Dropzone({ state = 'empty', progress = 0, fileName, error, onFiles, onCancel, hint = 'MP4 yoki MOV · 3 daqiqagacha', accept = 'video/mp4,video/quicktime', multiple = false }) {
  const t = useT()
  const id = useId()
  const [over, setOver] = useState(false)
  const input = useRef(null)
  if (state === 'uploading' || state === 'done') {
    return (
      <div className="rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <Film className="size-5 text-text-muted" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{fileName}</span>
          {state === 'done' ? <CheckCircle2 className="size-5 text-success" aria-label={t('Yuklandi')} /> :
            <button type="button" aria-label={t('Yuklashni bekor qilish')} onClick={onCancel} className="rounded-sm p-1 text-text-muted hover:bg-surface-2"><X className="size-4" /></button>}
        </div>
        {state === 'uploading' && (
          <div className="mt-3">
            <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t('Yuklanmoqda')} className="h-1.5 overflow-hidden rounded-pill bg-surface-2">
              <div className="h-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-1 text-xs text-text-muted">{t('{n}% yuklandi', { n: progress })}</p>
          </div>
        )}
      </div>
    )
  }
  return (
    <div>
      <label
        htmlFor={id}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); onFiles?.(e.dataTransfer.files) }}
        className={cx(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors',
          over ? 'border-accent bg-accent-soft' : error ? 'border-danger' : 'border-border-input hover:bg-surface',
        )}
      >
        <Upload className="size-7 text-accent" aria-hidden />
        <span className="font-semibold">{t('Videoni shu yerga tashlang yoki tanlang')}</span>
        <span className="text-sm text-text-muted">{t(hint)}</span>
        <input ref={input} id={id} type="file" accept={accept} multiple={multiple} className="sr-only" onChange={(e) => onFiles?.(e.target.files)} aria-describedby={error ? `${id}-err` : undefined} />
      </label>
      {error && <p id={`${id}-err`} className="mt-2 flex items-center gap-1.5 text-sm text-danger"><AlertCircle className="size-4" aria-hidden />{error}</p>}
    </div>
  )
}

/* TranscriptEditor --------------------------------------------------------- */
export function TranscriptEditor({ segments, onChange, cost, balance, onApprove, loading, stickyFooter = false, loadingText = 'Nutq matnga aylantirilmoqda…' }) {
  const t = useT()
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <p className="text-sm text-text-muted">{t(loadingText)}</p>
        {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-md bg-surface-2" />)}
      </div>
    )
  }
  return (
    <div className="space-y-3">
      {segments.map((seg, i) => (
        <div key={i} className={cx('rounded-md border p-3', seg.cut ? 'border-dashed border-border bg-surface' : 'border-border bg-bg')}>
          <div className="mb-1 flex items-center justify-between text-xs text-text-muted">
            <span className="inline-flex items-center gap-1"><Clock className="size-3" aria-hidden />{seg.time}</span>
            {seg.cut && <button type="button" className="font-semibold text-accent hover:underline" onClick={() => onChange?.(i, { ...seg, cut: false })}>{t('Qaytarish')}</button>}
          </div>
          {seg.cut ? (
            <p className="text-sm text-text-muted line-through">{seg.text} <span className="no-underline">({t(seg.cut)})</span></p>
          ) : (
            <textarea
              aria-label={t('Matn, {time}', { time: seg.time })}
              value={seg.text}
              onChange={(e) => onChange?.(i, { ...seg, text: e.target.value })}
              rows={2}
              className="w-full resize-none bg-transparent text-base outline-none"
            />
          )}
        </div>
      ))}
      <div className={cx('-mx-4 border-t border-border bg-bg/95 px-4 py-3 backdrop-blur', stickyFooter && 'sticky bottom-16 md:bottom-0')}>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-text-muted">{t('Montaj narxi')}</span>
          <span className="flex items-center gap-2"><CreditBadge value={cost} /><span className="text-text-muted">{t('balans')}</span><CreditBadge value={balance} low={balance < cost} /></span>
        </div>
        <Button size="lg" onClick={onApprove} disabled={balance < cost}>{t('Tasdiqlash va montaj qilish')}</Button>
      </div>
    </div>
  )
}

/* ProgressCard -------------------------------------------------------------- */
const STAGES = {
  queued: 'Navbatda', transcribing: 'Matnga aylantirilmoqda', rendering: 'Montaj qilinmoqda',
  done: 'Tayyor', failed: 'Montaj chiqmadi', expired: 'Muddati tugagan',
}
export function ProgressCard({ title, status, progress = 0, stage, queue, live = true }) {
  const t = useT()
  const failed = status === 'failed'
  return (
    <div {...(live ? { role: 'status', 'aria-live': 'polite' } : {})} className="rounded-lg bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{title}</span>
        <span className={cx('inline-flex items-center gap-1 text-sm',
          status === 'done' ? 'text-success' : failed ? 'text-danger' : 'text-text-muted')}>
          {status === 'done' && <CheckCircle2 className="size-4" aria-hidden />}
          {failed && <AlertCircle className="size-4" aria-hidden />}
          {(status === 'rendering' || status === 'transcribing') && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t(STAGES[status])}
        </span>
      </div>
      {status === 'rendering' && (
        <>
          <div className="mt-3 h-1.5 overflow-hidden rounded-pill bg-surface-2"><div className="h-full bg-accent" style={{ width: `${progress}%` }} /></div>
          <p className="mt-1 text-xs text-text-muted">{progress}% · {stage ? t(stage) : ''}</p>
        </>
      )}
      {status === 'queued' && <p className="mt-1 text-sm text-text-muted">{Number.isFinite(queue) ? t('Sizdan oldin {n} ta video bor.', { n: queue }) + ' ' : ''}{t("Tayyor bo'lganda Telegram'ga yozamiz.")}</p>}
      {failed && <p className="mt-1 text-sm text-text-muted">{t('Kreditlar hisobingizga qaytarildi.')}</p>}
    </div>
  )
}

/* PricingCard ------------------------------------------------------------------ */
export function PricingCard({ name, who, credits, price, perReels, validDays = 90, perks = [], badge, highlighted, onBuy, loading, cta = 'Sotib olish' }) {
  const t = useT()
  return (
    <div className={cx('relative flex flex-col rounded-lg bg-bg p-5 shadow-card', highlighted ? 'border-2 border-accent' : 'border border-border')}>
      {badge && <span className="absolute -top-3 left-5 rounded-pill bg-accent px-2.5 py-0.5 text-xs font-semibold text-on-accent">{t(badge)}</span>}
      <h3 className="text-lg font-bold">{t(name)}</h3>
      {who && <p className="mt-0.5 text-sm text-text-muted">{t(who)}</p>}
      <p className="mt-2 flex items-center gap-2 text-sm text-text-muted"><CreditBadge value={credits} /> {t('{n} kun amal qiladi', { n: validDays })}</p>
      <p className="mt-4 font-display text-xl font-extrabold">{price} <span className="text-base font-semibold text-text-muted">{t("so'm")}</span></p>
      <p className="text-sm text-text-muted">≈ {perReels} {t("so'm / reels")}</p>
      <ul className="mt-4 flex-1 space-y-1.5 text-sm">
        {perks.map((p) => <li key={p} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{t(p)}</li>)}
      </ul>
      <Button className="mt-5" variant={highlighted ? 'primary' : 'secondary'} loading={loading} onClick={onBuy}>{t(cta)}</Button>
    </div>
  )
}

/* FAQ ------------------------------------------------------------------------------ */
export function Faq({ items }) {
  const t = useT()
  return (
    <Accordion.Root type="single" collapsible className="divide-y divide-border rounded-lg border border-border">
      {items.map(({ q, a }) => (
        <Accordion.Item key={q} value={q}>
          <Accordion.Header>
            <Accordion.Trigger className="group flex w-full items-center justify-between gap-3 px-4 py-3 text-left font-semibold">
              {t(q)}
              <ChevronDown className="size-4 shrink-0 text-text-muted transition-transform group-data-[state=open]:rotate-180" aria-hidden />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="px-4 pb-4 text-sm text-text-muted">{t(a)}</Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  )
}

/* LanguageSwitcher -------------------------------------------------------------- */
/** Interface language. Without props it drives the app-wide language; with props it is controlled. */
export function LanguageSwitcher({ value, onChange }) {
  const i18n = useI18n()
  const current = value ?? i18n.lang
  const choose = onChange ?? i18n.setLang
  return (
    <div role="group" aria-label={i18n.t('Til')} className="inline-flex rounded-pill bg-surface-2 p-0.5">
      {UI_LANGS.map(([code, label, html]) => (
        <button key={code} type="button" lang={html} aria-pressed={current === code} onClick={() => choose(code)}
          className={cx('rounded-pill px-2.5 py-1 text-xs font-semibold', current === code ? 'bg-bg text-text shadow-card' : 'text-text-muted')}>
          {label}
        </button>
      ))}
    </div>
  )
}

/* Toast (static preview; the real one is Radix Toast) ------------------------------ */
export function Toast({ kind = 'success', children }) {
  const Icon = kind === 'error' ? AlertCircle : CheckCircle2
  return (
    <div role="status" className="flex items-center gap-2 rounded-md bg-text px-4 py-3 text-sm text-bg shadow-pop">
      <Icon className={cx('size-4', kind === 'error' ? 'text-danger' : 'text-success')} aria-hidden />{children}
    </div>
  )
}

/* EmptyState ------------------------------------------------------------------- */
export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-lg bg-surface px-6 py-10 text-center">
      <Icon className="size-8 text-text-muted" aria-hidden />
      <h3 className="mt-3 text-lg font-bold">{title}</h3>
      <p className="mt-1 max-w-xs text-sm text-text-muted">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

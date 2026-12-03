// Design system check page: every primitive in every state, in isolation.
import { useState } from 'react'
import { BRAND } from '../brand.js'
import { Smartphone, MonitorPlay, Clapperboard, Mic, Captions, Plus, Sun, Moon } from 'lucide-react'
import {
  Button, CreditBadge, TypeCardGroup, StyleCardGroup, Dropzone, TranscriptEditor,
  ProgressCard, PricingCard, Faq, LanguageSwitcher, Toast, EmptyState,
} from '../ui/index.jsx'

const TYPES = [
  { id: 'reels', icon: Smartphone, title: 'Reels', hint: 'Instagram, TikTok, Shorts uchun tik video', from: 40 },
  { id: 'youtube', icon: MonitorPlay, title: 'YouTube dars', hint: 'Gorizontal 16:9 dars va qo\'llanma', from: 15 },
  { id: 'podcast', icon: Mic, title: 'Podkastdan kliplar', hint: 'Uzun suhbatdan qisqa lavhalar', from: 20 },
  { id: 'subtitle', icon: Captions, title: 'Faqat subtitr', hint: 'Video kesilmaydi, ustiga matn tushadi', from: 1 },
  { id: 'blog', icon: Clapperboard, title: 'Vlog', hint: 'Sayohat va kundalik videolar', disabled: true },
]
const STYLES = [
  { id: 'sof', name: 'Sof', cost: 40, preview: 'har bir so\'z', voice: false },
  { id: 'sarlavha', name: 'Sarlavha', cost: 50, preview: 'KATTA HOOK', voice: false },
  { id: 'dars', name: 'Dars', cost: 15, preview: '1-qism · Mavzu', aspect: '16:9', voice: true },
]
const SEGMENTS = [
  { time: '0:00', text: 'Ko\'pchilik reklamaga pul sarflashdan oldin bitta narsani tekshirmaydi.' },
  { time: '0:04', text: 'ee… xullas… xullas', cut: 'pauza va takror' },
  { time: '0:06', text: 'Bugun shu xatoni qanday chetlab o\'tishni ko\'rsataman.' },
]

function Section({ title, children }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

export default function DesignPage() {
  const [type, setType] = useState('reels')
  const [style, setStyle] = useState('sarlavha')
  const [segs, setSegs] = useState(SEGMENTS)
  const [lang, setLang] = useState('uz')
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'light')
  const flip = () => {
    const t = theme === 'light' ? 'dark' : 'light'
    document.documentElement.dataset.theme = t
    setTheme(t)
  }

  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border bg-bg/95 px-4 backdrop-blur">
        <span className="whitespace-nowrap font-display text-lg font-extrabold">{BRAND.name}<span className="hidden sm:inline"> · dizayn</span></span>
        <div className="flex items-center gap-2">
          <CreditBadge value={320} />
          <LanguageSwitcher value={lang} onChange={setLang} />
          <Button variant="ghost" size="sm" icon={theme === 'light' ? Moon : Sun} onClick={flip} aria-label="Mavzuni almashtirish" />
        </div>
      </header>

      <main className="mx-auto max-w-[var(--layout-site-max)] space-y-10 px-4 py-8">
        <Section title="Button">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Asosiy</Button>
            <Button variant="secondary">Ikkinchi</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">O'chirish</Button>
            <Button loading>Yuklanmoqda</Button>
            <Button disabled>O'chiq</Button>
            <Button size="sm" icon={Plus}>Kichik</Button>
          </div>
          <div className="max-w-sm"><Button size="lg">Katta, to'liq kenglik</Button></div>
        </Section>

        <Section title="CreditBadge">
          <div className="flex gap-3"><CreditBadge value={50} /><CreditBadge value={320} /><CreditBadge value={12} low /></div>
        </Section>

        <div className="grid gap-10 lg:grid-cols-2">
          <Section title="TypeCard (S03)">
            <TypeCardGroup items={TYPES} value={type} onChange={setType} label="Montaj turi" />
          </Section>
          <Section title="StyleCard (S04)">
            <StyleCardGroup items={STYLES} value={style} onChange={setStyle} label="Stil" />
          </Section>
        </div>

        <Section title="Dropzone (S05)">
          <div className="grid gap-4 md:grid-cols-2">
            <Dropzone />
            <Dropzone error="Video 3 daqiqadan uzun. Qisqartirib qayta yuklang." />
            <Dropzone state="uploading" progress={62} fileName="hook_va_asosiy.mp4" />
            <Dropzone state="done" fileName="hook_va_asosiy.mp4" />
          </div>
        </Section>

        <div className="grid gap-10 lg:grid-cols-2">
          <Section title="TranscriptEditor (S06)">
            <div className="rounded-lg border border-border px-4 pt-4">
              <TranscriptEditor segments={segs} onChange={(i, s) => setSegs(segs.map((x, j) => (j === i ? s : x)))} cost={50} balance={320} />
            </div>
          </Section>
          <Section title="TranscriptEditor: loading">
            <TranscriptEditor loading />
          </Section>
        </div>

        <Section title="ProgressCard (S07, S16)">
          <div className="grid gap-3 md:grid-cols-2">
            <ProgressCard title="Reklama xatosi · Sarlavha" status="queued" queue={3} />
            <ProgressCard title="Reklama xatosi · Sarlavha" status="rendering" progress={48} stage="Subtitr qo'yilmoqda" />
            <ProgressCard title="Implant haqida · Sof" status="done" />
            <ProgressCard title="Kurs e'loni · Sof" status="failed" />
          </div>
        </Section>

        <Section title="PricingCard (S15)">
          <div className="grid gap-5 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <PricingCard name="Boshlash" credits={100} price="135 000" perReels="54 000" perks={['Oddiy navbat']} />
            <PricingCard name="Faol" credits={300} price="320 000" perReels="43 000" perks={['Tezroq navbat', '1 bepul tuzatish']} badge="Ko'p tanlanadi" highlighted />
            <PricingCard name="Jamoa" credits={600} price="560 000" perReels="37 000" perks={['Birinchi navbat', '1 bepul tuzatish']} />
            <PricingCard name="Agentlik" credits={3000} price="2 100 000" perReels="35 000" perks={['Birinchi navbat', 'Shaxsiy menejer']} loading />
          </div>
          <p className="text-xs text-text-muted">Narxlar namunaviy: haqiqiy narxlar /replica-entrepreneur va /replica-launch'da belgilanadi.</p>
        </Section>

        <div className="grid gap-10 lg:grid-cols-2">
          <Section title="FAQ">
            <Faq items={[
              { q: 'Montaj qancha vaqt oladi?', a: 'Odatda bir daqiqalik video uchun bir necha daqiqa. Tayyor bo\'lganda Telegram\'ga xabar keladi.' },
              { q: 'Natija yoqmasa-chi?', a: 'Bir marta bepul qayta ishlab beramiz. Montaj bizning aybimiz bilan chiqmasa, kreditlar qaytadi.' },
            ]} />
          </Section>
          <Section title="Toast · EmptyState">
            <div className="space-y-3">
              <Toast>Video tayyor! Telegram'ga yubordik.</Toast>
              <Toast kind="error">To'lov o'tmadi. Qayta urinib ko'ring.</Toast>
              <EmptyState title="Hali montaj yo'q" text="Birinchi videongizni yuklang, qolganini biz qilamiz." action={<Button icon={Plus}>Yangi montaj</Button>} />
            </div>
          </Section>
        </div>
      </main>
    </div>
  )
}

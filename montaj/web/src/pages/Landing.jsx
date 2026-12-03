// S01 Landing. All copy written fresh for this product.
import { Link } from 'react-router'
import { Upload, FileCheck2, Sparkles, Scissors, Captions, Music } from 'lucide-react'
import { Logo } from '../layout/Logo.jsx'
import { BRAND } from '../brand.js'
import { PricingCard, Faq, LanguageSwitcher } from '../ui/index.jsx'
import { usePackages } from '../data/queries.js'
import { formatSom } from '../data/seed.js'

const STEPS = [
  { icon: Upload, title: 'Yuklang', text: 'Telefonda olingan videoni tashlang. Duduqlanish va pauzalar muammo emas.' },
  { icon: FileCheck2, title: 'Matnni tasdiqlang', text: 'O\'zbekcha nutqingiz matnga aylanadi. Bir qarab, xato so\'zni tuzatasiz.' },
  { icon: Sparkles, title: 'Joylang', text: 'Subtitrli, musiqali, ortiqchasi kesilgan tayyor video Telegram\'ingizga keladi.' },
]
const WHAT = [
  { icon: Scissors, text: 'Pauza, «ee», takrorlar kesiladi' },
  { icon: Captions, text: 'So\'zma-so\'z o\'zbekcha subtitr' },
  { icon: Music, text: 'Ovoz tozalanadi, ostida sokin musiqa' },
]

export default function Landing() {
  const { data: pkgs } = usePackages()
  return (
    <div className="bg-bg">
      <header className="mx-auto flex h-16 max-w-[var(--layout-site-max)] items-center justify-between gap-3 px-4">
        <Logo />
        <nav aria-label="Sayt" className="flex items-center gap-4 text-sm font-semibold">
          <a href="#narxlar" className="hidden text-text-muted hover:text-text sm:inline">Narxlar</a>
          <a href="#savollar" className="hidden text-text-muted hover:text-text sm:inline">Savollar</a>
          <span className="hidden sm:inline"><LanguageSwitcher value="uz" /></span>
          <Link to="/kirish" className="rounded-md bg-accent px-4 py-2 text-on-accent hover:bg-accent-hover">Kirish</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-[var(--layout-site-max)] items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
          <div>
            <p className="text-sm font-semibold text-accent">O'zbek tilidagi videolar uchun</p>
            <h1 className="mt-3 text-[clamp(2rem,5vw,3rem)] font-extrabold leading-tight">{BRAND.tagline}</h1>
            <p className="mt-4 max-w-md text-lg text-text-muted">Xom videoni yuklang: bir necha daqiqada Instagram, TikTok va YouTube uchun tayyor ko'rinishda qaytaramiz.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/kirish" className="inline-flex h-12 items-center rounded-md bg-accent px-6 font-semibold text-on-accent hover:bg-accent-hover">Birinchi videoni yuklash</Link>
              <a href="#qanday" className="inline-flex h-12 items-center rounded-md bg-surface-2 px-6 font-semibold hover:bg-border">Qanday ishlaydi?</a>
            </div>
            <ul className="mt-8 space-y-2">
              {WHAT.map(({ icon: I, text }) => <li key={text} className="flex items-center gap-2 text-sm"><I className="size-4 text-accent" aria-hidden />{text}</li>)}
            </ul>
          </div>
          <div aria-hidden className="mx-auto grid w-full max-w-sm grid-cols-2 gap-3">
            <div className="aspect-[9/16] rounded-lg bg-surface-2 p-3 text-xs text-text-muted">Oldin: xom video</div>
            <div className="relative aspect-[9/16] rounded-lg bg-overlay p-3">
              <span className="absolute inset-x-3 top-1/4 rounded-sm bg-accent px-2 py-1 text-center font-display text-sm font-extrabold text-on-accent">BU XATONI QILMANG</span>
              <span className="absolute inset-x-3 bottom-1/4 text-center font-display text-sm font-extrabold text-white">har bir <span className="text-credit-soft">so'z</span> vaqtida</span>
            </div>
          </div>
        </section>

        <section id="qanday" className="bg-surface py-14">
          <div className="mx-auto max-w-[var(--layout-site-max)] px-4">
            <h2 className="text-xl font-extrabold">Uch qadam</h2>
            <ol className="mt-6 grid gap-4 md:grid-cols-3">
              {STEPS.map(({ icon: I, title, text }, i) => (
                <li key={title} className="rounded-lg bg-bg p-5 shadow-card">
                  <span className="flex items-center gap-2 text-sm font-semibold text-text-muted"><I className="size-5 text-accent" aria-hidden />{i + 1}-qadam</span>
                  <h3 className="mt-2 text-lg font-bold">{title}</h3>
                  <p className="mt-1 text-sm text-text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="narxlar" className="mx-auto max-w-[var(--layout-site-max)] px-4 py-14">
          <h2 className="text-xl font-extrabold">Narxlar</h2>
          <p className="mt-1 text-text-muted">Obunasiz. Kredit olasiz, istalgan uslubga ishlatasiz. 30 kun amal qiladi.</p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {pkgs?.map((p) => <PricingCard key={p.slug} name={p.name} credits={p.credits} price={formatSom(p.price)} perReels={formatSom(Math.round(p.price / (p.credits / 45)))} perks={p.perks} badge={p.badge} highlighted={p.highlighted} onBuy={() => { location.href = '/kirish?next=/app/balans' }} />)}
          </div>
        </section>

        <section id="savollar" className="mx-auto max-w-2xl px-4 pb-16">
          <h2 className="mb-4 text-xl font-extrabold">Ko'p so'raladigan savollar</h2>
          <Faq items={[
            { q: 'Qancha kutaman?', a: 'Bir daqiqalik video odatda bir necha daqiqada tayyor bo\'ladi. Kutib o\'tirish shart emas: tayyor bo\'lganda Telegram\'ga yozamiz.' },
            { q: 'O\'zbekchani to\'g\'ri yozadimi?', a: 'Ko\'pincha ha. Montajdan oldin matnni o\'zingiz ko\'rib chiqasiz, shuning uchun xato so\'z videoga tushmaydi.' },
            { q: 'Natija yoqmasa-chi?', a: 'Bitta tuzatish bepul. Montaj bizning aybimiz bilan chiqmasa, kreditlar avtomatik qaytadi.' },
            { q: 'Videolarim qayerga ketadi?', a: 'Faqat montaj uchun ishlatiladi, reklama yoki AI o\'qitishga berilmaydi. 7 kundan keyin o\'chiriladi.' },
          ]} />
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-sm text-text-muted">© 2026 {BRAND.name} · <a href="#oferta" className="underline">Oferta</a> · <a href="#maxfiylik" className="underline">Maxfiylik</a></footer>
    </div>
  )
}

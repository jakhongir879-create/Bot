// S01 Landing. Copy: replica/launch/landing.md. Every claim here is something the product does today.
import { Link, useNavigate } from 'react-router'
import { Upload, FileCheck2, Send, Scissors, Captions, Receipt, RotateCcw, MessageCircle, CalendarClock, Sparkles } from 'lucide-react'
import { Logo } from '../layout/Logo.jsx'
import { BRAND } from '../brand.js'
import { PricingCard, Faq, LanguageSwitcher } from '../ui/index.jsx'
import { usePackages } from '../data/queries.js'
import { formatSom, TRIAL, REELS_COST } from '../data/seed.js'
import { useT } from '../i18n/index.jsx'

const STEPS = [
  { icon: Upload, title: 'Videoni yuklang', text: 'Telefonda olingan xom video. Duduqlanish, «ee» va pauzalar bo\'lsa ham mayli.' },
  { icon: FileCheck2, title: 'Matnni tekshiring', text: 'Nutqingiz o\'zbekcha matnga aylanadi. Xato so\'zni tuzatasiz va narxni ko\'rib tasdiqlaysiz.' },
  { icon: Send, title: 'Tayyor videoni oling', text: 'Ortiqchasi kesilgan, subtitrli video sayt va Telegram chatingizga keladi.' },
]
const FEATURES = [
  { icon: Receipt, title: 'Obunasiz, narx oldindan', text: 'Har montajdan oldin narx va balans ko\'rinadi. Kartangizdan o\'zi hech narsa yechilmaydi.' },
  { icon: RotateCcw, title: 'Chiqmasa, kredit qaytadi', text: 'Montaj bizning aybimiz bilan chiqmasa, kreditlar avtomatik hisobingizga qaytadi.' },
  { icon: Captions, title: 'O\'zbekcha subtitr: lotin yoki kirill', text: 'Gapirayotgan so\'z ekranda ajralib turadi. Yozuvni o\'zingiz tanlaysiz, matnni montajdan oldin tasdiqlaysiz.' },
  { icon: Scissors, title: 'Pauza va takrorlar kesiladi', text: '«ee», «mm» va qayta aytilgan so\'zlar olib tashlanadi. Xohlasangiz, kesilgan bo\'lakni qaytarasiz.' },
  { icon: MessageCircle, title: 'Hammasi Telegram ichida', text: 'Ilova o\'rnatish shart emas: videoni botga yuboring, tayyorini o\'sha chatda oling.' },
  { icon: CalendarClock, title: 'Kreditlar 90 kun turadi', text: 'Bir oyda ishlatib ulgurmasangiz ham kuyib ketmaydi.' },
]

export default function Landing() {
  const navigate = useNavigate()
  const { data: pkgs } = usePackages()
  const t = useT()
  return (
    <div className="bg-bg">
      <header className="mx-auto flex h-16 max-w-[var(--layout-site-max)] items-center justify-between gap-3 px-4">
        <Logo />
        <nav aria-label={t('Sayt')} className="flex items-center gap-2 text-sm font-semibold sm:gap-4">
          <a href="#narxlar" className="hidden text-text-muted hover:text-text sm:inline">{t('Narxlar')}</a>
          <a href="#savollar" className="hidden text-text-muted hover:text-text sm:inline">{t('Savollar')}</a>
          <LanguageSwitcher />
          <Link to="/kirish" className="rounded-md bg-accent px-3 py-2 text-on-accent hover:bg-accent-hover sm:px-4">{t('Kirish')}</Link>
        </nav>
      </header>

      <main>
        {/* 1. Hero */}
        <section className="mx-auto grid max-w-[var(--layout-site-max)] items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-16">
          <div>
            <p className="text-sm font-semibold text-accent">{t("O'zbek tilida gapiradigan bloger va bizneslar uchun")}</p>
            <h1 className="mt-3 text-[clamp(2rem,5vw,3rem)] font-extrabold leading-tight">{t(BRAND.tagline)}</h1>
            <p className="mt-4 max-w-md text-lg text-text-muted">{t("Xom videoni yuklang: pauzalari kesilgan, o'zbekcha subtitrli reels bir necha daqiqada tayyor. Obunasiz, narxi oldindan ko'rinadi.")}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/kirish?next=/app/balans" className="inline-flex h-12 items-center rounded-md bg-accent px-6 font-semibold text-on-accent hover:bg-accent-hover">
                {t("Birinchi videoni {price} so'mga sinash", { price: formatSom(TRIAL.price) })}
              </Link>
              <a href="#qanday" className="inline-flex h-12 items-center rounded-md bg-surface-2 px-6 font-semibold hover:bg-border">{t('Qanday ishlaydi?')}</a>
            </div>
          </div>
          <figure className="mx-auto w-full max-w-sm">
            <img src={`${import.meta.env.BASE_URL}product-s06.png`} width="390" height="760" alt={t("Sozla ilovasi: o'zbekcha matnni tekshirish ekrani, kesiladigan pauzalar va «Tasdiqlash va montaj qilish» tugmasi")}
              className="w-full rounded-lg border border-border shadow-pop" />
            <figcaption className="mt-2 text-center text-xs text-text-muted">{t("Haqiqiy ekran: montajdan oldin matnni o'zingiz tekshirasiz.")}</figcaption>
          </figure>
        </section>

        {/* 2. The problem */}
        <section aria-labelledby="muammo" className="bg-surface py-14">
          <div className="mx-auto max-w-[var(--layout-site-max)] px-4">
            <h2 id="muammo" className="text-xl font-extrabold">{t('Tanish muammo?')}</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-lg bg-bg p-5 shadow-card">
                <h3 className="font-bold">{t("Obuna kartangizdan o'zi yechiladi")}</h3>
                <p className="mt-1 text-sm text-text-muted">{t("Ko'p montaj ilovalari hamma narsani oylik obuna ortiga qo'yadi, to'lovni esa ogohlantirmasdan yechadi. Pulni qaytarish esa qiyin.")}</p>
              </div>
              <div className="rounded-lg bg-bg p-5 shadow-card">
                <h3 className="font-bold">{t("O'zbekchani tushunmaydi")}</h3>
                <p className="mt-1 text-sm text-text-muted">{t("Xorijiy ilovalar o'zbek tilini qo'llamaydi yoki subtitrni chalkashtiradi. Montaj bilan esa soatlar ketadi.")}</p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. How it works */}
        <section id="qanday" aria-labelledby="qanday-h" className="mx-auto max-w-[var(--layout-site-max)] px-4 py-14">
          <h2 id="qanday-h" className="text-xl font-extrabold">{t('Uch qadam')}</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ icon: I, title, text }, i) => (
              <li key={title} className="rounded-lg bg-surface p-5">
                <span className="flex items-center gap-2 text-sm font-semibold text-text-muted"><I className="size-5 text-accent" aria-hidden />{t('{n}-qadam', { n: i + 1 })}</span>
                <h3 className="mt-2 text-lg font-bold">{t(title)}</h3>
                <p className="mt-1 text-sm text-text-muted">{t(text)}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* 4. Features: the fixes first */}
        <section aria-labelledby="nega" className="bg-surface py-14">
          <div className="mx-auto max-w-[var(--layout-site-max)] px-4">
            <h2 id="nega" className="text-xl font-extrabold">{t('Nega {name}', { name: BRAND.name })}</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: I, title, text }) => (
                <li key={title} className="rounded-lg bg-bg p-5 shadow-card">
                  <I className="size-6 text-accent" aria-hidden />
                  <h3 className="mt-3 font-bold">{t(title)}</h3>
                  <p className="mt-1 text-sm text-text-muted">{t(text)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 5. Pricing */}
        <section id="narxlar" aria-labelledby="narx-h" className="mx-auto max-w-[var(--layout-site-max)] px-4 py-14">
          <h2 id="narx-h" className="text-xl font-extrabold">{t('Narxlar')}</h2>
          <p className="mt-1 text-text-muted">{t("Obuna yo'q. Kredit olasiz, istalgan uslubga ishlatasiz. Reels: {n} ⚡ dan.", { n: REELS_COST })}</p>
          <div className="mt-6 flex flex-col gap-3 rounded-lg border-2 border-accent bg-accent-soft p-5 sm:flex-row sm:items-center">
            <Sparkles className="size-7 shrink-0 text-accent" aria-hidden />
            <p className="flex-1"><strong>{t("Birinchi video: {price} so'm.", { price: formatSom(TRIAL.price) })}</strong> {t('{n} ⚡, bitta reels uchun yetadi. Suv belgisiz. Har hisobga bir marta.', { n: TRIAL.credits })}</p>
            <Link to="/kirish?next=/app/balans" className="inline-flex h-10 items-center justify-center rounded-md bg-accent px-4 text-sm font-semibold text-on-accent hover:bg-accent-hover">{t("Sinab ko'rish")}</Link>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {pkgs?.map((p) => <PricingCard key={p.slug} name={p.name} who={p.who} credits={p.credits} price={formatSom(p.price)} validDays={p.validDays ?? 90}
              perReels={formatSom(Math.round(p.price / (p.credits / REELS_COST)))} perks={p.perks} badge={p.badge} highlighted={p.highlighted}
              cta="Tanlash" onBuy={() => navigate('/kirish?next=/app/balans')} />)}
          </div>
        </section>

        {/* 6. FAQ */}
        <section id="savollar" aria-labelledby="faq-h" className="mx-auto max-w-2xl px-4 pb-14">
          <h2 id="faq-h" className="mb-4 text-xl font-extrabold">{t('Savollar')}</h2>
          <Faq items={[
            { q: 'O\'zbekchani to\'g\'ri yozadimi?', a: 'Ko\'pincha ha, lekin hamma vaqt emas: sheva, shovqin va ruscha so\'zlar xato berishi mumkin. Shuning uchun montajdan oldin matnni o\'zingiz ko\'rasiz va tuzatasiz.' },
            { q: 'Qancha kutaman?', a: 'Bir daqiqalik video odatda bir necha daqiqada tayyor bo\'ladi. Kutib o\'tirish shart emas: tayyor bo\'lganda Telegram\'ga yuboramiz.' },
            { q: 'Pulim qachon yechiladi?', a: 'Faqat siz paket yoki sinovni sotib olganingizda. Obuna va avtomatik to\'lov yo\'q. Kredit esa faqat matnni tasdiqlaganingizda yechiladi.' },
            { q: 'Subtitrda xato qolsa-chi?', a: 'Tayyor videodan keyin matnni qayta ochasiz: so\'zni tuzatasiz yoki kesilgan bo\'lakni qaytarasiz, video qayta montaj qilinadi. Har videoning birinchi qayta montaji bepul.' },
            { q: 'Montaj chiqmasa-chi?', a: 'Bizning tomondagi xato bo\'lsa, kreditlar avtomatik qaytadi, qo\'shimcha so\'rash shart emas.' },
            { q: 'Qanday videolar bo\'ladi?', a: 'MP4 yoki MOV, reels uchun 3 daqiqagacha, YouTube dars uchun 30 daqiqagacha. Telegram bot orqali 20 MB gacha, kattarog\'ini sayt orqali yuklaysiz.' },
            { q: 'Videolarim qayerga ketadi?', a: 'Faqat montaj uchun ishlatiladi, reklama yoki AI o\'qitishga berilmaydi. Tayyor video 7 kun saqlanadi, keyin o\'chiriladi. Hisobni o\'chirsangiz, hammasi o\'chadi.' },
          ]} />
        </section>

        {/* 7. Final call to action */}
        <section className="bg-accent py-14 text-center text-on-accent">
          <h2 className="px-4 text-xl font-extrabold">{t('Birinchi videongizni bugun montaj qiling')}</h2>
          <p className="mt-2 px-4">{t("{price} so'm, obunasiz. Yoqmasa, boshqa hech narsa to'lamaysiz.", { price: formatSom(TRIAL.price) })}</p>
          <Link to="/kirish?next=/app/balans" className="mt-6 inline-flex h-12 items-center rounded-md bg-bg px-6 font-semibold text-text hover:bg-surface">{t('Boshlash')}</Link>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-sm text-text-muted">
        © 2026 {BRAND.name} · <Link to="/oferta" className="underline">{t('Ommaviy oferta')}</Link> · <Link to="/maxfiylik" className="underline">{t('Maxfiylik siyosati')}</Link>
      </footer>
    </div>
  )
}

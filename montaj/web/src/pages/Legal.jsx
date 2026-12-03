// /oferta and /maxfiylik. DRAFTS written for this product: a lawyer must review them, and every [..] must be
// filled with the owner's real details before launch (replica-deploy's preflight blocks on "[").
import { Link } from 'react-router'
import { Logo } from '../layout/Logo.jsx'
import { BRAND } from '../brand.js'

export const OWNER = {
  legalName: '[YATT yoki MChJ to\'liq nomi]',
  taxId: '[STIR]',
  address: '[yuridik manzil]',
  phone: '[telefon]',
  email: '[email]',
  telegram: '[qo\'llab-quvvatlash Telegram]',
}
const UPDATED = '2026-12-03'

function Page({ title, children }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="mx-auto flex h-16 max-w-3xl items-center px-4"><Link to="/"><Logo /></Link></header>
      <main className="mx-auto max-w-3xl px-4 pb-16">
        <h1 className="text-xl font-extrabold">{title}</h1>
        <p className="mt-1 text-sm text-text-muted">Oxirgi yangilanish: {UPDATED}</p>
        <div className="mt-6 space-y-4 text-[15px] leading-7 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">{children}</div>
      </main>
    </div>
  )
}

export function Offer() {
  return (
    <Page title={`${BRAND.name}: ommaviy oferta`}>
      <p>Ushbu hujjat {OWNER.legalName} (STIR {OWNER.taxId}, keyingi o'rinlarda «Ijrochi») tomonidan {BRAND.name} xizmatidan (sayt, Telegram bot va Mini App) foydalanish uchun ommaviy taklifdir. Telegram orqali kirish yoki to'lov qilish ushbu shartlarni qabul qilishni anglatadi.</p>
      <h2>1. Xizmat</h2>
      <p>Foydalanuvchi yuklagan videodan nutq matnga aylantiriladi, foydalanuvchi matnni tasdiqlagach, tanlangan uslubda avtomatik montaj qilingan video tayyorlanadi. Natija sun'iy intellekt yordamida tayyorlanadi va xato bo'lishi mumkin; matnni tasdiqlashdan oldin tekshirish foydalanuvchining zimmasida.</p>
      <h2>2. Kreditlar va to'lov</h2>
      <ul>
        <li>Xizmat kredit (⚡) paketlari bilan to'lanadi. Obuna va avtomatik takroriy to'lov yo'q.</li>
        <li>Paket kreditlari sotib olingan kundan 90 kun, sinov kreditlari 30 kun amal qiladi.</li>
        <li>Kredit faqat foydalanuvchi matnni tasdiqlab, montajni boshlaganda yechiladi. Narx tasdiqlashdan oldin ko'rsatiladi.</li>
        <li>Sinov paketi har bir hisobga bir marta sotiladi.</li>
        <li>To'lov Payme yoki Click orqali qabul qilinadi; karta ma'lumotlarini Ijrochi ko'rmaydi va saqlamaydi.</li>
      </ul>
      <h2>3. Qaytarish</h2>
      <ul>
        <li>Montaj Ijrochi tomonidagi sabab bilan tayyor bo'lmasa, shu montaj uchun yechilgan kreditlar avtomatik qaytariladi.</li>
        <li>[Ishlatilmagan kreditlar uchun pulni qaytarish tartibi: egasi qaror qiladi, qarang replica/launch/pricing.md]</li>
        <li>O'zbekiston Respublikasi qonunchiligida belgilangan iste'molchi huquqlari cheklanmaydi.</li>
      </ul>
      <h2>4. Cheklovlar</h2>
      <p>Bir vaqtda 3 tagacha tugallanmagan montaj, 24 soatda 20 tagacha video. Reels uchun video 3 daqiqagacha, YouTube dars uchun 30 daqiqagacha.</p>
      <h2>5. Kontent va huquqlar</h2>
      <ul>
        <li>Foydalanuvchi faqat o'ziga huquqi bo'lgan yoki ruxsat olingan video va ovozni yuklaydi; videoda boshqa shaxslar bo'lsa, ularning roziligiga ega bo'ladi.</li>
        <li>Yuklangan va tayyor videolarga huquq foydalanuvchida qoladi. Tayyor videodan cheklovsiz foydalanish mumkin.</li>
        <li>Noqonuniy, zo'ravonlik, kamsitish, firibgarlik yoki boshqalarning huquqini buzuvchi kontent taqiqlanadi.</li>
      </ul>
      <h2>6. Saqlash</h2>
      <p>Tayyor video 7 kun saqlanadi va keyin avtomatik o'chiriladi. Hisob «Profil → Hisobni o'chirish» orqali istalgan vaqtda o'chiriladi.</p>
      <h2>7. Javobgarlik</h2>
      <p>Qonun ruxsat bergan darajada Ijrochining javobgarligi foydalanuvchi oxirgi 3 oyda to'lagan summadan oshmaydi.</p>
      <h2>8. Aloqa</h2>
      <p>{OWNER.legalName}, {OWNER.address}. Telefon: {OWNER.phone}. Email: {OWNER.email}. Telegram: {OWNER.telegram}.</p>
    </Page>
  )
}

export function Privacy() {
  return (
    <Page title={`${BRAND.name}: maxfiylik siyosati`}>
      <p>Bu sahifa {BRAND.name} qanday ma'lumot to'plashi, nima uchun va kimga berishini tushuntiradi. Ma'lumotlar egasi: {OWNER.legalName}.</p>
      <h2>Nima to'planadi</h2>
      <ul>
        <li>Telegram hisobingiz: ID, ism, foydalanuvchi nomi (kirish uchun).</li>
        <li>Siz yuklagan video va ovoz, ulardan olingan matn.</li>
        <li>To'lovlar: paket, summa, sana, to'lov tizimi bergan tranzaksiya raqami. Karta raqamini ko'rmaymiz.</li>
        <li>Texnik ma'lumot: xatolarni tuzatish uchun so'rov vaqti va xato matni (video yoki matnsiz).</li>
      </ul>
      <h2>Nima uchun</h2>
      <p>Faqat montaj qilish, balansni yuritish, to'lovni qabul qilish va tayyor videoni yuborish uchun. Videolaringiz reklama yoki sun'iy intellektni o'qitish uchun ishlatilmaydi va sotilmaydi.</p>
      <h2>Kimga beriladi (xizmat ko'rsatuvchilar)</h2>
      <ul>
        <li>Neon (ma'lumotlar bazasi): hisob, balans, matn.</li>
        <li>Cloudflare R2 (fayllar): video fayllar.</li>
        <li>ElevenLabs (nutqni matnga aylantirish): videodan olingan ovoz. [Ishga tushirishdan oldin: ElevenLabs'da ma'lumotni saqlamaslik / o'qitishga bermaslik sozlamasini yoqing va shu yerda yozing]</li>
        <li>Telegram: kirish va xabarlar.</li>
        <li>Payme, Click: to'lov.</li>
        <li>[Server joylashgan hosting: deploy paytida yoziladi]</li>
      </ul>
      <h2>Qancha saqlanadi</h2>
      <p>Videolar 7 kun, keyin o'chiriladi. Hisob ma'lumotlari hisobni o'chirguningizcha. To'lov yozuvlari qonun talab qilgan muddat saqlanadi, lekin hisob o'chirilsa sizga bog'lanmaydi.</p>
      <h2>Sizning huquqlaringiz</h2>
      <p>Ma'lumotlaringizni ko'rish, tuzatish va o'chirish. Hisobni o'chirish: Profil → Hisobni o'chirish. Savollar: {OWNER.email}, {OWNER.telegram}.</p>
    </Page>
  )
}

// Seed data: our own catalogue (styles, prices = placeholders until /replica-launch).
export const TYPES = [
  { id: 'reels', icon: 'Smartphone', title: 'Reels', hint: 'Instagram, TikTok, Shorts uchun tik video', from: 40 },
  { id: 'youtube', icon: 'MonitorPlay', title: 'YouTube dars', hint: 'Gorizontal 16:9 dars va qo\'llanma', from: 15 },
  { id: 'podcast', icon: 'Mic', title: 'Podkastdan kliplar', hint: 'Uzun suhbatdan qisqa lavhalar', disabled: true },
  { id: 'subtitle', icon: 'Captions', title: 'Faqat subtitr', hint: 'Video kesilmaydi, ustiga matn tushadi', disabled: true },
  { id: 'blog', icon: 'Clapperboard', title: 'Vlog', hint: 'Sayohat va kundalik videolar', disabled: true },
]

export const STYLES = [
  { id: 'sof', type: 'reels', name: 'Sof', cost: 40, preview: 'har bir so\'z', voice: false, aspect: '9:16',
    about: 'Pauzalar kesiladi, har bir so\'z o\'z vaqtida chiqadi, ostida sokin musiqa.' },
  { id: 'sarlavha', type: 'reels', name: 'Sarlavha', cost: 50, preview: 'KATTA HOOK', voice: false, aspect: '9:16',
    about: 'Birinchi 3 soniyada gapingiz katta sarlavha bo\'ladi, muhim so\'zlarda yaqinlashish, mos B-roll.' },
  { id: 'dars', type: 'youtube', name: 'Dars', cost: 15, preview: '1-qism · Mavzu', voice: true, aspect: '16:9',
    about: 'Subtitrsiz toza dars: xato va pauzalar kesiladi, bo\'limlar orasida sarlavha kartasi.' },
]

export const PACKAGES = [
  { slug: 'boshlash', name: 'Boshlash', credits: 100, price: 135000, perks: ['Oddiy navbat'] },
  { slug: 'faol', name: 'Faol', credits: 300, price: 320000, perks: ['Tezroq navbat', '1 bepul tuzatish'], badge: 'Ko\'p tanlanadi', highlighted: true },
  { slug: 'jamoa', name: 'Jamoa', credits: 600, price: 560000, perks: ['Birinchi navbat', '1 bepul tuzatish'] },
  { slug: 'agentlik', name: 'Agentlik', credits: 3000, price: 2100000, perks: ['Birinchi navbat', 'Shaxsiy menejer'] },
]

// Demo STT result (word-level timestamps in the real one).
export const DEMO_TRANSCRIPT = [
  { time: '0:00', text: 'Ko\'pchilik reklamaga pul sarflashdan oldin bitta narsani tekshirmaydi.' },
  { time: '0:04', text: 'ee… xullas… xullas', cut: 'pauza va takror' },
  { time: '0:06', text: 'Bugun shu xatoni qanday chetlab o\'tishni ko\'rsataman.' },
  { time: '0:10', text: 'Birinchi qadam: kim sizdan sotib olishini aniq yozib chiqing.' },
  { time: '0:15', text: '…', cut: 'uzun pauza' },
  { time: '0:17', text: 'Izohda «reja» deb yozing, to\'liq ro\'yxatni yuboraman.' },
]

export const formatSom = (n) => new Intl.NumberFormat('uz-UZ').format(n).replace(/,/g, ' ')

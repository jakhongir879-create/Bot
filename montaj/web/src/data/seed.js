// Seed data: our own catalogue (styles, prices = placeholders until /replica-launch).
export const TYPES = [
  { id: 'reels', icon: 'Smartphone', title: 'Reels', hint: 'Instagram, TikTok, Shorts uchun tik video', from: 35 },
  { id: 'youtube', icon: 'MonitorPlay', title: 'YouTube dars', hint: 'Gorizontal 16:9 dars va qo\'llanma', from: 15 },
  { id: 'podcast', icon: 'Mic', title: 'Podkastdan kliplar', hint: 'Uzun suhbatdan qisqa lavhalar', from: 30 },
  { id: 'subtitle', icon: 'Captions', title: 'Faqat subtitr', hint: 'Video kesilmaydi, ustiga matn tushadi', from: 3 },
  { id: 'blog', icon: 'Clapperboard', title: 'Vlog', hint: 'Sayohat va kundalik videolar', from: 35 },
]

export const STYLES = [
  { id: 'vlog', type: 'blog', name: 'Vlog', cost: 35, preview: 'lavhalar + musiqa', voice: false, aspect: '9:16',
    about: "Bir nechta qisqa videodan musiqa ostida tik reels: har bir lavhadan eng yaxshi bir necha soniya." },
  { id: 'klip', type: 'podcast', name: 'Klip', cost: 30, cost_unit: 'clip', preview: 'eng yaxshi lavha', voice: false, aspect: '9:16',
    about: "Uzun suhbatdan eng yaxshi 20–60 soniyalik lavhalar: har biri alohida vertikal reels, subtitr va musiqa bilan." },
  { id: 'sof', type: 'reels', name: 'Sof', cost: 35, preview: 'har bir so\'z', voice: false, aspect: '9:16',
    about: 'Pauzalar kesiladi, har bir so\'z o\'z vaqtida chiqadi, ostida sokin musiqa.' },
  { id: 'tushuntir', type: 'reels', name: 'Tushuntir', cost: 55, preview: '1-qadam', voice: false, aspect: '9:16',
    about: "Muhim joylarda oq karta: yumaloq oynada siz, katta belgi, sariq yorliq va sarlavha. Qadam-baqadam tushuntirishlar uchun." },
  { id: 'sarlavha', type: 'reels', name: 'Sarlavha', cost: 45, preview: 'KATTA HOOK', voice: false, aspect: '9:16',
    about: 'Birinchi 3 soniyada gapingiz katta sarlavha bo\'ladi, muhim so\'zlarda yaqinlashish, mos B-roll.' },
  { id: 'dars', type: 'youtube', name: 'Dars', cost: 15, preview: '1-qism · Mavzu', voice: true, aspect: '16:9',
    about: 'Subtitrsiz toza dars: xato va pauzalar kesiladi, bo\'limlar orasida sarlavha kartasi.' },
  { id: 'subtitr', type: 'subtitle', name: 'Subtitr', cost: 3, cost_unit: 'minute', preview: 'har bir so\'z', voice: false, aspect: '9:16',
    about: 'Video kesilmaydi: ustiga so\'zma-so\'z o\'zbekcha subtitr qo\'yiladi, o\'lchami o\'zgarmaydi.' },
]

export const PACKAGES = [
  { slug: 'bloger', name: 'Bloger', who: 'Haftada 1–2 ta video qiladiganlar uchun', credits: 150, price: 149000, validDays: 90, perks: ['Oddiy navbat'] },
  { slug: 'biznes', name: 'Biznes', who: 'Har kuni post qiladigan do\'kon, klinika, kurslar uchun', credits: 450, price: 399000, validDays: 90,
    perks: ['Tezroq navbat'], badge: 'Ko\'p tanlanadi', highlighted: true },
  { slug: 'agentlik', name: 'Agentlik', who: 'Bir nechta mijozning videosini qiladiganlar uchun', credits: 2000, price: 1590000, validDays: 90,
    perks: ['Birinchi navbat'] },
]
export const TRIAL = { slug: 'sinov', credits: 45, price: 5000 }
// "≈ per reels" is shown for the Sof style
export const REELS_COST = 35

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

// demo podcast: what the server suggests after transcribing a long talk (services/clips.js)
export const DEMO_CLIPS = [
  { start_ms: 42_000, end_ms: 81_000, title: "Nega ko'pchilik reklamaga pul sarflaydi", text: "Nega ko'pchilik reklamaga pul sarflaydi? Chunki natijani oldindan o'lchamaydi. Eng katta xato 3 ta narsada…", selected: true },
  { start_ms: 150_000, end_ms: 196_000, title: 'Eng katta xato 3 ta narsada', text: 'Eng katta xato 3 ta narsada. Birinchisi, mijozni bilmaslik. Ikkinchisi, taklif aniq emas…', selected: true },
  { start_ms: 305_000, end_ms: 340_000, title: 'Bilasizmi, mijoz aslida nima istaydi', text: "Bilasizmi, mijoz aslida nima istaydi? U o'z muammosining yechimini istaydi…", selected: true },
  { start_ms: 410_000, end_ms: 438_000, title: 'Shuning uchun gapni muammodan boshlang', text: "Shuning uchun gapni muammodan boshlang. Keyin bitta aniq qadamni ko'rsating.", selected: false },
]

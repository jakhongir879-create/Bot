// Bot and notification texts in the user's language (users.language: uz | uz_cyrl | ru | en).
// Keys are the Uzbek (Latin) text; uz_cyrl is generated with the tested transliteration; ru is written by hand.
import { latinToCyrillic } from './services/translit.js'

const KEEP = /(\{\w+\}|Sozla|Telegram|YouTube|Instagram|TikTok|Reels|reels|Payme|Click|Uzum|MP4|MOV|MB|AI)/
const RU = {
  "Salom! Men videongizni montaj qilib beraman: pauza va «ee»larni kesaman, o'zbekcha subtitr va musiqa qo'yaman.":
    'Здравствуйте! Я смонтирую ваше видео: вырежу паузы и «э-э», добавлю узбекские субтитры и музыку.',
  "1) Videoni shu yerga yuboring (20 MB gacha) yoki ilovani oching.\n2) Matnni tekshirib tasdiqlang.\n3) Tayyor videoni oling.":
    '1) Отправьте видео сюда (до 20 МБ) или откройте приложение.\n2) Проверьте и подтвердите текст.\n3) Получите готовое видео.',
  '📱 Ilovani ochish': '📱 Открыть приложение', 'Balans: {n} ⚡': 'Баланс: {n} ⚡', "To'ldirish": 'Пополнить', "💳 To'ldirish": '💳 Пополнить',
  'Faqat MP4/MOV video yoki ovozli xabar yuboring.': 'Отправьте видео MP4/MOV или голосовое сообщение.',
  'Video 20 MB dan katta: Telegram botga bunday faylni bera olmaydi. Ilova orqali yuklang 👇': 'Видео больше 20 МБ: Telegram не передаёт ботам такие файлы. Загрузите через приложение 👇',
  '📤 Ilovada yuklash': '📤 Загрузить в приложении', 'Qaysi uslubda montaj qilay?': 'В каком стиле смонтировать?', 'Videoni qayta yuboring': 'Отправьте видео ещё раз',
  "⏳ Qabul qildim. Nutqni matnga aylantiryapman, bir-ikki daqiqa…": '⏳ Принято. Превращаю речь в текст, пару минут…',
  "Xato yuz berdi, qayta urinib ko'ring.": 'Произошла ошибка, попробуйте ещё раз.', 'Montaj boshlandi': 'Монтаж начался',
  "🎬 Montaj boshlandi. Tayyor bo'lganda shu yerga yuboraman.": '🎬 Монтаж начался. Пришлю сюда, когда будет готово.',
  "Kredit yetarli emas. To'ldiring, keyin «Tasdiqlash»ni qayta bosing.": 'Недостаточно кредитов. Пополните баланс и снова нажмите «Подтвердить».', 'Xato': 'Ошибка',
  'Boshlash': 'Начать', 'Balans': 'Баланс',
  '✅ Tasdiqlash ({n} ⚡)': '✅ Подтвердить ({n} ⚡)', '✏️ Matnni tahrirlash': '✏️ Исправить текст',
  '📝 {title} matnga aylantirildi.': '📝 {title}: речь превращена в текст.', "✂️ Kesiladigan joylar: {n} ta.": '✂️ Будет вырезано фрагментов: {n}.',
  "Xato so'z bo'lsa, tahrirlang. Hammasi to'g'ri bo'lsa, tasdiqlang.": 'Если есть ошибки — исправьте. Если всё верно — подтвердите.',
  '😔 {title} montaji chiqmadi.': '😔 Монтаж {title} не удался.', 'Kreditlar hisobingizga qaytarildi.': 'Кредиты возвращены на баланс.',
  "Qayta urinib ko'ring yoki qo'llab-quvvatlashga yozing.": 'Попробуйте ещё раз или напишите в поддержку.',
  "Video {n} daqiqa: bu tur uchun {max} daqiqagacha.": 'Видео длится {n} мин: для этого типа — до {max} мин.',
  'Ochish': 'Открыть', '✅ {title} tayyor ({style}). Video 7 kun saqlanadi.': '✅ {title} готово ({style}). Видео хранится 7 дней.',
  'Fayl Telegram uchun katta: ilovadan yuklab oling.': 'Файл слишком большой для Telegram: скачайте в приложении.',
  "✅ To'lov qabul qilindi: {pkg}, {sum} so'm ({provider}).": '✅ Оплата принята: {pkg}, {sum} сум ({provider}).',
  "Hisobingizga {n} ⚡ qo'shildi, {date} gacha amal qiladi.": 'Начислено {n} ⚡, действуют до {date}.', "Hisobingizga {n} ⚡ qo'shildi.": 'Начислено {n} ⚡.',
  "To'lov raqami: {id}": 'Номер платежа: {id}', 'Yangi montaj': 'Новый монтаж',
  "🎁 Hisobingizga {n} ⚡ qo'shildi. Balans: {b} ⚡": '🎁 Вам начислено {n} ⚡. Баланс: {b} ⚡',
  '/daq': '/мин', 'Subtitr': 'Субтитры',
  'Klassik': 'Классика', 'Sariq': 'Жёлтый', 'Qora fon': 'Чёрный фон', 'Yashil': 'Зелёный', 'Katta harf': 'ЗАГЛАВНЫЕ',
  'Tepada': 'Сверху', "O'rtada": 'По центру', 'Pastda': 'Снизу', 'Kichik': 'Маленький', "O'rta": 'Средний', 'Katta': 'Крупный', '⬅️ Orqaga': '⬅️ Назад', "Subtitr: yo'q": 'Субтитры: нет', 'Subtitr bor': 'С субтитрами',
  "Yoqqan carousel'dan o'zingizniki kerakmi? Skrinshotlarni «carousel» izohi bilan yuboring: biznesingizga moslab, slaydlarni chizib beraman.": 'Хотите свою карусель по понравившейся? Отправьте скриншоты с подписью «carousel»: адаптирую под ваш бизнес и нарисую слайды.',
  'Avval biznesingiz haqida yozing: SMM → Sozlamalar.': 'Сначала расскажите о бизнесе: SMM → Настройки.',
  "⏳ Namunani o'qiyapman va biznesingizga moslab yozyapman, bir daqiqagacha…": '⏳ Читаю образец и адаптирую под ваш бизнес, до минуты…',
  'Manba': 'Источник', "✅ Jadval bo'yicha": '✅ По графику', '🚀 Hozir': '🚀 Сейчас', "✏️ Matnni o'zgartirish": '✏️ Изменить текст', 'Bekor qilindi': 'Отменено', '🤖 SMM: yangi kontent tayyor.': '🤖 SMM: новый контент готов.',
  '📌 {n} ta carousel tasdiqlashni kutyapti.': '📌 Каруселей ждут одобрения: {n}.', '🎬 {n} ta reels ssenariysi: suratga olib yuboring.': '🎬 Сценариев reels: {n}. Снимите и отправьте.', '📲 Instagramga': '📲 В Instagram', "📱 SMM bo'limi": '📱 Раздел SMM', "Navbatga qo'shildi": 'Добавлено в очередь',
  "Avval Instagram akkauntini ulang: SMM bo'limi → «Ulash».": 'Сначала подключите Instagram: раздел SMM → «Подключить».', 'Bu video allaqachon chiqqan.': 'Это видео уже опубликовано.',
  "📲 Instagram navbatida: {when}. Matnini SMM bo'limida o'zgartirsangiz bo'ladi.": '📲 В очереди Instagram: {when}. Текст можно изменить в разделе SMM.',
  "🎯 Namuna saqlandi: subtitr joyi, rangi va montaj tempini shundan olaman. Endi o'z videongizni yuboring.": '🎯 Образец сохранён: возьму из него место и цвет субтитров и темп монтажа. Теперь отправьте своё видео.',
  'Bekor qilish: /namuna_yoq': 'Отменить: /namuna_yoq', '🎯 Namuna hisobga olinadi.': '🎯 Образец будет учтён.', 'Namuna olib tashlandi.': 'Образец убран.', "🎯 Biror reelsdek bo'lsin desangiz, o'shani «namuna» izohi bilan oldin yuboring.": '🎯 Хотите как в каком-то reels? Сначала отправьте его с подписью «namuna».', 'Namuna (yoqqan reels)': 'Образец (понравившийся reels)',
  "Yoqqan reelsingizni «namuna» izohi bilan yuboring: subtitr joyi, rangi va montaj tempini shundan olaman. Keyin o'z videongizni yuboring.": 'Отправьте понравившийся reels с подписью «namuna»: возьму из него место и цвет субтитров и темп монтажа. Затем отправьте своё видео.', '🎙 {title}: {n} ta klip topildi.': '🎙 {title}: найдено клипов: {n}.',
  "Kerakli kliplarni belgilang (✅), keyin tasdiqlang. Har bir klip alohida reels bo'ladi.": 'Отметьте нужные клипы (✅) и подтвердите. Каждый клип станет отдельным reels.',
  '✅ {n}-klip: {clip}': '✅ Клип {n}: {clip}', 'Kliplar 7 kun saqlanadi.': 'Клипы хранятся 7 дней.', 'Klip': 'Клип',
  'Klip uchun yetarli gap topilmadi: kamida 20 soniyalik uzluksiz suhbat kerak': 'Не нашлось речи для клипа: нужно хотя бы 20 секунд непрерывного разговора', 'Musiqa': 'Музыка', 'Sokin': 'Спокойная', 'Quvnoq': 'Весёлая', 'Ilhom': 'Вдохновение', "Yo'q": 'Нет', 'Subtitrsiz': 'Без субтитров',
  'Sinov': 'Пробный', 'Bloger': 'Блогер', 'Biznes': 'Бизнес', 'Agentlik': 'Агентство',
  // errors coming from the montage service (their Uzbek text is the key)
  'Bir vaqtda 3 tagacha montaj. Birortasi tugashini kuting.': 'Не больше 3 монтажей одновременно. Дождитесь, пока один закончится.',
  'Bir kunda 20 tagacha video. Ertaga davom eting.': 'Не больше 20 видео в сутки. Продолжите завтра.', 'Bu uslub mavjud emas': 'Такого стиля нет',
  'Bu uslub ovozli xabar bilan ishlamaydi': 'Этот стиль не работает с голосовыми сообщениями', 'Montaj topilmadi': 'Монтаж не найден', 'Kredit yetarli emas': 'Недостаточно кредитов',
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s)
const cyrl = (text) => text.split(KEEP).map((part, i) => (i % 2 ? part : latinToCyrillic(part))).join('')

/** tr(user.language, uzbekText, vars). Variables are filled after transliteration, so names and titles stay as typed. */
export function tr(lang, key, vars) {
  if (lang === 'ru') return fill(RU[key] ?? key, vars)
  if (lang === 'uz_cyrl') return fill(cyrl(key), vars)
  return fill(key, vars)
}
export const RU_KEYS = Object.keys(RU)

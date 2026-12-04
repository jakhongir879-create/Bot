# Sozla'ni internetga chiqarish: qadamma-qadam qo'llanma

Bu qo'llanma egasi uchun. Har bir qadamni o'zingiz qilasiz, chunki akkaunt, karta va shartnoma sizning nomingizga bo'ladi. Hech bir kalit, parol yoki tokenni chatga yozmang.

**Kalit qayerga qo'yiladi (eng ko'p chalkashadigan joy):**
- **Ishlaydigan sayt uchun** (haqiqiy foydalanuvchilar): kalitlar **Render** va **Vercel** sozlamalariga kiritiladi (pastda 6–7-qadam).
- **Claude bilan sinash uchun** (shu sessiyada): sessiya sarlavhasidagi muhit menyusi → **Edit** → **Network secrets**. Bu faqat sinovga, sayt u yerdan kalit olmaydi.

Kod tayyor va tekshirilgan: server production rejimida ishga tushadi, 8 ta migratsiya o'z-o'zidan qo'llanadi, sinov yo'llari productionda yopiq.

---

## 1. Telegram bot "Sozla" (5 daqiqa)
1. Telegram'da **@BotFather** → `/newbot` → nomi: `Sozla` → username: masalan `sozla_uz_bot` (band bo'lsa boshqasi).
2. Berilgan **token**ni saqlab qo'ying (7-qadamda kerak). Chatga yozmang.
3. Eski botda (`@montiyaimontajbot`) `/revoke` qiling: uning tokeni ilgari chatda ochiq qolgan.
4. Sayt manzili tayyor bo'lgach (8-qadam): `/setdomain` → `sozla.uz`, `/setmenubutton` → `https://sozla.uz/app`.

## 2. Neon — baza (5 daqiqa)
1. **neon.tech** → ro'yxatdan o'ting → **New project**: nomi `sozla-prod`, region **Frankfurt (EU)**.
2. **Connection string** (pooled) ni nusxalang → bu `DATABASE_URL`.

## 3. Cloudflare R2 — video saqlash (10 daqiqa)
1. **dash.cloudflare.com** → **R2** → **Create bucket**: `sozla-media`.
2. **Manage R2 API tokens** → **Create token** → ruxsat: *Object Read & Write*, faqat `sozla-media` uchun.
3. Saqlab qo'ying: **Account ID**, **Access Key ID**, **Secret Access Key** → `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. `R2_BUCKET` = `sozla-media`.
4. Bucket → **Settings** → **CORS**: `montaj/server/r2-cors.json` faylidagi matnni qo'ying (domenni o'zingiznikiga almashtiring).
5. **Lifecycle rule**: obyektlarni 8 kundan keyin o'chirish.

## 4. ElevenLabs — o'zbekcha nutqni matnga aylantirish (5 daqiqa)
1. **elevenlabs.io** → ro'yxatdan o'ting → profil → **API Keys** → **Create**. Bu `ELEVENLABS_API_KEY`.
2. Imkon bo'lsa sozlamalarda "zero data retention" / "no training" ni yoqing.
3. Tarif narxini saytida tekshiring: Sozla har bir video uchun uni ishlatadi.

> Haqiqiy matn sifatini **chiqishdan oldin** sinash muhim. Buning uchun shu kalitni Claude sessiyasida ham qo'ying: muhit → Edit → tarmoq ro'yxatiga `api.elevenlabs.io` qo'shing, **Network secrets**: host `api.elevenlabs.io`, header `xi-api-key`. Keyin 3–5 ta o'zbekcha video va ularda nima deyilganini yuboring.

## 5. Payme / Click (keyinroq ham bo'ladi)
Merchant shartnomasi YATT yoki MChJ nomiga tuziladi. Bergan kalitlari: `PAYME_MERCHANT_ID`, `PAYME_KEY`, `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY`. Ular kelguncha sayt to'lovsiz ishlaydi; kreditni bot orqali `/kredit` bilan berasiz.

## 6. Render — server va montaj qiluvchi (15 daqiqa)
1. **render.com** → GitHub bilan kiring → **New** → **Blueprint** → `bot` repo, branch `claude/dreamy-tesla-b0fpdf` (yoki uni `main`ga birlashtirgandan keyin `main`).
2. `montaj/render.yaml` o'qiladi: ikkita xizmat yaratiladi — `sozla-api` (sayt serveri) va `sozla-worker` (FFmpeg montaj). Narxlarini Render saytida ko'ring; worker kuchliroq tarif talab qiladi.
3. Har bir xizmatning **Environment** bo'limiga kiriting:
   - `DATABASE_URL` (2-qadam), `TELEGRAM_BOT_TOKEN` va `TELEGRAM_BOT_USERNAME` (1-qadam), `R2_*` (3-qadam), `ELEVENLABS_API_KEY` (4-qadam)
   - `WEB_ORIGIN` = `https://sozla.uz`, `API_PUBLIC_URL` = `https://api.sozla.uz`
   - `ADMIN_TELEGRAM_IDS` = sizning Telegram ID raqamingiz (`5548189830`)
   - `JWT_SECRET`: API'da o'zi yaratiladi → aynan shu qiymatni worker'ga ham ko'chiring.
4. Ikkalasi ham "Live" bo'lgach: `https://<render manzili>/health` → `{"ok":true}` chiqishi kerak.

## 7. Vercel — sayt (5 daqiqa)
1. **vercel.com** → GitHub bilan kiring → **Import** → `bot` repo → **Root Directory**: `montaj/web`.
2. **Environment Variables**: `VITE_API_URL` = `https://api.sozla.uz`, `VITE_TELEGRAM_BOT_USERNAME` = bot username, `VITE_SITE_URL` = `https://sozla.uz`.
3. **Deploy**.

## 8. Domen (10 daqiqa + DNS kutish)
1. `sozla.uz` (yoki boshqa nom) ni cctld.uz ro'yxatidagi registrator orqali sotib oling. Bo'shligi bu yerdan tekshirilmagan.
2. DNS yozuvlari (aniq qiymatlarni Vercel va Render o'zi ko'rsatadi):
   - `@` → Vercel (A yozuvi), `www` → Vercel (CNAME)
   - `api` → Render (CNAME, `sozla-api` xizmatining manzili)
3. Tekshiring: `https://sozla.uz` ochiladi, `https://api.sozla.uz/health` → `{"ok":true}`.
4. 1-qadamdagi `/setdomain` va `/setmenubutton` ni endi bajaring.

## 9. Instagram'ga avtomatik chiqarish (Meta ilova, ~30 daqiqa)
Sozla postlarni sizning nomingizdan chiqarishi uchun Meta'da (Facebook kompaniyasi) o'z ilovangiz bo'lishi kerak.
1. Instagram akkauntingizni **Professional** (Business yoki Creator) qiling: Instagram → Sozlamalar → Akkaunt turi.
2. **developers.facebook.com** → kiring → **My Apps** → **Create App** → tur: *Business* (yoki "Other" → Business).
3. Ilovaga **Instagram** mahsulotini qo'shing → **API setup with Instagram login** bo'limini tanlang.
4. Ruxsatlar: `instagram_business_basic` va `instagram_business_content_publish`.
5. **Valid OAuth Redirect URI**: `https://api.sozla.uz/social/instagram/callback`.
6. Ilova sahifasidagi **Instagram App ID** va **App Secret**'ni oling → Render'da `sozla-api` va `sozla-worker` xizmatlariga:
   `IG_DRIVER` = `graph`, `IG_APP_ID`, `IG_APP_SECRET`, `IG_REDIRECT_URI` = 5-banddagi manzil.
7. Avval ilova **Development** holatida qoladi: o'zingizning akkauntingiz (ilovada "tester" qilib qo'shilgan) bilan ishlaydi. Boshqa mijozlarning akkauntlari uchun Meta'ning **App Review** tekshiruvidan o'tish kerak bo'ladi (bir necha kun; ekran videosi so'raladi).
8. Saytda: **SMM → Sozlamalar → Instagram → Ulash**.

> Meta menyulari tez-tez o'zgaradi: nomlar biroz boshqacha bo'lishi mumkin. Qiynalsangiz, ekran rasmini yuboring.

## 10. Claude kaliti: g'oyalar, ssenariylar, avtopilot (5 daqiqa)
1. **console.anthropic.com** → ro'yxatdan o'ting → **Billing**'da balans qo'shing (pullik, ishlatilganicha).
2. **API Keys** → **Create Key**.
3. Render'da ikkala xizmatga: `ANTHROPIC_API_KEY` = kalit, `AI_DRIVER` = `claude`.
4. Saytda: **SMM → Sozlamalar → Biznesingiz haqida** to'ldiring → **G'oyalar → G'oyalar topish**.

Kalitsiz ham hammasi ishlaydi, faqat g'oyalar namunaviy bo'ladi va kartalar oddiy qoidalar bilan tanlanadi.

## 11. Chiqishdan oldin
- `/oferta` va `/maxfiylik` sahifalaridagi `[..]` joylarni (ism, STIR, manzil, telefon) to'ldiring — yurist ko'rib chiqsin.
- RNNoise modelining litsenziyasini tekshiring (`server/assets/rnnoise/NOTICE.md`).
- O'zingiz to'liq yo'lni bosib ko'ring: botga video → matn → tasdiqlash → tayyor video.

Qaysidir qadamda qiynalsangiz, ekran rasmini yuboring (kalit ko'rinmaydigan qilib) — qayerni bosishni aytaman.

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { resetDb, pool } from './helpers.js'
import { createBot } from '../src/bot.js'
import { stopBoss } from '../src/queue.js'
import { config } from '../src/config.js'

let bot, sent
before(async () => {
  await resetDb()
  bot = createBot()
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Montaj', username: 'montaj_test_bot', can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false }
  sent = []
  bot.api.config.use(async (_prev, method, payload) => {
    sent.push({ method, payload })
    if (method === 'getFile' && String(payload.file_id).startsWith('ph')) return { ok: true, result: { file_id: payload.file_id, file_unique_id: 'u', file_path: `photos/${payload.file_id}.jpg` } }
    if (method === 'getFile') return { ok: false, error_code: 400, description: 'Bad Request: file is temporarily unavailable' }
    return { ok: true, result: method === 'sendMessage' ? { message_id: 1 } : true }
  })
})
after(async () => { await stopBoss(); await pool.end() })

const from = { id: 777, is_bot: false, first_name: 'Ali' }
const chat = { id: 777, type: 'private', first_name: 'Ali' }
let uid = 1
const msg = (extra) => ({ update_id: uid++, message: { message_id: uid, date: Math.floor(Date.now() / 1000), chat, from, ...extra } })
const cb = (data) => ({ update_id: uid++, callback_query: { id: String(uid), from, chat_instance: '1', data, message: { message_id: 5, date: 0, chat, text: 'x' } } })
const last = (method) => [...sent].reverse().find((s) => s.method === method)?.payload

test('/start creates the user and offers the Mini App; ?start=ref_ links a referrer', async () => {
  await bot.handleUpdate(msg({ text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }] }))
  assert.match(last('sendMessage').text, /montaj qilib beraman/)
  assert.ok(last('sendMessage').reply_markup.inline_keyboard[0][0].web_app.url.endsWith('/app'))
  const u = (await pool.query('select ref_code from users where telegram_id=777')).rows[0]
  const friend = { ...from, id: 778 }
  await bot.handleUpdate({ update_id: uid++, message: { message_id: 9, date: 0, chat: { ...chat, id: 778 }, from: friend, text: `/start ref_${u.ref_code}`, entities: [{ type: 'bot_command', offset: 0, length: 6 }] } })
  const f = (await pool.query('select referred_by is not null as linked from users where telegram_id=778')).rows[0]
  assert.equal(f.linked, true)
})

test('video: >20 MB is sent to the app, small one gets the style keyboard, voice only shows voice styles', async () => {
  await bot.handleUpdate(msg({ video: { file_id: 'big', file_unique_id: 'b', width: 1, height: 1, duration: 10, mime_type: 'video/mp4', file_size: 30 * 1024 * 1024 } }))
  assert.match(last('sendMessage').text, /20 MB dan katta/)
  await bot.handleUpdate(msg({ video: { file_id: 'small', file_unique_id: 's', width: 1, height: 1, duration: 10, mime_type: 'video/mp4', file_size: 1000 } }))
  const kb = last('sendMessage').reply_markup.inline_keyboard.map((r) => r[0].callback_data)
  assert.deepEqual(kb, ['st:sof', 'st:sarlavha', 'st:tushuntir', 'st:dars', 'st:subtitr', 'st:klip'])
  assert.equal(last('sendMessage').reply_markup.inline_keyboard[4][0].text, 'Subtitr · 3 ⚡/daq')
  await bot.handleUpdate(msg({ voice: { file_id: 'v', file_unique_id: 'v', duration: 5, mime_type: 'audio/ogg', file_size: 500 } }))
  assert.deepEqual(last('sendMessage').reply_markup.inline_keyboard.map((r) => r[0].callback_data), ['st:dars'])
  await bot.handleUpdate(msg({ document: { file_id: 'd', file_unique_id: 'd', mime_type: 'application/pdf', file_size: 10 } }))
  assert.match(last('sendMessage').text, /Faqat MP4/)
})

test('approve button without credits points to top-up; someone else\'s montage is refused', async () => {
  const u = (await pool.query('select id from users where telegram_id=777')).rows[0]
  const m = (await pool.query(`insert into montages (user_id, style_id, source_channel, status, transcript)
    select $1, id, 'telegram', 'awaiting_approval', '[]' from styles where slug='sof' returning id`, [u.id])).rows[0]
  await bot.handleUpdate(cb(`ap:${m.id}`))
  assert.match(last('sendMessage').text, /Kredit yetarli emas/)
  const other = (await pool.query('select id from users where telegram_id=778')).rows[0]
  const m2 = (await pool.query(`insert into montages (user_id, style_id, source_channel, status, transcript)
    select $1, id, 'telegram', 'awaiting_approval', '[]' from styles where slug='sof' returning id`, [other.id])).rows[0]
  sent.length = 0
  await bot.handleUpdate(cb(`ap:${m2.id}`))
  assert.equal(last('answerCallbackQuery').show_alert, true)
  assert.match(last('answerCallbackQuery').text, /topilmadi/)
})

test('a failed Telegram download cancels the draft, so it does not block the 3-active limit', async () => {
  await bot.handleUpdate(msg({ video: { file_id: 'v1', file_unique_id: 'v1', width: 1, height: 1, duration: 5, mime_type: 'video/mp4', file_size: 900 } }))
  await bot.handleUpdate(cb('st:sof'))
  assert.match(last('editMessageText').text, /Xato yuz berdi/)
  const rows = (await pool.query(`select m.status from montages m join users u on u.id=m.user_id where u.telegram_id=777 and m.source_channel='telegram' and m.transcript is null`)).rows
  assert.deepEqual(rows.map((r) => r.status), ['cancelled'])
})

test('a Russian Telegram user gets the bot in Russian', async () => {
  const ru = { id: 990, is_bot: false, first_name: 'Иван', language_code: 'ru' }
  await bot.handleUpdate({ update_id: uid++, message: { message_id: 50, date: 0, chat: { id: 990, type: 'private' }, from: ru, text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }] } })
  assert.match(last('sendMessage').text, /^Здравствуйте! Я смонтирую ваше видео/)
  assert.equal(last('sendMessage').reply_markup.inline_keyboard[0][0].text, '📱 Открыть приложение')
  await bot.handleUpdate({ update_id: uid++, message: { message_id: 51, date: 0, chat: { id: 990, type: 'private' }, from: ru, document: { file_id: 'd2', file_unique_id: 'd2', mime_type: 'application/pdf', file_size: 10 } } })
  assert.equal(last('sendMessage').text, 'Отправьте видео MP4/MOV или голосовое сообщение.')
})

test('admin /kredit and /stat: only admins; grants a 30-day lot and tells the user; stats count the funnel', async () => {
  const cmd = (from, text) => bot.handleUpdate({ update_id: uid++, message: { message_id: uid, date: 0, chat: { id: from.id, type: 'private' }, from, text,
    entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } })
  const admin = { id: 4242, is_bot: false, first_name: 'Admin' }
  sent.length = 0
  await cmd(admin, '/kredit 777 100')
  assert.equal(sent.filter((x) => x.method === 'sendMessage').length, 0, 'not an admin yet: silent')
  config.adminIds = new Set(['4242'])
  await cmd(admin, '/kredit 777 abc')
  assert.match(last('sendMessage').text, /^Foydalanish: \/kredit/)
  await cmd(admin, '/kredit 123456789 50')
  assert.match(last('sendMessage').text, /topilmadi/)
  sent.length = 0
  await cmd(admin, '/kredit 777 100')
  const msgs = sent.filter((x) => x.method === 'sendMessage')
  assert.match(msgs[0].payload.text, /^✅ Ali \(777\): \+100 ⚡, 30 kun\. Balans: 100 ⚡$/)
  assert.equal(msgs[1].payload.chat_id, 777)
  assert.match(msgs[1].payload.text, /^🎁 Hisobingizga 100 ⚡ qo'shildi\. Balans: 100 ⚡$/)
  const lot = (await pool.query(`select l.source, l.granted, (l.expires_at - now()) > interval '29 days' as d30 from credit_lots l join users u on u.id=l.user_id where u.telegram_id=777`)).rows
  assert.deepEqual(lot, [{ source: 'admin', granted: 100, d30: true }])
  await cmd(admin, '/stat')
  assert.match(last('sendMessage').text, /^📊 24 soat: 👤 \d+ · ⬆️ \d+ · ✅ \d+ · 🎬 \d+ · ❌ \d+ · 💳 \d+ \([\d ]+ so'm\)\n📊 7 kun:/)
  config.adminIds = new Set()
})

test('caption menu: open, pick look/position/size, back; dars has no menu; approved montage refuses', async () => {
  const u = (await pool.query('select id from users where telegram_id=777')).rows[0]
  const m = (await pool.query(`insert into montages (user_id, style_id, source_channel, status, transcript)
    select $1, id, 'telegram', 'awaiting_approval', '[]' from styles where slug='sof' returning id`, [u.id])).rows[0]
  const { approvalKeyboard } = await import('../src/jobs/notify.js')
  const row = (await pool.query(`select m.*, s.slug as style_slug, s.config as style_config, s.credit_cost as style_cost, s.cost_unit from montages m join styles s on s.id=m.style_id where m.id=$1`, [m.id])).rows[0]
  const kb = approvalKeyboard(row, 'uz').inline_keyboard
  assert.equal(kb[1][0].text, '🎵 Musiqa: Sokin')
  assert.equal(kb[2][0].callback_data, `cs:${m.id}`)
  assert.equal(kb[2][0].text, '🎨 Subtitr: Klassik, pastda')
  assert.equal(approvalKeyboard({ ...row, style_slug: 'dars', style_config: {} }, 'uz').inline_keyboard[2][0].text, "🎨 Subtitr: yo'q")
  assert.equal(approvalKeyboard({ ...row, style_slug: 'dars', style_config: {} }, 'uz').inline_keyboard[1][0].text, "🎵 Musiqa: Yo'q")
  await bot.handleUpdate(cb(`mu:${m.id}`))
  assert.equal(last('editMessageReplyMarkup').reply_markup.inline_keyboard[1][0].text, '🎵 Musiqa: Quvnoq')

  await bot.handleUpdate(cb(`cs:${m.id}`))
  const menu = last('editMessageReplyMarkup').reply_markup.inline_keyboard
  assert.equal(menu[0][0].text, '✓ Subtitr bor')
  assert.equal(menu[1][0].text, '✓ Klassik')
  await bot.handleUpdate(cb(`cl:${m.id}:blok`))
  await bot.handleUpdate(cb(`cp:${m.id}:tepa`))
  await bot.handleUpdate(cb(`cz:${m.id}:l`))
  const after = last('editMessageReplyMarkup').reply_markup.inline_keyboard.flat().filter((b) => b.text.startsWith('✓')).map((b) => b.text)
  assert.deepEqual(after, ['✓ Subtitr bor', '✓ Qora fon', '✓ Tepada', '✓ Katta'])
  const saved = (await pool.query('select edit_plan->\'caption\' as c from montages where id=$1', [m.id])).rows[0].c
  assert.deepEqual(saved, { look: 'blok', pos: 'tepa', size: 'l', on: true })
  await bot.handleUpdate(cb(`co:${m.id}:0`))
  assert.equal(last('editMessageReplyMarkup').reply_markup.inline_keyboard.length, 2) // only on/off + back
  await bot.handleUpdate(cb(`co:${m.id}:1`))
  await bot.handleUpdate(cb(`cb:${m.id}`))
  assert.equal(last('editMessageReplyMarkup').reply_markup.inline_keyboard[2][0].text, '🎨 Subtitr: Qora fon, tepada')

  await pool.query(`update montages set status='queued' where id=$1`, [m.id])
  sent.length = 0
  await bot.handleUpdate(cb(`cl:${m.id}:sariq`))
  assert.equal(last('answerCallbackQuery').show_alert, true)
})

test('podcast approval: numbered clip toggles change the price; none selected cannot be approved', async () => {
  const u = (await pool.query('select id from users where telegram_id=777')).rows[0]
  const clips = [0, 1, 2].map((i) => ({ start_ms: i * 70_000, end_ms: i * 70_000 + 40_000, title: `Mavzu ${i + 1}`, text: 'x', selected: i < 2 }))
  const m = (await pool.query(`insert into montages (user_id, style_id, source_channel, status, transcript, edit_plan)
    select $1, id, 'telegram', 'awaiting_approval', '[]', $2 from styles where slug='klip' returning id`, [u.id, { clips }])).rows[0]
  const { approvalKeyboard, clipLines } = await import('../src/jobs/notify.js')
  const row = (await pool.query(`select m.*, s.slug as style_slug, s.config as style_config, s.credit_cost as style_cost, s.cost_unit from montages m join styles s on s.id=m.style_id where m.id=$1`, [m.id])).rows[0]
  assert.equal(clipLines(row), '1) 0:00–0:40 · Mavzu 1\n2) 1:10–1:50 · Mavzu 2\n3) 2:20–3:00 · Mavzu 3')
  let kb = approvalKeyboard(row, 'uz').inline_keyboard
  assert.deepEqual(kb[0].map((b) => b.text), ['✅ 1', '✅ 2', '⬜ 3'])
  assert.equal(kb[1][0].text, '✅ Tasdiqlash (60 ⚡)')
  await bot.handleUpdate(cb(`ck:${m.id}:2`))
  kb = last('editMessageReplyMarkup').reply_markup.inline_keyboard
  assert.deepEqual(kb[0].map((b) => b.text), ['✅ 1', '✅ 2', '✅ 3'])
  assert.equal(kb[1][0].text, '✅ Tasdiqlash (90 ⚡)')
  for (const i of [0, 1, 2]) await bot.handleUpdate(cb(`ck:${m.id}:${i}`))
  sent.length = 0
  await bot.handleUpdate(cb(`ap:${m.id}`))
  assert.match(last('answerCallbackQuery').text, /Kamida bitta klip/)
})

test('reference in the bot: a video captioned "namuna" is kept and attached to the next montage once', async () => {
  // earlier tests left drafts awaiting approval: clear them so the 3-active limit does not refuse this one
  await pool.query(`update montages set status='cancelled' from users u where u.id=montages.user_id and u.telegram_id=777 and montages.status not in ('done','failed','cancelled','expired')`)
  const vid = (id, caption) => msg({ video: { file_id: id, file_unique_id: id, width: 1, height: 1, duration: 5, mime_type: 'video/mp4', file_size: 800 }, ...(caption ? { caption } : {}) })
  await bot.handleUpdate(vid('ref1', 'Namuna'))
  assert.match(last('sendMessage').text, /Namuna saqlandi/)
  await bot.handleUpdate(vid('main1'))
  assert.match(last('sendMessage').text, /Namuna hisobga olinadi/)
  await bot.handleUpdate(cb('st:sof')) // the mocked getFile fails: the draft is cancelled, but its parts show what was attached
  const parts = (await pool.query(`select p.role from montage_parts p join montages m on m.id=p.montage_id join users u on u.id=m.user_id
    where u.telegram_id=777 order by m.created_at desc, p.ord limit 2`)).rows.map((r) => r.role)
  assert.deepEqual(parts, ['main', 'ref'])
  await bot.handleUpdate(msg({ text: '/namuna_yoq', entities: [{ type: 'bot_command', offset: 0, length: 11 }] }))
  assert.match(last('sendMessage').text, /olib tashlandi/)
  await bot.handleUpdate(vid('main2'))
  assert.doesNotMatch(last('sendMessage').text, /Namuna/)
  await bot.handleUpdate(vid('x', 'namunali video emas'))
  assert.match(last('sendMessage').text, /Qaysi uslubda/) // "namunali" is not the keyword
})

test('done video: the 📲 Instagram button queues a post at the next slot, or asks to connect first', async () => {
  const u = (await pool.query('select id from users where telegram_id=777')).rows[0]
  const m = (await pool.query(`insert into montages (user_id, style_id, source_channel, status, output_key, edit_plan)
    select $1, id, 'telegram', 'done', 'u/x/montaj.mp4', '{"title":"Video"}' from styles where slug='sof' returning id`, [u.id])).rows[0]
  sent.length = 0
  await bot.handleUpdate(cb(`ig:${m.id}`))
  assert.match(last('sendMessage').text, /Avval Instagram akkauntini ulang/)
  const posts = await import('../src/services/posts.js')
  await posts.saveAccount(u.id, { igUserId: '1', username: 'test', token: 't', expiresIn: 86400 * 60 })
  await bot.handleUpdate(cb(`ig:${m.id}`))
  assert.match(last('sendMessage').text, /Instagram navbatida/)
  const p = (await pool.query(`select status, scheduled_at from posts where montage_id=$1`, [m.id])).rows
  assert.equal(p.length, 1); assert.equal(p[0].status, 'scheduled')
  await bot.handleUpdate(cb(`ig:${m.id}`)) // a second tap does not add a second post
  assert.equal((await pool.query(`select count(*)::int n from posts where montage_id=$1`, [m.id])).rows[0].n, 1)
})


test('carousel in the bot: screenshots captioned «carousel» -> adapted slides sent as an album -> one tap to the queue', async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url, o) => (String(url).includes('/file/bot') ? new Response(Buffer.from([0xff, 0xd8, 0xff, 0xd9])) : realFetch(url, o))
  try {
    const u = (await pool.query('select id from users where telegram_id=777')).rows[0]
    const photo = (id) => [{ file_id: `${id}s`, file_unique_id: 'a', width: 320, height: 400 }, { file_id: id, file_unique_id: 'b', width: 1080, height: 1350 }]
    sent.length = 0
    await bot.handleUpdate(msg({ photo: photo('ph1') }))
    assert.match(last('sendMessage').text, /«carousel» izohi bilan/)
    await bot.handleUpdate(msg({ photo: photo('ph1'), caption: 'carousel' }))
    assert.match(last('sendMessage').text, /Avval biznesingiz haqida/)
    const ideasSvc = await import('../src/services/ideas.js')
    await ideasSvc.setProfile(u.id, { niche: 'Telegram bot xizmati', audience: '', tone: '', offer: 'Direktga BOT deb yozing', autopilot: false })
    // an album: two messages with one media_group_id, the caption on the first
    process.env.BOT_ALBUM_WAIT_MS = '30'
    await bot.handleUpdate(msg({ photo: photo('ph2'), caption: 'carousel shu formatda', media_group_id: 'g1' }))
    await bot.handleUpdate(msg({ photo: photo('ph3'), media_group_id: 'g1' }))
    for (let i = 0; i < 100 && !sent.some((x) => x.method === 'sendMediaGroup'); i++) await new Promise((r) => setTimeout(r, 50))
    for (let i = 0; i < 100 && !sent.some((x) => x.method === 'sendMessage' && x.payload.reply_markup?.inline_keyboard?.[0]?.[0]?.callback_data?.startsWith('pa:')); i++) await new Promise((r) => setTimeout(r, 50))
    const album = last('sendMediaGroup')
    assert.ok(album && album.media.length >= 4, 'slides sent as an album')
    const ask = [...sent].reverse().find((x) => x.method === 'sendMessage' && x.payload.reply_markup?.inline_keyboard?.[0]?.[0]?.callback_data?.startsWith('pa:')).payload
    assert.match(ask.text, /Manba: Namuna: 2 ta rasm/)
    const postId = ask.reply_markup.inline_keyboard[0][0].callback_data.split(':')[1]
    const p = (await pool.query('select kind, status, caption from posts where id=$1', [postId])).rows[0]
    assert.equal(p.kind, 'carousel'); assert.equal(p.status, 'draft')
    // Instagram is connected for 777 (earlier test): one tap queues it
    await bot.handleUpdate(cb(`pa:${postId}:slot`))
    assert.equal((await pool.query('select status from posts where id=$1', [postId])).rows[0].status, 'scheduled')
    await bot.handleUpdate(cb(`px:${postId}`))
    assert.equal((await pool.query('select status from posts where id=$1', [postId])).rows[0].status, 'cancelled')
  } finally { globalThis.fetch = realFetch; delete process.env.BOT_ALBUM_WAIT_MS }
})

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { resetDb, startServer, client, pool } from './helpers.js'
import { signInitData, signLoginWidget, verifyInitData } from '../src/auth/telegram.js'
import { stopBoss } from '../src/queue.js'

let srv
before(async () => { await resetDb(); srv = await startServer() })
after(async () => { await srv.close(); await stopBoss(); await pool.end() })

const now = () => Math.floor(Date.now() / 1000)
const TOKEN = '123456:TEST-TOKEN'

async function login(id, name = 'Ali') {
  const c = client(srv.base)
  const initData = signInitData({ auth_date: now(), query_id: 'q1', user: { id, first_name: name } }, TOKEN)
  const r = await c.post('/auth/telegram/webapp', { initData })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  return c
}
async function giveCredits(c, slug = 'bloger') {
  const p = await c.post('/payments', { packageSlug: slug, provider: 'payme' })
  assert.equal(p.status, 201)
  assert.match(p.body.payUrl, /^https:\/\/checkout\.test\.paycom\.uz\//)
  assert.equal((await c.post(`/payments/${p.body.payment.id}/test-complete`)).status, 200)
  return p.body.payment.id
}

test('telegram initData: valid passes, tampered/old/wrong-token fail', () => {
  const good = signInitData({ auth_date: now(), user: { id: 7, first_name: 'A' } }, TOKEN)
  assert.equal(verifyInitData(good, TOKEN).id, 7)
  assert.equal(verifyInitData(good.replace('A%22', 'B%22'), TOKEN), null)
  assert.equal(verifyInitData(good, '999:OTHER'), null)
  assert.equal(verifyInitData(signInitData({ auth_date: now() - 2 * 86400, user: { id: 7 } }, TOKEN), TOKEN), null)
})

test('auth: webapp + widget sign in, bad hash is 401, /me needs a session', async () => {
  const anon = client(srv.base)
  assert.equal((await anon.get('/me')).body, null)
  assert.equal((await anon.get('/montages')).status, 401)
  assert.equal((await anon.post('/auth/telegram/webapp', { initData: 'user=%7B%22id%22%3A1%7D&hash=00' })).status, 401)
  const w = client(srv.base)
  const r = await w.post('/auth/telegram/widget', signLoginWidget({ id: 555, first_name: 'Vali', auth_date: now() }, TOKEN))
  assert.equal(r.status, 200)
  assert.equal(r.body.firstName, 'Vali')
  assert.equal((await w.get('/me')).body.balance, 0)
})

test('core loop: create -> upload -> uploaded -> approve charges once', async () => {
  const c = await login(1001)
  assert.equal((await c.get('/styles?type=reels')).body.length, 3) // sof, sarlavha, tushuntir
  // no credits yet: create is allowed, approve is not
  const m = await c.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: 11, name: 'mening video.mp4' }] })
  assert.equal(m.status, 201, JSON.stringify(m.body))
  const up = await fetch(m.body.uploads[0].url, { method: 'PUT', body: 'hello video' })
  assert.equal(up.status, 200)
  const u = await c.post(`/montages/${m.body.id}/uploaded`)
  assert.equal(u.body.status, 'transcribing')
  assert.equal(u.body.title, 'mening video')
  // pretend the transcribe job finished
  const transcript = [{ time: '0:00', start_ms: 0, end_ms: 1500, text: 'Salom' }, { time: '0:01', start_ms: 1500, end_ms: 2000, text: 'ee', cut: 'pauza' }]
  await pool.query(`update montages set status='awaiting_approval', transcript=$2 where id=$1`, [m.body.id, JSON.stringify(transcript)])
  const edited = await c.patch(`/montages/${m.body.id}/transcript`, { transcript: [{ ...transcript[0], text: 'Assalomu alaykum' }, transcript[1]] })
  assert.equal(edited.status, 200, JSON.stringify(edited.body))
  const noMoney = await c.post(`/montages/${m.body.id}/approve`)
  assert.equal(noMoney.status, 409)
  assert.equal(noMoney.body.error, 'no_credits')

  await giveCredits(c)
  assert.equal((await c.get('/me')).body.balance, 150)
  const [a1, a2] = await Promise.all([c.post(`/montages/${m.body.id}/approve`), c.post(`/montages/${m.body.id}/approve`)])
  assert.equal(a1.status, 200); assert.equal(a2.status, 200)
  assert.equal((await c.get('/me')).body.balance, 115, 'double approve must charge 35 only once')
  const srt = await c.get(`/montages/${m.body.id}/srt`)
  assert.match(srt.body, /^1\n00:00:00,000 --> 00:00:01,500\nAssalomu alaykum\n$/)
  assert.equal((await c.patch(`/montages/${m.body.id}/transcript`, { transcript })).status, 409, 'text is frozen after approval')
})

test('second user sees nothing of the first', async () => {
  const a = await login(2001, 'A')
  const b = await login(2002, 'B')
  const m = await a.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: 5 }] })
  assert.equal((await b.get(`/montages/${m.body.id}`)).status, 404)
  assert.equal((await b.post(`/montages/${m.body.id}/approve`)).status, 404)
  assert.equal((await b.post(`/montages/${m.body.id}/cancel`)).status, 409)
  assert.equal((await b.get(`/montages/${m.body.id}/srt`)).status, 404)
  assert.deepEqual((await b.get('/montages')).body, [])
  const pid = (await a.post('/payments', { packageSlug: 'bloger', provider: 'click' })).body.payment.id
  assert.equal((await b.post(`/payments/${pid}/test-complete`)).status, 404)
  assert.equal((await b.get('/payments')).body.length, 0)
})

test('limits: 3 active montages', async () => {
  const c = await login(3001)
  for (let i = 0; i < 3; i++) assert.equal((await c.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: 5 }] })).status, 201)
  const r = await c.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: 5 }] })
  assert.equal(r.status, 409); assert.equal(r.body.error, 'limit_active')
})

test('validation: bad type, too large, unknown style, voice on a video-only style', async () => {
  const c = await login(4001)
  const send = (b) => c.post('/montages', b)
  assert.equal((await send({ styleId: 'sof', parts: [{ mime: 'image/png', size: 5 }] })).status, 400)
  assert.equal((await send({ styleId: 'sof', parts: [{ mime: 'video/mp4', size: 600 * 1024 * 1024 }] })).status, 400)
  assert.equal((await send({ styleId: 'nope', parts: [{ mime: 'video/mp4', size: 5 }] })).status, 400)
  assert.equal((await send({ styleId: 'sof', parts: [{ mime: 'audio/ogg', media: 'voice', size: 5 }] })).body.error, 'no_voice')
  assert.equal((await send({ styleId: 'sof', parts: [] })).status, 400)
})

test('local file URLs: tampered signature is refused, path traversal is refused', async () => {
  const c = await login(5001)
  const m = await c.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: 5 }] })
  const url = new URL(m.body.uploads[0].url)
  url.searchParams.set('sig', 'ab'.repeat(32))
  assert.equal((await fetch(url, { method: 'PUT', body: 'x' })).status, 403)
  assert.notEqual((await fetch(`${srv.base}/files/..%2F..%2Fetc%2Fpasswd?exp=9999999999&sig=00`)).status, 200)
})

test('delete account: data gone, payment kept but anonymised', async () => {
  const c = await login(6001)
  const pid = await giveCredits(c)
  assert.equal((await c.del('/me', { confirm: true })).status, 204)
  assert.equal((await c.get('/me')).body, null)
  const p = (await pool.query('select user_id, status from payments where id=$1', [pid])).rows[0]
  assert.deepEqual(p, { user_id: null, status: 'paid' })
  assert.equal((await pool.query(`select count(*)::int n from users where telegram_id=6001`)).rows[0].n, 0)
})

test('bearer token from sign-in works without cookies (Telegram WebView)', async () => {
  const c = client(srv.base)
  const r = await c.post('/auth/telegram/webapp', { initData: signInitData({ auth_date: now(), user: { id: 8001, first_name: 'B' } }, TOKEN) })
  const plain = await fetch(`${srv.base}/me`, { headers: { authorization: `Bearer ${r.body.token}` } }).then((x) => x.json())
  assert.equal(plain.firstName, 'B')
  assert.equal(await fetch(`${srv.base}/me`, { headers: { authorization: 'Bearer nonsense' } }).then((x) => x.json()), null)
})

test('trial: one per account, 5 000 so\'m, 45 credits; then it is gone', async () => {
  const c = await login(8101)
  assert.equal((await c.get('/me')).body.trialAvailable, true)
  const pk = (await c.get('/packages')).body
  assert.deepEqual(pk.map((p) => [p.slug, p.credits, p.price_tiyin / 100, p.valid_days]),
    [['sinov', 45, 5000, 30], ['bloger', 150, 149000, 90], ['biznes', 450, 399000, 90], ['agentlik', 2000, 1590000, 90]])
  const p = await c.post('/payments', { packageSlug: 'sinov', provider: 'payme' })
  assert.equal(p.status, 201)
  await c.post(`/payments/${p.body.payment.id}/test-complete`)
  const me = (await c.get('/me')).body
  assert.equal(me.balance, 45); assert.equal(me.trialAvailable, false)
  const again = await c.post('/payments', { packageSlug: 'sinov', provider: 'payme' })
  assert.equal(again.status, 409); assert.equal(again.body.error, 'trial_used')
  assert.equal((await c.post('/payments', { packageSlug: 'boshlash', provider: 'payme' })).status, 400, 'old packages are off sale')
})

test('caption script: Cyrillic choice changes the .srt; default follows the interface language; frozen after approval', async () => {
  const c = await login(8201)
  await giveCredits(c)
  const mk = async () => {
    const m = await c.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: 5 }] })
    await pool.query(`update montages set status='awaiting_approval', transcript=$2 where id=$1`,
      [m.body.id, JSON.stringify([{ time: '0:00', start_ms: 0, end_ms: 2000, text: "O'zbekcha subtitr: shahar, g'alaba, ertalab" }])])
    return m.body.id
  }
  const id = await mk()
  assert.equal((await c.get(`/montages/${id}`)).body.script, 'latin')
  assert.equal((await c.patch(`/montages/${id}/options`, { script: 'cyrillic' })).body.script, 'cyrillic')
  assert.match((await c.get(`/montages/${id}/srt`)).body, /Ўзбекча субтитр: шаҳар, ғалаба, эрталаб/)
  assert.equal((await c.patch(`/montages/${id}/options`, { script: 'arabic' })).status, 400)
  assert.deepEqual((await c.get(`/montages/${id}`)).body.caption, { look: 'klassik', pos: 'past', size: 'm', on: true })
  const cap = await c.patch(`/montages/${id}/options`, { caption: { look: 'blok', pos: 'tepa', size: 'l' } })
  assert.deepEqual(cap.body.caption, { look: 'blok', pos: 'tepa', size: 'l', on: true }); assert.equal(cap.body.script, 'cyrillic')
  assert.equal((await c.patch(`/montages/${id}/options`, { caption: { look: 'pushti', pos: 'tepa', size: 'l' } })).status, 400)
  assert.equal((await c.patch(`/montages/${id}/options`, {})).status, 400)
  assert.equal((await c.get(`/montages/${id}`)).body.music, 'sokin') // the style's default
  assert.equal((await c.patch(`/montages/${id}/options`, { music: 'ilhom' })).body.music, 'ilhom')
  assert.equal((await c.patch(`/montages/${id}/options`, { music: 'rock' })).status, 400)
  await c.post(`/montages/${id}/approve`)
  assert.equal((await c.patch(`/montages/${id}/options`, { script: 'latin' })).status, 409)
  await c.patch('/me', { language: 'uz_cyrl' })
  const id2 = await mk()
  assert.equal((await c.get(`/montages/${id2}`)).body.script, 'cyrillic')
})

test('review fixes: restore (cut:false) saves; bad ids are 404; long transcripts fit; one pending trial at a time', async () => {
  const c = await login(8301)
  const m = await c.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: 5 }] })
  const seg = (i, extra = {}) => ({ time: '0:00', start_ms: i * 1000, end_ms: i * 1000 + 900, text: `so'z ${i}`, ...extra })
  await pool.query(`update montages set status='awaiting_approval', transcript=$2 where id=$1`, [m.body.id, JSON.stringify([seg(0), seg(1, { cut: 'pauza' })])])
  // restore a cut piece the way the web editor does
  const r = await c.patch(`/montages/${m.body.id}/transcript`, { transcript: [seg(0), seg(1, { cut: false })] })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.match((await c.get(`/montages/${m.body.id}/srt`)).body, /so'z 1/)
  // malformed ids are "not found", never 500
  for (const [method, path] of [['PATCH', '/montages/abc/transcript'], ['PATCH', '/montages/abc/options'], ['POST', '/montages/abc/approve'],
    ['POST', '/montages/abc/cancel'], ['POST', '/montages/abc/fix'], ['GET', '/montages/abc']]) {
    const x = await c.raw(method, path, method === 'GET' ? undefined : { transcript: [], script: 'latin' })
    assert.equal(x.status, 404, `${method} ${path}`)
  }
  // a 25-minute lesson: ~4 000 words with timestamps (well over 256 kB)
  const words = Array.from({ length: 45 }, (_, k) => ({ w: `so'zlarimiz${k}`, s: k * 100, e: k * 100 + 90 }))
  const long = Array.from({ length: 220 }, (_, i) => ({ ...seg(i), words }))
  assert.ok(JSON.stringify({ transcript: long }).length > 300_000)
  assert.equal((await c.patch(`/montages/${m.body.id}/transcript`, { transcript: long })).status, 200)
  // trial: two tabs get the same pending payment; switching provider replaces an unstarted one
  const t1 = await c.post('/payments', { packageSlug: 'sinov', provider: 'payme' })
  const t2 = await c.post('/payments', { packageSlug: 'sinov', provider: 'payme' })
  assert.equal(t2.body.payment.id, t1.body.payment.id)
  const t3 = await c.post('/payments', { packageSlug: 'sinov', provider: 'click' })
  assert.notEqual(t3.body.payment.id, t1.body.payment.id)
  assert.equal((await pool.query('select status from payments where id=$1', [t1.body.payment.id])).rows[0].status, 'cancelled')
  await pool.query(`update payments set provider_txn_id='x1' where id=$1`, [t3.body.payment.id])
  assert.equal((await c.post('/payments', { packageSlug: 'sinov', provider: 'payme' })).body.error, 'trial_pending')
})

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { resetDb, startServer, client, pool } from './helpers.js'
import { signInitData } from '../src/auth/telegram.js'
import { stopBoss } from '../src/queue.js'
import { storage } from '../src/storage/index.js'
import { publishDue, nextFreeSlot } from '../src/services/posts.js'
import { fakeLog } from '../src/social/instagram.js'

let srv
before(async () => { await resetDb(); srv = await startServer() })
after(async () => { await srv.close(); await stopBoss(); await pool.end() })
const now = () => Math.floor(Date.now() / 1000)
async function login(id) {
  const c = client(srv.base)
  await c.post('/auth/telegram/webapp', { initData: signInitData({ auth_date: now(), user: { id, first_name: 'S' } }, '123456:TEST-TOKEN') })
  return c
}
async function doneMontage(userId) {
  const key = `u/${userId}/m/test/montaj.mp4`
  await storage.putText(key, 'video', 'video/mp4')
  return (await pool.query(`insert into montages (user_id, style_id, source_channel, status, output_key, edit_plan)
    select $1, id, 'web', 'done', $2, '{"title":"Kechki ofis"}' from styles where slug='sof' returning id`, [userId, key])).rows[0].id
}
const uid = async (tg) => (await pool.query('select id from users where telegram_id=$1', [tg])).rows[0].id

test('instagram: connect through OAuth state, one-tap publish now, published with a link', async () => {
  const c = await login(7001)
  assert.deepEqual((await c.get('/social/instagram')).body, { connected: false })
  const m = await doneMontage(await uid(7001))
  const p = (await c.post('/posts', { montageId: m, caption: 'Birinchi post #test' })).body
  assert.equal(p.status, 'draft'); assert.equal(p.kind, 'reel')
  assert.equal((await c.post(`/posts/${p.id}/approve`, { when: 'now' })).body.error, 'no_instagram')
  // connect: the authorize URL carries a signed state; the callback stores the account and goes back to the app
  const { url } = (await c.post('/social/instagram/connect')).body
  const state = new URL(url).searchParams.get('state')
  const bad = await fetch(`${srv.base}/social/instagram/callback?code=fake&state=${encodeURIComponent(state.replace(/.$/, 'x'))}`, { redirect: 'manual' })
  assert.match(bad.headers.get('location'), /ig=error/)
  const cb = await fetch(`${srv.base}/social/instagram/callback?code=fake&state=${encodeURIComponent(state)}`, { redirect: 'manual' })
  assert.match(cb.headers.get('location'), /\/app\/smm\?ig=ok/)
  const acc = (await c.get('/social/instagram')).body
  assert.equal(acc.connected, true); assert.equal(acc.username, 'sinov_sahifa')
  const tok = (await pool.query('select token_enc from ig_accounts limit 1')).rows[0].token_enc
  assert.ok(!tok.includes('fake-token'), 'the token is stored encrypted')
  // the same video twice is one post
  assert.equal((await c.post('/posts', { montageId: m })).body.id, p.id)
  const s = (await c.post(`/posts/${p.id}/approve`, { when: 'now' })).body
  assert.equal(s.status, 'scheduled')
  assert.equal((await c.patch(`/posts/${p.id}`, { caption: 'kech' })).status, 409) // queued: no edits
  await publishDue()
  const done = (await c.get('/posts')).body.find((x) => x.id === p.id)
  assert.equal(done.status, 'published'); assert.match(done.permalink, /instagram\.com\/reel\//)
  const sent = fakeLog.at(-1)
  assert.equal(sent.kind, 'reel'); assert.equal(sent.caption, 'Birinchi post #test'); assert.match(sent.videoUrl, /montaj\.mp4/)
  // someone else cannot see or publish it
  const other = await login(7002)
  assert.equal((await other.post(`/posts/${p.id}/approve`, { when: 'now' })).status, 404)
  assert.equal((await other.post('/posts', { montageId: m })).status, 404)
})

test('cycles: weekly slots in Tashkent time, each approved post takes the next free slot', async () => {
  const c = await login(7003)
  const u = await uid(7003)
  // Monday 19:00 and Wednesday 19:00 (Tashkent = UTC+5 -> 14:00 UTC)
  const put = await c.raw('PUT', '/social/slots', { slots: [{ dow: 1, minute: 19 * 60 }, { dow: 3, minute: 19 * 60 }] })
  assert.equal(put.status, 200); assert.equal(put.body.length, 2)
  const after = new Date('2026-12-07T10:00:00Z') // a Monday, 15:00 in Tashkent
  assert.equal((await nextFreeSlot(u, after)).toISOString(), '2026-12-07T14:00:00.000Z')
  assert.equal((await nextFreeSlot(u, new Date('2026-12-07T15:00:00Z'))).toISOString(), '2026-12-09T14:00:00.000Z') // past Monday's slot -> Wednesday
  await c.post('/social/instagram/connect')
  const { url } = (await c.post('/social/instagram/connect')).body
  await fetch(`${srv.base}/social/instagram/callback?code=fake&state=${encodeURIComponent(new URL(url).searchParams.get('state'))}`, { redirect: 'manual' })
  const m1 = await doneMontage(u), m2 = await doneMontage(u)
  const p1 = (await c.post('/posts', { montageId: m1 })).body, p2 = (await c.post('/posts', { montageId: m2 })).body
  const a1 = (await c.post(`/posts/${p1.id}/approve`, { when: 'slot' })).body
  const a2 = (await c.post(`/posts/${p2.id}/approve`, { when: 'slot' })).body
  assert.notEqual(a1.scheduledAt, a2.scheduledAt, 'two posts never share a slot')
  for (const a of [a1, a2]) {
    const t = new Date(a.scheduledAt)
    assert.equal((t.getUTCHours() + 5) % 24, 19); assert.equal(t.getUTCMinutes(), 0)
    assert.ok([1, 3].includes(new Date(t.getTime() + 5 * 3600e3).getUTCDay()))
  }
  // not due yet: nothing is published
  await publishDue()
  assert.equal((await c.get('/posts')).body.find((x) => x.id === p1.id).status, 'scheduled')
  assert.equal((await c.post(`/posts/${p1.id}/cancel`)).body.status, 'cancelled')
})

test('a failing publish is retried, then marked failed with the reason; it can be fixed and approved again', async () => {
  const c = await login(7004)
  const u = await uid(7004)
  const { url } = (await c.post('/social/instagram/connect')).body
  await fetch(`${srv.base}/social/instagram/callback?code=fake&state=${encodeURIComponent(new URL(url).searchParams.get('state'))}`, { redirect: 'manual' })
  const p = (await c.post('/posts', { montageId: await doneMontage(u), caption: 'xato bilan' })).body
  await c.post(`/posts/${p.id}/approve`, { when: 'now' })
  for (let i = 0; i < 3; i++) { await publishDue(); await pool.query(`update posts set scheduled_at=now() where id=$1 and status='scheduled'`, [p.id]) }
  const f = (await c.get('/posts')).body.find((x) => x.id === p.id)
  assert.equal(f.status, 'failed'); assert.match(f.error, /fake failure/)
  assert.equal((await c.patch(`/posts/${p.id}`, { caption: 'tuzatildi' })).body.caption, 'tuzatildi')
  await c.post(`/posts/${p.id}/approve`, { when: 'now' }); await publishDue()
  assert.equal((await c.get('/posts')).body.find((x) => x.id === p.id).status, 'published')
})

test('carousel: slides are drawn as JPEGs (cover, points, CTA), stored, and published as one carousel', async () => {
  const c = await login(7005)
  const { url } = (await c.post('/social/instagram/connect')).body
  await fetch(`${srv.base}/social/instagram/callback?code=fake&state=${encodeURIComponent(new URL(url).searchParams.get('state'))}`, { redirect: 'manual' })
  assert.equal((await c.post('/carousels', { title: 'x', slides: [{ title: 'faqat bitta' }] })).status, 400)
  const r = await c.post('/carousels', { title: 'Bot nima beradi', theme: 'qora', slides: [{ title: '24/7 javob', text: 'Kechasi ham' }, { title: 'Katalog' }, { text: 'Buyurtma qabul qiladi' }] })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  const p = r.body
  assert.equal(p.kind, 'carousel'); assert.equal(p.media.length, 5) // cover + 3 + CTA
  assert.match(p.caption, /^Bot nima beradi\n\n1\. 24\/7 javob\n2\. Katalog\n3\. Buyurtma qabul qiladi/)
  const img = await fetch((await c.get(`/posts/${p.id}/media/1`)).body.url)
  const bytes = Buffer.from(await img.arrayBuffer())
  assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff', 'JPEG')
  await c.post(`/posts/${p.id}/approve`, { when: 'now' }); await publishDue()
  assert.equal((await c.get('/posts')).body.find((x) => x.id === p.id).status, 'published')
  const sent = fakeLog.at(-1)
  assert.equal(sent.kind, 'carousel'); assert.equal(sent.imageUrls.length, 5)
})

test('ideas: profile first, AI ideas (reels with scenes, carousels with slides), carousel idea -> draft, dismiss', async () => {
  const c = await login(7006)
  assert.equal((await c.post('/ideas', {})).body.error, 'no_profile')
  const prof = await c.raw('PUT', '/smm/profile', { niche: 'Telegram bot xizmati', audience: 'kichik biznes egalari', tone: 'samimiy', offer: 'Direktga BOT deb yozing' })
  assert.equal(prof.body.niche, 'Telegram bot xizmati')
  const r = await c.post('/ideas', { count: 4 })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  assert.equal(r.body.length, 4)
  const reel = r.body.find((i) => i.format === 'reel'), car = r.body.find((i) => i.format === 'carousel')
  assert.ok(reel.scenes.length >= 3 && reel.scenes[0].text); assert.ok(car.slides.length >= 2)
  assert.match(reel.title, /Telegram bot xizmati/)
  assert.equal((await c.post(`/ideas/${reel.id}/carousel`, {})).body.error, 'not_carousel')
  const p = (await c.post(`/ideas/${car.id}/carousel`, { theme: 'yashil' })).body
  assert.equal(p.kind, 'carousel'); assert.equal(p.status, 'draft'); assert.equal(p.media.length, car.slides.length + 2)
  assert.match(p.caption, /#maslahat/)
  assert.equal((await c.post(`/ideas/${car.id}/carousel`, {})).body.id, p.id) // twice -> the same draft
  const list = (await c.get('/ideas')).body
  assert.equal(list.find((i) => i.id === car.id).status, 'used')
  await c.del(`/ideas/${reel.id}`)
  assert.ok(!(await c.get('/ideas')).body.some((i) => i.id === reel.id))
  assert.equal((await (await login(7007)).post(`/ideas/${car.id}/carousel`, {})).status, 404)
})

test('autopilot: only for users who turned it on and connected Instagram; drafts wait for approval', async () => {
  const { autopilot } = await import('../src/services/ideas.js')
  const on = await login(7008), off = await login(7009)
  for (const [c, auto] of [[on, true], [off, false]]) {
    await c.raw('PUT', '/smm/profile', { niche: 'Kafe', autopilot: auto })
    const { url } = (await c.post('/social/instagram/connect')).body
    await fetch(`${srv.base}/social/instagram/callback?code=fake&state=${encodeURIComponent(new URL(url).searchParams.get('state'))}`, { redirect: 'manual' })
  }
  const rep = await autopilot()
  const onId = await uid(7008)
  const mine = rep.find((r) => r.userId === onId)
  assert.ok(mine && mine.drafts >= 1, JSON.stringify(rep))
  const offId = await uid(7009)
  assert.ok(!rep.some((r) => r.userId === offId), 'autopilot off: nothing made')
  const drafts = (await on.get('/posts')).body.filter((p) => p.status === 'draft' && p.kind === 'carousel')
  assert.equal(drafts.length, mine.drafts)
  assert.equal((await off.get('/posts')).body.length, 0)
  // a second run with drafts still waiting does nothing for this user
  const again = await autopilot()
  assert.ok(!again.some((r) => r.userId === mine.userId))
})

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
/** The OAuth round trip in the same "browser" (the client's cookie jar carries the nonce). */
async function connect(c) {
  const { url } = (await c.post('/social/instagram/connect')).body
  const u = new URL(url)
  return c.visit(`${u.pathname}${u.search}`)
}

test('instagram: connect through OAuth state, one-tap publish now, published with a link', async () => {
  const c = await login(7001)
  assert.deepEqual((await c.get('/social/instagram')).body, { connected: false })
  const m = await doneMontage(await uid(7001))
  const p = (await c.post('/posts', { montageId: m, caption: 'Birinchi post #test' })).body
  assert.equal(p.status, 'draft'); assert.equal(p.kind, 'reel')
  assert.equal((await c.post(`/posts/${p.id}/approve`, { when: 'now' })).body.error, 'no_instagram')
  // connect: the authorize URL carries a signed state bound to a one-time nonce cookie of this browser
  const { url } = (await c.post('/social/instagram/connect')).body
  const state = new URL(url).searchParams.get('state')
  // the same link opened in another browser (no nonce cookie) is refused: nobody can attach someone else's Instagram
  const stranger = client(srv.base)
  assert.match((await stranger.visit(`/social/instagram/callback?code=fake&state=${encodeURIComponent(state)}`)).location, /ig=error/)
  assert.match((await c.visit(`/social/instagram/callback?code=fake&state=${encodeURIComponent(state.replace(/.$/, 'x'))}`)).location, /ig=error/)
  const again = (await c.post('/social/instagram/connect')).body.url // the failed try used up the nonce: start again
  const cb = await c.visit(new URL(again).pathname + new URL(again).search)
  assert.match(cb.location, /\/app\/smm\?ig=ok/)
  assert.match((await c.visit(new URL(again).pathname + new URL(again).search)).location, /ig=error/) // one use only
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
  await connect(c)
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
  await connect(c)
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
  await connect(c)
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
    await connect(c)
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

test('safety: a lost answer after publishing is never posted twice; a post stuck in publishing is recovered', async () => {
  const c = await login(7010)
  const u = await uid(7010)
  await connect(c)
  // Instagram posts it, but the answer is lost: the post is checked, not sent again
  const p = (await c.post('/posts', { montageId: await doneMontage(u), caption: "javob yo'qoldi" })).body
  await c.post(`/posts/${p.id}/approve`, { when: 'now' })
  const before = fakeLog.length
  await publishDue()
  assert.equal(fakeLog.length, before + 1)
  assert.equal((await c.get('/posts')).body.find((x) => x.id === p.id).status, 'published', 'the container says PUBLISHED')
  for (let i = 0; i < 3; i++) { await pool.query(`update posts set scheduled_at=now() where id=$1 and status='scheduled'`, [p.id]); await publishDue() }
  assert.equal(fakeLog.length, before + 1, 'no second copy')
  // a worker crash left a post in "publishing" for an hour, before media_publish: it goes back to the queue and is published once
  const q2 = (await c.post('/posts', { montageId: await doneMontage(u), caption: 'qotib qolgan' })).body
  await pool.query(`update posts set status='publishing', attempts=1, updated_at=now() - interval '1 hour' where id=$1`, [q2.id])
  await publishDue() // sweeps it back to scheduled
  await publishDue()
  assert.equal((await c.get('/posts')).body.find((x) => x.id === q2.id).status, 'published')
  // the same crash after media_publish was asked for, and Instagram does not know the container: failed, "check Instagram"
  const q3 = (await c.post('/posts', { montageId: await doneMontage(u), caption: 'noaniq' })).body
  await pool.query(`update posts set status='publishing', ig_container_id='c-unknown', publish_requested_at=now(), updated_at=now() - interval '1 hour' where id=$1`, [q3.id])
  await publishDue()
  const f = (await c.get('/posts')).body.find((x) => x.id === q3.id)
  assert.equal(f.status, 'failed'); assert.match(f.error, /Instagramda tekshiring/)
})

test('slots: all taken for a year -> refused, not published at once; the video outlives its slot', async () => {
  const c = await login(7011)
  const u = await uid(7011)
  await connect(c)
  await c.raw('PUT', '/social/slots', { slots: [{ dow: 1, minute: 19 * 60 }] })
  // take every Monday 19:00 for the next 53 weeks
  const m0 = await doneMontage(u)
  const firstFree = await nextFreeSlot(u)
  for (let w = 0; w < 54; w++) {
    await pool.query(`insert into posts (user_id, kind, status, scheduled_at, media) values ($1,'reel','scheduled',$2,'[]')`, [u, new Date(firstFree.getTime() + w * 7 * 86400e3)])
  }
  const p = (await c.post('/posts', { montageId: m0 })).body
  const r = await c.post(`/posts/${p.id}/approve`, { when: 'slot' })
  assert.equal(r.body.error, 'no_slot')
  assert.equal((await c.get('/posts')).body.find((x) => x.id === p.id).status, 'draft')
  await pool.query(`delete from posts where user_id=$1 and montage_id is null`, [u])
  const a = (await c.post(`/posts/${p.id}/approve`, { when: 'slot' })).body
  const exp = (await pool.query('select expires_at from montages where id=$1', [m0])).rows[0].expires_at
  assert.ok(new Date(exp) > new Date(a.scheduledAt), 'kept until after the slot')
})

test('ideas daily limit holds under parallel requests', async () => {
  const c = await login(7012)
  await c.raw('PUT', '/smm/profile', { niche: 'Gul do\'koni' })
  await pool.query(`insert into idea_runs (user_id) select u.id from users u cross join generate_series(1,8) where u.telegram_id=7012`)
  const rs = await Promise.all([1, 2, 3].map(() => c.post('/ideas', { count: 2 })))
  assert.equal(rs.filter((r) => r.status === 201).length, 2, 'only the 2 runs left today pass')
  assert.ok(rs.some((r) => r.body.error === 'limit_day'))
})

test('podcast: the whole-video post is the first ready clip, so web (clip 0) and bot (no clip) share one post', async () => {
  const c = await login(7013)
  const u = await uid(7013)
  await storage.putText(`u/${u}/m/p/klip-1.mp4`, 'v', 'video/mp4'); await storage.putText(`u/${u}/m/p/klip-3.mp4`, 'v', 'video/mp4')
  const m = (await pool.query(`insert into montages (user_id, style_id, source_channel, status, output_key, edit_plan)
    select $1, id, 'web', 'done', $2, $3 from styles where slug='klip' returning id`,
    [u, `u/${u}/m/p/klip-1.mp4`, { outputs: { 0: { key: `u/${u}/m/p/klip-1.mp4` }, 2: { key: `u/${u}/m/p/klip-3.mp4` } } }])).rows[0].id
  const a = (await c.post('/posts', { montageId: m })).body, b = (await c.post('/posts', { montageId: m, clip: 0 })).body
  assert.equal(a.id, b.id); assert.equal(a.clip, 0)
  const third = (await c.post('/posts', { montageId: m, clip: 2 })).body
  assert.notEqual(third.id, a.id)
})

test('references: liked post (screenshots and/or links) -> one adapted idea with its source; translations as new ideas', async () => {
  const c = await login(7014)
  await c.raw('PUT', '/smm/profile', { niche: 'Fitnes zal', offer: 'Bepul sinov mashg\'ulotiga yoziling' })
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64').toString('base64')
  assert.equal((await c.post('/ideas/reference', {})).body.error, 'no_reference')
  assert.equal((await c.post('/ideas/reference', { images: [{ media_type: 'image/png', data: 'not base64!' }] })).status, 400)
  const r = await c.post('/ideas/reference', { images: [{ media_type: 'image/png', data: png }], links: ['https://www.instagram.com/p/EXAMPLE/'], notes: 'shu formatda' })
  assert.equal(r.status, 201, JSON.stringify(r.body))
  assert.equal(r.body.origin, 'reference'); assert.equal(r.body.format, 'carousel'); assert.equal(r.body.lang, 'uz')
  assert.equal(r.body.sourceUrl, 'https://www.instagram.com/p/EXAMPLE/'); assert.match(r.body.sourceNote, /1 ta rasm/)
  // translate to Russian: a new idea, the original stays; the same language is refused
  const ru = (await c.post(`/ideas/${r.body.id}/translate`, { lang: 'ru' })).body
  assert.equal(ru.lang, 'ru'); assert.equal(ru.origin, 'translation'); assert.match(ru.title, /^\[RU\]/); assert.equal(ru.sourceUrl, r.body.sourceUrl)
  assert.equal((await c.post(`/ideas/${ru.id}/translate`, { lang: 'ru' })).body.error, 'same_lang')
  const all = (await c.get('/ideas')).body
  assert.ok(all.some((i) => i.id === r.body.id) && all.some((i) => i.id === ru.id))
  // the Russian idea becomes Russian slides
  const p = (await c.post(`/ideas/${ru.id}/carousel`, {})).body
  assert.equal(p.kind, 'carousel')
  // generated ideas say where they came from
  const gen = (await c.post('/ideas', { count: 2 })).body
  assert.ok(gen.some((i) => /Ingliz/.test(i.sourceNote)))
  assert.equal((await (await login(7015)).post(`/ideas/${r.body.id}/translate`, { lang: 'en' })).status, 404)
})

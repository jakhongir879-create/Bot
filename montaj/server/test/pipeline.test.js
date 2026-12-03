import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { resetDb, startServer, client, pool } from './helpers.js'
import { signInitData } from '../src/auth/telegram.js'
import { stopBoss } from '../src/queue.js'
import { transcribeJob, renderJob, expireCreditsJob, stuckMontagesJob } from '../src/jobs/handlers.js'
import { probe } from '../src/render/ffmpeg.js'
import { storage } from '../src/storage/index.js'

let srv, video
before(async () => {
  await resetDb(); srv = await startServer()
  const dir = mkdtempSync(path.join(tmpdir(), 'mt-vid-'))
  video = path.join(dir, 'in.mp4') // 8 s, portrait 720x1280, with audio
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=720x1280:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=300',
    '-t', '8', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', video])
})
after(async () => { await srv.close(); await stopBoss(); await pool.end() })

const now = () => Math.floor(Date.now() / 1000)
async function login(id) {
  const c = client(srv.base)
  await c.post('/auth/telegram/webapp', { initData: signInitData({ auth_date: now(), user: { id, first_name: 'T' } }, '123456:TEST-TOKEN') })
  return c
}
async function buy(c, slug = 'bloger') {
  const p = await c.post('/payments', { packageSlug: slug, provider: 'payme' })
  await c.post(`/payments/${p.body.payment.id}/test-complete`)
}
async function uploaded(c, style = 'sof') {
  const bytes = readFileSync(video)
  const m = await c.post('/montages', { styleId: style, parts: [{ mime: 'video/mp4', size: bytes.length, name: 'dars.mp4' }] })
  assert.equal((await fetch(m.body.uploads[0].url, { method: 'PUT', body: bytes })).status, 200)
  await c.post(`/montages/${m.body.id}/uploaded`)
  return m.body.id
}

test('pipeline: transcribe -> approve -> render produces a cut 1080x1920 video with captions and srt', { timeout: 120_000 }, async () => {
  const c = await login(9001); await buy(c)
  const id = await uploaded(c, 'sarlavha')
  await transcribeJob({ montageId: id })
  const m1 = (await c.get(`/montages/${id}`)).body
  assert.equal(m1.status, 'awaiting_approval')
  assert.ok(m1.transcript.some((s) => s.cut), 'fake STT has a filler/pause to cut')
  assert.equal((await c.post(`/montages/${id}/approve`)).body.status, 'queued')
  await renderJob({ montageId: id })
  const m2 = (await c.get(`/montages/${id}`)).body
  assert.equal(m2.status, 'done', JSON.stringify(m2))
  assert.equal(m2.progress, 100)
  const row = (await pool.query('select output_key, srt_key, duration_ms from montages where id=$1', [id])).rows[0]
  const out = await probe(storage.file(row.output_key))
  assert.equal(out.width, 1080); assert.equal(out.height, 1920); assert.ok(out.hasAudio)
  assert.ok(out.durationMs < row.duration_ms - 300, `cuts shorten the video (${out.durationMs} < ${row.duration_ms})`)
  const dl = await c.get(`/montages/${id}/download`)
  assert.equal((await fetch(dl.body.url)).status, 200)
  assert.match(readFileSync(storage.file(row.srt_key), 'utf8'), /^1\n00:00:00,\d{3} --> /)
  assert.equal((await c.get('/me')).body.balance, 105)
})

test('re-edit: opens the text again, the edit reaches the new video; first approved re-edit free, then 10; failures refund once', { timeout: 180_000 }, async () => {
  const c = await login(9002); await buy(c)
  const id = await uploaded(c)
  await transcribeJob({ montageId: id }); await c.post(`/montages/${id}/approve`); await renderJob({ montageId: id })
  assert.equal((await c.get('/me')).body.balance, 115)
  // 1st re-edit: back at S06 with the same text, nothing charged yet
  const f1 = await c.post(`/montages/${id}/fix`)
  assert.equal(f1.status, 201)
  assert.equal(f1.body.status, 'awaiting_approval'); assert.equal(f1.body.cost, 0)
  assert.equal((await c.post(`/montages/${id}/fix`)).body.id, f1.body.id, 'one open re-edit per video')
  const t = f1.body.transcript.map((s, i) => (i === 0 ? { ...s, text: 'Tuzatilgan matn' } : s))
  assert.equal((await c.patch(`/montages/${f1.body.id}/transcript`, { transcript: t })).status, 200)
  assert.equal((await c.post(`/montages/${f1.body.id}/approve`)).body.status, 'queued')
  await renderJob({ montageId: f1.body.id })
  assert.equal((await c.get(`/montages/${f1.body.id}`)).body.status, 'done')
  assert.match((await c.get(`/montages/${f1.body.id}/srt`)).body, /Tuzatilgan matn/)
  assert.equal((await c.get('/me')).body.balance, 115, 'first re-edit free')
  // 2nd re-edit of the same video costs 10, and only on approval
  const f2 = await c.post(`/montages/${id}/fix`)
  assert.equal(f2.body.cost, 10)
  assert.equal((await c.get('/me')).body.balance, 115, 'nothing charged before approval')
  await c.post(`/montages/${f2.body.id}/approve`)
  assert.equal((await c.get('/me')).body.balance, 105, 'second re-edit costs 10')
  // break the source: two attempts fail -> failed + refund, once
  await pool.query(`update montages set edit_plan = edit_plan || '{"source_key":"u/none/missing.mp4"}' where id=$1`, [f2.body.id])
  await assert.rejects(renderJob({ montageId: f2.body.id }))
  await pool.query(`update montages set status='queued' where id=$1`, [f2.body.id])
  await renderJob({ montageId: f2.body.id })
  assert.equal((await c.get(`/montages/${f2.body.id}`)).body.status, 'failed')
  assert.equal((await c.get('/me')).body.balance, 115, 'refunded')
  await stuckMontagesJob(); await renderJob({ montageId: f2.body.id })
  assert.equal((await c.get('/me')).body.balance, 115, 'no double refund')
})

test('review fixes: a transcribe failure does not use up the render retry; a timed-out render that finishes late stays failed', { timeout: 180_000 }, async () => {
  const c = await login(9004); await buy(c)
  const id = await uploaded(c)
  await pool.query('update montages set attempts = 1 where id=$1', [id]) // one transcribe failure before success
  await transcribeJob({ montageId: id }); await c.post(`/montages/${id}/approve`)
  assert.equal((await pool.query('select attempts from montages where id=$1', [id])).rows[0].attempts, 0, 'approve starts the render with fresh attempts')
  const key = (await pool.query(`select edit_plan->>'source_key' k from montages where id=$1`, [id])).rows[0].k
  await pool.query(`update montages set edit_plan = edit_plan || '{"source_key":"u/none/missing.mp4"}' where id=$1`, [id])
  await assert.rejects(renderJob({ montageId: id }), 'first render failure is retried, not given up')
  assert.equal((await c.get(`/montages/${id}`)).body.status, 'rendering')
  await pool.query(`update montages set edit_plan = edit_plan || jsonb_build_object('source_key', $2::text) where id=$1`, [id, key])
  // stuck cron times it out and refunds while the retry is "still running": the late finish must not flip it to done
  await pool.query(`update montages set updated_at = now() - interval '31 minutes' where id=$1`, [id])
  await pool.query(`alter table montages disable trigger montages_upd`)
  try { await pool.query(`update montages set updated_at = now() - interval '31 minutes' where id=$1`, [id]); await stuckMontagesJob() } finally { await pool.query(`alter table montages enable trigger montages_upd`) }
  assert.equal((await c.get(`/montages/${id}`)).body.status, 'failed')
  await pool.query(`update montages set status='rendering' where id=$1`, [id]) // simulate the in-flight render that claimed it earlier
  await pool.query(`update montages set status='failed' where id=$1`, [id])
  await renderJob({ montageId: id })
  assert.equal((await c.get(`/montages/${id}`)).body.status, 'failed', 'stays failed, not done')
  assert.equal((await c.get('/me')).body.balance, 150, 'refunded once')
})

test('subtitles only: no cuts, original landscape size kept, priced per started minute', { timeout: 180_000 }, async () => {
  const c = await login(9005); await buy(c)
  const wide = path.join(path.dirname(video), 'wide.mp4') // 8 s, 1280x720
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=30', '-f', 'lavfi', '-i', 'sine=frequency=300',
    '-t', '8', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', wide])
  const bytes = readFileSync(wide)
  const m = await c.post('/montages', { styleId: 'subtitr', parts: [{ mime: 'video/mp4', size: bytes.length, name: 'dars.mp4' }] })
  assert.equal(m.status, 201, JSON.stringify(m.body))
  await fetch(m.body.uploads[0].url, { method: 'PUT', body: bytes })
  await c.post(`/montages/${m.body.id}/uploaded`)
  await transcribeJob({ montageId: m.body.id })
  const before = (await c.get(`/montages/${m.body.id}`)).body
  assert.equal(before.cost, 3, '8 s = 1 started minute × 3'); assert.equal(before.costUnit, 'minute')
  await c.post(`/montages/${m.body.id}/approve`)
  assert.equal((await c.get('/me')).body.balance, 147)
  await renderJob({ montageId: m.body.id })
  const row = (await pool.query('select output_key, duration_ms from montages where id=$1', [m.body.id])).rows[0]
  const out = await probe(storage.file(row.output_key))
  assert.deepEqual([out.width, out.height], [1280, 720])
  assert.ok(Math.abs(out.durationMs - row.duration_ms) < 150, `not cut: ${out.durationMs} vs ${row.duration_ms}`)
})

test('credits expire after 30 days; the soonest-expiring lot is used first', async () => {
  const c = await login(9003); await buy(c); await buy(c)
  const uid = (await pool.query('select id from users where telegram_id=9003')).rows[0].id
  await pool.query(`update credit_lots set expires_at = now() + interval '1 day' where id = (select id from credit_lots where user_id=$1 order by created_at limit 1)`, [uid])
  const id = await uploaded(c)
  await transcribeJob({ montageId: id }); await c.post(`/montages/${id}/approve`)
  const lots = (await pool.query(`select remaining from credit_lots where user_id=$1 order by expires_at`, [uid])).rows.map((r) => r.remaining)
  assert.deepEqual(lots, [115, 150])
  await pool.query(`update credit_lots set expires_at = now() - interval '1 minute' where user_id=$1 and remaining=115`, [uid])
  await expireCreditsJob()
  assert.equal((await c.get('/me')).body.balance, 150)
  const led = (await pool.query(`select delta from credit_ledger where user_id=$1 and reason='expire'`, [uid])).rows
  assert.deepEqual(led, [{ delta: -115 }])
})

// ---- Payme --------------------------------------------------------------------------------
const paymeCall = (method, params, key = 'payme-test-key') => fetch(`${srv.base}/webhooks/payme`, {
  method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Basic ' + Buffer.from(`Paycom:${key}`).toString('base64') },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
}).then((r) => r.json())

test('payme: auth, check, create, perform twice grants once, cancel after perform refused', async () => {
  const c = await login(9101)
  const p = (await c.post('/payments', { packageSlug: 'biznes', provider: 'payme' })).body.payment
  assert.equal((await paymeCall('CheckPerformTransaction', { amount: p.amount, account: { payment_id: p.id } }, 'wrong')).error.code, -32504)
  assert.equal((await paymeCall('CheckPerformTransaction', { amount: 1, account: { payment_id: p.id } })).error.code, -31001)
  assert.equal((await paymeCall('CheckPerformTransaction', { amount: p.amount, account: { payment_id: '00000000-0000-0000-0000-000000000000' } })).error.code, -31050)
  assert.equal((await paymeCall('CheckPerformTransaction', { amount: p.amount, account: { payment_id: p.id } })).result.allow, true)
  const cr = await paymeCall('CreateTransaction', { id: 'pm-1', time: Date.now(), amount: p.amount, account: { payment_id: p.id } })
  assert.equal(cr.result.state, 1)
  assert.equal((await paymeCall('CreateTransaction', { id: 'pm-1', time: Date.now(), amount: p.amount, account: { payment_id: p.id } })).result.state, 1)
  assert.equal((await paymeCall('CreateTransaction', { id: 'pm-2', time: Date.now(), amount: p.amount, account: { payment_id: p.id } })).error.code, -31051)
  const [x, y] = await Promise.all([paymeCall('PerformTransaction', { id: 'pm-1' }), paymeCall('PerformTransaction', { id: 'pm-1' })])
  assert.equal(x.result.state, 2); assert.equal(y.result.state, 2)
  assert.equal((await c.get('/me')).body.balance, 450, 'granted once')
  assert.equal((await paymeCall('CancelTransaction', { id: 'pm-1', reason: 5 })).error.code, -31007)
  assert.equal((await paymeCall('CheckTransaction', { id: 'pm-1' })).result.state, 2)
  assert.equal((await paymeCall('PerformTransaction', { id: 'nope' })).error.code, -31003)
  const st = await paymeCall('GetStatement', { from: 0, to: Date.now() + 1000 })
  assert.ok(st.result.transactions.some((t) => t.id === 'pm-1'))
})

test('payme: cancel before perform, then perform is refused', async () => {
  const c = await login(9102)
  const p = (await c.post('/payments', { packageSlug: 'bloger', provider: 'payme' })).body.payment
  await paymeCall('CreateTransaction', { id: 'pm-3', time: Date.now(), amount: p.amount, account: { payment_id: p.id } })
  assert.equal((await paymeCall('CancelTransaction', { id: 'pm-3', reason: 3 })).result.state, -1)
  assert.equal((await paymeCall('PerformTransaction', { id: 'pm-3' })).error.code, -31008)
  assert.equal((await c.get('/me')).body.balance, 0)
})

// ---- Click --------------------------------------------------------------------------------
const md5 = (s) => createHash('md5').update(s).digest('hex')
function clickBody(p, action, extra = {}) {
  const b = { click_trans_id: '77', service_id: '111', click_paydoc_id: '1', merchant_trans_id: p.id, amount: (p.amount / 100).toFixed(2),
    action: String(action), error: '0', error_note: 'Success', sign_time: '2026-12-03 10:00:00', ...extra }
  b.sign_string = md5(`${b.click_trans_id}${b.service_id}click-secret${b.merchant_trans_id}${action === 1 ? b.merchant_prepare_id : ''}${b.amount}${action}${b.sign_time}`)
  return b
}
const clickCall = (step, b) => fetch(`${srv.base}/webhooks/click/${step}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(b) }).then((r) => r.json())

test('click: bad sign, wrong amount, prepare + complete twice grants once', async () => {
  const c = await login(9201)
  const p = (await c.post('/payments', { packageSlug: 'bloger', provider: 'click' })).body.payment
  assert.equal((await clickCall('prepare', { ...clickBody(p, 0), sign_string: 'x' })).error, -1)
  assert.equal((await clickCall('prepare', clickBody({ ...p, amount: 100 }, 0))).error, -2)
  const pr = await clickCall('prepare', clickBody(p, 0))
  assert.equal(pr.error, 0); assert.equal(pr.merchant_prepare_id, p.id)
  const done = await clickCall('complete', clickBody(p, 1, { merchant_prepare_id: p.id }))
  assert.equal(done.error, 0)
  assert.equal((await clickCall('complete', clickBody(p, 1, { merchant_prepare_id: p.id }))).error, -4)
  assert.equal((await c.get('/me')).body.balance, 150)
})

test('podcast: suggested clips, pay per selected clip, each clip rendered as its own 9:16 video', { timeout: 240_000 }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mt-pod-'))
  const long = path.join(dir, 'podcast.mp4') // 150 s, landscape, like a studio recording
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=15', '-f', 'lavfi', '-i', 'sine=frequency=220',
    '-t', '150', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', long])
  const c = await login(9101); await buy(c)
  const bytes = readFileSync(long)
  const m = await c.post('/montages', { styleId: 'klip', parts: [{ mime: 'video/mp4', size: bytes.length, name: 'podkast.mp4' }] })
  await fetch(m.body.uploads[0].url, { method: 'PUT', body: bytes })
  await c.post(`/montages/${m.body.id}/uploaded`)
  const id = m.body.id
  await transcribeJob({ montageId: id })
  const m1 = (await c.get(`/montages/${id}`)).body
  assert.equal(m1.status, 'awaiting_approval')
  assert.ok(m1.clips.length >= 3, `clips suggested: ${m1.clips.length}`)
  for (const x of m1.clips) assert.ok(x.end_ms - x.start_ms >= 20_000 && x.end_ms - x.start_ms <= 60_000)
  assert.equal(m1.cost, 30 * m1.clips.filter((x) => x.selected).length)
  // choose exactly two clips
  const two = (await c.patch(`/montages/${id}/options`, { clips: [0, 1] })).body
  assert.deepEqual(two.clips.map((x) => x.selected), m1.clips.map((_, i) => i < 2))
  assert.equal(two.cost, 60)
  assert.equal((await c.patch(`/montages/${id}/options`, { clips: [99] })).status, 400)
  assert.equal((await c.patch(`/montages/${id}/options`, { clips: [] })).status, 200)
  assert.equal((await c.post(`/montages/${id}/approve`)).body.error, 'no_clips')
  await c.patch(`/montages/${id}/options`, { clips: [0, 1] })
  const before = (await c.get('/me')).body.balance
  assert.equal((await c.post(`/montages/${id}/approve`)).body.status, 'queued')
  assert.equal((await c.get('/me')).body.balance, before - 60)
  await renderJob({ montageId: id })
  const m2 = (await c.get(`/montages/${id}`)).body
  assert.equal(m2.status, 'done', JSON.stringify(m2).slice(0, 300))
  assert.deepEqual(m2.clips.map((x) => x.ready), m2.clips.map((_, i) => i < 2))
  for (const i of [0, 1]) {
    const url = (await c.get(`/montages/${id}/download?clip=${i}`)).body.url
    const r = await fetch(url); assert.equal(r.status, 200)
    const f = path.join(dir, `clip${i}.mp4`); (await import('node:fs')).writeFileSync(f, Buffer.from(await r.arrayBuffer()))
    const info = await probe(f)
    assert.equal(info.width, 1080); assert.equal(info.height, 1920)
    const want = m2.clips[i].end_ms - m2.clips[i].start_ms
    assert.ok(info.durationMs > 15_000 && info.durationMs <= want + 500, `clip ${i}: ${info.durationMs} ms of ${want}`)
    const srt = await (await fetch((await c.get(`/montages/${id}/srt?clip=${i}`)).body.url)).text()
    assert.match(srt, /^1\n00:00:0/) // starts at the beginning of the clip
    // every subtitle ends within the clip video (cuts included), not on the longer source timeline
    const ends = [...srt.matchAll(/--> (\d+):(\d+):(\d+),(\d+)/g)].map((x) => ((+x[1] * 60 + +x[2]) * 60 + +x[3]) * 1000 + +x[4])
    assert.ok(Math.max(...ends) <= info.durationMs + 200, `srt ends at ${Math.max(...ends)} ms, video is ${info.durationMs} ms`)
  }
  assert.equal((await c.get(`/montages/${id}/download?clip=2`)).status, 404)
  // re-edit: priced as a fix, so it may not add clips that were not paid for
  const fix = (await c.post(`/montages/${id}/fix`, {})).body
  assert.equal((await c.patch(`/montages/${fix.id}/options`, { clips: [0, 1, 2] })).body.error, 'fix_clips')
  assert.equal((await c.patch(`/montages/${fix.id}/options`, { clips: [1] })).status, 200)
  // a selected clip whose speech is all cut cannot be approved
  const fixRow = (await c.get(`/montages/${fix.id}`)).body
  const cl = fixRow.clips[1]
  const cutAll = fixRow.transcript.map((x) => (x.end_ms > cl.start_ms && x.start_ms < cl.end_ms ? { ...x, cut: 'test' } : x))
  await c.patch(`/montages/${fix.id}/transcript`, { transcript: cutAll })
  assert.equal((await c.post(`/montages/${fix.id}/approve`)).body.error, 'empty_clip')
})

test('reference reel: its caption look is read and applied, the user can still change it', { timeout: 240_000 }, async () => {
  const { renderStyle } = await import('../src/render/ffmpeg.js')
  const dir = mkdtempSync(path.join(tmpdir(), 'mt-ref-'))
  const ref = path.join(dir, 'ref.mp4') // a "reel someone liked": yellow captions at the top
  const words = 'Bugun sizga oddiy bir xato haqida gapiraman uni ko\'p odam qiladi'.split(' ')
  await renderStyle({ src: video, out: ref, workdir: dir, aspect: '9:16', style: { slug: 'sof', config: { cuts: false, denoise: false } },
    segments: [{ start_ms: 200, end_ms: 7800, text: words.join(' '), words: words.map((w, i) => ({ w, s: 200 + i * 700, e: 200 + i * 700 + 600 })) }],
    caption: { look: 'sariq', pos: 'tepa', size: 'm', on: true } })
  const c = await login(9201); await buy(c)
  const main = readFileSync(video), refBytes = readFileSync(ref)
  const m = await c.post('/montages', { styleId: 'sof', parts: [{ mime: 'video/mp4', size: main.length, name: 'men.mp4' }, { role: 'ref', mime: 'video/mp4', size: refBytes.length, name: 'namuna.mp4' }] })
  assert.equal(m.status, 201, JSON.stringify(m.body))
  await fetch(m.body.uploads[0].url, { method: 'PUT', body: main })
  await fetch(m.body.uploads[1].url, { method: 'PUT', body: refBytes })
  await c.post(`/montages/${m.body.id}/uploaded`)
  await transcribeJob({ montageId: m.body.id })
  const m1 = (await c.get(`/montages/${m.body.id}`)).body
  assert.equal(m1.status, 'awaiting_approval')
  assert.deepEqual(m1.reference.captions, { on: true, pos: 'tepa', look: 'sariq' })
  assert.deepEqual(m1.caption, { look: 'sariq', pos: 'tepa', size: 'm', on: true })
  assert.ok(m1.durationMs < 9000, 'the reference is not glued onto the video')
  const two = await c.post('/montages', { styleId: 'sof', parts: [{ role: 'ref', mime: 'video/mp4', size: 10 }] })
  assert.equal(two.status, 400) // a reference alone is not a montage
})

test('vlog: several clips -> short shots under music, no speech needed, 1080x1920', { timeout: 240_000 }, async () => {
  const { vlogSegments } = await import('../src/jobs/handlers.js')
  const segs = vlogSegments([8000, 2000, 6000], 3000)
  assert.deepEqual(segs.filter((x) => !x.cut).map((x) => [x.text, x.start_ms, x.end_ms]), [['1-lavha', 400, 3400], ['2-lavha', 8200, 10000], ['3-lavha', 10400, 13400]])
  const dir = mkdtempSync(path.join(tmpdir(), 'mt-vlog-'))
  const clips = [0, 1, 2].map((i) => { const f = path.join(dir, `c${i}.mp4`)
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `testsrc2=size=${i === 1 ? '1280x720' : '720x1280'}:rate=30`, '-f', 'lavfi', '-i', 'anoisesrc=amplitude=0.05',
      '-t', String(4 + i * 2), '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', f]); return readFileSync(f) })
  const c = await login(9301); await buy(c)
  const m = await c.post('/montages', { styleId: 'vlog', parts: clips.map((b, i) => ({ mime: 'video/mp4', size: b.length, name: `lavha${i}.mp4` })) })
  assert.equal(m.status, 201, JSON.stringify(m.body))
  for (const [i, b] of clips.entries()) await fetch(m.body.uploads[i].url, { method: 'PUT', body: b })
  await c.post(`/montages/${m.body.id}/uploaded`)
  await transcribeJob({ montageId: m.body.id })
  const m1 = (await c.get(`/montages/${m.body.id}`)).body
  assert.equal(m1.status, 'awaiting_approval')
  assert.deepEqual(m1.transcript.filter((x) => !x.cut).map((x) => x.text), ['1-lavha', '2-lavha', '3-lavha'])
  assert.equal(m1.caption.on, false); assert.equal(m1.music, 'quvnoq')
  assert.equal((await c.post(`/montages/${m.body.id}/approve`)).body.status, 'queued')
  await renderJob({ montageId: m.body.id })
  const row = (await pool.query('select output_key, status from montages where id=$1', [m.body.id])).rows[0]
  assert.equal(row.status, 'done')
  const out = await probe(storage.file(row.output_key))
  assert.equal(out.width, 1080); assert.equal(out.height, 1920); assert.ok(out.hasAudio)
  assert.ok(out.durationMs > 7000 && out.durationMs < 10500, `three ~3 s shots, got ${out.durationMs}`)
  // too many files for a normal reel
  assert.equal((await c.post('/montages', { styleId: 'sof', parts: [1, 2, 3, 4].map(() => ({ mime: 'video/mp4', size: 10 })) })).body.error, 'too_many_parts')
})

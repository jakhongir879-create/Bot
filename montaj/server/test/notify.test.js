import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Api } from 'grammy'
import { resetDb, startServer, client, pool } from './helpers.js'
import { signInitData } from '../src/auth/telegram.js'
import { stopBoss, alertAdmins, getBoss } from '../src/queue.js'
import { notifyJob } from '../src/jobs/handlers.js'
import { _setApi } from '../src/jobs/notify.js'
import { config } from '../src/config.js'

let srv, sent
before(async () => {
  await resetDb(); srv = await startServer(); await getBoss()
  const api = new Api('123456:TEST-TOKEN')
  api.config.use(async (_prev, method, payload) => { sent.push({ method, payload }); return { ok: true, result: { message_id: 1 } } })
  _setApi(api); sent = []
  config.adminIds = new Set(['42', '43'])
})
after(async () => { await srv.close(); await stopBoss(); await pool.end() })

const jobs = async (where, params) => (await pool.query(`select data from pgboss.job where name='notify' and ${where}`, params)).rows

test('receipt: queued once when a payment is paid; tells package, amount, credits, expiry and balance', async () => {
  const c = client(srv.base)
  await c.post('/auth/telegram/webapp', { initData: signInitData({ auth_date: Math.floor(Date.now() / 1000), user: { id: 7001, first_name: 'R' } }, '123456:TEST-TOKEN') })
  const p = (await c.post('/payments', { packageSlug: 'bloger', provider: 'payme' })).body.payment
  assert.equal((await jobs(`data->>'paymentId'=$1`, [p.id])).length, 0, 'nothing before it is paid')
  sent.length = 0
  await notifyJob({ kind: 'payment', paymentId: p.id })
  assert.equal(sent.length, 0, 'no receipt for an unpaid payment')
  await c.post(`/payments/${p.id}/test-complete`)
  await c.post(`/payments/${p.id}/test-complete`)
  assert.equal((await jobs(`data->>'paymentId'=$1`, [p.id])).length, 1, 'one receipt job even if completed twice')
  await notifyJob({ kind: 'payment', paymentId: p.id })
  assert.equal(sent.length, 1)
  assert.equal(sent[0].payload.chat_id, 7001)
  const t = sent[0].payload.text
  assert.match(t, /To'lov qabul qilindi: Bloger, 149 000 so'm \(Payme\)/)
  assert.match(t, /150 ⚡ qo'shildi, \d\d\.\d\d\.\d{4} gacha amal qiladi/)
  assert.match(t, /Balans: 150 ⚡/)
})

test('admin alerts: sent to every admin; the same text is queued at most once per 10 minutes', async () => {
  await alertAdmins('Montaj chiqmadi: test')
  await alertAdmins('Montaj chiqmadi: test')
  await alertAdmins('Boshqa xato')
  const rows = await jobs(`data->>'kind'='admin'`)
  assert.deepEqual(rows.map((r) => r.data.text).sort(), ['Boshqa xato', 'Montaj chiqmadi: test'])
  sent.length = 0
  await notifyJob({ kind: 'admin', text: 'Montaj chiqmadi: test' })
  assert.deepEqual(sent.map((s) => s.payload.chat_id).sort(), ['42', '43'])
  assert.match(sent[0].payload.text, /^⚠️ Montaj chiqmadi: test$/)
})

test('receipt in the user\'s language (Russian)', async () => {
  const c = client(srv.base)
  await c.post('/auth/telegram/webapp', { initData: signInitData({ auth_date: Math.floor(Date.now() / 1000), user: { id: 7002, first_name: 'Р', language_code: 'ru' } }, '123456:TEST-TOKEN') })
  const p = (await c.post('/payments', { packageSlug: 'biznes', provider: 'click' })).body.payment
  await c.post(`/payments/${p.id}/test-complete`)
  sent.length = 0
  await notifyJob({ kind: 'payment', paymentId: p.id })
  assert.match(sent[0].payload.text, /^✅ Оплата принята: Бизнес, 399 000 сум \(Click\)\.\nНачислено 450 ⚡, действуют до \d\d\.\d\d\.\d{4}\.\nБаланс: 450 ⚡/)
  assert.equal(sent[0].payload.reply_markup.inline_keyboard[0][0].text, 'Новый монтаж')
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tr, RU_KEYS } from '../src/i18n.js'

test('every bot/notification text has a Russian translation', () => {
  const src = ['src/bot.js', 'src/jobs/notify.js'].map((f) => readFileSync(f, 'utf8')).join('\n')
  const used = new Set()
  for (const m of src.matchAll(/\b(?:t|tr\([^,]+,)\s*\(?\s*(["'])((?:\\.|(?!\1).)*)\1/g)) used.add(m[2].replace(/\\'/g, "'").replace(/\\n/g, '\n'))
  const missing = [...used].filter((k) => !RU_KEYS.includes(k) && /[a-z]{3}/.test(k))
  assert.deepEqual(missing, [])
  assert.ok(used.size > 25, `found ${used.size} keys`)
})

test('Cyrillic keeps placeholders, brand names and the user\'s own titles intact', () => {
  assert.equal(tr('uz_cyrl', '✅ {title} tayyor ({style}). Video 7 kun saqlanadi.', { title: '«Reklama xatosi»', style: 'Sof' }),
    '✅ «Reklama xatosi» тайёр (Sof). Видео 7 кун сақланади.')
  assert.equal(tr('uz_cyrl', 'Video 20 MB dan katta: Telegram botga bunday faylni bera olmaydi. Ilova orqali yuklang 👇'),
    'Видео 20 MB дан катта: Telegram ботга бундай файлни бера олмайди. Илова орқали юкланг 👇')
  assert.equal(tr('ru', 'Balans: {n} ⚡', { n: 45 }), 'Баланс: 45 ⚡')
  assert.equal(tr('uz', 'Balans: {n} ⚡', { n: 45 }), 'Balans: 45 ⚡')
  assert.equal(tr('en', 'Ochish'), 'Ochish', 'no English yet: falls back to Uzbek')
})

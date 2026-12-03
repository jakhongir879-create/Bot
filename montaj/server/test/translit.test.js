import { test } from 'node:test'
import assert from 'node:assert/strict'
import { latinToCyrillic as l2c, cyrillicToLatin as c2l, forScript } from '../src/services/translit.js'

test('Latin -> Cyrillic: letters, digraphs, o\' g\', e/э, ye/yo/yu/ya, tutuq, s\'h', () => {
  const cases = {
    "O'zbekiston": 'Ўзбекистон', 'Toshkent': 'Тошкент', 'shahar': 'шаҳар', 'choy': 'чой', "g'alaba": 'ғалаба',
    'yangi': 'янги', 'ertalab': 'эрталаб', 'mehmon': 'меҳмон', "qo'shiq": 'қўшиқ', "ma'no": 'маъно', 'yoz': 'ёз', 'yuz': 'юз',
    'yer': 'ер', 'tong': 'тонг', "Is'hoq": 'Исҳоқ', "ko‘pchilik e’tibor bermaydi": 'кўпчилик эътибор бермайди', 'SHAHAR': 'ШАҲАР',
    'Chorshanba, 3-dekabr!': 'Чоршанба, 3-декабр!',
  }
  for (const [lat, cyr] of Object.entries(cases)) assert.equal(l2c(lat), cyr, lat)
})

test('Cyrillic -> Latin, and text already in the target script passes through', () => {
  const cases = { 'Ўзбекистон': "O'zbekiston", 'шаҳар': 'shahar', 'эрталаб': 'ertalab', 'ер': 'yer', 'меҳмон': 'mehmon', 'маъно': "ma'no", 'Ёз': 'Yoz' }
  for (const [cyr, lat] of Object.entries(cases)) assert.equal(c2l(cyr), lat, cyr)
  assert.equal(forScript('Привет', 'cyrillic'), 'Привет')
  assert.equal(forScript('salom', 'latin'), 'salom')
  assert.equal(forScript('Salom, ё ў қ дўстлар', 'latin'), 'Salom, ё ў қ дўстлар', 'Latin keeps the text as typed')
  for (const w of ["O'zbekiston", 'Toshkent', 'ertalab', 'yer', "ma'no", 'qo\'shiq']) assert.equal(c2l(l2c(w)), w, `round trip ${w}`)
})

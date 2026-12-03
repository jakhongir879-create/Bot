import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wer, normalise } from '../src/stt/wer.js'

test('apostrophes, case and punctuation do not count as errors', () => {
  assert.deepEqual(normalise("O‘g‘il, Ko'p!  «bo`ldi»"), ["o'g'il", "ko'p", "bo'ldi"])
  assert.equal(wer("Ko'pchilik bunga e'tibor bermaydi.", "ko‘pchilik bunga eʼtibor bermaydi").wer, 0)
})

test('substitution, deletion and insertion are counted', () => {
  const s = wer('bugun biz reklama haqida gaplashamiz', 'bugun biz reklamani haqida gaplashamiz ha')
  assert.equal(s.ref, 5); assert.equal(s.sub, 1); assert.equal(s.ins, 1); assert.equal(s.del, 0)
  assert.equal(s.wer, 0.4)
  assert.equal(wer('bir ikki uch', 'bir uch').del, 1)
})

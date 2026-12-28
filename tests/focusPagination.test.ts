import assert from 'node:assert/strict'
import test from 'node:test'
import { pageStarts, pageOf } from '../src/features/focusPagination.ts'

test('source pagination keeps a reason and the statement together when possible', () => {
  assert.deepEqual(pageStarts([{ height: 40 }, { height: 35, join: true }, { height: 35 }], 80), [0, 1])
  assert.deepEqual(
    pageStarts([{ height: 40 }, { height: 35 }, { height: 35, continuation: true }], 80),
    [0, 1],
  )
  assert.deepEqual(
    pageStarts([{ height: 40 }, { height: 45 }, { height: 45, continuation: true }], 85),
    [0, 2],
  )
})
test('reflow keeps the original text anchor, even if the number of parts changes', () => {
  const texts = Array.from({ length: 8 }, () => ({ height: 25 }))
  const old = pageStarts(texts, 50)
  assert.equal(pageOf(pageStarts(texts, 80), old[2]), 1)
  assert.equal(pageOf(pageStarts(texts, 200), old[2]), 0)
  assert.deepEqual(pageStarts(texts, 50), [0, 2, 4, 6])
})

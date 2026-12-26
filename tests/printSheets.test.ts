import test from 'node:test'
import assert from 'node:assert/strict'
import { steps, lessons } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { printSheets, studyMasters } from '../src/utils/printSheets.ts'

test('The last sheet gains a summary only when the entire lesson is present', () => {
  for (const lesson of lessons) {
    const group = steps.filter((e) => e.lesson === lesson)
    const complete = printSheets(group)
    assert.equal(complete.length, group.length)
    assert.ok(complete.slice(0, -1).every((p) => p.kind === 'step'))
    assert.equal(complete.at(-1)?.kind, 'lesson')
    if (group.length > 1) {
      const partial = printSheets(group.slice(1))
      assert.ok(partial.every((p) => p.kind === 'step'))
      assert.notEqual(partial.at(-1)?.preview, complete.at(-1)?.preview)
    }
  }
})

test('A whole daf gets a single cover and five-point review, never an extra lesson page', () => {
  for (const [daf, count] of [
    ['4', 9],
    ['5', 12],
  ] as const) {
    const group = steps.filter((e) => e.id.startsWith(daf))
    const packet = printSheets(group)
    assert.equal(packet.length, 39)
    assert.equal(packet[0].kind, 'cover')
    assert.equal(packet[0].preview, '/pdf/megillah/preview/cover-' + daf + '.jpg')
    assert.equal(packet.at(-1)?.kind, 'review')
    assert.equal(packet.filter((p) => p.kind === 'lesson').length, count)
    assert.deepEqual(
      packet.slice(1, -1).map((p) => p.entry.id),
      group.map((e) => e.id),
    )
    assert.equal(printSheets(group.slice(1)).length, 36)
  }
})

test('Mixed packets keep one cover, reviews after complete dapim, and stable master indices', () => {
  const mixed = printSheets([steps[0], ...steps.slice(37)])
  assert.equal(mixed.length, 40)
  assert.equal(mixed[0].preview, '/pdf/megillah/preview/cover.jpg')
  assert.equal(mixed[1].entry.id, '4a.1')
  assert.equal(mixed.at(-1)?.preview, '/pdf/megillah/preview/review-5.jpg')
  const both = printSheets([...steps, ...steps].reverse())
  assert.equal(both.length, 77)
  assert.deepEqual(
    both
      .filter((s) => s.kind === 'cover' || s.kind === 'review')
      .map((s) => s.preview.split('/').at(-1)),
    ['cover.jpg', 'review-4.jpg', 'review-5.jpg'],
  )
  assert.equal(both[38].kind, 'review')
  assert.equal(both[39].entry.id, '5a.1')
  for (const p of both) {
    const master = studyMasters.find((group) => group[0].source === p.source)!
    assert.equal(master.length, p.count)
    assert.equal(master[p.index].preview, p.preview)
  }
  const inserts = printSheets(steps, 'all', 'full')
  assert.equal(inserts.length, 77 + tosafot.length)
  assert.deepEqual(
    inserts.filter((p) => p.kind !== 'tosafot'),
    both,
  )
  for (const [i, item] of tosafot.entries()) {
    const page = inserts.find((s) => s.kind === 'tosafot' && s.index === i)!
    assert.equal(page.entry.id, item.stepId)
    assert.equal(inserts[inserts.indexOf(page) - 1].entry.id, item.stepId)
  }
})

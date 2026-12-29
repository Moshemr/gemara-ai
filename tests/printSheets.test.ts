import test from 'node:test'
import assert from 'node:assert/strict'
import { steps, lessons } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { printSheets, studyMasters, unclearSheets, type PrintSheet } from '../src/utils/printSheets.ts'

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
  const mixed = printSheets([steps[0], ...steps.slice(37, 74)])
  assert.equal(mixed.length, 40)
  assert.equal(mixed[0].preview, '/pdf/megillah/preview/cover.jpg')
  assert.equal(mixed[1].entry.id, '4a.1')
  assert.equal(mixed.at(-1)?.preview, '/pdf/megillah/preview/review-5.jpg')
  const both = printSheets([...steps, ...steps].reverse())
  assert.equal(both.length, 497)
  assert.deepEqual(
    both
      .filter((s) => s.kind === 'cover' || s.kind === 'review')
      .map((s) => s.preview.split('/').at(-1)),
    ['cover.jpg', ...Array.from({ length: 12 }, (_, i) => 'review-' + (i + 4) + '.jpg')],
  )
  assert.equal(both[38].kind, 'review')
  assert.equal(both[39].entry.id, '5a.1')
  for (const p of both) {
    const master = studyMasters.find((group) => group[0].source === p.source)!
    assert.equal(master.length, p.count)
    assert.equal(master[p.index].preview, p.preview)
  }
  const inserts = printSheets(steps, 'all', 'full')
  assert.equal(inserts.length, 497 + tosafot.length)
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

function contentIds(sheets: PrintSheet[]) {
  return sheets.map((s) => (s.kind === 'tosafot' ? tosafot[s.index].id : s.entry.id))
}

test('Unclear items can be only Tosafot, with full source and no unmarked parent or sibling', () => {
  const ids = ['5b.12.2', '4a.5.3', '4a.5.1', '4a.5.3']
  const packet = unclearSheets([], ids)
  assert.deepEqual(contentIds(packet), ['4a.5.1', '4a.5.3', '5b.12.2'])
  assert.ok(packet.every((s) => s.kind === 'tosafot' && s.source === 'tosafot-full'))
  const full = printSheets(steps, 'all', 'full')
  assert.deepEqual(
    packet,
    full.filter((s) => s.kind === 'tosafot' && ids.includes(tosafot[s.index].id)),
  )
  assert.deepEqual(unclearSheets([], []), [])
  assert.deepEqual(unclearSheets(['missing'], ['missing'], true), [])
})

test('Related content expands explicit marks once and preserves split-step boundaries', () => {
  const gems = ['5b.12', '4a.5-2', '4a.5-2']
  const notes = ['5b.12.1', '4a.5.2', '4a.5.2']
  assert.deepEqual(contentIds(unclearSheets(gems, notes)), ['4a.5.2', '4a.5-2', '5b.12', '5b.12.1'])
  assert.deepEqual(contentIds(unclearSheets(gems, notes, true)), [
    '4a.5-1',
    '4a.5.2',
    '4a.5-2',
    '4a.5.4',
    '5b.12',
    '5b.12.1',
    '5b.12.2',
  ])
  assert.deepEqual(contentIds(unclearSheets([], ['4a.5.2'], true)), ['4a.5-1', '4a.5.2'])
  assert.deepEqual(contentIds(unclearSheets(['4a.5-1'], [], true)), [
    '4a.5-1',
    '4a.5.1',
    '4a.5.2',
    '4a.5.3',
  ])
})

test('Only selected Gemara pages count towards complete lessons and dapim', () => {
  const daf = steps.filter((e) => e.id.startsWith('4'))
  const ids = daf.map((e) => e.id)
  const partial = unclearSheets(ids.slice(1), ['4a.1.1'])
  assert.ok(!partial.some((s) => s.kind === 'cover' || s.kind === 'review'))
  assert.equal(partial.find((s) => s.entry.id === '4a.4')?.kind, 'step')
  assert.deepEqual(unclearSheets(ids, []), printSheets(daf))
  assert.deepEqual(unclearSheets(ids.slice(1), ['4a.1.1'], true), printSheets(daf, 'all', 'full'))
  const both = unclearSheets(ids, ['5a.2.1'])
  assert.equal(both[0].preview, '/pdf/megillah/preview/cover.jpg')
  assert.equal(both.at(-2)?.kind, 'review')
  assert.equal(both.at(-1)?.kind, 'tosafot')
  assert.equal(both.length, 40)
})

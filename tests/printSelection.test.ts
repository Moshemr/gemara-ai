import assert from 'node:assert/strict'
import test from 'node:test'
import { steps, lessons, type Entry } from '../src/data/megillah/lessons.ts'
import { printGroups, parsePages, formatPages, togglePrintGroup } from '../src/utils/printSelection.ts'

test('All daf groups retain split sources and all steps in cross-page topics', () => {
  const { topics, dafs } = printGroups(steps)
  assert.deepEqual(
    topics.map((t) => t.title),
    lessons.map((l) => l.title),
  )
  assert.deepEqual(
    topics.flatMap((t) => t.ids),
    steps.map((e) => e.id),
  )
  assert.equal(topics.length, lessons.length)
  assert.deepEqual(
    dafs.map((d) => d.title),
    [
      'ד׳',
      'ה׳',
      'ו׳',
      'ז׳',
      'ח׳',
      'ט׳',
      'י׳',
      'י״א',
      'י״ב',
      'י״ג',
      'י״ד',
      'ט״ו',
      'ט״ז',
      'י״ז',
      'י״ח',
      'י״ט',
      'כ׳',
      'כ״א',
      'כ״ב',
      'כ״ג',
      'כ״ד',
      'כ״ה',
    ].map((n) => 'דף ' + n),
  )
  assert.deepEqual(
    dafs.map((d) => d.ids.length),
    [37, 37, 48, 43, 41, 35, 41, 38, 39, 46, 35, 44, 44, 37, 48, 37, 30, 36, 44, 31, 37, 39],
  )
  assert.deepEqual(
    dafs.map((d) => d.sides.map((s) => s.ids.length)),
    [
      [13, 24],
      [19, 18],
      [19, 29],
      [21, 22],
      [18, 23],
      [16, 19],
      [11, 30],
      [24, 14],
      [19, 20],
      [24, 22],
      [22, 13],
      [22, 22],
      [24, 20],
      [17, 20],
      [30, 18],
      [22, 15],
      [13, 17],
      [18, 18],
      [25, 19],
      [14, 17],
      [17, 20],
      [19, 20],
    ],
  )
  assert.deepEqual(
    dafs.map((d) => topics.filter((t) => d.ids.includes(t.ids[0])).length),
    [9, 12, 9, 8, 6, 8, 9, 8, 8, 7, 7, 10, 14, 6, 12, 9, 7, 9, 9, 8, 9, 10],
  )
  for (const daf of dafs) {
    assert.deepEqual(
      daf.sides.map((s) => s.title),
      ['עמוד א׳', 'עמוד ב׳'],
    )
    assert.deepEqual(
      daf.sides.flatMap((s) => s.ids),
      daf.ids,
    )
  }
  assert.deepEqual(
    dafs.flatMap((d) => d.ids),
    steps.map((e) => e.id),
  )
  assert.deepEqual(topics[9].ids, ['5a.1'])
  assert.deepEqual(topics[15].ids, ['5a.19', '5b.1', '5b.2'])
  assert.deepEqual(topics[4].ids, ['4a.11', '4b.1', '4b.2', '4b.3', '4b.4'])
  assert.deepEqual(printGroups([]), { topics: [], dafs: [] })
})

// Emulate dapim beyond the current corpus.
function entry(ref: string, unit: number): Entry {
  return { ...steps[0], ref, id: ref, unit } as Entry
}

test('Daf labels use Hebrew numerals, retain source order and only include present sides', () => {
  const entries = [
    entry('9b.1', 0),
    entry('10a.1', 0),
    entry('10b.1', 1),
    entry('11a.1', 2),
    entry('15a.1', 3),
    entry('16b.1', 4),
    entry('32a.1', 5),
    entry('100a.1', 6),
    entry('115b.1', 7),
    entry('116a.1', 8),
    entry('176a.1', 9),
  ]
  const { topics, dafs } = printGroups(entries)
  assert.deepEqual(
    dafs.map((d) => d.title),
    ['דף ט׳', 'דף י׳', 'דף י״א', 'דף ט״ו', 'דף ט״ז', 'דף ל״ב', 'דף ק׳', 'דף קט״ו', 'דף קט״ז', 'דף קע״ו'],
  )
  assert.deepEqual(
    dafs[0].sides.map((s) => s.title),
    ['עמוד ב׳'],
  )
  assert.deepEqual(
    dafs[1].sides.map((s) => s.ids),
    [['10a.1'], ['10b.1']],
  )
  assert.deepEqual(topics[0].ids, ['9b.1', '10a.1'])
  assert.deepEqual(topics[1].ids, ['10b.1'])
  const all = [...topics, ...dafs, ...dafs.flatMap((d) => d.sides)]
  assert.equal(new Set(all.map((g) => g.key)).size, all.length)
})

test('Overlapping topic, side and whole-daf toggles fill partial selections and preserve other ids', () => {
  const { topics, dafs } = printGroups(steps)
  const sideA = dafs[0].sides[0]
  const outside = '5a.1'
  const original = new Set([outside])
  const topic = togglePrintGroup(original, topics[4].ids)
  assert.deepEqual([...original], [outside])
  const joined = togglePrintGroup(topic, sideA.ids)
  assert.equal(joined.size, 1 + 13 + 4)
  assert.deepEqual([...topic], [outside, ...topics[4].ids])
  const remaining = togglePrintGroup(joined, topics[4].ids)
  assert.equal(remaining.size, 1 + 12)
  assert.ok(!remaining.has('4a.11') && !remaining.has('4b.2'))
  const all = togglePrintGroup(remaining, dafs[0].ids)
  assert.deepEqual(all, new Set([outside, ...dafs[0].ids]))
  const both = togglePrintGroup(all, dafs[1].ids)
  assert.deepEqual(both, new Set(steps.slice(0, 74).map((e) => e.id)))
  assert.deepEqual(togglePrintGroup(both, dafs[0].ids), new Set(dafs[1].ids))
  assert.deepEqual(togglePrintGroup(all, dafs[0].ids), original)
  assert.deepEqual(togglePrintGroup(original, []), original)
})

test('A4 ranges accept RTL separators, trim spaces, deduplicate and sort numerically', () => {
  assert.deepEqual(parsePages('1,3-6,9', 9), [1, 3, 4, 5, 6, 9])
  assert.deepEqual(
    parsePages(' 10 , 2 – 4 ، 3־5, \u200f7\u200e—\u200f8, 5,10 ', 10),
    [2, 3, 4, 5, 7, 8, 10],
  )
  assert.deepEqual(parsePages('\u20661-2\u2069, 3−4, 6‑6', 6), [1, 2, 3, 4, 6])
  assert.deepEqual(parsePages('', steps.length), [])
  assert.deepEqual(parsePages('74,37-39,38', steps.length), [37, 38, 39, 74])
  assert.deepEqual(parsePages('  \u200f ', 0), [])
  for (const input of [
    '0',
    '0-3',
    '1,868',
    '2-868',
    '6-5',
    '-3',
    '4-',
    '1,,2',
    ',1',
    '2,',
    '1 2',
    '1.5',
    '2-3-4',
    '2--3',
    'ד׳',
    '1e1',
    '99999999999999999999999',
  ]) {
    assert.equal(parsePages(input, steps.length), null, input)
  }
  assert.equal(parsePages('1', 0), null)
  assert.equal(parsePages('1-2', NaN), null)
})

test('Canonical compact ranges round trip without mutating the provided array', () => {
  const pages = [10, 1, 4, 6, 9, 3, 5, 6, 15]
  const saved = pages.slice()
  const text = formatPages(pages)
  assert.equal(text, '1,3-6,9-10,15')
  assert.deepEqual(pages, saved)
  assert.deepEqual(parsePages(text, 15), [1, 3, 4, 5, 6, 9, 10, 15])
  assert.equal(formatPages([]), '')
  assert.equal(formatPages([4, 4]), '4')
  assert.equal(formatPages(steps.map((_, i) => i + 1)), '1-867')
})

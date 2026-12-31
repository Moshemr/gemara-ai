import assert from 'node:assert/strict'
import test from 'node:test'
import { exportProgress, parseBackup, mergeBackup } from '../src/utils/backup.ts'
import { resetProgress, restoreProgress, storageKey, type Progress } from '../src/utils/state.ts'

const preTosafot = {
  current: '4a.5-2',
  saved: ['4a.2'],
  notes: { '4a.1': 'שלי' },
  done: ['4a.1'],
  review: ['4a.5-2'],
  size: 3,
  vowels: false,
  explain: false,
}
const preFlags = {
  ...preTosafot,
  tosafotDone: ['4a.1.1'],
  tosafotNotes: { '4a.1.1': 'שאלה על תוספות' },
}

const copy: Progress = {
  ...preFlags,
  unclear: ['4a.5-2'],
  tosafotUnclear: ['4a.1.1'],
  manualDafim: [2, 3],
}

test('Reset preserves both notebooks, review queues and display preferences', () => {
  const original = { ...copy, mode: 'independent' as const }
  const before = exportProgress(original)
  const fresh = resetProgress(original)
  assert.deepEqual(fresh, { ...original, current: '4a.1', done: [], tosafotDone: [], manualDafim: [] })
  assert.equal(exportProgress(original), before)
  assert.deepEqual(resetProgress(fresh), fresh)
  assert.deepEqual(mergeBackup(fresh, parseBackup(before)).data, original)
})

for (const [era, data] of [
  ['pre-Tosafot', preTosafot],
  ['Tosafot before unclear flags', preFlags],
] as const) {
  test(
    era + ' local notebooks and v1 backups keep prior marks and merge without clearing new ones',
    () => {
      const backup = { app: 'gemara-haya.megillah', version: 1, data }
      const expected = {
        tosafotDone: [],
        tosafotNotes: {},
        ...data,
        unclear: [],
        tosafotUnclear: [],
        manualDafim: [],
      }
      assert.equal(storageKey, 'gemara-haya.megillah.v1')
      assert.deepEqual(restoreProgress(data), expected)
      const restored = parseBackup(JSON.stringify(backup))
      assert.deepEqual(restored, expected)
      assert.deepEqual(parseBackup(exportProgress(restored)), expected)
      assert.deepEqual(mergeBackup(copy, restored), { data: copy, conflicts: 0 })
    },
  )
}

test('Unclear flags merge independently of review and completion and do not accumulate duplicates', () => {
  const incoming = parseBackup(
    exportProgress({
      ...copy,
      review: ['4a.1'],
      unclear: ['4a.2', '4a.2', '4a.5-2'],
      tosafotUnclear: ['4a.2.1', '4a.2.1'],
    }),
  )
  assert.deepEqual(incoming.unclear, ['4a.2', '4a.5-2'])
  assert.deepEqual(incoming.tosafotUnclear, ['4a.2.1'])
  const { data } = mergeBackup(copy, incoming)
  assert.deepEqual(data.review, ['4a.5-2', '4a.1'])
  assert.deepEqual(data.unclear, ['4a.5-2', '4a.2'])
  assert.deepEqual(data.tosafotUnclear, ['4a.1.1', '4a.2.1'])
  assert.deepEqual(data.done, copy.done)
  assert.deepEqual(data.tosafotDone, copy.tosafotDone)
  assert.deepEqual(mergeBackup(data, incoming), { data, conflicts: 0 })
})

test('Local recovery keeps valid entries and separates step and comment identifiers', () => {
  assert.deepEqual(
    restoreProgress({
      ...copy,
      notes: { ...copy.notes, '4a.1.1': 'wrong category' },
      tosafotNotes: { ...copy.tosafotNotes, '4a.1': 'wrong category', '4a.2.1': false },
      tosafotDone: ['4a.1.1', '4a.1.1', '4a.1', null],
      unclear: ['4a.5-2', null, '4a.1.1', '4a.5-2'],
      tosafotUnclear: ['4a.1', '4a.1.1', '4a.1.1', 'missing'],
    }),
    copy,
  )
})

test('A full notebook round trips between origins', () => {
  assert.deepEqual(parseBackup(exportProgress(copy)), copy)
})
test('Focus text size is independent and survives reset, v1 backup and legacy imports', () => {
  const legacy = parseBackup(exportProgress(copy))
  assert.equal(legacy.focusSize, undefined)
  for (const focusSize of [0, 1, 2, 3] as const) {
    const data = { ...copy, focusSize }
    assert.deepEqual(restoreProgress(data), data)
    assert.deepEqual(parseBackup(exportProgress(data)), data)
    assert.equal(resetProgress(data).focusSize, focusSize)
    assert.deepEqual(mergeBackup(data, legacy).data, data)
    assert.deepEqual(mergeBackup(legacy, data).data, data)
  }
  for (const focusSize of [-1, 1.5, 4, '2', false, null]) {
    const invalid = { ...copy, focusSize }
    assert.deepEqual(restoreProgress(invalid), copy)
    assert.throws(() => parseBackup(exportProgress(invalid as Progress)))
  }
})
test('New modes round trip and old notebooks still open without a mode', () => {
  for (const mode of ['guided', 'standard', 'independent'] as const) {
    const data = { ...copy, mode }
    assert.deepEqual(parseBackup(exportProgress(data)), data)
    assert.equal(mergeBackup(copy, data).data.mode, mode)
  }
  assert.equal(parseBackup(exportProgress(copy)).mode, undefined)
})
test('Conflicting notes survive merges and repeated imports are idempotent', () => {
  const other = {
    ...copy,
    notes: { '4a.1': 'מהטלפון', '4a.3': 'הערה נוספת' },
    tosafotDone: ['4a.2.1', '4a.1.1'],
    tosafotNotes: { '4a.1.1': 'תשובה מהטלפון', '4a.2.1': 'פירוש נוסף' },
    saved: ['4a.2', '4a.3'],
    done: ['4a.2'],
    review: [],
    size: 1,
    vowels: true,
    current: '4b.3',
  }
  const { data, conflicts } = mergeBackup(copy, other)
  assert.equal(conflicts, 2)
  assert.deepEqual(data.tosafotDone, ['4a.1.1', '4a.2.1'])
  assert.match(data.tosafotNotes['4a.1.1'], /שאלה על תוספות.*תשובה מהטלפון/s)
  assert.equal(copy.tosafotNotes['4a.1.1'], 'שאלה על תוספות')
  assert.equal(data.tosafotNotes['4a.2.1'], 'פירוש נוסף')
  assert.deepEqual(mergeBackup(data, parseBackup(exportProgress(data))), { data, conflicts: 0 })
  assert.match(data.notes['4a.1'], /שלי.*מהטלפון/s)
  assert.equal(copy.notes['4a.1'], 'שלי')
  assert.equal(data.notes['4a.3'], 'הערה נוספת')
  assert.deepEqual(data.done, ['4a.1', '4a.2'])
  assert.deepEqual(data.review, ['4a.5-2'])
  assert.deepEqual(data.saved, ['4a.2', '4a.3'])
  assert.equal(data.size, 1)
  assert.equal(data.current, '4b.3')
  assert.deepEqual(mergeBackup(data, other), { data, conflicts: 0 })
  assert.deepEqual(mergeBackup(data, copy).data.notes, data.notes)
})
test('Invalid files are rejected before any writes', () => {
  for (const patch of [
    { current: 'bad' },
    { saved: ['4b.0'] },
    { done: [null] },
    { review: 1 },
    { unclear: null },
    { unclear: ['4a.1.1'] },
    { unclear: ['4a.1', '__proto__'] },
    { tosafotUnclear: {} },
    { tosafotUnclear: ['4a.1'] },
    { tosafotUnclear: ['4a.1.1', false] },
    { notes: { foo: 'bad' } },
    { notes: { '4a.1': {} } },
    { notes: { '4a.1.1': 'wrong category' } },
    { tosafotDone: null },
    { tosafotDone: ['4a.1'] },
    { tosafotDone: ['4a.1.1', '4a.1.999'] },
    { tosafotNotes: null },
    { tosafotNotes: [] },
    { tosafotNotes: { '4a.1.1': '   ' } },
    { tosafotNotes: { '4a.1.1': 12 } },
    { tosafotNotes: { '4a.1': 'wrong category' } },
    { tosafotNotes: { ['__proto__']: 'invalid' } },
    { vowels: 0 },
    { size: 3.5 },
    { mode: 'bad' },
    { explain: 'no' },
  ]) {
    assert.throws(() => parseBackup(exportProgress({ ...copy, ...patch } as Progress)))
  }
  for (const raw of [
    '{',
    'null',
    '[]',
    '{}',
    JSON.stringify({ ...JSON.parse(exportProgress(copy)), version: 99 }),
  ])
    assert.throws(() => parseBackup(raw))
})

test('Note details and personal Tosafot stars stay attached to their sources across v1 imports', () => {
  const note = { title: 'חזרה', tags: ['עיון'], pinned: true, updatedAt: 1 }
  const richer = { ...copy, noteMeta: { '4a.1': note, '4a.1.1': note }, tosafotStarred: ['4a.1.1'] }
  assert.deepEqual(restoreProgress(richer), richer)
  assert.deepEqual(parseBackup(exportProgress(richer)), richer)
  assert.deepEqual(mergeBackup(richer, copy).data, richer)
  const newer = {
    ...copy,
    noteMeta: { '4a.1': { ...note, updatedAt: 2, title: 'כותרת', tags: ['הלכה'], pinned: false } },
    tosafotStarred: ['4a.2.1'],
  }
  const merged = mergeBackup(richer, newer).data
  assert.deepEqual(merged.noteMeta?.['4a.1'], {
    ...note,
    updatedAt: 2,
    title: 'כותרת',
    tags: ['עיון', 'הלכה'],
  })
  assert.deepEqual(merged.tosafotStarred, ['4a.1.1', '4a.2.1'])
  assert.deepEqual(mergeBackup(merged, richer).data, merged)
  for (const patch of [
    { tosafotStarred: ['4a.1'] },
    { noteMeta: { '4a.2': note } },
    { noteMeta: { '4a.1': { ...note, tags: [1] } } },
    { noteMeta: { ['__proto__']: note } },
  ]) {
    assert.throws(() => parseBackup(exportProgress({ ...copy, ...patch } as Progress)))
    assert.deepEqual(
      restoreProgress({ ...copy, ...patch }),
      'tosafotStarred' in patch ? { ...copy, tosafotStarred: [] } : copy,
    )
  }
})

test('Old split passages and new double-digit dapim survive the same v1 notebook round trip', () => {
  const data = {
    ...copy,
    current: '25b.20',
    done: ['4a.5-2', '5b.18', '6a.1', '10b.30', '11a.1', '15b.22', '16a.1', '24b.20', '25b.20'],
    notes: { '4a.1': 'שלי', '15b.22': 'ספר הזיכרונות', '25b.20': 'בני העיר' },
    tosafotNotes: { '4a.1.1': 'שאלה', '15b.10.1': 'לחזרה', '25b.11.1': 'הסבר בתוספות' },
    manualDafim: [2, 6, 15, 25],
  }
  assert.deepEqual(restoreProgress(data), data)
  assert.deepEqual(parseBackup(exportProgress(data)), data)
})

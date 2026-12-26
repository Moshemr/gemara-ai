import assert from 'node:assert/strict'
import test from 'node:test'
import { exportProgress, parseBackup, mergeBackup } from '../src/utils/backup.ts'
import { restoreProgress, storageKey, type Progress } from '../src/utils/state.ts'

const legacy = {
  current: '4a.5-2',
  saved: ['4a.2'],
  notes: { '4a.1': 'שלי' },
  done: ['4a.1'],
  review: ['4a.5-2'],
  size: 3,
  vowels: false,
  explain: false,
}
const copy: Progress = {
  ...legacy,
  tosafotDone: ['4a.1.1'],
  tosafotNotes: { '4a.1.1': 'שאלה על תוספות' },
}

test('Original notebooks and version 1 files still open and cannot erase new comment notes', () => {
  const backup = { app: 'gemara-haya.megillah', version: 1, data: legacy }
  const expected = { ...legacy, tosafotDone: [], tosafotNotes: {} }
  assert.equal(storageKey, 'gemara-haya.megillah.v1')
  assert.deepEqual(restoreProgress(legacy), expected)
  const restored = parseBackup(JSON.stringify(backup))
  assert.deepEqual(restored, expected)
  assert.deepEqual(parseBackup(exportProgress(restored)), expected)
  assert.deepEqual(mergeBackup(copy, restored), { data: copy, conflicts: 0 })
})

test('Local recovery keeps valid entries and separates step and comment identifiers', () => {
  assert.deepEqual(
    restoreProgress({
      ...copy,
      notes: { ...copy.notes, '4a.1.1': 'wrong category' },
      tosafotNotes: { ...copy.tosafotNotes, '4a.1': 'wrong category', '4a.2.1': false },
      tosafotDone: ['4a.1.1', '4a.1.1', '4a.1', null],
    }),
    copy,
  )
})

test('A full notebook round trips between origins', () => {
  assert.deepEqual(parseBackup(exportProgress(copy)), copy)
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

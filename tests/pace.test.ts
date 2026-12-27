import assert from 'node:assert/strict'
import test from 'node:test'
import type { Item } from '../src/account/types.ts'
import { steps } from '../src/data/megillah/lessons.ts'
import { studyPace } from '../src/features/pace.ts'

const sunday = new Date(2026, 11, 27, 12).getTime()
const day = 86400000
const mark = (field: Item['field'], key: string, updatedAt: number): Item => ({
  id: crypto.randomUUID(),
  field,
  key,
  value: true,
  updatedAt,
})

test('A daf counts once on completing the final amud, including steps from a previous week', () => {
  const parts = steps
    .filter((s) => s.ref.startsWith('4'))
    .map((s) => mark('done', s.id, s.id.startsWith('4a.') ? sunday - day : sunday))
  const stages = parts.filter((p) => p.updatedAt === sunday).length
  const totals = { stages, amudim: 1, dafim: 1, streak: 2 }
  assert.deepEqual(studyPace(parts, sunday), totals)
  assert.deepEqual(studyPace([...parts, mark('manualDafim', '4', sunday)], sunday), totals)
  assert.equal(studyPace(parts.slice(0, -1), sunday).dafim, 0)
})

test('Ignore undated imports, undone marks and non-study activity, but keep the most recent streak', () => {
  const items = [
    mark('done', '4a.1', 0),
    mark('tosafotDone', '4a.1.1', sunday),
    mark('manualDafim', '32', sunday + day),
    mark('review', '4a.1', sunday + 3 * day),
    { ...mark('done', '4a.2', sunday + 4 * day), value: null },
  ]
  assert.deepEqual(studyPace(items, sunday + 5 * day), { stages: 0, streak: 2, dafim: 1, amudim: 1 })
  assert.deepEqual(studyPace(items, sunday + 7 * day), { stages: 0, streak: 2, dafim: 0, amudim: 0 })
})

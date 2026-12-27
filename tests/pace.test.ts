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

// The civil dates below were verified against Hebcal @hebcal/core 6.17.2,
// HebrewCalendar.calendar({ year, il: false }) with flags.CHAG.
function acrossGap(before: string, after: string) {
  const start = new Date(before + 'T23:55:00').getTime()
  const end = new Date(after + 'T00:05:00').getTime()
  return studyPace([mark('done', '4a.1', start), mark('done', '4a.2', end)], end)
}

test('Shabbat bridges Friday and Sunday without inventing activity or extending weekly totals', () => {
  assert.deepEqual(acrossGap('2026-12-25', '2026-12-27'), {
    stages: 1,
    amudim: 0,
    dafim: 0,
    streak: 2,
  })
  assert.equal(acrossGap('2026-12-24', '2026-12-27').streak, 1)
  assert.equal(studyPace([], sunday).streak, 0)
})

test('Skip Yom Tov, including a second day abroad and adjacent Shabbat, across Hebrew leap years', () => {
  for (const [before, after] of [
    ['2024-04-22', '2024-04-25'], // Pesach I and II, leap year 5784
    ['2024-04-28', '2024-05-01'], // Pesach VII and VIII
    ['2024-10-02', '2024-10-06'], // Rosh Hashana and Shabbat
    ['2024-10-16', '2024-10-20'], // Sukkot and Shabbat
    ['2024-10-23', '2024-10-27'], // Shemini Atzeret, Simchat Torah and Shabbat
    ['2025-06-01', '2025-06-04'], // Shavuot
    ['2026-04-01', '2026-04-05'], // Pesach and Shabbat, ordinary year 5786
    ['2026-09-20', '2026-09-22'], // Yom Kippur
  ]) {
    assert.equal(acrossGap(before, after).streak, 2, before)
  }
  assert.equal(acrossGap('2024-04-24', '2024-04-26').streak, 1) // Chol HaMoed
})

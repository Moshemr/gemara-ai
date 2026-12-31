import assert from 'node:assert/strict'
import test from 'node:test'
import { lessons, steps, plain, pages, folios, pageName } from '../src/data/megillah/lessons.ts'
import data from '../src/data/megillah/texts.json' with { type: 'json' }
import { defaultOpinion, friday, sabbath, schedule } from '../src/data/megillah/calendar.ts'

test('The guided steps reproduce all 865 Sefaria segments and Rashi in order', () => {
  assert.equal(lessons.length, 194)
  assert.equal(steps.length, 867)
  assert.equal(new Set(steps.map((s) => s.id)).size, steps.length)
  assert.equal(steps.map((s) => s.before).join(''), data.prev)
  assert.deepEqual(steps.map((s) => s.after).filter(Boolean), [
    data.texts['6a.1'].source.split('. ')[0] + '.',
    data.texts['16a.1'].source.split('. ')[0] + '.',
    data.next,
  ])
  const refs = Object.keys(data.texts)
  assert.equal(refs.length, 865)
  assert.deepEqual(Array.from(new Set(steps.map((s) => s.ref))), refs)
  for (const [ref, { source, rashi }] of Object.entries(data.texts)) {
    const matches = steps.filter((s) => s.ref === ref)
    const reading = matches.map((s) => s.text).join(' ')
    const prefix = ref === '6a.1' ? steps[73].after : ref === '16a.1' ? steps[483].after : ''
    assert.equal([prefix, reading].filter(Boolean).join(' '), source, ref)
    assert.deepEqual(
      matches.flatMap((s) => s.comments),
      rashi,
      ref,
    )
  }
})
test('All questions have answers and all vocabulary keys occur as words in the reading', () => {
  for (const s of steps) {
    const tokens = s.text.split(' ').map((w) => plain(w).replace(/[^א-ת]/g, ''))
    assert.ok(s.question && s.answer && s.explanation && Object.entries(s.words).length)
    assert.equal(!!s.comments.length, !!s.rashiGuide, s.id)
    for (const term of Object.keys(s.words))
      assert.ok((' ' + tokens.join(' ') + ' ').includes(' ' + term + ' '), s.id + ' ' + term)
  }
})
test('Friday and Sabbath calendars preserve the two different Tanna Kamma opinions and exclude readings on Sabbath', () => {
  const days = (sat: boolean) =>
    (sat ? sabbath : friday).map((op) => op.days.map((n) => schedule(sat, n)))
  assert.deepEqual(days(false), [
    ['חמישי', 'חמישי', 'שישי'],
    ['חמישי', 'שישי', 'שישי'],
    ['חמישי', 'שישי', 'חמישי'],
    ['חמישי', 'שישי', 'שישי'],
  ])
  assert.deepEqual(days(true), [
    ['חמישי', 'שישי', 'ראשון'],
    ['חמישי', 'חמישי', 'ראשון'],
  ])
  for (const s of steps.filter((s) => ['friday', 'sabbath'].includes(s.lesson.visual))) {
    const sat = s.lesson.visual === 'sabbath'
    assert.ok((sat ? sabbath : friday)[defaultOpinion(sat, s.index)])
  }
})

test('Dapim 4–25 are consecutive and the boundary between 5a and 5b stays in the same lesson', () => {
  assert.deepEqual(
    folios,
    Array.from({ length: 22 }, (_, i) => String(i + 4)),
  )
  assert.deepEqual(
    pages.map(pageName),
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
    ].flatMap((n) => [n + ' ע״א', n + ' ע״ב']),
  )
  assert.deepEqual(
    steps.slice(36, 39).map((s) => s.id),
    ['4b.24', '5a.1', '5a.2'],
  )
  assert.deepEqual(
    steps.find((s) => s.id === '5b.1')!.lesson.steps.map((s) => s.id),
    ['5a.19', '5b.1', '5b.2'],
  )
  assert.equal(steps[73].id, '5b.18')
  assert.equal(plain(steps[73].after), 'ואישתכח כוותי.')
  assert.equal(steps[74].id, '6a.1')
  assert.equal(steps[483].id, '15b.22')
  assert.equal(plain(steps[483].after), 'ששמשי מוחק וגבריאל כותב.')
  assert.equal(steps[484].id, '16a.1')
  assert.equal(steps.at(-1)!.id, '25b.20')
  assert.equal(plain(steps.at(-1)!.after), 'יקחו ספרים.')
})

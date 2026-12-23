import assert from 'node:assert/strict'
import test from 'node:test'
import { lessons, steps, plain } from '../src/data/megillah/lessons.ts'
import data from '../src/data/megillah/texts.json' with { type: 'json' }
import { defaultOpinion, friday, sabbath, schedule } from '../src/data/megillah/calendar.ts'

test('The guided steps reproduce all 35 Sefaria segments and Rashi in order', () => {
  assert.equal(lessons.length, 9)
  assert.equal(steps.length, 37)
  assert.equal(new Set(steps.map((s) => s.id)).size, steps.length)
  assert.equal(steps.map((s) => s.before).join(''), data.prev)
  assert.equal(steps.map((s) => s.after).join(''), data.next)
  const refs = Object.keys(data.texts)
  assert.equal(refs.length, 35)
  assert.deepEqual(Array.from(new Set(steps.map((s) => s.ref))), refs)
  for (const [ref, { source, rashi }] of Object.entries(data.texts)) {
    const matches = steps.filter((s) => s.ref === ref)
    assert.equal(matches.map((s) => s.text).join(' '), source, ref)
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

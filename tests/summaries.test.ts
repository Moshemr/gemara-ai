import assert from 'node:assert/strict'
import test from 'node:test'
import { folios, lessons, steps } from '../src/data/megillah/lessons.ts'
import { dafPoints, lessonSummaries } from '../src/data/megillah/summaries.ts'

test('Each complete sugya has one summary and one original review question in source order', () => {
  const ids = lessons.map((lesson) => lesson.steps[0].id)
  assert.deepEqual(Object.keys(lessonSummaries), ids)
  assert.equal(ids.length, 21)
  assert.deepEqual(
    folios.map((daf) => ids.filter((id) => id.startsWith(daf)).length),
    [9, 12],
  )
  const questions = new Set(steps.map((step) => step.question))
  for (const [id, summary] of Object.entries(lessonSummaries)) {
    for (const field of ['question', 'conclusion', 'open', 'review', 'answer'] as const) {
      const value = summary[field]
      assert.ok(value.trim() && value === value.trim() && !value.includes('\n'), id + ' ' + field)
      assert.ok(value.length <= (field === 'review' ? 65 : 110), id + ' ' + field)
    }
    assert.ok(summary.question.endsWith('?') && summary.review.endsWith('?'), id)
    assert.notEqual(summary.question, summary.review, id)
    assert.ok(!questions.has(summary.review), id)
    questions.add(summary.review)
  }
})

test('Split segments and cross-amud lessons retain distinct identities and correct endings', () => {
  assert.match(lessonSummaries['4a.5-1'].question, /נשים/)
  assert.match(lessonSummaries['4a.5-2'].question, /שבת/)
  const crossings = lessons.filter(
    (lesson) => new Set(lesson.steps.map((step) => step.ref.split('.')[0])).size > 1,
  )
  assert.deepEqual(
    crossings.map(({ steps }) => [steps[0].id, steps.at(-1)?.id]),
    [
      ['4a.11', '4b.4'],
      ['5a.19', '5b.2'],
    ],
  )
  assert.match(lessonSummaries['4a.11'].conclusion, /מפני שהם מספקים/)
  assert.match(lessonSummaries['5a.19'].conclusion, /רבי אבא בר זבדא.*באותה שנה/)
  assert.match(lessonSummaries['4b.21'].open, /דף ה׳/)
  assert.match(lessonSummaries['5a.1'].conclusion, /סעודה.*בי״ד/)
})

test('Summaries retain separate arguments, unresolved alternatives and the continuation on daf 6', () => {
  assert.match(lessonSummaries['4b.7'].conclusion, /רבי .*י״ד.*רבי יוסי.*המוקפים/)
  assert.match(lessonSummaries['4b.18'].conclusion, /רבי .*לחמישי.*תנא קמא לשישי/)
  assert.match(lessonSummaries['5a.14'].conclusion, /רב אושעיא.*רבא.*רב אשי/)
  assert.match(lessonSummaries['5b.14'].open, /אינה מכריעה/)
  assert.match(lessonSummaries['5b.17'].open, /שתי המסורות/)
  assert.match(lessonSummaries['5b.18'].open, /בדף ו׳/)
})

test('Each daf closes with exactly five distinct, compact takeaways', () => {
  assert.deepEqual(Object.keys(dafPoints), folios)
  for (const daf of folios) {
    const points = dafPoints[daf]
    assert.equal(points.length, 5)
    assert.equal(new Set(points).size, 5)
    for (const text of points) {
      assert.ok(text.trim() && text.length <= 110 && !text.includes('\n'), text)
    }
  }
})

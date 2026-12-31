import assert from 'node:assert/strict'
import test from 'node:test'
import { folios, lessons, steps } from '../src/data/megillah/lessons.ts'
import { dafPoints, lessonSummaries } from '../src/data/megillah/summaries.ts'

test('Each complete sugya has one summary and one original review question in source order', () => {
  const ids = lessons.map((lesson) => lesson.steps[0].id)
  assert.deepEqual(Object.keys(lessonSummaries), ids)
  assert.equal(ids.length, 194)
  assert.deepEqual(
    folios.map((daf) => ids.filter((id) => id.startsWith(daf)).length),
    [9, 12, 9, 8, 6, 8, 9, 8, 8, 7, 7, 10, 14, 6, 12, 9, 7, 9, 9, 8, 9, 10],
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
      ['6a.18', '6b.2'],
      ['6b.23', '7a.2'],
      ['8a.16', '8b.5'],
      ['8b.19', '9a.1'],
      ['9a.12', '9b.3'],
      ['9b.18', '10a.1'],
      ['10a.9', '10b.3'],
      ['11a.23', '11b.5'],
      ['11b.12', '12a.5'],
      ['12a.16', '12b.1'],
      ['12b.16', '13a.2'],
      ['13a.24', '13b.6'],
      ['13b.22', '14a.3'],
      ['14a.21', '14b.4'],
      ['14b.10', '15a.3'],
      ['15a.22', '15b.2'],
      ['16a.24', '16b.1'],
      ['16b.20', '17a.8'],
      ['17a.17', '17b.7'],
      ['17b.16', '18a.2'],
      ['18a.30', '18b.5'],
      ['19a.20', '19b.2'],
      ['19b.13', '20a.3'],
      ['20a.11', '20b.1'],
      ['20b.15', '21a.2'],
      ['21a.18', '21b.2'],
      ['22a.24', '22b.3'],
      ['22b.16', '23a.1'],
      ['23a.11', '23b.1'],
      ['23b.17', '24a.4'],
      ['24a.14', '24b.1'],
      ['24b.20', '25a.6'],
      ['25a.18', '25b.4'],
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

test('Later explanations are distinguished from the words and rulings of the Mishnah', () => {
  assert.match(dafPoints['23'].join(' '), /המשנה.*שומת אדם.*רבי אבהו.*דמי עלי/)
  const tefillin = steps.find((entry) => entry.id === '24b.19')!
  assert.match(tefillin.explanation, /רב פפא.*אגוז.*אין .*להוכיח.*הריבוע/)
  assert.doesNotMatch(tefillin.explanation, /משום הסכנה/)
  assert.match(lessonSummaries['25a.14'].conclusion, /רב יוסף.*קלון.*המשנה.*מולך/)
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

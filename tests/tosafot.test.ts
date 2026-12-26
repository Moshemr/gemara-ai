import assert from 'node:assert/strict'
import test from 'node:test'
import { lessons, steps } from '../src/data/megillah/lessons.ts'
import originals from '../src/data/megillah/tosafot.json' with { type: 'json' }
import { tosafot, tosafotFor } from '../src/data/megillah/tosafot.ts'

// Sefaria's local Vilna Edition commentary references, in source order.
// Megillah 5b:15 also links to Tosafot on 3b:13:1, outside these four pages.
const expected = [
  '4a.1.1',
  '4a.2.1',
  '4a.5.1',
  '4a.5.2',
  '4a.5.3',
  '4a.5.4',
  '4a.6.1',
  '4a.8.1',
  '4b.21.1',
  '4b.21.2',
  '4b.23.1',
  '5a.2.1',
  '5a.14.1',
  '5b.1.1',
  '5b.1.2',
  '5b.3.1',
  '5b.4.1',
  '5b.11.1',
  '5b.12.1',
  '5b.12.2',
]

test('All 20 local Tosafot retain the entire Hebrew text and link to the exact source', () => {
  assert.deepEqual(Object.keys(originals), expected)
  assert.deepEqual(
    tosafot.map((t) => t.id),
    expected,
  )
  assert.equal(new Set(tosafot.map((t) => t.title)).size, expected.length)
  for (const t of tosafot) {
    assert.equal(t.text, originals[t.id as keyof typeof originals])
    assert.equal(t.url, 'https://www.sefaria.org/Tosafot_on_Megillah.' + t.id + '?lang=he')
    assert.ok(t.title.trim() && t.summary.trim(), t.id)
    assert.ok(t.title.length <= 40 && t.summary.length <= 150, t.id)
    if (t.question) assert.ok(t.question.endsWith('?') && (t.answer || t.rashi), t.id)
    if (t.answer) assert.ok(t.question, t.id)
    if (t.heading) assert.equal(t.heading, t.text.split('.')[0].trim(), t.id)
    assert.equal(Boolean(t.rashi), t.text.includes('רש"י'), t.id)
  }
  assert.deepEqual(
    tosafot.filter((t) => t.rashi).map((t) => t.id),
    ['5a.2.1', '5b.3.1'],
  )
})

test('Each comment is reachable exactly once in lesson order and belongs to its Gemara segment', () => {
  const ordered = steps.flatMap((step) => {
    const comments = tosafotFor(step.id)
    for (const t of comments) {
      assert.equal(t.stepId, step.id)
      assert.equal(t.id.slice(0, t.id.lastIndexOf('.')), step.ref)
    }
    return comments
  })
  assert.deepEqual(ordered, tosafot)
  assert.equal(new Set(ordered.map((t) => t.stepId)).size, 15)
  for (const id of ['4a.9-1', '4a.9-2', '4b.1', '5b.15', 'missing']) assert.deepEqual(tosafotFor(id), [])
})

test('The split at 4a:5 separates women, the liturgical addendum and the Shabbat teaching', () => {
  const women = tosafotFor('4a.5-1')
  assert.deepEqual(
    women.map((t) => t.id),
    ['4a.5.1', '4a.5.2', '4a.5.3'],
  )
  assert.equal(women[2].heading, undefined)
  assert.match(women[2].title, /הרחבה.*תפילות פורים/)
  assert.equal(women[2].recommended, false)
  assert.deepEqual(
    tosafot.filter((t) => !t.heading),
    [women[2]],
  )
  assert.deepEqual(
    tosafotFor('4a.5-2').map((t) => t.id),
    ['4a.5.4'],
  )
  assert.equal(tosafotFor('4a.5-2')[0].heading, 'פורים שחל להיות בשבת')
})

test('Identical and overlapping opening phrases do not collapse distinct commentaries', () => {
  const [carrying, circumcision] = tosafotFor('4b.21')
  assert.equal(carrying.heading, circumcision.heading)
  assert.notEqual(carrying.title, circumcision.title)
  assert.notEqual(carrying.text, circumcision.text)
  assert.deepEqual(
    tosafotFor('5b.12').map((t) => t.heading),
    ['ממעטין במשא ומתן', 'ממעטין'],
  )
})

test('Every lesson with Tosafot highlights one or two readings', () => {
  let covered = 0
  for (const lesson of lessons) {
    const comments = lesson.steps.flatMap((step) => tosafotFor(step.id))
    if (!comments.length) continue
    covered++
    const count = comments.filter((t) => t.recommended).length
    assert.ok(count === 1 || count === 2, lesson.title)
  }
  assert.equal(covered, 10)
})

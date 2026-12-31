import assert from 'node:assert/strict'
import test from 'node:test'
import { lessons, steps } from '../src/data/megillah/lessons.ts'
import originals from '../src/data/megillah/tosafot.json' with { type: 'json' }
import { tosafot, tosafotFor } from '../src/data/megillah/tosafot.ts'

// Sefaria's local Vilna Edition commentary references, in source order.
// Megillah 5b:15 also links to Tosafot on 3b:13:1, outside these pages.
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
  '6a.4.1',
  '6a.8.1',
  '6a.14.1',
  '6b.14.1',
  '6b.19.1',
  '6b.26.1',
  '7a.8.1',
  '7a.15.1',
  '7a.19.1',
  '7b.7.1',
  '7b.10.1',
  '7b.15.1',
  '7b.21.1',
  '8a.1.1',
  '8a.3.1',
  '8a.4.1',
  '8a.18.1',
  '8b.22.1',
  '9a.5.1',
  '9a.6.1',
  '9a.8.1',
  '9a.12.1',
  '9a.15.1',
  '9a.16.1',
  '9b.6.1',
  '9b.7.1',
  '9b.13.1',
  '9b.17.1',
  '10a.2.1',
  '10a.5.1',
  '10a.8.1',
  '10a.10.1',
  '10b.18.1',
  '10b.29.1',
  '11a.23.1',
  '12a.13.1',
  '12a.17.1',
  '12b.5.1',
  '12b.7.1',
  '12b.11.1',
  '13a.2.1',
  '13a.9.1',
  '13a.16.1',
  '13b.7.1',
  '13b.22.1',
  '14a.17.1',
  '14a.18.1',
  '14b.1.1',
  '14b.2.1',
  '14b.2.2',
  '14b.13.1',
  '15a.7.1',
  '15a.14.1',
  '15a.16.1',
  '15b.4.1',
  '15b.10.1',
  '16a.7.1',
  '16b.10.1',
  '16b.14.1',
  '16b.14.2',
  '17a.9.1',
  '17a.11.1',
  '17b.1.1',
  '17b.4.1',
  '17b.4.2',
  '17b.8.1',
  '17b.15.1',
  '18a.17.1',
  '18b.4.1',
  '18b.4.2',
  '18b.17.1',
  '19a.1.1',
  '19a.1.2',
  '19a.3.1',
  '19a.8.1',
  '19a.20.1',
  '19b.3.1',
  '19b.6.1',
  '19b.6.2',
  '19b.8.1',
  '19b.15.1',
  '20a.7.1',
  '20a.9.1',
  '20a.11.1',
  '20b.1.1',
  '20b.3.1',
  '20b.4.1',
  '20b.4.2',
  '20b.10.1',
  '20b.13.1',
  '20b.16.1',
  '21a.3.1',
  '21a.8.1',
  '21a.9.1',
  '21a.10.1',
  '21a.11.1',
  '21a.11.2',
  '21a.14.1',
  '21b.1.1',
  '21b.1.2',
  '21b.7.1',
  '21b.8.1',
  '22a.1.1',
  '22a.10.1',
  '22a.11.1',
  '22a.12.1',
  '22b.3.1',
  '22b.5.1',
  '22b.13.1',
  '22b.15.1',
  '22b.16.1',
  '23a.7.1',
  '23a.7.2',
  '23a.9.1',
  '23a.12.1',
  '23a.13.1',
  '23b.3.1',
  '23b.4.1',
  '23b.4.2',
  '23b.10.1',
  '23b.13.1',
  '23b.15.1',
  '23b.16.1',
  '24a.1.1',
  '24a.1.2',
  '24a.11.1',
  '24a.11.2',
  '24a.11.3',
  '24a.12.1',
  '24a.13.1',
  '24b.11.1',
  '24b.12.1',
  '24b.16.1',
  '24b.18.1',
  '25a.1.1',
  '25a.4.1',
  '25a.9.1',
  '25a.16.1',
  '25a.17.1',
  '25b.1.1',
  '25b.9.1',
  '25b.11.1',
  '25b.19.1',
  '25b.20.1',
]

test('All 164 local Tosafot retain the entire Hebrew text and link to the exact source', () => {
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
    if (t.id === '21a.10.1' || t.id === '21a.11.1') {
      assert.ok(t.heading?.includes('ואין מפטירין בנביא') && t.text.startsWith(t.heading), t.id)
    } else if (t.heading) assert.equal(t.heading, t.text.split(/ [–-]|\. /)[0].trim(), t.id)
  }
})

test('Rashi comparisons match the reviewed citations, including the Kuntres and standalone פ״ה', () => {
  // Keep the reviewed IDs explicit. An embedded פ"ה in ואפ"ה is not a citation.
  for (const t of tosafot) {
    const citesRashi = /רש"י|הקונטרס|(?:^|\s)פ"ה\s/.test(t.text)
    assert.equal(Boolean(t.rashi?.trim()), citesRashi, t.id)
  }
  assert.deepEqual(
    tosafot.filter((t) => t.rashi).map((t) => t.id),
    [
      '5a.2.1',
      '5b.3.1',
      '7b.21.1',
      '8a.18.1',
      '9a.5.1',
      '9a.12.1',
      '17b.4.1',
      '17b.8.1',
      '17b.15.1',
      '19a.1.1',
      '19a.8.1',
      '19a.20.1',
      '20a.7.1',
      '20b.1.1',
      '21b.1.1',
      '21b.1.2',
      '22a.10.1',
      '23a.7.2',
      '23a.13.1',
      '23b.4.2',
      '23b.15.1',
      '24a.11.2',
      '24a.12.1',
      '25a.16.1',
      '25b.11.1',
    ],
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
  assert.equal(new Set(ordered.map((t) => t.stepId)).size, 145)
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
    tosafot.filter((t) => !t.heading).map((t) => t.id),
    ['4a.5.3', '12b.11.1', '16b.14.2', '17a.9.1', '21a.9.1', '25b.9.1', '25b.19.1', '25b.20.1'],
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
    const headings = ['16b.14.2', '17a.9.1', '21a.9.1', '25b.9.1', '25b.19.1', '25b.20.1']
    if (comments.every((t) => headings.includes(t.id))) {
      assert.ok(comments.every((t) => !t.recommended))
      continue
    }
    covered++
    const count = comments.filter((t) => t.recommended).length
    assert.ok(count === 1 || count === 2, lesson.title)
  }
  assert.equal(covered, 103)
})

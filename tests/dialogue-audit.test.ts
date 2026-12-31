import assert from 'node:assert/strict'
import test from 'node:test'
import { steps, plain } from '../src/data/megillah/lessons.ts'
import { topicFor } from '../src/data/megillah/concepts.ts'
import { guideFor, turnKinds } from '../src/data/megillah/dialogue.ts'

function dialogue(id: string) {
  const step = steps.find((s) => s.id === id)
  assert.ok(step, id)
  const { turns } = guideFor(step)
  assert.equal(turns.map((turn) => turn.text).join(' '), step.text, id)
  return turns
}

test('David begins his reply at the end of 14a and continues at the start of 14b', () => {
  const [, first, objection, reply] = dialogue('14a.22')
  assert.equal(first.speaker, 'דוד')
  assert.match(plain(first.text), /^אמר לה: וכי מראין/)
  assert.equal(objection.speaker, 'אביגיל')
  assert.match(plain(objection.text), /דיני נפשות בלילה\?$/)
  assert.equal(reply.speaker, 'דוד')
  assert.equal(plain(reply.text), 'אמר לה:')
  const [continuation] = dialogue('14b.1')
  assert.equal(continuation.speaker, reply.speaker)
  assert.match(plain(continuation.text), /^מורד במלכות/)
})

test('The angels in the guise of men answer the king in 16a.20', () => {
  const reply = dialogue('16a.20').at(-1)!
  assert.equal(reply.speaker, 'מלאכי השרת בדמות אנשים')
  assert.equal(plain(reply.text), 'אמרו ליה: דפקדינן המן.')
})

test('The writing prohibition precedes the objection from Rabbi Meir in 18b.13', () => {
  const [rule, objection, example] = dialogue('18b.13')
  assert.match(rule.summary, /אסור לכתוב/)
  assert.match(plain(rule.text), /שלא מן הכתב\.$/)
  assert.equal(plain(objection.text), 'מיתיבי,')
  assert.match(example.summary, /רבי מאיר/)
})

test('An opening question has its own speaker, role and summary before the response', () => {
  const openings = [
    ['7b.15', 'הגמרא', 'קושיה', 'answer'],
    ['8a.8', 'הגמרא', 'בירור', 'answer'],
    ['8b.9', 'הגמרא', 'בירור', 'proposal'],
    ['12a.10', 'התלמידים', 'קושיה', 'answer'],
    ['13b.3', 'יעקב בדרשה', 'שאלה', 'answer'],
    ['19a.3', 'הגמרא', 'בירור', 'proof'],
  ]
  for (const [id, speaker, label, nextKind] of openings) {
    const [opening, response] = dialogue(id)
    assert.equal(opening.speaker, speaker, id)
    assert.equal(turnKinds[opening.kind], label, id)
    assert.match(opening.text, /\?$/, id)
    if (id === '13b.3') assert.match(opening.summary, /יעקב שואל את רחל/)
    else assert.match(opening.summary, /\?$/, id)
    assert.equal(response.kind, nextKind, id)
  }
})

test('The tentative interpretation in 8b.9 is distinct from the opening inquiry', () => {
  const step = steps.find((s) => s.id === '8b.9')!
  assert.match(topicFor(step, 'בירור')!.example, /מניין/)
  assert.match(topicFor(step, 'הבנה ראשונה')!.example, /וטהר/)
})

test('Megillah 21b.3 separates the local custom from the rule preceding a mitzvah', () => {
  const [custom, abaye, rule] = dialogue('21b.3')
  assert.equal(custom.speaker, 'המשנה')
  assert.match(custom.summary, /שאחרי הקריאה/)
  assert.equal(abaye.speaker, 'אביי')
  assert.equal(rule.speaker, 'רב יהודה')
  assert.equal(rule.about, 'בשם שמואל')
  assert.match(rule.summary, /מקדימים את הברכה/)
})

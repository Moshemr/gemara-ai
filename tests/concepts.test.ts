import assert from 'node:assert/strict'
import test from 'node:test'
import { steps, kinds } from '../src/data/megillah/lessons.ts'
import { topicsFor, topicFor } from '../src/data/megillah/concepts.ts'
import { guideFor, turnKinds } from '../src/data/megillah/dialogue.ts'

const step = (id: string) => steps.find((e) => e.id === id)!

test('All speakers, sources, reading roles and dictionary terms have local definitions and examples', () => {
  for (const entry of steps) {
    const topics = topicsFor(entry)
    assert.equal(new Set(topics.map((t) => t.name)).size, topics.length, entry.id)
    for (const topic of topics)
      assert.ok(topic.definition.trim() && topic.example.trim(), entry.id + ' ' + topic.name)
    for (const label of [kinds[entry.kind], ...Object.keys(entry.words)])
      assert.ok(topicFor(entry, label), entry.id + ' ' + label)
    for (const [i, turn] of guideFor(entry).turns.entries()) {
      const speaker = topicFor(entry, turn.speaker, i)
      assert.ok(speaker, entry.id + ' ' + turn.speaker)
      assert.equal(speaker.example, turn.summary, entry.id + ' ' + turn.speaker)
      assert.ok(topicFor(entry, turnKinds[turn.kind], i), entry.id + ' ' + turn.kind)
      if (turn.source) assert.ok(topicFor(entry, turn.source, i), entry.id + ' ' + turn.source)
    }
  }
})
test('Glossary distinguishes sages, speakers and the two conflicting anonymous opinions', () => {
  const study = step('4a.5-2')
  assert.match(topicFor(study, 'רבי יהושע בן לוי')!.definition, /אמורא/)
  assert.match(topicFor(study, 'מימרה')!.example, /רבי יהושע בן לוי/)
  assert.equal(topicFor(study, 'רבי'), undefined)
  const first = step('4b.8'),
    second = step('4b.13')
  assert.match(topicFor(first, 'רבי')!.definition, /יהודה הנשיא/)
  assert.match(topicFor(second, 'רבי יוסי')!.definition, /תנא/)
  assert.notEqual(topicFor(first, 'תנא קמא')!.example, topicFor(second, 'תנא קמא')!.example)
  assert.equal(topicFor(first, 'ברייתא א׳')!.name, topicFor(second, 'הברייתא')!.name)
  assert.match(topicFor(step('4b.16'), 'רבי יוסי')!.example, /המוקפים/)
  assert.match(topicFor(step('4b.20'), 'רב הונא')!.definition, /רבי חלבו/)
})

test('The local sage cards distinguish forms of address, incidents and chains of transmission', () => {
  const rabbi = topicFor(step('5b.2'), 'רבי', 1)!
  assert.match(rabbi.definition, /לא כך היה מעשה.*רבי אלעזר.*ואמר רבי.*רבי יהודה הנשיא/)
  assert.match(rabbi.example, /הצום/)
  for (const id of ['5b.8', '5b.11']) {
    const rav = topicFor(step(id), 'רב')!
    assert.match(rav.detail!, /ה׳ ע״א.*רב אסי.*ה׳ ע״ב.*פשתן/)
    assert.match(rav.example, /זרע|הזורע/)
  }
  assert.match(topicFor(step('4a.10'), 'רבי חלבו')!.detail!, /ד׳ ע״א.*עולא ביראה.*ד׳ ע״ב.*רב הונא/)
  for (const id of ['18b.11', '19a.19', '19a.20']) {
    const chelbo = topicFor(step(id), 'רבי חלבו')!
    assert.match(chelbo.definition, /בשם רב חמא בר גוריא בשם רב/)
    assert.doesNotMatch(chelbo.definition + (chelbo.detail ?? ''), /עולא ביראה|רב הונא/)
  }
})

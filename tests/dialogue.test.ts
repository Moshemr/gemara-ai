import assert from 'node:assert/strict'
import test from 'node:test'
import { steps, lessons, plain } from '../src/data/megillah/lessons.ts'
import { guideFor, turnKinds } from '../src/data/megillah/dialogue.ts'
import { friday, sabbath } from '../src/data/megillah/calendar.ts'

function turns(id: string) {
  const step = steps.find((s) => s.id === id)
  assert.ok(step, 'Missing step ' + id)
  return guideFor(step).turns
}

test('Every guided passage preserves vocalized words, dictionary links, and valid references', () => {
  for (const step of steps) {
    const guide = guideFor(step)
    assert.ok(guide.turns.length)
    assert.equal(guide.turns.map((t) => t.text).join(' '), step.text, step.id)
    const originalWords = step.text.split(' ').map((word) => plain(word).replace(/[^א-ת]/g, ''))
    const turnAtWord = guide.turns.flatMap((t, i) => t.text.split(' ').map(() => i))
    for (const term of Object.keys(step.words)) {
      const phrase = term.split(' ')
      originalWords.forEach((word, i) => {
        if (word === phrase[0] && phrase.every((part, k) => originalWords[i + k] === part))
          assert.equal(turnAtWord[i], turnAtWord[i + phrase.length - 1], step.id + ' splits ' + term)
      })
    }
    for (const t of guide.turns) {
      assert.ok(t.text.trim() && t.speaker.trim() && t.summary.trim() && turnKinds[t.kind], step.id)
      assert.equal(t.text.trim(), t.text)
      assert.ok(t.summary.length <= 105, step.id + ' needs a shorter summary')
      if (t.relatesTo) {
        assert.ok(
          steps.some((s) => s.id === t.relatesTo),
          step.id + ' refers to ' + t.relatesTo,
        )
        assert.notEqual(t.relatesTo, step.id)
      }
    }
  }
})

test('Focus questions belong to the whole sugya, even across a page boundary', () => {
  const questions = new Set<string>()
  for (const lesson of lessons) {
    const perLesson = new Set(steps.filter((e) => e.lesson === lesson).map((e) => guideFor(e).question))
    assert.equal(perLesson.size, 1)
    for (const q of perLesson) {
      assert.ok(q.endsWith('?'))
      questions.add(q)
    }
  }
  assert.equal(questions.size, lessons.length)
})

test('A quoted authority, a transmitter, the Gemara and a challenged view remain distinct', () => {
  assert.equal(turns('4a.1')[0].speaker, 'רבי יהושע בן לוי')
  assert.equal(turns('4a.5-2')[0].speaker, 'רבי יהושע בן לוי')
  assert.deepEqual(
    turns('4a.6').map((t) => t.speaker),
    ['הגמרא', 'הברייתא'],
  )
  assert.equal(turns('4a.6')[0].about, 'על רבי יהושע בן לוי')
  assert.ok(turns('4a.7').every((t) => t.speaker === 'הגמרא'))
  assert.equal(turns('4a.9-1')[0].speaker, 'בני הישיבה')
  assert.equal(turns('4a.9-2')[0].about, 'בשם רבי חייא בר אבא')
  assert.equal(turns('4a.10')[0].about, 'בשם עולא ביראה')
  assert.deepEqual(
    turns('4b.20').map((t) => t.speaker),
    ['הגמרא', 'רבי חלבו', 'הגמרא', 'הגמרא', 'הגמרא'],
  )
  assert.equal(turns('4b.20')[1].about, 'בשם רב הונא')
  assert.equal(turns('4b.20').at(-1)?.opinion, 1)
  assert.equal(turns('4b.21').at(-1)?.speaker, 'רבה')
  assert.equal(turns('4b.23')[0].speaker, 'רב יוסף')
})

test('Calendar opinions follow the active speaker and separate the two Friday baraitot', () => {
  for (const step of steps) {
    const visual = step.lesson.visual
    for (const t of guideFor(step).turns) {
      if (t.opinion === undefined) continue
      assert.ok(visual === 'friday' || visual === 'sabbath')
      const opinion = (visual === 'friday' ? friday : sabbath)[t.opinion]
      assert.ok(opinion, step.id)
      if (visual === 'friday') assert.equal(t.source, opinion.group)
      if (t.speaker !== 'הגמרא') assert.equal(t.speaker, opinion.name)
      else if (t.about) assert.ok(t.about.endsWith(opinion.name))
    }
  }
  assert.deepEqual(
    turns('4b.8').map((t) => t.opinion),
    [undefined, 0, 1],
  )
  assert.deepEqual(
    turns('4b.13').map((t) => t.opinion),
    [undefined, 2, 3],
  )
  assert.deepEqual(
    turns('4b.18').map((t) => t.opinion),
    [undefined, 0, 1],
  )
  for (const [opinion, id] of ['4b.10', '4b.12', '4b.15', '4b.17'].entries()) {
    const name = friday[opinion].name
    assert.deepEqual(
      turns(id).map((t) => [t.speaker, t.kind, t.about, t.opinion]),
      [
        ['הגמרא', 'question', 'על ' + name, opinion],
        ['הגמרא', 'answer', 'לשיטת ' + name, opinion],
      ],
    )
  }
})

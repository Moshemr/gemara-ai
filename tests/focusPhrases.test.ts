import assert from 'node:assert/strict'
import test from 'node:test'
import { sourceParts } from '../src/data/megillah/focusBreaks.ts'
import { focusPhrases } from '../src/data/megillah/focusPhrases.ts'
import { plain, steps } from '../src/data/megillah/lessons.ts'

const entry = (id: string) => steps.find((step) => step.id === id)!

test('Emergency continuations preserve each source piece, its original vowels and all context', () => {
  for (const step of steps) {
    const pieces = sourceParts(step)
    const source = pieces.flatMap((piece) => {
      const phrases = focusPhrases(step, piece)
      assert.equal(phrases.join(' '), piece.text, step.id)
      for (const phrase of phrases) {
        assert.ok(phrase.length > 0 && phrase.trim() === phrase, step.id)
        assert.doesNotMatch(phrase, /^[—,.:!?)]/)
      }
      return phrases
    })
    assert.equal(
      source.join(' '),
      [step.before, step.text, step.after].filter(Boolean).join(' '),
      step.id,
    )
  }
})

test('Reviewed phrases fit a narrow panel, keeping two slightly longer quotations intact', () => {
  const quotations: Record<string, string> = {
    '4a.2': '״ויבן (אסא את ערי הבצורות אשר ליהודה)״.',
    '5b.14': '״וערי מבצר הצדים צר וחמת רקת וכנרת״,',
  }
  for (const step of steps) {
    const phrases = sourceParts(step).flatMap((part) => focusPhrases(step, part).map(plain))
    if (quotations[step.id]) assert.ok(phrases.includes(quotations[step.id]), step.id)
    // Only two extended parentheses require continuation on narrow screens.
    const spans: Record<string, string[]> = {
      '21b.9': ['(רבי לוי אמר:', 'כנגד עשרה הילולין', 'שאמר דוד בספר תהלים.)'],
      '25a.5': ['(אתה חסת על', '״אותו ואת בנו״ —', 'אתה חוס ורחם עלינו.)'],
    }
    const span = spans[step.id] ?? []
    if (span.length) {
      const start = phrases.indexOf(span[0])
      assert.deepEqual(phrases.slice(start, start + span.length), span)
    }
    for (const phrase of phrases) {
      if (!span.includes(phrase))
        assert.equal(phrase.match(/\(/g)?.length, phrase.match(/\)/g)?.length, phrase)
      assert.equal(phrase.match(/\[/g)?.length, phrase.match(/\]/g)?.length, phrase)
      if (phrase === quotations[step.id]) continue
      assert.ok(phrase.length <= 35, step.id + ' ' + phrase)
      // Conservative approximation only. Actual wrapping is measured by the reader.
      const words = phrase.split(' ')
      const fits = words.some(
        (_, i) => words.slice(0, i).join(' ').length <= 18 && words.slice(i).join(' ').length <= 18,
      )
      assert.ok(fits, step.id + ' ' + phrase)
    }
  }
})

function occurrences(text: string, term: string) {
  const tokens = plain(text)
    .replace(/[^א-ת ]/g, '')
    .split(' ')
  const phrase = term.split(' ')
  return tokens.filter((_, i) => phrase.every((word, k) => tokens[i + k] === word)).length
}

test('Every occurrence of every dictionary term stays together, including repeated expressions', () => {
  for (const step of steps) {
    for (const piece of sourceParts(step)) {
      const phrases = focusPhrases(step, piece)
      for (const term of Object.keys(step.words)) {
        assert.equal(
          phrases.reduce((n, phrase) => n + occurrences(phrase, term), 0),
          occurrences(piece.text, term),
          step.id + ' ' + term,
        )
      }
    }
  }
})

test('The warning by Rabbah continues at the reviewed clauses of the same speech', () => {
  const step = entry('4b.21')
  const piece = sourceParts(step)[3]
  assert.equal(piece.turn, 2)
  assert.equal(piece.continuation, true)
  assert.deepEqual(focusPhrases(step, piece).map(plain), [
    'גזירה שמא יטלנה בידו',
    'וילך אצל בקי ללמוד,',
    'ויעבירנה ארבע אמות ברשות הרבים.',
  ])
})

test('No marks are inferred for short, changed or unreviewed source text', () => {
  const step = entry('4b.21')
  const [, question, , warning] = sourceParts(step)
  assert.deepEqual(focusPhrases(step, question), [question.text])
  const changed = { ...warning, text: warning.text + ' משפט נוסף, ללא סימון.' }
  assert.deepEqual(focusPhrases(step, changed), [changed.text])
  assert.deepEqual(focusPhrases(entry('4a.1'), warning), [warning.text])
})

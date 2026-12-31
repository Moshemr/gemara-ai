import assert from 'node:assert/strict'
import test from 'node:test'
import { guideFor } from '../src/data/megillah/dialogue.ts'
import { commentaryParts, sourceParts } from '../src/data/megillah/focusBreaks.ts'
import { plain, steps } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'

const entry = (id: string) => steps.find((e) => e.id === id)!

test('Focus preserves every source turn and its context, in order, with original vowels', () => {
  for (const step of steps) {
    const turns = guideFor(step).turns
    const parts = sourceParts(step)
    assert.deepEqual(
      [...new Set(parts.map((p) => p.turn))],
      turns.map((_, i) => i),
      step.id,
    )
    assert.equal(
      parts.map((p) => p.text).join(' '),
      [step.before, step.text, step.after].filter(Boolean).join(' '),
      step.id,
    )
    for (const [i, t] of turns.entries()) {
      const text = [i === 0 && step.before, t.text, i === turns.length - 1 && step.after]
        .filter(Boolean)
        .join(' ')
      const fragments = parts.filter((p) => p.turn === i)
      assert.equal(fragments.map((p) => p.text).join(' '), text, step.id)
      for (const [j, p] of fragments.entries()) {
        assert.ok(p.text && p.text.trim() === p.text, step.id)
        assert.equal(p.continuation, j > 0, step.id)
        if (j) assert.match(fragments[j - 1].text, /[.!?]$/, step.id)
      }
    }
    for (const [i, p] of parts.entries()) {
      if (i + 1 < parts.length && !/[.!?]$/.test(p.text)) assert.equal(p.join, true, step.id)
    }
  }
})

test('A premarked second sentence remains part of the same speech by Rabbah', () => {
  const pieces = sourceParts(entry('4b.21'))
  assert.deepEqual(
    pieces.map((p) => p.turn),
    [0, 1, 2, 2],
  )
  assert.match(plain(pieces[2].text), /במקרא מגילה\.$/)
  assert.match(plain(pieces[3].text), /^גזירה שמא יטלנה/)
  assert.equal(pieces[3].continuation, true)
})

test('Every glossary phrase is still selectable in its entirety after pagination', () => {
  for (const step of steps) {
    const parts = sourceParts(step).map(({ text }) =>
      plain(text)
        .replace(/[^א-ת ]/g, '')
        .split(' '),
    )
    for (const term of Object.keys(step.words)) {
      const phrase = term.split(' ')
      const present = parts.some((tokens) =>
        tokens.some((_, i) => phrase.every((word, k) => tokens[i + k] === word)),
      )
      assert.ok(present, step.id + ' ' + term)
    }
  }
})

test('Keep linked statements together where possible and never break on a dash, comma or word count', () => {
  const short = sourceParts(entry('4a.5-1'))
  assert.equal(short.length, 2)
  assert.equal(short[0].join, true)
  assert.equal(short[1].continuation, false)
  const long = sourceParts(entry('4b.14')).filter((p) => p.turn === 1)
  assert.equal(long.length, 1)
  assert.equal(long[0].text.split(' ').length, 31)
})

test('Rashi and Tosafot reading units are lossless and leave citations and headings intact', () => {
  const originals = [...steps.flatMap((s) => s.comments), ...tosafot.map((t) => t.text)]
  for (const text of originals) {
    const units = commentaryParts(text)
    assert.equal(units.join(' '), text)
    for (const unit of units) {
      assert.ok(unit && unit === unit.trim(), text)
      // Rashi 22b:3 contains a 55-word quotation in parentheses. Its short
      // references remain intact even when the quotation spans multiple parts.
      if (text.startsWith('ראשי חדשים -') && (unit.includes('(תוספות.') || unit.includes('ע"כ)'))) {
        assert.ok(unit.startsWith('ולעוה"ב הן') || unit.includes('(תוספות.'))
      } else assert.equal(unit.match(/\(/g)?.length, unit.match(/\)/g)?.length, unit)
      assert.equal(unit.match(/\[/g)?.length, unit.match(/\]/g)?.length, unit)
      assert.doesNotMatch(unit, /^[-.:]|-$/)
      if (unit.startsWith('[שעקר הר')) assert.ok(unit.endsWith('לכאן ולכאן]:'))
      else if (unit.startsWith("ולרב אשי מתני' מני"))
        assert.ok(unit.includes('ומפטיר אחד - ') && unit.split(' ').length <= 23)
      else assert.ok(unit.split(' ').length <= 20, unit)
    }
    if (text.includes(' - ')) assert.ok(units[0].includes(' - '), text)
  }
  for (const t of tosafot) {
    if (t.heading) assert.ok(commentaryParts(t.text)[0].startsWith(t.heading), t.id)
  }
})

test('Long liturgical addendum separates topics, not periods in references', () => {
  const text = tosafot.find((t) => t.id === '4a.5.3')!.text
  const units = commentaryParts(text)
  assert.ok(units.some((unit) => unit.includes('(ברכות לד.) לעולם לא ישאל')))
  assert.ok(units.some((unit) => unit.startsWith('ובליל י"ד')))
  assert.ok(units.some((unit) => unit.startsWith('ובשחר מתפלל')))
  assert.ok(units.some((unit) => unit.startsWith('וכן אין נופלים')))
  assert.deepEqual(commentaryParts('משפט חדש. עוד מראה מקום (ברכות לד.) ללא סימון'), [
    'משפט חדש. עוד מראה מקום (ברכות לד.) ללא סימון',
  ])
})

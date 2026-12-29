import assert from 'node:assert/strict'
import test from 'node:test'
import { steps, lessons, pages, folios } from '../src/data/megillah/lessons.ts'
import { brand, dedication, slogan } from '../src/brand.ts'
import { allTargets, targetFor, resolveTarget, origin } from '../src/utils/sharing.ts'

test('All public destinations are stable and return to the intended reading', () => {
  const targets = allTargets()
  assert.equal(targets.length, steps.length + lessons.length + pages.length + folios.length)
  assert.equal(new Set(targets.map((t) => t.url)).size, targets.length)
  for (const target of targets) {
    assert.equal(resolveTarget(target.path)?.entry.id, target.entry.id)
    assert.ok(target.entry.text.includes(target.quote.replace(/…$/, '')))
    assert.ok(target.explanation && target.quote && target.message.includes(target.quote))
    assert.ok(target.message.startsWith(`לומד גמרא צעד אחר צעד ב״${brand}״ — ${slogan}\n`))
    assert.ok(target.message.includes(dedication))
    assert.ok(target.message.includes('נוסח הגמרא מתוך ספריא'))
    assert.equal(target.message.split('https://').length, 2)
    assert.ok(target.message.endsWith(origin + target.path))
    assert.match(target.path, /^\/s\/megillah\/(step|lesson|page|daf)\/[a-b0-9-]+\/$/)
  }
  assert.equal(resolveTarget('/s/megillah/step/bad/'), undefined)
  assert.equal(resolveTarget('/'), undefined)
})

test('Split passages share independently and the cross-page lesson starts on 4a', () => {
  const sample = resolveTarget('/s/megillah/step/4a-5-2/')!
  assert.equal(sample.title, 'דרשה בפורים שחל בשבת')
  assert.match(sample.quote, /^פּוּרִים/)
  assert.equal(sample.entry.id, '4a.5-2')
  const other = resolveTarget('/s/megillah/step/4a-5-1/')!
  assert.notEqual(other.title, sample.title)
  const middle = steps.find((e) => e.id === '4b.3')!
  const lesson = targetFor('lesson', middle)
  assert.equal(lesson.entry.id, '4a.11')
  assert.ok(lesson.pageTitle.includes('ע״ב'))
  assert.equal(targetFor('page', middle).entry.id, '4b.1')
  assert.equal(targetFor('daf', middle).entry.id, '4a.1')
})

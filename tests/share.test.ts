import assert from 'node:assert/strict'
import test from 'node:test'
import { steps, lessons, pages, folios } from '../src/data/megillah/lessons.ts'
import { brand, dedication, slogan } from '../src/brand.ts'
import {
  allTargets,
  canonicalFor,
  indexTargets,
  targetFor,
  resolveTarget,
  shareMetadata,
  origin,
} from '../src/utils/sharing.ts'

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

test('Only single-step aliases share a canonical with their parent lesson', () => {
  const urls = new Set(indexTargets().map((t) => t.url))
  const single = lessons.filter((lesson) => lesson.steps.length === 1)
  assert.equal(urls.size, allTargets().length - single.length)
  for (const target of allTargets()) {
    const alias = target.scope === 'step' && target.entry.lesson.steps.length === 1
    const canonical = alias ? targetFor('lesson', target.entry).url : target.url
    assert.equal(canonicalFor(target), canonical)
    assert.equal(urls.has(canonical), true)
    assert.equal(urls.has(target.url), !alias)
  }
})

test('Every shared URL has a distinct title and description from that unit', () => {
  const targets = allTargets()
  const metadata = targets.map(shareMetadata)
  assert.equal(new Set(metadata.map((m) => m.title)).size, targets.length)
  assert.equal(new Set(metadata.map((m) => m.description)).size, targets.length)
  for (const target of targets) {
    const { title, description } = shareMetadata(target)
    assert.ok(title.includes(target.folio), target.path)
    if (target.scope === 'step') {
      assert.ok(title.includes(target.entry.title), target.path)
      assert.ok(description.includes(target.entry.question), target.path)
    }
  }
})

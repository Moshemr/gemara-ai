import assert from 'node:assert/strict'
import test from 'node:test'
import { consentVersion, optionalService, parseDecision } from '../src/consent.ts'

test('consent needs an explicit decision for both categories under the current policy', () => {
  const record = {
    decidedAt: '2024-01-01T00:00:00.000Z',
    version: consentVersion,
    analytics: false,
    marketing: true,
  }
  assert.deepEqual(parseDecision(JSON.stringify(record)), record)
  for (const invalid of [null, 'true', '{', '[]', '1', '{}']) {
    assert.equal(parseDecision(invalid), null)
  }
  for (const invalid of [
    { version: consentVersion - 1 },
    { decidedAt: 'invalid' },
    { analytics: 'false' },
    { marketing: undefined },
  ]) {
    assert.equal(parseDecision(JSON.stringify({ ...record, ...invalid })), null)
  }
})

test('each optional service starts once per opt-in and cleans up after withdrawal or a stale decision', () => {
  const calls: string[] = []
  const update = optionalService(
    'marketing',
    () => {
      calls.push('start')
      return () => calls.push('stop')
    },
    () => calls.push('clear'),
  )
  update(null)
  update({ marketing: false, analytics: true })
  assert.deepEqual(calls.splice(0), ['clear', 'clear'])
  update({ marketing: true, analytics: true })
  update({ marketing: true, analytics: false })
  update({ marketing: false, analytics: false })
  assert.deepEqual(calls.splice(0), ['start', 'stop', 'clear'])
  update({ marketing: true, analytics: false })
  update(null)
  assert.deepEqual(calls, ['start', 'stop', 'clear'])
})

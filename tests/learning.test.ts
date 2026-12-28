import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { consentVersion, guestKey } from '../src/consent.ts'
import { createLearning } from '../src/learning.ts'
import type { Item } from '../src/account/types.ts'

const optedIn = { analytics: true, marketing: false }
const optedOut = { analytics: false, marketing: true }

function browser(t: TestContext) {
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const requests: { path: string; init: RequestInit }[] = []
  const storage = new Map<string, string>()
  const doc = { hidden: false }
  const network = { onLine: true }
  const values = {
    document: doc,
    navigator: network,
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, value: string) => storage.set(k, value),
      removeItem: (k: string) => storage.delete(k),
    },
  }
  for (const [key, value] of Object.entries(values)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    requests.push({ path, init })
    return new Response(null, { status: 204 })
  })
  return {
    doc,
    network,
    requests,
    storage,
    minutes: (amount: number) => {
      now += amount * 60000
    },
  }
}

test('guest sessions start after consent and known identity, survive reload and expire after 30 idle minutes', (t) => {
  const { doc, network, requests, storage, minutes } = browser(t)
  const visit = createLearning()
  visit.consent(optedIn)
  visit.action('step_opened', '4a.1') // account lookup pending
  visit.setIdentity({})
  doc.hidden = true
  visit.action('step_opened', '4a.1')
  doc.hidden = false
  network.onLine = false
  visit.action('review_revealed', '4a.2')
  network.onLine = true
  assert.equal(requests.length, 0)
  assert.equal(storage.size, 0)
  visit.action('step_opened', '4a.1')
  visit.action('review_revealed', '4a.1')
  assert.deepEqual([...storage], [[guestKey, String(Date.now())]])
  assert.equal(requests.length, 1)
  const reopened = createLearning()
  reopened.setIdentity({})
  reopened.consent(optedIn)
  minutes(29)
  reopened.action('chavruta_joined')
  minutes(29)
  reopened.action('step_opened', '5a.1')
  assert.equal(requests.length, 1)
  minutes(30)
  reopened.guestSession()
  assert.equal(requests.length, 2)
  for (const { path, init } of requests) {
    assert.equal(path, '/api/guest-activity')
    assert.equal(init.body, undefined)
    assert.deepEqual(init.headers, { 'X-Learning-Consent': String(consentVersion) })
    assert.equal(init.referrerPolicy, 'no-referrer')
  }
  reopened.consent(optedOut)
  assert.equal(storage.size, 0)
  minutes(31)
  reopened.action('step_opened', '4a.1')
  assert.equal(requests.length, 2)
})

test('completion waits for acknowledged edits, excludes notebook content and discards queued work on revocation', (t) => {
  const { requests, storage } = browser(t)
  const visit = createLearning()
  visit.setIdentity({ csrf: 'proof' })
  const mark: Item = {
    id: crypto.randomUUID(),
    field: 'done',
    key: '4a.1',
    updatedAt: Date.now(),
    value: true,
  }
  const note: Item = {
    ...mark,
    field: 'notes',
    id: crypto.randomUUID(),
    value: { body: 'private', title: 'private', tags: [], pinned: false },
  }
  visit.marking([mark])
  visit.consent(optedIn)
  visit.synced([mark])
  assert.equal(requests.length, 0)
  visit.marking([mark, note])
  visit.consent(optedOut)
  visit.consent(optedIn)
  visit.synced([mark])
  assert.equal(requests.length, 0)
  visit.marking([mark, note])
  visit.synced([note, { ...mark, id: crypto.randomUUID() }])
  assert.equal(requests.length, 0)
  visit.synced([mark, note])
  visit.synced([mark])
  assert.equal(requests.length, 1)
  const { path, init } = requests[0]
  assert.equal(path, '/api/learning-events')
  assert.equal(new Headers(init.headers).get('X-CSRF-Token'), 'proof')
  assert.deepEqual(JSON.parse(String(init.body)), [
    { id: mark.id, kind: 'step_completed', key: '4a.1', at: mark.updatedAt },
  ])
  visit.action('review_revealed', '5a.3')
  visit.action('chavruta_created')
  assert.deepEqual(
    requests.slice(1).map(({ init }) => JSON.parse(String(init.body))[0].kind),
    ['review_revealed', 'chavruta_created'],
  )
  assert.equal(storage.size, 0)
  visit.consent(null)
  assert.equal(init.signal?.aborted, true)
})

test('only account events retry a failed request and retain their original id', async (t) => {
  browser(t)
  const visit = createLearning()
  const sent: RequestInit[] = []
  t.mock.method(globalThis, 'fetch', async (_path: string, init: RequestInit) => {
    sent.push(init)
    throw new Error('lost response')
  })
  visit.setIdentity({})
  visit.consent(optedIn)
  visit.action('step_opened', '4a.1')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(sent.length, 1)
  visit.setIdentity({ csrf: 'proof' })
  visit.action('step_opened', '4a.1')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(sent.length, 3)
  assert.equal(sent[1].body, sent[2].body)
  assert.match(JSON.parse(String(sent[1].body))[0].id, /^[\da-f-]{36}$/)
})

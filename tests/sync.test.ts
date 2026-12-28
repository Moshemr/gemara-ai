import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { initial, resetProgress, startedKey, storageKey, type Progress } from '../src/utils/state.ts'
import { parseBackup } from '../src/utils/backup.ts'
import { batch, changed, nameOf, preview, progress } from '../src/account/records.ts'
import { connect, type AccountState } from '../src/account/session.ts'
import type { Item, Snapshot } from '../src/account/types.ts'

const guest: Progress = {
  ...initial,
  current: '4b.1',
  size: 2,
  focusSize: 0,
  vowels: false,
  explain: false,
  mode: 'guided',
  notes: { '4a.1': 'מילה' },
  noteMeta: { '4a.1': { updatedAt: 25, title: 'פירוש', tags: ['שאלה'], pinned: true } },
  done: ['4a.1'],
  review: ['4a.1'],
  unclear: ['4a.2'],
  saved: ['4a.1'],
  manualDafim: [2, 32],
  tosafotNotes: { '4a.1.1': 'עוד שאלה' },
  tosafotDone: ['4a.2.1'],
  tosafotStarred: ['4a.1.1'],
  tosafotUnclear: ['4a.1.1'],
}

test('record projection preserves all backup fields and never dates a completion from an adjacent note', () => {
  const records = changed(initial, guest, 100, true)
  assert.equal(new Set(records.map((r) => r.id)).size, records.length)
  assert.equal(new Set(records.map(nameOf)).size, records.length)
  for (const row of records) assert.equal(row.updatedAt, row.field === 'notes' ? 25 : 0)
  const state = progress(records)
  assert.deepEqual(state, {
    ...guest,
    noteMeta: {
      ...guest.noteMeta,
      '4a.1.1': {
        updatedAt: 0,
        title: '',
        tags: [],
        pinned: false,
      },
    },
  })
  assert.deepEqual(changed(state, guest, 101), [])
  const undo = changed(state, { ...state, notes: {}, unclear: [], manualDafim: [32] }, 120)
  assert.deepEqual(undo.map(nameOf).sort(), ['manualDafim:2', 'notes:4a.1', 'unclear:4a.2'])
  assert.ok(undo.every((r) => r.value === null && r.updatedAt === 120))
  assert.deepEqual(progress(records, undo).notes, {})
  assert.deepEqual(progress(undo, records).notes, {})
  assert.deepEqual(progress(records, undo).tosafotNotes, guest.tosafotNotes)
})

test('preview keeps account position, focus size and deletions, UTF-8 batches fit the API limit', () => {
  const account = changed(guest, { ...guest, current: '5a.1', focusSize: 3, notes: {} }, 1)
  const result = progress(preview(account, changed(initial, guest, 100, true)))
  assert.equal(result.current, '5a.1')
  assert.equal(result.focusSize, 3)
  assert.deepEqual(result.notes, {})
  assert.deepEqual(result.saved, guest.saved)
  const big = changed(
    initial,
    { ...initial, notes: { '4b.1': 'א'.repeat(460000), '4b.2': 'ב'.repeat(460000) } },
    22,
  )
  assert.deepEqual(batch(big), big.slice(0, 1))
  assert.ok(new TextEncoder().encode(JSON.stringify({ items: batch(big) })).length < 1800000)
})

function profile(userId = 'a', items: Item[] = [], revision = 0): Snapshot {
  return {
    userId,
    items,
    revision,
    csrf: 'secret-' + userId,
    email: userId + '@example.org',
    avatarUrl: null,
    settings: {
      displayName: userId,
      paceType: 'none',
      paceTarget: 1,
      newsletter: false,
      reminders: false,
      days: [],
      time: '18:00',
    },
  }
}

// Isolate the same storage and lifecycle events the browser exposes. No real
// timers or network calls are needed to exercise retries and concurrent edits.
function browser(t: TestContext) {
  const entries: Record<string, string> = {}
  const storage = Object.create({
    getItem: (key: string) => entries[key] ?? null,
    setItem: (key: string, value: string) => {
      entries[key] = value
    },
    removeItem: (key: string) => {
      delete entries[key]
    },
  }) as Storage
  const win = Object.assign(new EventTarget(), { setTimeout: () => 0 })
  const location = {
    pathname: '/learn/',
    hash: '#account=new',
    replaced: '',
    replace: (path: string) => {
      location.replaced = path
    },
    reloads: 0,
    reload: () => {
      location.reloads++
    },
  }
  const downloads: Blob[] = []
  t.mock.method(URL, 'createObjectURL', (value: Blob) => {
    downloads.push(value)
    return 'blob:test'
  })
  const values = {
    window: win,
    document: Object.assign(new EventTarget(), {
      body: { append() {} },
      createElement: () => ({ click() {}, remove() {} }),
    }),
    location,
    history: {
      replaceState: (_: unknown, title: string, path: string) => {
        const url = new URL(path, 'https://test.invalid')
        location.pathname = url.pathname
        location.hash = url.hash
      },
    },
    localStorage: new Proxy(storage, {
      ownKeys: () => Object.keys(entries),
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    }),
  }
  const stops: Array<() => void> = []
  t.after(() => stops.forEach((stop) => stop()))
  for (const [key, value] of Object.entries(values)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  let page: AccountState
  const start = (data = profile()) => {
    const stop = connect(data, false, (state) => {
      page = state
    })
    stops.push(stop)
    return stop
  }
  const sync = async () => {
    win.dispatchEvent(new Event('online'))
    await new Promise((resolve) => setImmediate(resolve))
  }
  return { entries, start, sync, location, downloads, read: () => page }
}

test('a failed merge retries the same IDs only for its original user and never erases a modified guest', async (t) => {
  const { entries, start, sync, location, read } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  const attempts: Item[][] = []
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    assert.equal(path, '/api/merge')
    const { items } = JSON.parse(String(options.body))
    attempts.push(items)
    return attempts.length === 1
      ? new Response(null, { status: 503 })
      : Response.json(profile('a', items, 1))
  })
  const stop = start()
  const choice = read().personal.merge!
  assert.deepEqual(choice.guest, guest)
  assert.deepEqual(read().state.notes, {})
  assert.equal(location.hash, '#account=new')
  assert.equal(attempts.length, 0)
  await choice.accept()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(location.hash, '')
  assert.equal(read().personal.merge, undefined)
  assert.equal(attempts.length, 1)
  assert.equal(entries[storageKey], JSON.stringify(guest))
  assert.ok(!JSON.stringify(entries).includes('secret-a'))
  stop()
  location.hash = '#account=returning'
  const other = start(profile('b'))
  assert.deepEqual(read().state.notes, {})
  assert.equal(read().personal.merge, undefined)
  assert.equal(read().personal.downloadGuestBackup, undefined)
  other()
  entries[storageKey] = JSON.stringify({ ...guest, notes: { '4a.1': 'חדש' } })
  start()
  await sync()
  assert.equal(attempts.length, 2)
  assert.deepEqual(attempts[1], attempts[0])
  assert.equal(JSON.parse(entries[storageKey]).notes['4a.1'], 'חדש')
  assert.ok(!Object.keys(entries).some((key) => key.endsWith('.merge')))
  assert.ok(read().personal.syncStatus.includes('מוזג'))
})

test('a delayed acknowledgement never drops a newer edit and settings include simultaneous remote changes', async (t) => {
  const { start, sync, read, entries } = browser(t)
  const writes: Item[][] = []
  let resume!: () => void
  const delayed = new Promise<void>((resolve) => {
    resume = resolve
  })
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    if (path === '/api/settings')
      return Response.json(
        profile('a', [...writes[1], ...changed(initial, { ...initial, done: ['4a.2'] }, 100)], 3),
      )
    assert.equal(path, '/api/progress')
    const { items } = JSON.parse(String(options.body))
    writes.push(items)
    if (writes.length === 1) await delayed
    return Response.json(profile('a', items, writes.length))
  })
  start()
  read().change({ notes: { '4a.1': 'א' } })
  await sync()
  read().change({ notes: { '4a.1': 'ב' } })
  resume()
  await sync()
  assert.equal(writes.length, 2)
  assert.deepEqual(read().state.notes, { '4a.1': 'ב' })
  assert.ok(!Object.keys(entries).some((key) => key.includes('.pending.')))
  await read().personal.save(read().personal.profile.settings)
  assert.deepEqual(read().state.done, ['4a.2'])
  assert.deepEqual(read().state.notes, { '4a.1': 'ב' })
})

test('unsent edits are scoped by user, recovered on reload, and cleared only after success', async (t) => {
  const { start, sync, read, entries, location } = browser(t)
  const sent: Item[][] = []
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    if (path === '/auth/logout') return new Response(null, { status: 204 })
    const { items } = JSON.parse(String(options.body))
    sent.push(items)
    return sent.length === 1
      ? new Response(null, { status: 503 })
      : Response.json(profile('a', items, 1))
  })
  const stop = start()
  read().change({ notes: { '4a.1': 'א' } })
  await sync()
  stop()
  const other = start(profile('b'))
  assert.deepEqual(read().state.notes, {})
  other()
  start()
  assert.deepEqual(read().state.notes, { '4a.1': 'א' })
  await sync()
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[0], sent[1])
  assert.ok(!Object.keys(entries).some((key) => key.includes('.pending.')))
  entries[storageKey] = 'guest'
  entries['unrelated'] = 'keep'
  await read().personal.logout(true)
  assert.equal(location.pathname, '/learn/')
  assert.equal(entries[storageKey], 'guest')
  assert.equal(entries.unrelated, 'keep')
})

test('a revoked session replaces the document even on the existing /learn/ path', async (t) => {
  const { start, sync, location } = browser(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  start()
  await sync()
  assert.equal(location.hash, '#account=expired')
  assert.equal(location.reloads, 1)
})

test('quota errors preserve the guest and reject backup import before replacing any account data', async (t) => {
  const { start, entries, read } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  Object.preventExtensions(entries)
  start()
  assert.ok(read().error)
  assert.equal(entries[storageKey], JSON.stringify(guest))
  await assert.rejects(read().personal.merge!.accept(), /המיזוג לא התחיל/)
  assert.equal(entries[storageKey], JSON.stringify(guest))
  assert.equal(read().change(guest, 'import'), false)
  assert.deepEqual(read().state.notes, {})
})

test('failed uploads cannot prevent logout on a shared device, pending work remains scoped', async (t) => {
  const { start, read, entries, location } = browser(t)
  t.mock.method(
    globalThis,
    'fetch',
    async (path: string) => new Response(null, { status: path === '/auth/logout' ? 204 : 503 }),
  )
  start()
  read().change({ done: ['4a.1'] })
  await read().personal.logout(false)
  assert.equal(location.reloads, 1)
  assert.ok(Object.keys(entries).some((key) => key.startsWith(storageKey + '.account.a.pending.')))
  assert.equal(entries[storageKey], undefined)
})

test('account reset queues only completion tombstones and the starting position, backup restores them', async (t) => {
  const { start, read, entries, sync } = browser(t)
  entries[startedKey] = 'yes'
  const source = changed(initial, guest, 25)
  const before = progress(source)
  const writes: Item[][] = []
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    assert.equal(path, '/api/progress')
    const { items } = JSON.parse(String(options.body))
    writes.push(items)
    return Response.json(profile('a', [...source, ...items], writes.length))
  })
  start(profile('a', source))
  assert.equal(read().change.account, true)
  assert.equal(read().change({}, 'reset'), true)
  assert.deepEqual(read().state, resetProgress(before))
  assert.equal(entries[startedKey], undefined)
  await sync()
  assert.deepEqual(writes[0].map(nameOf).sort(), [
    'current:',
    'done:4a.1',
    'manualDafim:2',
    'manualDafim:32',
    'tosafotDone:4a.2.1',
  ])
  assert.ok(
    writes[0].every((item) => item.value === (item.field === 'current' ? initial.current : null)),
  )
  assert.deepEqual(read().state, resetProgress(before))
  assert.equal(read().change(before, 'import'), true)
  await sync()
  assert.deepEqual(read().state, before)
})

test('unreadable guest data is preserved without uploading partial notes or resetting a full journal', async (t) => {
  const { start, read, entries, sync } = browser(t)
  const raw = JSON.stringify({ ...guest, done: ['4a.1', 'unknown'] })
  entries[storageKey] = raw
  entries[startedKey] = 'yes'
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('X-Study-Revision'), '0')
    paths.push(path)
    return new Response(null, { status: 204 })
  })
  start(profile('a', changed(initial, { ...initial, done: ['4a.2'] }, 30)))
  await sync()
  assert.deepEqual(paths, ['/api/me'])
  assert.equal(entries[storageKey], raw)
  assert.deepEqual(read().state.notes, {})
  Object.preventExtensions(entries)
  assert.equal(read().change({}, 'reset'), false)
  assert.deepEqual(read().state.done, ['4a.2'])
  assert.equal(entries[startedKey], 'yes')
})

test('approval stores a restorable v1 backup before upload, available only to this account', async (t) => {
  const { entries, start, read, downloads } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  const archive = storageKey + '.account.a.guest'
  let savedBeforePost = false
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    if (path === '/auth/logout') return new Response(null, { status: 204 })
    savedBeforePost = !!entries[archive]
    const { items } = JSON.parse(String(options.body))
    return Response.json(profile('a', items, 1))
  })
  const stop = start()
  const choice = read().personal.merge!
  assert.equal(choice.done, 1)
  assert.equal(choice.notes, 2)
  choice.download()
  assert.equal(entries[archive], undefined)
  assert.deepEqual(parseBackup(await downloads[0].text()), guest)
  await choice.accept()
  await new Promise((resolve) => setImmediate(resolve))
  assert.ok(savedBeforePost)
  assert.deepEqual(parseBackup(entries[archive]), guest)
  assert.equal(entries[storageKey], undefined)
  assert.equal(read().personal.merge, undefined)
  read().personal.downloadGuestBackup!()
  assert.deepEqual(parseBackup(await downloads[1].text()), guest)
  stop()
  const other = start(profile('b'))
  assert.equal(read().personal.downloadGuestBackup, undefined)
  other()
  start()
  read().personal.downloadGuestBackup!()
  assert.deepEqual(parseBackup(await downloads[2].text()), guest)
  await read().personal.logout(true)
  assert.equal(entries[archive], undefined)
})

test('skip stays local through refresh and logout; a later login requires its own choice', async (t) => {
  const { entries, start, read, sync, location } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    calls.push(path)
    return new Response(null, { status: 204 })
  })
  const stop = start()
  await sync()
  const choice = read().personal.merge!
  choice.skip()
  assert.equal(location.hash, '')
  assert.equal(read().personal.merge, undefined)
  await assert.rejects(choice.accept())
  stop()
  start()
  await sync()
  assert.equal(read().personal.merge, undefined)
  assert.deepEqual(read().state.notes, {})
  await read().personal.logout(false)
  location.hash = '#account=returning'
  start(profile('b'))
  assert.equal(read().personal.merge!.notes, 2)
  assert.equal(read().personal.downloadGuestBackup, undefined)
  assert.deepEqual(read().state.notes, {})
  read().personal.merge!.skip()
  await sync()
  assert.equal(location.hash, '')
  assert.equal(entries[storageKey], JSON.stringify(guest))
  assert.ok(calls.every((path) => path === '/api/me' || path === '/auth/logout'))
  assert.ok(!Object.keys(entries).some((key) => key.endsWith('.guest') || key.endsWith('.merge')))
})

test('switch account revokes the session before reopening the Google chooser, preserving the guest', async (t) => {
  const { entries, start, read, location } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    paths.push(options.method + ' ' + path)
    return new Response(null, { status: 204 })
  })
  start()
  await read().personal.merge!.switchAccount()
  assert.deepEqual(paths, ['POST /auth/logout'])
  assert.match(location.replaced, /^\/auth\/google\/start\?/)
  assert.equal(entries[storageKey], JSON.stringify(guest))
})

test('a pre-consent receipt or a changed notebook never authorizes an upload', async (t) => {
  const { entries, start, read, sync } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  const legacy = changed(initial, guest, 30, true)
  entries[storageKey + '.account.a.merge'] = legacy[0].id
  entries[storageKey + '.account.a.guest'] = JSON.stringify(legacy)
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    calls.push(path)
    return new Response(null, { status: 204 })
  })
  start()
  await sync()
  const stale = read().personal.merge!
  entries[storageKey] = JSON.stringify({ ...guest, done: ['4a.1', '4a.2'] })
  await assert.rejects(stale.accept(), /השתנו/)
  assert.equal(read().personal.merge!.done, 2)
  assert.notEqual(read().personal.merge, stale)
  await assert.rejects(stale.accept())
  await sync()
  assert.ok(calls.every((path) => path === '/api/me'))
})

test('a login or merge started elsewhere invalidates stale actions before the storage event', async (t) => {
  const { entries, start, read, location } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  start()
  const choice = read().personal.merge!
  const otherMerge = storageKey + '.account.b.merge'
  entries[otherMerge] = '{"owner":"b"}'
  await assert.rejects(choice.accept(), /בלשונית אחרת/)
  delete entries[otherMerge]
  entries[storageKey + '.account.session'] = 'different'
  await assert.rejects(choice.accept(), /פג תוקף/)
  assert.equal(location.reloads, 1)
  assert.equal(entries[storageKey], JSON.stringify(guest))
  assert.equal(entries[storageKey + '.account.a.guest'], undefined)
})

test('logout-and-clear keeps a separate guest notebook and discards only this account’s local copies', async (t) => {
  const { entries, start, read } = browser(t)
  entries[storageKey] = JSON.stringify(guest)
  entries[storageKey + '.account.a.guest'] = 'a'
  entries[storageKey + '.account.b.guest'] = 'b'
  t.mock.method(
    globalThis,
    'fetch',
    async (path: string) => new Response(null, { status: path === '/auth/logout' ? 204 : 503 }),
  )
  start()
  read().personal.merge!.skip()
  await read().personal.logout(true)
  assert.equal(entries[storageKey], JSON.stringify(guest))
  assert.equal(entries[storageKey + '.account.a.guest'], undefined)
  assert.equal(entries[storageKey + '.account.b.guest'], 'b')
})

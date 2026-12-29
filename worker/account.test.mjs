import { batch } from '../src/account/records.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { migrate } from '../tests/google.mjs'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { account } from './account.ts'
import { turnCounts, parentSteps } from './catalog.ts'

async function setup(t) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: 'account',
          modules: true,
          script: 'export default { fetch() { return new Response() } }',
          compatibilityDate: '2026-12-17',
          d1Databases: ['DB'],
        },
      ],
    }),
  )
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await migrate(db)
  for (const id of ['a', 'b']) {
    await db
      .prepare(
        `INSERT INTO users (id, google_sub, email, display_name, created_at, last_login_at)
      VALUES (?1, ?1, ?1||'@example.org', ?1, 10, 15)`,
      )
      .bind(id)
      .run()
    await db
      .prepare(
        'INSERT INTO sessions(id_hash,user_id,expires_at,created_at,user_agent_hash) VALUES (?, ?, 100000, 0, ?)',
      )
      .bind('secret-' + id, id, 'ua')
      .run()
  }

  const call = (user, method, path, data, csrf = user, headers = {}) =>
    account(
      new Request('https://test.invalid/api/' + path, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, ...headers },
        body: JSON.stringify(data),
      }),
      db,
      user,
      user,
    )
  const json = async (...args) => {
    const response = await call(...args)
    assert.equal(response.status, 200)
    return response.json()
  }
  return { db, call, json }
}

const item = (field, key, value = true, updatedAt = 10) => ({
  id: crypto.randomUUID(),
  field,
  key,
  value,
  updatedAt,
})
const note = (body) => ({ title: 'שאלה', body, pinned: true, tags: ['חזרה'] })

test('D1 import is atomic and idempotent, tombstones survive stale guests and edits retain history', async (t) => {
  const { call, json } = await setup(t)
  const first = item('notes', '4a.5-1', note('ראשונה'))
  const initial = [
    item('current', '', '4a.5-1'),
    item('size', '', 2),
    item('vowels', '', false),
    first,
    item('done', '4a.5-1'),
    item('unclear', '4b.1'),
    item('tosafotStarred', '4a.5.1'),
  ]
  const imported = await json('a', 'POST', 'merge', { items: initial })
  assert.deepEqual(await json('a', 'POST', 'merge', { items: initial }), imported)
  for (const row of initial)
    assert.deepEqual(
      imported.items.find((e) => e.id === row.id),
      row,
    )
  assert.equal(
    (await call('a', 'GET', 'me', undefined, 'a', { 'X-Study-Revision': String(imported.revision) }))
      .status,
    204,
  )
  assert.equal((await call('a', 'GET', 'me?revision=' + imported.revision)).status, 204)
  assert.equal(
    (await call('a', 'GET', 'me?revision=' + imported.revision, undefined, 'old')).status,
    200,
  )

  const newer = { ...first, value: note('אחרונה'), updatedAt: 50 }
  const middle = { ...first, value: note('אמצע'), updatedAt: 30 }
  const edits = [newer, item('unclear', '4b.1', null, 35), item('done', '4a.1')]
  const changed = await json('a', 'POST', 'progress', { items: edits })
  assert.ok(changed.revision > imported.revision)
  const late = await json('a', 'POST', 'merge', {
    items: [
      middle,
      item('current', '', '5b.1', 40),
      item('unclear', '4b.1', true, 40),
      item('done', '4b.3'),
    ],
  })
  assert.deepEqual(
    late.items.find((e) => e.field === 'notes'),
    newer,
  )
  assert.equal(late.items.find((e) => e.field === 'current').value, '4a.5-1')
  assert.equal(late.items.find((e) => e.field === 'unclear').value, null)
  assert.equal(late.items.filter((e) => e.field === 'done').length, 3)
  assert.deepEqual((await json('a', 'GET', 'export')).history, [first, middle])

  const deleted = { ...newer, value: null, updatedAt: 60 }
  await json('a', 'POST', 'progress', { items: [deleted] })
  await json('a', 'POST', 'progress', { items: [newer] })
  const result = await json('a', 'POST', 'merge', { items: [{ ...newer, updatedAt: 100 }] })
  assert.deepEqual(
    result.items.find((e) => e.field === 'notes'),
    deleted,
  )
  assert.deepEqual((await json('a', 'GET', 'notes')).items, [])
  const concurrent = [item('notes', '4b.2', note('א'), 100), item('notes', '4b.2', note('ב'), 100)]
  await Promise.all(concurrent.map((entry) => json('a', 'POST', 'progress', { items: [entry] })))
  const [loser, winner] = concurrent.sort((a, b) => (a.id < b.id ? -1 : 1))
  assert.deepEqual((await json('a', 'GET', 'notes')).items, [winner])
  assert.deepEqual(
    (await json('a', 'GET', 'export')).history.filter((r) => r.key === '4b.2'),
    [loser],
  )
})

test('D1 accepts a full notebook above SQL parameter limits and rejects malformed batches as a whole', async (t) => {
  const { call, json } = await setup(t)
  const items = [
    ...Object.keys(turnCounts).flatMap((key) => [
      item('done', key),
      item('saved', key),
      item('notes', key, note('הערה')),
    ]),
    ...Object.keys(parentSteps).map((key) => item('tosafotNotes', key, note('תוספות'))),
    ...Array.from({ length: 31 }, (_, i) => item('manualDafim', String(i + 2))),
    item('focusSize', '', 0),
  ]
  // Exercise the same size limit and sequential chunks as the real sync client.
  let profile
  for (let i = 0; i < items.length;) {
    const chunk = batch(items.slice(i))
    profile = await json('a', 'POST', 'merge', { items: chunk })
    i += chunk.length
  }
  assert.equal(profile.items.length, items.length)
  const next = item('review', '4a.1')
  for (const bad of [
    item('done', '__proto__'),
    item('manualDafim', '33'),
    item('tosafotDone', '4a.1'),
    item('notes', '4b.2', note(' ')),
    item('size', '', 7),
    item('focusSize', '', 4),
    item('focusSize', '4a.1', 2),
    item('current', '', '99a.1'),
    item('review', '4b.2', true, Date.now() + 600000),
    { ...next, id: 'invalid' },
    item('saved', '4a.2', false),
    item('review', '4a.1'),
  ]) {
    assert.equal((await call('a', 'POST', 'progress', { items: [next, bad] })).status, 400)
  }
  assert.equal((await call('a', 'POST', 'merge', { items: [], extra: 'א'.repeat(900001) })).status, 413)
  const collision = { ...item('review', '4a.2'), id: items[0].id }
  assert.equal((await call('a', 'POST', 'progress', { items: [next, collision] })).status, 409)
  assert.deepEqual(await json('a', 'GET', 'me'), profile)
})

test('D1 notebook CRUD scopes guessed IDs to the session, including deletes and export', async (t) => {
  const { call, json } = await setup(t)
  const n = item('notes', '4b.1', note('פרטי'))
  const path = 'notes?id=' + n.id
  await json('a', 'POST', 'notes', { ...n, userId: 'b' })
  assert.deepEqual((await json('a', 'GET', path)).items, [n])
  assert.equal((await call('b', 'GET', path)).status, 404)
  assert.equal((await call('b', 'PUT', 'notes', n)).status, 404)
  assert.equal((await call('b', 'DELETE', path)).status, 404)
  assert.deepEqual((await json('b', 'GET', 'export?userId=a')).items, [])
  const edit = { ...n, value: note('עריכה'), updatedAt: 11 }
  await json('a', 'PUT', 'notes', edit)
  assert.deepEqual((await json('a', 'GET', path)).items, [edit])
  await json('a', 'DELETE', path)
  assert.equal((await call('a', 'GET', path)).status, 404)
  assert.deepEqual((await json('a', 'GET', 'export')).history, [n, edit])
})

test('D1 consent changes are separate and versioned, deletion cascades only to the requesting account', async (t) => {
  const { db, call, json } = await setup(t)
  const { settings } = await json('a', 'GET', 'me')
  assert.equal(settings.reminders, false)
  assert.equal(settings.newsletter, false)
  const custom = {
    ...settings,
    displayName: 'לומד',
    paceType: 'daf',
    paceTarget: 2,
    reminders: true,
    days: [0, 4],
    time: '17:45',
  }
  for (const invalid of [
    { days: [] },
    { time: '24:00' },
    { paceTarget: 0 },
    { days: [6, 6] },
    { newsletter: 'true' },
  ]) {
    assert.equal((await call('a', 'PUT', 'settings', { ...custom, ...invalid })).status, 400)
  }
  assert.deepEqual((await json('a', 'PUT', 'settings', custom)).settings, custom)
  await json('a', 'PUT', 'settings', custom)
  await json('a', 'PUT', 'settings', { ...custom, newsletter: true })
  await json('a', 'PUT', 'settings', { ...custom, reminders: false, newsletter: true })
  await json('a', 'POST', 'notes', item('notes', '4b.1', note('אישי')))
  const all = await json('a', 'GET', 'export')
  assert.deepEqual(
    all.consents.map((c) => [c.type, c.granted]),
    [
      ['reminders', 1],
      ['newsletter', 1],
      ['reminders', 0],
    ],
  )
  assert.ok(all.consents.every((c) => c.version === '1' && c.at > 0 && c.source === 'settings'))
  assert.ok(!JSON.stringify(all).includes('secret-a') && !('csrf' in all))
  assert.equal((await call('a', 'DELETE', 'account?userId=b')).status, 204)
  for (const table of [
    'sessions',
    'user_settings',
    'progress',
    'note_versions',
    'consents',
    'audit_log',
  ]) {
    assert.equal(
      await db
        .prepare('SELECT count(*) n FROM ' + table + ' WHERE user_id=?')
        .bind('a')
        .first('n'),
      0,
    )
  }
  assert.equal((await call('a', 'GET', 'me')).status, 401)
  assert.equal((await json('b', 'GET', 'me')).userId, 'b')
})

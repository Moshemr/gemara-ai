import assert from 'node:assert/strict'
import { test } from 'node:test'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'
import { migrate } from '../tests/google.mjs'
import { metrics, localDate, shift } from '../src/admin/model.ts'
import { adminData, midnight } from './adminData.ts'
import { dafim, sugyot, tractateKey } from './live.ts'

async function setup(t) {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: 'admin-data',
          script: 'export default { fetch() { return new Response() } }',
          modules: true,
          compatibilityDate: '2026-12-23',
          d1Databases: ['DB'],
        },
      ],
    }),
  )
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await migrate(db)
  async function read(route, query = {}, filters, status = 200) {
    const response = await adminData(
      new Request(
        'https://example.org/api/admin/' + route + '?' + new URLSearchParams(query),
        filters === undefined
          ? {}
          : {
              method: 'POST',
              body: JSON.stringify(filters),
              headers: { 'Content-Type': 'application/json' },
            },
      ),
      db,
    )
    assert.equal(response.status, status)
    const text = await response.text()
    assert.doesNotMatch(
      text,
      /PRIVATE_NOTE|PRIVATE_SUB|tosafotNotes|note_versions|google_sub|csrf|session_hash/,
    )
    return JSON.parse(text)
  }
  async function user(name, at, role = 'student') {
    const id = crypto.randomUUID()
    await db
      .prepare(
        `INSERT INTO users(id,google_sub,display_name,email,created_at,last_login_at,role)
      VALUES(?1,'PRIVATE_SUB'||?1,?2,?2||'@example.org',?3,?3,?4)`,
      )
      .bind(id, name, at, role)
      .run()
    return id
  }
  function event(id, kind, item, at) {
    return db
      .prepare('INSERT INTO learning_events(user_id,id,kind,item_key,at,day) VALUES (?,?,?,?,?,?)')
      .bind(id, crypto.randomUUID(), kind, item, at, localDate(at))
  }
  function mark(id, field, key, value = true) {
    return db
      .prepare('INSERT INTO progress(user_id,field,item_key,id,updated_at,value) VALUES(?,?,?,?,?,?)')
      .bind(id, field, key, crypto.randomUUID(), Date.now(), JSON.stringify(value))
  }
  return { db, read, user, event, mark }
}

test('Every dashboard metric drills down to the same students, with separate event and current completion', async (t) => {
  const { db, read, user, event, mark } = await setup(t)
  const asOf = Date.now()
  const today = localDate(asOf)
  const from = shift(today, -3),
    to = shift(today, -2)
  const period = { from, to, asOf }
  const first = midnight(from),
    second = midnight(to),
    prior = first - 1
  const old = midnight(shift(today, -45))
  await db
    .prepare('INSERT INTO measurement_start VALUES(1,?)')
    .bind(old - 1000)
    .run()
  const a = await user('First', first)
  const b = await user('Earlier', prior)
  const c = await user('Third', second)
  const d = await user('Manual', second + 1)
  const e = await user('Dormant', old)
  const f = await user('NoEvents', old)
  const owner = await user('Admin', first, 'super_admin')
  const staff = await user('Staff', first, 'admin')
  await db.batch([
    ...Object.values(dafim)
      .flat()
      .map((key) => mark(a, 'done', key)),
    ...dafim['4'].map((key) => mark(b, 'done', key)),
    ...sugyot['4a.11'].map((key) => mark(c, 'done', key)),
    mark(d, 'manualDafim', '4'),
    mark(d, 'manualDafim', '5'),
    mark(d, 'done', '4a.5-1', null),
    mark(d, 'tosafotDone', '4a.1.1'),
    mark(a, 'current', '', '5b.18'),
    mark(a, 'unclear', '4a.1'),
    mark(a, 'tosafotUnclear', '4a.1.1'),
    mark(a, 'unclear', '4a.2', null),
    mark(c, 'unclear', '4b.3'),
    mark(a, 'notes', '4a.1', { body: 'PRIVATE_NOTE' }),
    mark(a, 'tosafotNotes', '4a.1.1', { body: 'PRIVATE_NOTE' }),
    event(a, 'step_opened', '4a.1', first + 1),
    event(a, 'step_opened', '4a.2', first + 2),
    event(a, 'sugya_completed', '4a.1', first + 3),
    event(a, 'daf_completed', '4', first + 4),
    event(a, 'daf_completed', '5', second),
    event(a, 'tractate_completed', tractateKey, second + 2),
    event(a, 'review_revealed', '4a.2', asOf - 300000),
    event(b, 'step_opened', '4a.1', prior),
    event(b, 'step_completed', '4a.1', first),
    event(b, 'sugya_completed', '4a.1', first + 1),
    event(b, 'daf_completed', '4', first + 2),
    event(b, 'tractate_completed', '4', first + 3),
    event(c, 'step_opened', '4a.11', second),
    event(c, 'sugya_completed', '4a.11', second + 1),
    event(owner, 'step_opened', '4a.1', first),
    event(e, 'step_opened', '4b.1', old),
    db
      .prepare('INSERT INTO guest_days(day,sessions) VALUES(?,1),(?,3),(?,5)')
      .bind(shift(from, -1), from, to),
  ])
  const { total, previous, trend, guestTotal, previousGuests } = await read('dashboard', period)
  const expected = {
    registered: [a, c, d],
    active: [a, b, c],
    recent: [a],
    started: [a, b, c, e],
    sugya: [a, b, c],
    daf: [a, b],
    tractate: [a],
    nowSugya: [a, b, c],
    nowDaf: [a, b],
    nowTractate: [a],
    returned: [a, c],
    dormant: [e],
    unclear: [a, c],
    cohortStarted: [a, c],
    cohortSugya: [a, c],
    cohortDaf: [a],
    cohortTractate: [a],
  }
  for (const metric of Object.keys(metrics)) {
    const list = await read('students', period, { metric })
    assert.equal(total[metric], expected[metric].length, metric)
    assert.equal(list.count, total[metric], metric)
    assert.deepEqual(list.items.map((s) => s.id).sort(), expected[metric].sort(), metric)
    if (metric === 'unclear') {
      assert.equal(list.flags, 3)
      assert.equal(total.flags, list.flags)
    }
  }
  assert.equal(previous.active, 1)
  assert.equal(previous.registered, 1)
  assert.deepEqual(trend, [
    { day: from, registered: 1, active: 2, guests: 3 },
    { day: to, registered: 2, active: 2, guests: 5 },
  ])
  assert.equal(guestTotal, 9)
  assert.equal(previousGuests, 1)
  const everyone = { ...period, admins: 1 }
  const dashboard = await read('dashboard', everyone)
  assert.equal(dashboard.total.registered, total.registered + 2)
  assert.equal(dashboard.total.active, total.active + 1)
  const all = await read('students', everyone, {})
  assert.deepEqual(all.items.map((s) => s.id).sort(), [a, b, c, d, e, f, staff, owner].sort())
  const manual = all.items.find((s) => s.id === d)
  assert.deepEqual([manual.done, manual.pages, manual.topics], [0, 0, 0])
  assert.equal(all.items.find((s) => s.id === f).status, 'unknown')
  assert.equal(all.items.find((s) => s.id === c).topics, 1)
  const profile = await read('students/' + a, period)
  assert.equal(profile.student.done, 867)
  assert.equal(profile.student.topics, Object.keys(sugyot).length)
  assert.equal(profile.student.pages, Object.keys(dafim).length)
  assert.equal(profile.student.current, '5b.18')
  assert.equal(profile.student.flags, 2)
  assert.equal(profile.progress.length, profile.student.done + profile.student.flags)
  assert.ok(profile.progress.every((row) => ['done', 'unclear', 'tosafotUnclear'].includes(row.field)))
  assert.equal(profile.events[0].kind, 'review_revealed')
  assert.equal(profile.days, 3)
  assert.deepEqual((await read('students', period, { q: 'FIRST@ex', stage: 'tractate' })).items, [
    profile.student,
  ])
  assert.equal((await read('students', period, { q: 'PRIVATE_NOTE' })).count, 0)
  assert.equal((await read('students', period, { start: to, end: to })).count, 2)
  // Undo affects current completion, while the period remains a historical fact.
  await db
    .prepare("UPDATE progress SET value='null' WHERE user_id=? AND field='done' AND item_key='5b.18'")
    .bind(a)
    .run()
  const after = (await read('dashboard', period)).total
  assert.equal(after.nowTractate, 0)
  assert.equal(after.tractate, 1)
  await db.prepare('DELETE FROM users WHERE id=?').bind(a).run()
  assert.equal((await read('dashboard', period)).total.tractate, 0)
  await read('students/' + a, period, undefined, 404)
})

test('A past catalogue and a sugya across dapim retain their own progress and event counts', async (t) => {
  const { db, read, user, mark, event } = await setup(t)
  const now = Date.now()
  const old = await user('Previous', now - 2000)
  const crossing = await user('Crossing', now - 2000)
  await db.batch([
    ...[...dafim['4'], ...dafim['5']].map((id) => mark(old, 'done', id)),
    event(old, 'tractate_completed', '4,5', now - 1000),
    ...dafim['9'].map((id) => mark(crossing, 'done', id)),
  ])
  const previous = await read('students/' + old)
  assert.equal(previous.student.done, 74)
  assert.equal(previous.student.pages, 2)
  assert.equal(previous.student.topics, 21)
  assert.equal(previous.events[0].item_key, '4,5')
  assert.equal((await read('students', {}, { stage: 'tractate' })).count, 0)

  // 9b.18–10a.1 spans two dapim. Completing that sugya does not finish daf 10.
  const before = (await read('students/' + crossing)).student
  assert.equal(before.pages, 1)
  await mark(crossing, 'done', '10a.1').run()
  const after = (await read('students/' + crossing)).student
  assert.equal(after.topics, before.topics + 1)
  assert.equal(after.pages, 1)
})

test('Civil day boundaries in Jerusalem count registrations exactly once across both DST changes', async (t) => {
  const { read, user } = await setup(t)
  for (const [day, before, after, hours] of [
    ['2024-03-29', '2024-03-28T22:00:00Z', '2024-03-29T21:00:00Z', 23],
    ['2024-10-27', '2024-10-26T21:00:00Z', '2024-10-27T22:00:00Z', 25],
  ]) {
    const first = Date.parse(before),
      end = Date.parse(after)
    assert.equal(midnight(day), first)
    assert.equal(midnight(shift(day, 1)) - midnight(day), hours * 3600000)
    for (const n of [first - 1, first, end - 1, end]) await user('boundary' + n, n)
    const query = { from: day, to: day }
    const result = await read('dashboard', query)
    assert.equal(result.total.registered, 2)
    assert.equal(result.previous.registered, 1)
    assert.equal(result.trend[0].registered, 2)
    const students = await read('students', query, {
      metric: 'registered',
      sort: 'registered',
      dir: 'asc',
    })
    assert.deepEqual(
      students.items.map((s) => s.registered),
      [first, end - 1],
    )
  }
})

test('Empty periods, invalid dates/filters and a roster of 3,000 learners with stable paging', async (t) => {
  const { db, read } = await setup(t)
  const empty = await read('dashboard', { from: 'all' })
  assert.equal(empty.since, null)
  assert.ok(Object.values(empty.total).every((n) => n === 0))
  assert.deepEqual((await read('students', {}, { metric: 'active' })).items, [])
  await read('dashboard', { from: '2024-02-30' }, undefined, 400)
  await read('dashboard', { asOf: Date.now() - 3601000 }, undefined, 409)
  for (const filters of [
    { page: 0 },
    { metric: 'bogus' },
    { sort: '__proto__' },
    { stage: 'notes' },
    { status: 5 },
  ])
    await read('students', {}, filters, 400)
  const now = Date.now()
  await db
    .prepare(
      `WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<3000)
    INSERT INTO users(id,google_sub,display_name,email,created_at,last_login_at)
    SELECT printf('%08d-0000-4000-8000-000000000000',i),'PRIVATE_SUB'||i,'Same','user'||i||'@example.org',?1,?1 FROM n`,
    )
    .bind(now)
    .run()
  await db
    .prepare(
      `INSERT INTO learning_events(user_id,id,kind,item_key,at,day)
    SELECT id,id,'step_opened','4a.1',?,? FROM users`,
    )
    .bind(now, localDate(now))
    .run()
  await db
    .prepare(
      `INSERT INTO progress(user_id,id,field,item_key,value,updated_at)
    SELECT id,id,'done','4a.5-1','true',? FROM users`,
    )
    .bind(now)
    .run()
  const query = { asOf: now }
  const dash = await read('dashboard', query)
  assert.equal(dash.total.active, 3000)
  assert.equal(dash.total.registered, 3000)
  assert.equal(dash.total.nowSugya, 3000)
  const pages = []
  for (const page of [1, 2, 120]) {
    const result = await read('students', query, { metric: 'active', sort: 'name', page })
    assert.equal(result.count, 3000)
    assert.equal(result.items.length, 25)
    pages.push(...result.items.map((s) => s.id))
  }
  assert.equal(new Set(pages).size, 75)
  assert.deepEqual(pages, [...pages].sort())
})

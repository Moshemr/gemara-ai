import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { build } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { migrate } from '../tests/google.mjs'
import { consentVersion } from '../src/consent.ts'
import { lessons, steps, folios } from '../src/data/megillah/lessons.ts'
import { sugyot, dafim, tractateKey } from './live.ts'
import { pruneLearning, exportLearning } from './learning.ts'

const origin = 'https://learn.example'
const digest = (text) => createHash('sha256').update(text).digest('base64url')
const make = (kind, key = '') => ({ id: crypto.randomUUID(), kind, key, at: Date.now() })

test('live projections follow published sugyot across amud boundaries and include every split step', () => {
  assert.deepEqual(
    Object.values(sugyot),
    lessons.map((l) => l.steps.map((s) => s.id)),
  )
  assert.deepEqual(
    Object.keys(sugyot),
    lessons.map((l) => l.steps[0].id),
  )
  assert.deepEqual(Object.keys(dafim), folios)
  assert.deepEqual(
    Object.values(dafim).flat(),
    steps.map((s) => s.id),
  )
  assert.equal(tractateKey, folios.join(','))
})

async function setup(t, enabled = true) {
  const { outputFiles } = await build({
    stdin: {
      contents: `import { personal } from './worker/personal.ts'
       export default {fetch: personal}`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'esm',
    write: false,
  })
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: 'learning',
          script: outputFiles[0].text,
          modules: true,
          d1Databases: ['DB'],
          compatibilityDate: '2026-12-17',
          ratelimits: { API_LIMIT: { namespace_id: '1234', simple: { limit: 100, period: 60 } } },
          bindings: {
            ACCOUNT_ORIGIN: origin,
            LEARNING_ANALYTICS: enabled ? 'enabled' : 'disabled',
            GOOGLE_CLIENT_ID: 'example',
            GOOGLE_CLIENT_SECRET: 'example',
          },
        },
      ],
    }),
  )
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  assert.deepEqual(await exportLearning(db, 'a'), {})
  await migrate(db)
  const headers = { Origin: origin, 'X-Learning-Consent': String(consentVersion) }
  async function session(user) {
    const token = randomBytes(32).toString('base64url')
    await db
      .prepare(
        "INSERT INTO users(id,google_sub,display_name,email,created_at,last_login_at) VALUES(?1,?1,?1,?1||'@example.org',10,20)",
      )
      .bind(user)
      .run()
    await db
      .prepare(
        "INSERT INTO sessions(id_hash,user_id,created_at,expires_at,user_agent_hash) VALUES(?,?,0,?,'mock')",
      )
      .bind(digest(token), user, Date.now() + 86400000)
      .run()
    return { Cookie: '__Host-gemara-session=' + token, 'X-CSRF-Token': digest('csrf:' + token) }
  }
  const account = await session('a')
  async function post(path, data, override = {}) {
    const res = await mf.dispatchFetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { ...headers, ...(data ? { 'Content-Type': 'application/json' } : {}), ...override },
      body: data && JSON.stringify(data),
    })
    assert.equal(res.headers.get('Cache-Control'), 'private, no-store')
    return res.status
  }
  const send = (events, override = {}) => post('learning-events', events, { ...account, ...override })
  const count = (table) => db.prepare('SELECT count(*) AS n FROM ' + table).first('n')
  return { db, account, post, send, count, session }
}

test('feature switch disables both endpoints independently of valid consent', async (t) => {
  const { send, post, count } = await setup(t, false)
  assert.equal(await post('guest-activity'), 404)
  assert.equal(await send([make('step_opened', '4a.1')]), 404)
  assert.equal(await count('guest_days'), 0)
  assert.equal(await count('learning_events'), 0)
})

test('guest endpoint accepts no identifiers, requires same-origin consent and refuses signed-in sessions', async (t) => {
  const { db, account, post, count } = await setup(t)
  assert.equal(await post('guest-activity', { name: 'no' }), 400)
  assert.equal(await post('guest-activity', undefined, account), 403)
  assert.equal(await post('guest-activity', undefined, { Cookie: account.Cookie }), 403)
  assert.equal(await post('guest-activity', undefined, { Origin: 'https://elsewhere.example' }), 403)
  assert.equal(await post('guest-activity', undefined, { 'X-Learning-Consent': '0' }), 403)
  assert.equal(await count('guest_days'), 0)
  assert.equal(await post('guest-activity'), 204)
  assert.equal(await post('guest-activity'), 204)
  assert.equal(await count('learning_events'), 0)
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' }).format(Date.now())
  assert.deepEqual(await db.prepare('SELECT * FROM guest_days').first(), { day, sessions: 2 })
})

test('only a consented owner can log known actions; deduplicated summaries survive 90-day event purge and cascade on account deletion', async (t) => {
  const { db, send, post, count } = await setup(t)
  const action = make('step_opened', '4a.5-1')
  assert.equal(await post('learning-events', [action]), 401)
  for (const headers of [
    { 'X-Learning-Consent': '' },
    { 'X-CSRF-Token': '' },
    { Origin: 'https://outside.example' },
  ])
    assert.equal(await send([action], headers), 403)
  for (const invalid of [
    { ...action, userId: 'someone-else' },
    { ...action, notes: 'private' },
    { ...action, key: 'constructor' },
    make('chavruta_joined', 'room id'),
    make('review_answered', '4a.1'),
    make('daf_completed', '4'),
    { ...action, at: 0 },
    { ...action, at: Date.now() + 3600000 },
  ])
    assert.equal(await send([action, invalid]), 400)
  assert.equal(await count('learning_events'), 0)
  const batch = [
    action,
    make('review_revealed', '4a.1.1'),
    make('chavruta_created'),
    make('chavruta_joined'),
  ]
  assert.equal(await send(batch), 204)
  assert.equal(await send(batch), 204)
  assert.equal(await count('learning_events'), 4)
  assert.equal(await count('learning_milestones'), 1)
  assert.equal((await exportLearning(db, 'a')).learning.learning_events.length, 4)
  assert.equal((await exportLearning(db, 'b')).learning.learning_events.length, 0)
  await pruneLearning(db, Date.now() + 91 * 86400000)
  assert.equal(await count('learning_events'), 0)
  assert.equal(await count('learning_milestones'), 1)
  await db.prepare("DELETE FROM users WHERE id='a'").run()
  for (const table of ['learning_days', 'learning_milestones']) assert.equal(await count(table), 0)
})

test('completion evidence is bound to a real progress revision; only live step marks form achievements', async (t) => {
  const { db, account, send, post, count, session } = await setup(t)
  const marks = steps.map((s) => make('step_completed', s.id))
  const mark = ({ id, key, at }, value = true) => ({ id, field: 'done', key, updatedAt: at, value })
  const missing = marks.shift()
  assert.equal(await send([missing]), 204)
  assert.equal(await count('learning_events'), 0)
  assert.equal(await post('progress', { items: marks.map((m) => mark(m)) }, account), 200)
  assert.equal(await count('learning_events'), 0)
  const sendBatches = async (who) => {
    for (let i = 0; i < marks.length; i += 100)
      assert.equal(await send(marks.slice(i, i + 100), who), 204)
  }
  await sendBatches(await session('b'))
  assert.equal(await count('learning_events'), 0)
  await sendBatches()
  await sendBatches()
  const types = async (kind) =>
    (
      await db
        .prepare('SELECT item_key FROM learning_achievements WHERE kind=? ORDER BY item_key')
        .bind(kind)
        .all()
    ).results.map((row) => row.item_key)
  assert.deepEqual(await types('daf_completed'), folios.slice(1).sort())
  assert.deepEqual(await types('tractate_completed'), [])
  const last = make('step_completed', missing.key)
  assert.equal(await post('progress', { items: [mark(last)] }, account), 200)
  assert.equal(await send([missing]), 204)
  assert.deepEqual(await types('tractate_completed'), [])
  assert.equal(await send([last]), 204)
  assert.equal(await send([last]), 204)
  assert.deepEqual(await types('daf_completed'), [...folios].sort())
  assert.deepEqual(await types('tractate_completed'), [tractateKey])
  assert.equal((await types('sugya_completed')).length, lessons.length)
  assert.equal(await count('learning_events'), steps.length + lessons.length + folios.length + 1)
  await db.prepare("DELETE FROM users WHERE id='a'").run()
  assert.equal(await count('learning_achievements'), 0)
})

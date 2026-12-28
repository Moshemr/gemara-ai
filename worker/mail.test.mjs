import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { migrate } from '../tests/google.mjs'
import { brand, dedication, domain, slogan } from '../src/brand.ts'
import { mailAction, processMail, removeSubscriber } from './mail.ts'

test('Consent is address-specific, Sender requires confirmation and reminders respect quiet days and opt-out', async (t) => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: 'mail',
          modules: true,
          script: 'export default {fetch(){return new Response()}}',
          compatibilityDate: '2026-12-17',
          d1Databases: ['DB'],
        },
      ],
    }),
  )
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await migrate(db)
  const messages = [],
    sender = []
  const env = {
    DB: db,
    ACCOUNT_ORIGIN: 'https://study.example',
    SENDER_API_KEY: 'example',
    SENDER_GROUP_ID: 'weekly',
    EMAIL: { send: async (data) => messages.push(data) },
  }
  t.mock.method(globalThis, 'fetch', async (url, params) => {
    sender.push([url, params.method, params.body])
    return Response.json({ data: { id: 'recipient' } })
  })
  await db
    .prepare(
      "INSERT INTO users(id,google_sub,email,display_name,created_at,last_login_at) VALUES('u','1','reader@example.org','u',1,2)",
    )
    .run()
  await db.prepare("INSERT INTO user_settings VALUES ('u','none',1,0,0,'[0]','19:00')").run()
  const sunday = Date.parse('2026-12-27T17:00:00Z')
  const action = (action, token) =>
    mailAction(
      new Request(env.ACCOUNT_ORIGIN + '/api/mail', {
        method: 'POST',
        headers: {
          Origin: env.ACCOUNT_ORIGIN,
          'Content-Type': 'application/json',
          'Content-Length': '80',
        },
        body: JSON.stringify({ action, token }),
      }),
      env,
    )
  await processMail(env, sunday)
  assert.deepEqual(messages, [])
  await db.prepare('UPDATE user_settings SET reminders=1,newsletter=1').run()
  await processMail(env, sunday - 86400000)
  assert.equal(messages.length, 1)
  assert.equal(sender.length, 0)
  const token = messages[0].text.match(/confirm\.([a-f0-9-]+)/)[1]
  // The confirmation is issued on the simulated Saturday and expires after 24 hours.
  // Validate it on the same clock, regardless of when CI runs.
  const clock = t.mock.method(Date, 'now', () => sunday - 3600000)
  assert.equal((await action('confirm', token)).status, 204)
  assert.equal((await action('confirm', token)).status, 400)
  clock.mock.restore()
  assert.equal(await db.prepare("SELECT COUNT(*) AS n FROM consents WHERE source='email'").first('n'), 1)
  await processMail(env, sunday)
  await processMail(env, sunday)
  assert.equal(messages.length, 2)
  assert.deepEqual(
    messages.map((m) => m.subject),
    [brand + ' · אישור הרשמה לעדכונים', brand + ' · תזכורת ללימוד'],
  )
  for (const message of messages) {
    assert.deepEqual(message.from, { name: brand, email: 'support@ai-gemara.org' })
    assert.equal(message.to, 'reader@example.org')
    assert.ok(message.text.endsWith(`\n\n${brand} • ${slogan} • ${domain}\n${dedication}`))
  }
  assert.equal(sender.length, 1)
  assert.deepEqual(JSON.parse(sender[0][2]), { email: 'reader@example.org', groups: ['weekly'] })
  const quit = messages[1].text.match(/stop\.([a-f0-9-]+)/)[1]
  assert.equal((await action('stop', quit)).status, 204)
  await processMail(env, sunday + 7 * 86400000)
  assert.equal(messages.length, 2)
  await db.prepare("UPDATE users SET email='another@example.org'").run()
  await processMail(env, sunday + 8 * 86400000)
  assert.equal(sender.length, 2)
  assert.deepEqual(sender[1].slice(0, 2), ['https://api.sender.net/v2/subscribers/recipient', 'DELETE'])
  await removeSubscriber(env, 'u')
  assert.equal(sender.length, 2)
})

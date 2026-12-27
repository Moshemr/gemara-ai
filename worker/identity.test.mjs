import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { mockGoogle, migrate } from '../tests/google.mjs'

const origin = 'https://study.example'
const failure = origin + '/learn/#account=error'
const getLocation = (response) => response.headers.get('location')
function getCookie(response, name) {
  const cookie = response.headers
    .getSetCookie()
    .find((pair) => pair.startsWith('__Host-gemara-' + name + '='))
  assert.match(cookie, /Path=\/; Secure; HttpOnly; SameSite=Lax;/)
  return cookie.split(';')[0]
}

async function setup(t, { limit = 100, enabled = true } = {}) {
  const { outputFiles } = await build({
    stdin: {
      contents: `import { auth, authenticate } from './worker/identity.ts'
        import { personal } from './worker/personal.ts'
        export default {
          async fetch(req, env, ctx) {
            const path = new URL(req.url).pathname
            if (path === '/auth/status') return personal(req, env, ctx)
            if (path !== '/api/me') return auth(req, env)
            const session = await authenticate(req, env)
            return session instanceof Response ? session : Response.json(session)
          }
        }`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'esm',
    write: false,
  })
  const google = await mockGoogle()
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: 'identity',
          script: outputFiles[0].text,
          modules: true,
          compatibilityDate: '2026-12-17',
          d1Databases: ['DB'],
          ratelimits: { AUTH_LIMIT: { namespace_id: '1212', simple: { limit, period: 60 } } },
          bindings: {
            ACCOUNT_ORIGIN: origin,
            GOOGLE_CLIENT_ID: 'client-id',
            GOOGLE_CLIENT_SECRET: enabled ? 'example' : '',
          },
          outboundService: google.outboundService,
        },
      ],
    }),
  )
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await migrate(db)
  const request = (url, headers = {}, method = 'GET') =>
    mf.dispatchFetch(new URL(url, origin), { headers, method, redirect: 'manual' })
  async function begin(claims = {}, path = '/learn/') {
    const start = await request('/auth/google/start?returnTo=' + encodeURIComponent(path))
    assert.equal(start.status, 303)
    const url = getLocation(start)
    assert.ok(!url.includes('client_secret'))
    const callback = google.callback(url, claims)
    assert.ok(callback.startsWith(origin + '/auth/google/callback?'))
    const cookie = getCookie(start, 'oauth')
    return {
      callback,
      cookie,
      finish: (session = '') => request(callback, { Cookie: cookie + session }),
    }
  }
  return { begin, db, request }
}

test('Google flow binds state to the browser, consumes it once, and returns safely on cancellation', async (t) => {
  const { begin, request, db } = await setup(t)
  const path = '/s/4a.1/?from=menu#study'
  const first = await begin({ error: 'access_denied' }, path)
  const second = await begin({ error: 'access_denied' }, '//outside.example/learn/')
  assert.equal(getLocation(await request(first.callback, { Cookie: second.cookie })), failure)
  assert.equal(getLocation(await first.finish()), origin + path)
  assert.equal(getLocation(await first.finish()), failure)
  assert.equal(getLocation(await second.finish()), origin + '/learn/')
  const expired = await begin()
  await db.prepare('UPDATE oauth_flows SET expires_at = 0').run()
  assert.equal(getLocation(await expired.finish()), failure)
  assert.equal((await request('/auth/google/start', { 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  assert.equal((await request('https://outside.example/auth/google/start')).status, 403)
})

test('Marketing sees only login availability and session validity, without refreshing the session', async (t) => {
  const { begin, request, db } = await setup(t)
  async function status(cookie, authenticated) {
    const response = await request('/auth/status', { cookie, 'Sec-Fetch-Site': 'same-origin' })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    assert.equal(response.headers.get('Cross-Origin-Resource-Policy'), 'same-origin')
    assert.equal(response.headers.has('Set-Cookie'), false)
    assert.deepEqual(await response.json(), { enabled: true, authenticated })
  }
  await status('', false)
  const flow = await begin()
  const cookie = getCookie(await flow.finish(), 'session')
  const expiry = Date.now() + 60000
  await db.prepare('UPDATE sessions SET expires_at = ?').bind(expiry).run()
  await status(cookie, true)
  assert.equal(await db.prepare('SELECT expires_at FROM sessions').first('expires_at'), expiry)
  assert.equal((await request('/auth/status', { cookie }, 'POST')).status, 405)
  for (const headers of [{ origin: 'https://outside.example' }, { 'Sec-Fetch-Site': 'cross-site' }]) {
    assert.equal((await request('/auth/status', { cookie, ...headers })).status, 403)
  }
  await db.prepare('UPDATE sessions SET expires_at = 0').run()
  await status(cookie, false)
  await db.prepare('DELETE FROM sessions').run()
  await status(cookie, false)
})

test('Marketing gets a disabled status when Google credentials are missing', async (t) => {
  const { request } = await setup(t, { enabled: false })
  const response = await request('/auth/status')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.deepEqual(await response.json(), { enabled: false, authenticated: false })
})

test('Authentication rate limits apply to both initiation and callback', async (t) => {
  const { begin, request } = await setup(t, { limit: 1 })
  const flow = await begin({ error: 'access_denied' })
  assert.equal((await request('/auth/google/start')).status, 429)
  assert.equal((await flow.finish()).status, 303)
  assert.equal((await flow.finish()).status, 429)
})

test('Google login verifies ID token, subject and nonce before issuing a session', async (t) => {
  const { begin, db } = await setup(t)
  for (const claims of [
    { wrongSignature: true },
    { nonce: 'wrong' },
    { iss: 'https://other.example' },
    { aud: 'another-client' },
    { azp: 'other' },
    { exp: 1 },
    { email_verified: false },
    { sub: '' },
  ]) {
    const flow = await begin(claims)
    assert.equal(getLocation(await flow.finish()), failure)
  }
  assert.equal(await db.prepare('SELECT count(*) FROM users').first('count(*)'), 0)
})

test('Only Google-hosted HTTPS profile photos survive sign-in and account updates', async (t) => {
  const { begin, db } = await setup(t)
  const valid = 'https://lh3.googleusercontent.com/a/example=s96-c'
  for (const picture of [
    valid,
    'https://lh3.googleusercontent.com.example.org/a',
    'http://lh3.googleusercontent.com/a',
  ]) {
    const flow = await begin({ picture })
    getCookie(await flow.finish(), 'session')
    assert.equal(
      await db.prepare('SELECT avatar_url FROM users').first('avatar_url'),
      picture === valid ? valid : null,
    )
  }
})

test('Google subject survives email changes, CSRF protects mutations, logout revokes the session', async (t) => {
  const { begin, request, db } = await setup(t)
  const first = await begin()
  const login = await first.finish()
  assert.equal(getLocation(login), origin + '/learn/#account=new')
  const cookie = getCookie(login, 'session')
  assert.ok(login.headers.get('set-cookie').includes('Max-Age=2592000'))
  const stored = await db.prepare('SELECT * FROM sessions').first()
  assert.equal(stored.id_hash, createHash('sha256').update(cookie.split('=')[1]).digest('base64url'))
  await request('/api/me', { cookie })
  assert.equal(
    await db.prepare('SELECT expires_at FROM sessions').first('expires_at'),
    stored.expires_at,
  )
  await db
    .prepare('UPDATE sessions SET expires_at = ?')
    .bind(Date.now() + 60000)
    .run()
  const me = await (await request('/api/me', { cookie })).json()
  assert.equal(me.userId, stored.user_id)
  assert.ok(
    (await db.prepare('SELECT expires_at FROM sessions').first('expires_at')) >
      Date.now() + 29 * 86400000,
  )
  assert.equal((await request('/api/me')).status, 401)
  assert.equal((await request('/api/me', { cookie, origin: 'https://outside.example' })).status, 403)
  assert.deepEqual((await db.prepare('SELECT type FROM consents').all()).results, [{ type: 'terms' }])
  await db
    .prepare(
      `INSERT INTO user_settings(user_id,pace_type,pace_target,newsletter,reminders,days,time)
    VALUES (?,'none',1,1,1,'[1]','19:00')`,
    )
    .bind(me.userId)
    .run()
  const flow = await begin({ email: 'new@example.org', name: 'שם אחר' })
  const again = await flow.finish('; ' + cookie)
  assert.equal(getLocation(again), origin + '/learn/#account=returning')
  const second = getCookie(again, 'session')
  assert.notEqual(second, cookie)
  assert.equal((await request('/api/me', { cookie })).status, 401)
  const profile = await db.prepare('SELECT * FROM users').first()
  assert.equal(profile.id, me.userId)
  assert.equal(profile.email, 'new@example.org')
  assert.equal(profile.display_name, 'לומד')
  const options = await db.prepare('SELECT newsletter, reminders FROM user_settings').first()
  assert.deepEqual(options, { newsletter: 0, reminders: 0 })
  const grants = await db.prepare('SELECT type FROM consents WHERE granted = 0 ORDER BY type').all()
  assert.deepEqual(grants.results, [{ type: 'newsletter' }, { type: 'reminders' }])

  const session = await (await request('/api/me', { cookie: second })).json()
  assert.equal((await request('/api/me', { cookie: second, 'X-CSRF-Token': me.csrf })).status, 403)
  assert.equal((await request('/api/me', { cookie: second, 'X-CSRF-Token': session.csrf })).status, 200)
  const logout = (headers) => request('/auth/logout', { Cookie: second, ...headers }, 'POST')
  assert.equal((await logout({ origin })).status, 403)
  assert.equal((await logout({ 'X-CSRF-Token': session.csrf })).status, 403)
  assert.equal((await logout({ origin, 'X-CSRF-Token': me.csrf })).status, 403)
  const result = await logout({ origin, 'X-CSRF-Token': session.csrf })
  assert.equal(result.status, 204)
  assert.match(result.headers.get('set-cookie'), /Max-Age=0/)
  assert.equal((await request('/api/me', { cookie: second })).status, 401)

  const another = await begin({ sub: 'second-student', email: 'new@example.org' })
  const fresh = await another.finish()
  assert.equal(getLocation(fresh), origin + '/learn/#account=new')
  await db.prepare('UPDATE sessions SET expires_at = 0').run()
  assert.equal((await request('/api/me', { cookie: getCookie(fresh, 'session') })).status, 401)
})

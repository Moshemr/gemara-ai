import { brand, slogan } from '../src/brand.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'
import { migrate, mockGoogle } from '../tests/google.mjs'

const origin = 'https://study.example'
const admin = { sub: 'owner', email: 'Owner@example.org' }
const dashboard = '/api/admin/dashboard'

async function setup(t, { limit = 100, through } = {}) {
  // Exercise real Worker dispatch. The test shell contains no client code.
  const { outputFiles } = await build({
    stdin: {
      contents: `import app from './worker/index.ts'
        const ASSETS = { async fetch(input) {
          const path = new URL(input.url || input).pathname
          return path === '/admin/'
            ? new Response('<!doctype html><html><head></head><body>admin-shell</body></html>',
              { headers: { 'Content-Type': 'text/html' } })
            : new Response('bundle', { headers: { 'Content-Type': 'text/javascript' } })
        } }
        export default { fetch(req, env, ctx) { return app.fetch(req, { ...env, ASSETS }, ctx) } }`,
      resolveDir: process.cwd(),
    },
    external: ['cloudflare:*'],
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
          name: 'admin',
          script: outputFiles[0].text,
          modules: true,
          compatibilityDate: '2026-12-23',
          d1Databases: ['DB'],
          ratelimits: {
            AUTH_LIMIT: { namespace_id: '1100', simple: { limit, period: 60 } },
            API_LIMIT: { namespace_id: '1101', simple: { limit: 300, period: 60 } },
          },
          bindings: {
            ACCOUNT_ORIGIN: origin,
            GOOGLE_CLIENT_ID: 'mock-client',
            GOOGLE_CLIENT_SECRET: 'test',
            ADMIN_BOOTSTRAP_EMAIL: 'owner@example.org',
          },
          outboundService: google.outboundService,
        },
      ],
    }),
  )
  t.after(() => mf.dispose())
  const db = await mf.getD1Database('DB')
  await migrate(db, through)
  const request = (path, cookie = '', headers = {}, method = 'GET', body) =>
    mf.dispatchFetch(new URL(path, origin), {
      headers: { cookie, ...headers },
      method,
      body,
      redirect: 'manual',
    })
  const token = (response, name) =>
    response.headers
      .getSetCookie()
      .find((c) => c.startsWith('__Host-gemara-' + name + '='))
      ?.split(';')[0]
  async function chooseAccount(startPath, claims, previous = '') {
    const start = await request(startPath, previous, { 'Sec-Fetch-Site': 'same-origin' })
    assert.equal(new URL(start.headers.get('location')).searchParams.get('prompt'), 'select_account')
    const callback = google.callback(start.headers.get('location'), claims)
    const response = await request(
      callback,
      [token(start, 'oauth'), previous].filter(Boolean).join('; '),
    )
    return { cookie: token(response, 'session'), location: response.headers.get('location') }
  }
  function login(claims, path = '/learn/') {
    return chooseAccount('/auth/google/start?returnTo=' + encodeURIComponent(path), claims)
  }
  async function proof(cookie) {
    const page = await request('/admin', cookie, { 'Sec-Fetch-Dest': 'document' })
    assert.equal(page.status, 200)
    assert.equal(page.headers.get('Cache-Control'), 'private, no-store')
    assert.equal(page.headers.get('Cross-Origin-Opener-Policy'), 'same-origin')
    assert.match(page.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/)
    const text = await page.text()
    assert.match(text, /admin-shell/)
    const csrf = text.match(/<meta name="csrf" content="([\w-]{43})">/)?.[1]
    assert.ok(csrf)
    return { 'X-CSRF-Token': csrf }
  }
  return { db, request, login, proof, chooseAccount }
}

test('A denied student can cancel the chooser or switch to the verified admin without signing out first', async (t) => {
  const { request, login, proof, chooseAccount } = await setup(t)
  const student = await login({ email: 'other@example.org' })
  const page = await request('/admin/students?private=hidden', student.cookie)
  assert.equal(page.status, 403)
  assert.equal(page.headers.get('cache-control'), 'private, no-store')
  const html = await page.text()
  assert.ok(html.includes(brand) && html.includes(slogan))
  assert.doesNotMatch(html, /example.org|hidden|admin-shell|csrf/)
  const switchPath = html.match(/href="(\/auth\/google\/start\?[^"]+)"/)?.[1]
  assert.equal(switchPath, '/auth/google/start?returnTo=%2Fadmin')
  const canceled = await chooseAccount(switchPath, { error: 'access_denied' }, student.cookie)
  assert.equal(canceled.location, origin + '/learn/')
  assert.equal((await request('/api/me', student.cookie)).status, 200)
  const owner = await chooseAccount(switchPath, admin, student.cookie)
  assert.equal(owner.location, origin + '/admin')
  await proof(owner.cookie)
  assert.equal((await request('/api/me', student.cookie)).status, 401)
})

test('External links start Google sign-in with a same-origin click and keep the validated destination', async (t) => {
  const { request, chooseAccount } = await setup(t)
  const path = '/admin/students?from=2026-01-01&to=2026-01-02'
  const headers = { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Dest': 'document' }
  const entry = await request(path, '', headers)
  assert.equal(entry.status, 401)
  assert.equal(entry.headers.get('location'), null)
  const link = (await entry.text()).match(/href="(\/auth\/google\/start\?[^"]+)"/)?.[1]
  assert.equal(new URL(link, origin).searchParams.get('returnTo'), path)
  assert.equal((await request(link, '', headers)).status, 403)
  assert.equal((await chooseAccount(link, admin)).location, origin + path)
  const blocked = await request('/admin', '', { ...headers, 'Sec-Fetch-Dest': 'iframe' })
  assert.equal(blocked.status, 403)
  assert.doesNotMatch(await blocked.text(), /google\/start/)
  assert.deepEqual(await (await request(dashboard, '', headers)).json(), { error: 401 })
})

test('OAuth returns to a safe admin URL, cancellation exits and the first verified identity wins once', async (t) => {
  const { db, request, login, proof } = await setup(t)
  const path = '/admin/students/' + crypto.randomUUID() + '?from=2026-01-01'
  const signin = await request(path)
  assert.equal(signin.status, 303)
  assert.equal(new URL(signin.headers.get('location')).searchParams.get('returnTo'), path)
  assert.equal((await request(dashboard)).status, 401)
  assert.equal((await login({ error: 'access_denied' }, path)).location, origin + '/learn/')
  assert.equal((await login({ ...admin, email_verified: false }, path)).cookie, undefined)
  const student = await login({}, '//outside.example/admin')
  assert.equal(student.location, origin + '/learn/#account=new')
  const denied = await request(path, student.cookie)
  assert.equal(denied.status, 403)
  assert.match(await denied.text(), /אין הרשאה/)
  assert.equal((await request('/admin/index.html', student.cookie)).status, 404)
  assert.equal((await request('/admin/assets/index-H123.js')).status, 200)
  const owner = await login(admin, path)
  assert.equal(owner.location, origin + path)
  await proof(owner.cookie)
  const other = await login({ ...admin, sub: 'different-subject' }, '/admin')
  assert.equal((await request('/admin', other.cookie)).status, 403)
  const [a, b] = await Promise.all(
    [owner, other].map(
      async ({ cookie }) => (await (await request('/learn/account.json', cookie)).json()).profile,
    ),
  )
  assert.ok(a.canAdmin)
  assert.equal(b.canAdmin, false)
  assert.deepEqual(
    await db
      .prepare(
        "SELECT actor_id,target_id,previous_role,new_role FROM admin_audit WHERE action='bootstrap'",
      )
      .first(),
    { actor_id: a.userId, target_id: a.userId, previous_role: 'student', new_role: 'super_admin' },
  )
  const updated = await login({ ...admin, email: 'changed@example.org' })
  await proof(updated.cookie)
  assert.equal(
    await db.prepare("SELECT count(*) FROM admin_audit WHERE action='bootstrap'").first('count(*)'),
    1,
  )
})

test('Only an admin document issues admin proofs, polling does not prolong access and revocation wins', async (t) => {
  const { db, request, login, proof } = await setup(t)
  const { cookie } = await login(admin)
  const headers = await proof(cookie)
  const profile = await (await request('/api/me', cookie)).json()
  for (const dest of ['empty', 'iframe', 'script']) {
    const response = await request('/admin', cookie, { 'Sec-Fetch-Dest': dest })
    assert.equal(response.status, 403)
    assert.doesNotMatch(await response.text(), /csrf|admin-shell/)
  }
  assert.equal((await request(dashboard, cookie)).status, 403)
  assert.equal((await request(dashboard, cookie, { 'X-CSRF-Token': profile.csrf })).status, 403)
  assert.equal(
    (await request(dashboard, cookie, { ...headers, origin: 'https://other.example' })).status,
    403,
  )
  assert.equal((await request('/api/admin/students', cookie, headers, 'POST', '{}')).status, 403)
  assert.equal(
    (
      await request(
        '/api/admin/students',
        cookie,
        { ...headers, origin, 'Content-Type': 'application/json' },
        'POST',
        '{}',
      )
    ).status,
    200,
  )
  assert.equal((await request(dashboard, cookie, headers)).status, 200)
  const older = Date.now() - 15 * 60000
  await db.prepare('UPDATE sessions SET admin_last_at=?').bind(older).run()
  assert.equal((await request(dashboard, cookie, { ...headers, 'X-Admin-Poll': '1' })).status, 200)
  assert.equal(await db.prepare('SELECT admin_last_at FROM sessions').first('admin_last_at'), older)
  await db
    .prepare('UPDATE sessions SET admin_last_at=?')
    .bind(Date.now() - 30 * 60000)
    .run()
  assert.equal((await request(dashboard, cookie, headers)).status, 401)
  assert.equal((await request('/admin', cookie)).status, 303)
  assert.equal((await request('/api/me', cookie)).status, 200)
  const student = await login({})
  await db.prepare("UPDATE users SET role='admin' WHERE google_sub='student-1'").run()
  const studentProof = await proof(student.cookie)
  assert.equal((await request(dashboard, student.cookie, headers)).status, 403)
  assert.equal((await request(dashboard, student.cookie, studentProof)).status, 200)
  await db.prepare("UPDATE users SET role='student' WHERE google_sub='student-1'").run()
  assert.equal((await request(dashboard, student.cookie, studentProof)).status, 403)
  assert.equal((await request('/admin/students', student.cookie)).status, 403)
})

test('The last super-admin survives self-deletion and demotion, including concurrent attempts', async (t) => {
  const { db, request, login } = await setup(t)
  const owner = await login(admin)
  const me = await (await request('/api/me', owner.cookie)).json()
  const remove = () =>
    request('/api/account', owner.cookie, { origin, 'X-CSRF-Token': me.csrf }, 'DELETE')
  assert.equal((await remove()).status, 409)
  await assert.rejects(db.prepare("UPDATE users SET role='student'").run(), /last super admin/)
  await assert.rejects(db.prepare('DELETE FROM users').run(), /last super admin/)
  await login({})
  await db.prepare("UPDATE users SET role='super_admin' WHERE google_sub='student-1'").run()
  const results = await Promise.allSettled(
    [admin.sub, 'student-1'].map((sub) =>
      db.prepare('DELETE FROM users WHERE google_sub=?').bind(sub).run(),
    ),
  )
  assert.equal(results.filter((r) => r.status === 'rejected').length, 1)
  assert.equal(
    await db.prepare("SELECT count(*) FROM users WHERE role='super_admin'").first('count(*)'),
    1,
  )
})

test('Denied requests share a limit across admin URLs and do not record arbitrary search text', async (t) => {
  const { db, request, login } = await setup(t, { limit: 2 })
  const { cookie } = await login({})
  const codes = []
  for (const path of ['/admin', '/admin/students?secret=text', dashboard])
    codes.push((await request(path, cookie)).status)
  assert.deepEqual(codes, [403, 403, 429])
  const { results } = await db.prepare("SELECT * FROM admin_audit WHERE action='access_denied'").all()
  assert.equal(results.length, 2)
  assert.doesNotMatch(JSON.stringify(results), /secret|text|example.org/)
})

test('Before the admin migration study sign-in and export still work and admin reads fail closed', async (t) => {
  const { request, login } = await setup(t, { through: 3 })
  const { cookie } = await login(admin)
  assert.ok(cookie)
  assert.equal((await (await request('/api/me', cookie)).json()).canAdmin, false)
  assert.equal((await request('/api/export', cookie)).status, 200)
  assert.equal((await request('/admin', cookie)).status, 503)
})

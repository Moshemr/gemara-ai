import { brand, slogan } from '../src/brand.ts'
// Run against the built Worker only. Local OAuth, in-memory D1 and fictional
// students keep even the optional screenshots independent of real accounts.
import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { getWorkerAssetsDir, getWorkerBundleDir } from '@cloudflare/build-output-utils'
import { mockGoogle, migrate } from './google.mjs'
import { localDate, shift } from '../src/admin/model.ts'
import { sugyot, dafim, tractateKey } from '../worker/live.ts'

const origin = 'https://study.example'
const manager = { sub: 'admin-test', email: 'admin@example.org', name: 'מנהל לדוגמה' }
const google = await mockGoogle()
const screenshotDir = process.env.ADMIN_SCREENSHOTS
const cap = (namespace_id) => ({ namespace_id, simple: { limit: 300, period: 60 } })
const worker = new Miniflare(
  convertV4MiniflareOptions({
    cf: false,
    workers: [
      {
        name: 'study',
        modules: true,
        script: await readFile(join(getWorkerBundleDir(process.cwd()), 'index.mjs'), 'utf8'),
        compatibilityDate: '2026-12-23',
        durableObjects: { ROOMS: { className: 'HavrutaRoom', useSQLite: true } },
        d1Databases: ['DB'],
        ratelimits: { AUTH_LIMIT: cap('11'), API_LIMIT: cap('12'), ROOM_CREATES: cap('13') },
        bindings: {
          ACCOUNT_ORIGIN: origin,
          GOOGLE_CLIENT_ID: 'local-test',
          GOOGLE_CLIENT_SECRET: 'example',
          ADMIN_BOOTSTRAP_EMAIL: manager.email,
          LEARNING_ANALYTICS: 'enabled',
        },
        outboundService: google.outboundService,
        assets: {
          directory: getWorkerAssetsDir(process.cwd()),
          binding: 'ASSETS',
          run_worker_first: true,
          routerConfig: { has_user_worker: true, invoke_user_worker_ahead_of_assets: true },
        },
      },
    ],
  }),
)
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
const privateText = 'PRIVATE-NOTE-MUST-NOT-LEAK'
const errors = []
const steps = Object.values(sugyot).flat()
const people = [
  // Fictional name, days since registration, stages done, days since last activity.
  ['יונתן לדוגמה', 6, 45, 0],
  ['אביגיל לדוגמה', 3, steps.length, 0],
  ['איתן לדוגמה', 5, 38, 0],
  ['הדס לדוגמה', 4, 29, 1],
  ['אלעד לדוגמה', 2, 16, 1],
  ['יעל לדוגמה', 4, 12, 2],
  ['שמואל לדוגמה', 1, 3, 0],
  ['רות לדוגמה', 0, 2, 0],
  ['איתמר לדוגמה', 5, 18, 3],
  ['הלל לדוגמה', 0, 0, null],
  ['מיכל לדוגמה', 3, 0, null],
  ['מנחם לדוגמה', 1, 0, null],
  ['אורי לדוגמה', 8, steps.length, 1],
  ['תמר לדוגמה', 10, 37, 2],
  ['אביב לדוגמה', 12, 12, 4],
  ['אלישבע לדוגמה', 11, 40, 3],
  ['אהרן לדוגמה', 35, 7, 5],
  ['גיל לדוגמה', 47, 22, 34],
]
const registered = people.filter(([, age]) => age < 7).length
const guests = [16, 24, 13, 11, 17, 9, 21, 7, 11, 8, 16, 12, 3, 7]
async function seed(db) {
  const now = Date.now()
  const date = (age) => shift(localDate(now), -age)
  const time = (age) => Date.parse(date(age) + 'T08:00Z')
  await db.prepare('INSERT INTO measurement_start(id,started_at) VALUES(1,?)').bind(time(60)).run()
  await db.batch(
    guests.map((count, i) =>
      db.prepare('INSERT INTO guest_days(day,sessions) VALUES(?,?)').bind(date(i), count),
    ),
  )
  for (const [i, [name, age, n, last]] of people.entries()) {
    const id = crypto.randomUUID()
    const created = age ? time(age) : now - 600000
    const statements = [
      db
        .prepare(
          `INSERT INTO users(id,google_sub,email,display_name,created_at,last_login_at)
      VALUES(?1,?2,?3,?4,?5,?5)`,
        )
        .bind(id, 'demo-' + i, 'learner' + (i + 1) + '@example.org', name, created),
    ]
    if (n) {
      const at = last ? time(last) + 600000 : now - [1, 5, 11, 30, 35, 40, 45, 4][i] * 60000
      const events = [],
        progress = []
      const mark = (field, key, value = true) =>
        progress.push({ id: crypto.randomUUID(), field, key, value })
      const event = (kind, key, when) =>
        events.push({ id: crypto.randomUUID(), kind, key, at: when, day: localDate(when) })
      const done = steps.slice(0, n)
      const current = steps[n] ?? steps.at(-1)
      mark('current', '', current)
      for (const step of done) mark('done', step)
      if (i % 3 === 0) mark('unclear', steps[1])
      if (i === 0) mark('tosafotUnclear', '4a.1.1')
      mark('notes', steps[1], { body: privateText, title: '', pinned: false, tags: [] })
      event('step_opened', steps[0], created + 10000)
      for (let j = age - 1; j > last; j--)
        if ((j + i) % 3 || i === 0) event('step_opened', steps[Math.min(n - 1, age - j)], time(j))
      event('step_completed', done.at(-1), at - 240000)
      for (const [key, ids] of Object.entries(sugyot))
        if (ids.every((s) => done.includes(s))) event('sugya_completed', key, at - 180000)
      for (const [key, ids] of Object.entries(dafim))
        if (ids.every((s) => done.includes(s))) event('daf_completed', key, at - 120000)
      if (n === steps.length) event('tractate_completed', tractateKey, at - 60000)
      if (i === 0) event('review_revealed', done.at(-1), at - 60000)
      event('step_opened', current, at)
      statements.push(
        db
          .prepare(
            `INSERT INTO progress(user_id,id,field,item_key,updated_at,value)
          SELECT ?1,value->>'id',value->>'field',value->>'key',?2,value->'value' FROM json_each(?3)`,
          )
          .bind(id, at, JSON.stringify(progress)),
        db
          .prepare(
            `INSERT INTO learning_events(user_id,id,kind,item_key,at,day)
          SELECT ?1,value->>'id',value->>'kind',value->>'key',value->>'at',value->>'day' FROM json_each(?2)`,
          )
          .bind(id, JSON.stringify(events)),
      )
    }
    await db.batch(statements)
  }
}

// Playwright only intercepts the first hop of redirects. Navigate each hop
// explicitly, including the simulated Google provider, without leaving Miniflare.
const redirect = (route, location, headers = {}) =>
  route.fulfill({
    headers,
    contentType: 'text/html',
    body: '<script>location.replace(' + JSON.stringify(location) + ')</script>',
  })
async function open(mobile, claims = manager) {
  const context = await browser.newContext({
    baseURL: origin,
    serviceWorkers: 'block',
    isMobile: mobile,
    hasTouch: mobile,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    locale: 'he-IL',
    timeZoneId: 'Asia/Jerusalem',
    reducedMotion: 'reduce',
  })
  await context.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    if (url.origin === 'https://accounts.google.com')
      return redirect(route, google.callback(url.href, claims))
    assert.equal(url.origin, origin)
    const response = await worker.dispatchFetch(url, {
      method: req.method(),
      headers: { ...(await req.allHeaders()), 'accept-encoding': 'identity' },
      body: req.postDataBuffer(),
      redirect: 'manual',
    })
    const headers = Object.fromEntries(response.headers)
    const cookies = response.headers.getSetCookie()
    if (cookies.length) headers['set-cookie'] = cookies.join('\n')
    if (response.status === 303)
      return redirect(
        route,
        headers.location,
        cookies.length ? { 'set-cookie': headers['set-cookie'] } : {},
      )
    const body = Buffer.from(await response.arrayBuffer())
    if (url.pathname.startsWith('/api/admin/')) {
      assert.equal(headers['cache-control'], 'private, no-store')
      assert(!body.includes(privateText))
      if (response.status !== 200) errors.push(url.pathname + ' returned ' + response.status)
    }
    return route.fulfill({ headers, status: response.status, body })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/admin')
  return page
}

async function capture(page, screen, device) {
  await page.evaluate(async () => {
    await document.fonts.ready
    window.scrollTo(0, 0)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  assert(
    await page.evaluate(
      () =>
        document.documentElement.dir === 'rtl' && document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    device + ' ' + screen + ' overflow',
  )
  assert.ok((await page.title()).includes(brand))
  const logo = page.locator('aside .logo')
  assert.ok((await logo.innerText()).includes(brand))
  assert.equal(await logo.locator('small').textContent(), slogan)
  assert.equal(await logo.locator('small').isVisible(), device === 'desktop')
  assert.equal(await page.locator('body').getByText(privateText).count(), 0)
  if (screenshotDir)
    await page.screenshot({
      path: join(screenshotDir, screen + '-' + device + '.png'),
      animations: 'disabled',
    })
}

async function verify(mobile) {
  const device = mobile ? 'mobile' : 'desktop'
  const page = await open(mobile)
  const card = page.locator('.stat').filter({ hasText: 'נרשמו' })
  await card.waitFor()
  assert.equal(Number(await card.locator('strong').innerText()), registered)
  assert.equal(
    Number(await page.locator('.stat.featured strong').innerText()),
    guests.slice(0, 7).reduce((sum, x) => sum + x, 0),
  )
  await capture(page, 'dashboard', device)
  await page.locator('.stat.featured').click()
  await page.locator('.daily').waitFor()
  await page.locator('.stat.featured').click()
  await card.click()
  const names = page.locator('.roster a[href^="/admin/students/"]')
  await names.first().waitFor()
  assert.equal(new URL(page.url()).searchParams.get('metric'), 'registered')
  assert.equal(await names.count(), registered)
  await capture(page, 'students', device)
  const first = names.first()
  const selected = new URL(await first.getAttribute('href'), origin)
  await first.click()
  await page.locator('.profile').waitFor()
  assert.equal(new URL(page.url()).pathname, selected.pathname)
  assert((await page.locator('body').innerText()).includes(people[0][0]))
  await capture(page, 'profile', device)
  await page.reload()
  await page.locator('.profile').waitFor()
  assert((await page.locator('body').innerText()).includes(people[0][0]))
  await page.context().close()
  console.log(
    device + ': Google login, dashboard, anonymous totals, exact filtered roster and profile passed',
  )
}

try {
  const db = await worker.getD1Database('DB')
  await migrate(db)
  await seed(db)
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true })
  await verify(false)
  await verify(true)
  const selected = { sub: 'demo-0', email: 'learner1@example.org', name: people[0][0] }
  const student = await open(false, selected)
  await student.getByRole('heading', { name: 'אין הרשאה' }).waitFor()
  assert.equal(await student.locator('.stat,.roster,.profile').count(), 0)
  assert(!(await student.locator('body').innerText()).includes(manager.email))
  Object.assign(selected, manager)
  await student.getByRole('link', { name: 'בחירת חשבון Google אחר' }).click()
  await student.locator('.stat.featured').waitFor()
  assert.equal(new URL(student.url()).pathname, '/admin')
  assert.deepEqual(errors, [])
  console.log('Student denied, Google account switch opened the dashboard, no notebook data returned.')
} finally {
  await browser.close()
  await worker.dispose()
}

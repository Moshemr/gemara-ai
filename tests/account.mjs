// Exercise the built Worker and guest-to-account transition in two independent browsers.
// All Google traffic is intercepted locally. No test credentials or routes ship in the Worker.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { getWorkerAssetsDir, getWorkerBundleDir } from '@cloudflare/build-output-utils'
import { mockGoogle, migrate } from './google.mjs'
import { parseBackup } from '../src/utils/backup.ts'
import { storageKey } from '../src/utils/state.ts'
import { brand } from '../src/brand.ts'

const origin = 'https://study.example'
const picture = 'https://lh3.googleusercontent.com/avatar'
const missingPicture = 'https://lh3.googleusercontent.com/missing'
const google = await mockGoogle()
const cap = (namespace_id) => ({ namespace_id, simple: { limit: 100, period: 60 } })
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
const errors = []
const button = (page, name) => page.getByRole('button', { name, exact: true })
const click = (page, name) => button(page, name).click()
const local = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey)
const ready = (page) => page.locator('.dashHero button').waitFor()
async function checkPicture(page, container) {
  const image = page.locator(container + ' .profileAvatar img')
  await image.waitFor()
  await image.evaluate((img) => img.decode())
  assert.equal(await image.getAttribute('src'), picture)
  assert.equal(await image.getAttribute('alt'), '')
  assert.equal(await image.getAttribute('referrerpolicy'), 'no-referrer')
}
const capture = async (page, name) => {
  if (process.env.ACCOUNT_SCREENSHOTS) {
    await page.screenshot({ path: join(process.env.ACCOUNT_SCREENSHOTS, name + '.png') })
  }
}
const signIn = async (page, entry = button(page, 'התחברות')) => {
  await entry.click()
  const googleLink = page.getByRole('link', { name: 'המשך עם Google' })
  await googleLink.waitFor()
  assert.ok(await page.getByRole('heading', { name: 'ברוכים הבאים ל' + brand, exact: true }).isVisible())
  await fits(page)
  await capture(page, 'login-' + page.viewportSize().width)
  await googleLink.click()
}
async function fits(page) {
  await page.evaluate(() => document.fonts.ready)
  assert(
    await page.evaluate(
      () =>
        document.documentElement.dir === 'rtl' &&
        [
          document.documentElement,
          ...document.querySelectorAll(
            'dialog[open], main.sitePage, .guestSync, .accountPage, .mergeCard, .dashboardHome, .dashCard, dialog[open] .modalBody',
          ),
        ].every((e) => e.scrollWidth <= e.clientWidth + 1),
    ),
  )
}

// Playwright routes only intercept the first hop of HTTP redirects. Navigate
// each Location explicitly so the browser never contacts a real OAuth service.
const navigate = (route, location, headers = {}) =>
  route.fulfill({
    headers,
    contentType: 'text/html',
    body: '<script>location.replace(' + JSON.stringify(location) + ')</script>',
  })

async function device(mobile) {
  const context = await browser.newContext({
    baseURL: origin,
    serviceWorkers: 'block',
    isMobile: mobile,
    hasTouch: mobile,
    viewport: mobile ? { width: 340, height: 750 } : { width: 1280, height: 860 },
  })
  const client = { cancel: false, loseAck: false, claims: {}, merges: 0 }
  await context.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.href === picture || url.href === missingPicture) {
      assert.equal(req.headers().referer, undefined)
      if (url.href === missingPicture) return route.fulfill({ status: 404 })
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="navy"/></svg>',
      })
    }
    if (url.origin === 'https://accounts.google.com')
      return navigate(
        route,
        google.callback(url.href, client.cancel ? { error: 'access_denied' } : client.claims),
      )
    assert.equal(url.origin, origin)
    const response = await worker.dispatchFetch(url, {
      method: req.method(),
      headers: { ...(await req.allHeaders()), 'accept-encoding': 'identity' },
      body: req.postDataBuffer(),
      redirect: 'manual',
    })
    const headers = Object.fromEntries(response.headers)
    const cookies = response.headers.getSetCookie()
    if (response.status === 303)
      return navigate(
        route,
        headers.location,
        cookies.length ? { 'set-cookie': cookies.join('\n') } : {},
      )
    if (cookies.length) headers['set-cookie'] = cookies.join('\n')
    if (url.pathname === '/api/merge') client.merges++
    if (url.pathname === '/api/merge' && client.loseAck) {
      assert.equal(response.status, 200)
      client.loseAck = false
      return route.fulfill({ status: 503 })
    }
    return route.fulfill({
      headers,
      status: response.status,
      body: Buffer.from(await response.arrayBuffer()),
    })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/learn/')
  await button(page, 'התחברות').waitFor()
  await button(page.locator('.guestSync'), 'התחברות עם Google').waitFor()
  await fits(page)
  return { page, client }
}

try {
  const db = await worker.getD1Database('DB')
  await migrate(db)
  const { page: phone, client } = await device(true)
  await phone.locator('.continueStudy').click()
  await phone.locator('.next').click()
  await phone.locator('.controls .markDone').click()
  assert(await phone.locator('.guestSync').isHidden())
  await click(phone, 'הערה אישית')
  await phone.getByLabel('תוכן ההערה').fill('הערה מהטלפון')
  await phone.getByLabel('כותרת (לא חובה)').fill('כותרת פרטית')
  await phone.getByLabel('תגיות מופרדות בפסיקים').fill('חזרה, שאלות')
  await click(phone, 'נעיצה')
  await click(phone, 'שמירת הערה')
  await phone.locator('.noteEditor').waitFor({ state: 'hidden' })
  const guest = await local(phone)
  assert.deepEqual(guest.done, ['4a.2'])
  assert.equal(guest.notes['4a.2'], 'הערה מהטלפון')
  const position = phone.url()
  client.cancel = true
  await signIn(phone)
  await phone.waitForURL(position)
  await button(phone, 'התחברות').waitFor()
  assert.deepEqual(await local(phone), guest)
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM users').first('n'), 0)

  // Lose the response after a real write. The original guest notebook must
  // remain available until an idempotent retry is positively acknowledged.
  client.cancel = false
  client.claims = { picture }
  client.loseAck = true
  await signIn(phone)
  await button(phone, 'גיבוי ומיזוג לחשבון').waitFor()
  await fits(phone)
  await capture(phone, 'merge')
  assert.equal(client.merges, 0)
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM progress').first('n'), 0)
  assert.equal(await phone.locator('.mergeBox').getByText('הערה אחת במחברת').count(), 1)
  await click(phone, 'פירוט')
  await phone.getByText(/העדפות התצוגה יצורפו/).waitFor()
  const [backup] = await Promise.all([phone.waitForEvent('download'), click(phone, 'הורדת עותק גיבוי')])
  assert.deepEqual(parseBackup(await readFile(await backup.path(), 'utf8')), guest)
  assert.equal(client.merges, 0)
  await click(phone, 'גיבוי ומיזוג לחשבון')
  await phone.getByText(/הסנכרון ממתין/).waitFor()
  assert.deepEqual(await local(phone), guest)
  await phone.evaluate(() => window.dispatchEvent(new Event('online')))
  await phone.getByText(/מוזג לחשבון/).waitFor()
  await ready(phone)
  await phone.getByText('שלום, לומד').waitFor()
  assert(await phone.locator('.guestSync').isHidden())
  await checkPicture(phone, '.dashboardHeader')
  await fits(phone)
  await capture(phone, 'first-dashboard')
  await phone.locator('.dashboardHome [data-cookie-settings]').click()
  await phone.locator('#cookieDialog[open]').waitFor()
  await click(phone, 'שמירת הבחירה')
  await phone.locator('#cookieDialog').waitFor({ state: 'detached' })
  assert.equal(
    await phone.evaluate(() => JSON.parse(localStorage.getItem('gemara.cookieConsent')).analytics),
    false,
  )
  await phone.getByText('שלום, לומד').waitFor()
  await phone.setViewportSize({ width: 320, height: 710 })
  await checkPicture(phone, '.dashboardHeader')
  await fits(phone)
  await phone.setViewportSize({ width: 340, height: 750 })
  await click(phone, 'בחירת יעד')
  assert.equal(await phone.getByLabel('יעד שבועי').inputValue(), 'none')
  assert.equal(await phone.getByLabel('שם לתצוגה').inputValue(), 'לומד')
  await phone.getByLabel('שם לתצוגה').fill('תלמיד')
  await phone.getByLabel('יעד שבועי').selectOption('amud')
  await phone.getByLabel('מספר עמודים').fill('2')
  await phone.getByLabel('יעד שבועי').selectOption('daf')
  await phone.getByLabel('מספר דפים').fill('1')
  await click(phone, 'שמירת הגדרות')
  await phone.getByText('שלום, תלמיד').waitFor()
  await button(phone, 'שינוי יעד').waitFor()
  await ready(phone)
  await fits(phone)
  assert.equal(await phone.locator('.personalNotes .noteItem').count(), 1)
  assert.equal(await phone.evaluate(() => document.cookie), '')
  console.log('Mobile guest, cancellation, interrupted merge, direct dashboard and optional goal passed')

  const { page: desktop, client: desktopClient } = await device(false)
  desktopClient.claims = { picture }
  // Simulate a desktop browser helper wrapping the status before React
  // replaces it with the dashboard after returning from Google.
  await desktop.addInitScript(() => {
    if (location.hash !== '#account=returning') return
    const observer = new MutationObserver(() => {
      const status = document.querySelector('.studyLoading')
      if (!status) return
      observer.disconnect()
      const wrapper = document.createElement('font')
      status.before(wrapper)
      wrapper.append(status)
      document.documentElement.dataset.wrappedStatus = 'yes'
    })
    observer.observe(document, { childList: true, subtree: true })
  })
  await signIn(desktop, button(desktop.locator('.guestSync'), 'התחברות עם Google'))
  await ready(desktop)
  assert.equal(await desktop.locator('html').getAttribute('data-wrapped-status'), 'yes')
  await fits(desktop)
  await desktop.getByText('שלום, תלמיד').waitFor()
  await checkPicture(desktop, '.dashProfile')
  await capture(desktop, 'account')
  // A failed desktop entry or lazy import must leave a working retry.
  await desktop.route('**/assets/index-*.js', (route) => route.abort(), { times: 1 })
  await desktop.reload()
  await desktop.locator('.launch').waitFor()
  await click(desktop, 'טעינה מחדש')
  await ready(desktop)
  // Vite may try the preload and then the dynamic import itself.
  await desktop.route('**/assets/Account-*.js', (route) => route.abort())
  await desktop.reload()
  await desktop.locator('.studyRecovery').waitFor()
  await desktop.unroute('**/assets/Account-*.js')
  await click(desktop, 'טעינה מחדש')
  await ready(desktop)
  await desktop.getByText('שלום, תלמיד').waitFor()
  console.log('Desktop callback with a modified loading screen and retry after failed downloads passed')
  await desktop.getByText(/באתר דפים ד׳–ט״ו/).waitFor()
  await click(desktop, 'לכל ההערות')
  await desktop.getByLabel('חיפוש בהערות').fill('שאלות')
  await desktop.locator('main.sitePage .notebookEntry').getByText('הערה מהטלפון').waitFor()
  await click(phone, 'הגדרות החשבון')
  const [recovery] = await Promise.all([
    phone.waitForEvent('download'),
    click(phone, 'הגיבוי שלפני המיזוג'),
  ])
  assert.deepEqual(parseBackup(await readFile(await recovery.path(), 'utf8')), guest)
  await click(phone, 'חזרה')
  await click(phone, 'המשך לימוד')
  await click(phone, 'הערה אישית')
  const body = phone.getByLabel('תוכן ההערה')
  assert.equal(await body.inputValue(), 'הערה מהטלפון')
  await phone.keyboard.press('Escape')
  // An edit made in focus uses the same synced notebook, including its metadata.
  await click(phone, 'מצב לימוד')
  await click(phone, 'הגדלת טקסט')
  assert.ok(await button(phone, 'הגדלת טקסט').isDisabled())
  await click(phone, 'הערה אישית')
  await phone.locator('.focusNote textarea').waitFor()
  assert.equal(await body.inputValue(), 'הערה מהטלפון')
  await body.fill('גרסה חדשה')
  await phone.locator('.noteEditor [role=status]').filter({ hasText: /נשמר/ }).waitFor()
  await phone.keyboard.press('Escape')
  await click(phone, 'יציאה ממצב לימוד')
  await desktop.locator('main.sitePage .notebookEntry').getByText('גרסה חדשה').waitFor()
  await click(phone, brand + ' — האזור האישי')
  await click(desktop, 'חזרה')
  // Font size follows this account across devices, independent of the reader's normal size.
  await click(desktop, 'המשך לימוד')
  await click(desktop, 'מצב לימוד')
  assert.ok(await button(desktop, 'הגדלת טקסט').isDisabled())
  await click(desktop, 'יציאה ממצב לימוד')
  await click(desktop, 'האזור האישי')
  await click(desktop, 'הגדרות החשבון')
  await fits(desktop)
  assert.equal(await desktop.getByLabel('יעד שבועי').inputValue(), 'daf')
  assert.equal(await desktop.locator('.personalSettings input[type=checkbox]:checked').count(), 0)
  const [download] = await Promise.all([
    desktop.waitForEvent('download'),
    click(desktop, 'ייצוא כל הנתונים'),
  ])
  const saved = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.ok(!saved.csrf)
  assert.equal(saved.avatarUrl, picture)
  assert.ok(saved.items.some((i) => i.field === 'focusSize' && i.value === 3))
  assert.ok(!saved.items.some((i) => i.field === 'size'))
  const notes = saved.items.filter((i) => i.field === 'notes')
  assert.equal(notes.length, 1)
  assert.deepEqual(notes[0].value, {
    body: 'גרסה חדשה',
    title: 'כותרת פרטית',
    tags: ['חזרה', 'שאלות'],
    pinned: true,
  })
  assert.ok(saved.history.some((i) => i.value.body === 'הערה מהטלפון'))
  assert.ok(saved.items.some((i) => i.field === 'done' && i.key === '4a.2'))
  console.log('Second device, cross-device autosave, search, pace, export and revision history passed')

  // Return to the desktop dashboard so the removal is observed in both sessions.
  await click(desktop, 'חזרה')
  await desktop.locator('.personalNotes .noteItem').waitFor()
  // No save click is required, but removing a note requires confirmation.
  await phone.locator('.personalNotes .noteItem').click()
  await click(phone, 'הערה אישית')
  await click(phone, 'מחיקה')
  await click(phone, 'אישור מחיקה')
  await desktop.locator('.personalNotes .noteItem').waitFor({ state: 'detached' })
  await click(phone, brand + ' — האזור האישי')

  await click(desktop, 'הגדרות החשבון')
  await click(desktop, 'התנתקות')
  await click(desktop, 'התנתק ונקה נתונים מהמכשיר')
  await button(desktop, 'התחברות').waitFor()
  assert.ok(!(await desktop.evaluate(() => JSON.stringify(localStorage))).includes('גרסה חדשה'))
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM sessions').first('n'), 1)
  desktopClient.claims = { picture: missingPicture }
  await Promise.all([desktop.waitForResponse(missingPicture), signIn(desktop)])
  await ready(desktop)
  const desktopAvatar = desktop.locator('.dashProfile .profileAvatar')
  await desktopAvatar.locator('img').waitFor({ state: 'hidden' })
  assert.equal(await desktopAvatar.innerText(), 'ת')
  await click(phone, 'הגדרות החשבון')
  await click(phone, 'התנתקות')
  await click(phone, 'התנתק')
  await button(phone, 'התחברות').waitFor()
  await signIn(phone)
  await ready(phone)
  await click(desktop, 'הגדרות החשבון')
  await click(desktop, 'מחיקת חשבון')
  await click(desktop, 'אישור מחיקה לצמיתות')
  await button(desktop, 'התחברות').waitFor()
  await button(phone, 'התחברות').waitFor()
  await phone.getByText(/החיבור לחשבון הסתיים/).waitFor()
  for (const table of [
    'users',
    'sessions',
    'user_settings',
    'progress',
    'note_versions',
    'consents',
    'audit_log',
    'mailing',
  ])
    assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM ' + table).first('n'), 0)
  desktopClient.claims = {}
  await signIn(desktop)
  await ready(desktop)
  await button(desktop, 'בחירת יעד').waitFor()
  await desktop.getByText('שלום, לומד').waitFor()
  assert.equal(await desktopAvatar.innerText(), 'ל')
  assert.equal(await desktopAvatar.locator('img').count(), 0)
  assert.equal(await desktop.locator('.personalNotes .noteItem').count(), 0)
  assert.equal(
    await desktop
      .locator('.dashPace')
      .getByText(/מתוך 3 עמודים/)
      .count(),
    0,
  )
  // On a shared device, the student who signs in might not own the guest notebook.
  const { page: shared, client: sharedClient } = await device(true)
  await shared.evaluate(({ key, guest }) => localStorage.setItem(key, JSON.stringify(guest)), {
    key: storageKey,
    guest,
  })
  await shared.reload()
  // Dismissal is local to the reminder. The notebook and header sign-in remain available.
  const reminder = shared.locator('.guestSync')
  await click(reminder, 'סגירת הודעת הסנכרון')
  await reminder.waitFor({ state: 'hidden' })
  await shared.reload()
  await button(shared.locator('header'), 'התחברות').waitFor()
  assert(await reminder.isHidden())
  assert.deepEqual(await local(shared), guest)
  await signIn(shared)
  await button(shared, 'החלפת חשבון').waitFor()
  sharedClient.claims = { sub: 'student-2', email: 'two@example.org', name: 'דוד' }
  await click(shared, 'החלפת חשבון')
  await shared.getByText('two@example.org').waitFor()
  await click(shared, 'המשך בלי למזג')
  await ready(shared)
  await shared.getByText('שלום, דוד').waitFor()
  assert.equal(await shared.locator('.dashboardHeader .profileAvatar').innerText(), 'ד')
  assert.equal(sharedClient.merges, 0)
  assert.equal(await shared.locator('.personalNotes .noteItem').count(), 0)
  await click(shared, 'הגדרות החשבון')
  assert.equal(await shared.getByLabel('יעד שבועי').inputValue(), 'none')
  await click(shared, 'התנתקות')
  await click(shared, 'התנתק ונקה נתונים מהמכשיר')
  await button(shared, 'התחברות').waitFor()
  assert.deepEqual(await local(shared), guest)
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM progress').first('n'), 0)
  console.log('Shared-device switch and direct dashboard without guest data transfer passed')
  assert.deepEqual(errors, [])
  console.log('Both logout modes, deletion across sessions and clean re-registration passed')
} finally {
  await browser.close()
  await worker.dispose()
}

import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { brand, slogan } from '../src/brand.ts'
import { legalPages, legalUpdated } from '../src/siteInfo.ts'
import { allTargets } from '../src/utils/sharing.ts'

const url = new URL(process.env.MARKETING_URL ?? 'http://127.0.0.1:5190/')
const widget = 'https://negishot.co.il/cdn/widget.php?code='
const website = 'https://ai-gemara.org'
const app = website + '/learn/'
const trial = website + '/s/megillah/step/4a-5-1/'
const infoPages = ['privacy', 'cookies', 'terms', 'accessibility', 'sources', 'contact']
const widths = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  context.setDefaultTimeout(8000)
  const errors = []
  const statusURL = new URL('/auth/status', url).href
  const guest = { enabled: true, authenticated: false }
  let accountStatus = guest
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (!accountStatus && msg.location().url === statusURL) return // Simulated network failure.
    if (msg.type() === 'error') errors.push(msg.text())
  })
  // Intercept clicks before same-origin requests so this works on the live domain too.
  let expectedNavigation = null
  let widgetLoads = 0
  await page.context().route('**/*', async (route) => {
    const request = route.request()
    const dest = new URL(request.url())
    if (dest.href === expectedNavigation && request.isNavigationRequest()) {
      return route.fulfill({ contentType: 'text/html', body: '<title>Link destination</title>' })
    }
    if (dest.href === statusURL && request.method() === 'GET') {
      return accountStatus ? route.fulfill({ json: accountStatus }) : route.abort('internetdisconnected')
    }
    if (dest.pathname === '/learn/account.json' || /^\/(auth|api)\//.test(dest.pathname)) {
      errors.push('Unexpected account or API request: ' + dest.pathname)
      return route.abort()
    }
    if (dest.origin === url.origin || dest.protocol === 'data:') return route.continue()
    // Stub the provider even for production checks. It saves preferences again on pagehide.
    if (dest.href.startsWith(widget) && request.resourceType() === 'script') {
      widgetLoads++
      return route.fulfill({
        contentType: 'text/javascript',
        body: `
          const code = new URL(document.currentScript.src).searchParams.get('code')
          const save = () => {
            localStorage.setItem('negishot_prefs_' + code, '{}')
            document.cookie = 'negishot_prefs=test; Path=/; SameSite=Lax'
          }
          save()
          window.addEventListener('pagehide', save)
          localStorage.setItem('negishot_sid', 'test')
          // Match the provider's maximum text size. CSS zoom leaves media queries unchanged.
          const style = document.createElement('style')
          style.id = 'negishot-font-style'
          style.textContent = 'html body {zoom:2!important} @media(max-width:768px){html body{zoom:1.4!important}}'
          document.head.append(style)
          const host = document.createElement('div')
          host.id = 'negishot-ui-host'
          document.body.append(host)
        `,
      })
    }
    errors.push('Unexpected external request: ' + dest.href)
    return route.abort()
  })

  const el = (selector) => page.locator(selector)
  const settle = () =>
    page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    })
  const checkLayout = async () => {
    const overflow = await page.evaluate(() => {
      const view = document.documentElement.clientWidth
      return Math.max(document.body.scrollWidth, document.documentElement.scrollWidth) - view
    })
    assert.ok(overflow <= 1, page.viewportSize().width + 'px viewport overflows by ' + overflow + 'px')
  }
  const stickyVisible = () => {
    const button = document.querySelector('a#stickyTrial')
    if (!button?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
    const box = button.getBoundingClientRect()
    return box.width > 0 && box.height > 0 && box.top < innerHeight && box.bottom > 0
  }

  const response = await page.goto(url.href)
  assert.ok(response?.ok(), 'Failed to load ' + url.href)
  const account = el('#intro a#accountEntry')
  const entry = (name) => account.and(page.getByRole('link', { name, exact: true }))
  const google = entry('התחברות עם Google')
  await google.waitFor()
  await settle()
  assert.match(await el('#intro').innerText(), /Gmail/)
  for (const path of ['privacy', 'terms']) {
    assert.ok(await el(`#intro a[href$="/${path}/"]`).isVisible(), path + ' near login')
  }
  await el('#cookieBanner').getByRole('button', { name: 'רק הכרחיות' }).click()
  const consent = await page.evaluate(() => localStorage.getItem('gemara.cookieConsent'))
  assert.equal(JSON.parse(consent).analytics, false)
  assert.equal(JSON.parse(consent).marketing, false)
  const launcher = el('#widgetLauncher')
  assert.ok(await launcher.isVisible())
  await launcher.focus()
  await page.keyboard.press('Enter')
  assert.ok(await el('#widgetDialog').isVisible())
  await page.keyboard.press('Escape')
  assert.ok(await launcher.evaluate((n) => document.activeElement === n))
  await launcher.click()
  await el('#widgetCancel').click()
  assert.equal(widgetLoads, 0)
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), { 'gemara.cookieConsent': consent })
  assert.equal(await el('html').getAttribute('dir'), 'rtl')
  assert.match(await el('html').getAttribute('lang'), /^he(\-|$)/i)
  assert.equal(await el('h1').count(), 1)
  assert.equal((await el('h1').textContent()).trim(), brand)
  assert.equal(await el('.tagline').textContent(), slogan)
  for (const id of ['how', 'features', 'screens', 'timeline', 'faq']) {
    assert.equal(await el('#' + id).count(), 1, '#' + id)
  }
  assert.equal(await el('#timeline ol > li').count(), 7)
  assert.equal(await el('#faq details').count(), 7)
  assert.equal(await el('html').evaluate((n) => getComputedStyle(n).scrollBehavior), 'auto')
  const faq = JSON.parse(await el('script[type="application/ld+json"]').textContent())
  assert.equal(faq['@type'], 'FAQPage')
  const absolutePromise = /(?:בלי|ללא) (?:הרשמה|רישום|להירשם)/
  assert.doesNotMatch(await el('main').textContent(), absolutePromise)
  assert.doesNotMatch(JSON.stringify(faq), absolutePromise)
  const accountFAQ = faq.mainEntity.find((q) => q.name.includes('לאורחים'))
  assert.match(accountFAQ.acceptedAnswer.text, /בדפדפן הזה בלבד.*Google/)
  assert.match(await el('#free').textContent(), /כאורחים[\s\S]*לסנכרון[\s\S]*Google/)
  for (const meta of [
    '[name=description]',
    '[property="og:description"]',
    '[name="twitter:description"]',
  ]) {
    const text = await el('meta' + meta).getAttribute('content')
    assert.doesNotMatch(text, absolutePromise)
    assert.match(text, /כאורחים.*Google/)
  }
  const install = el('#faq details').filter({ has: el('summary').filter({ hasText: 'מסך הבית' }) })
  const question = (await install.locator('summary').textContent()).trim()
  const answer = (await install.locator('p').textContent()).trim()
  assert.ok(answer.length <= 125, 'Keep installation instructions concise')
  assert.match(answer, /Safari/)
  assert.equal(faq.mainEntity.find((q) => q.name === question)?.acceptedAnswer.text, answer)
  const invalidLinks = await el('a').evaluateAll((links) =>
    links
      .map((a) => a.getAttribute('href')?.trim())
      .filter(
        (href) =>
          !href ||
          href === '#' ||
          /^javascript:/i.test(href) ||
          (href.startsWith('#') && !document.getElementById(decodeURIComponent(href.slice(1)))),
      ),
  )
  assert.deepEqual(invalidLinks, [], 'Inactive or broken links')
  const trials = await el('a[data-try], a#stickyTrial').evaluateAll((links) => links.map((a) => a.href))
  assert.ok(trials.length >= 2)
  for (const href of trials) assert.equal(href, trial)
  assert.equal(await el('main a.studyLink').getAttribute('href'), app)
  assert.equal(await page.evaluate(stickyVisible), false, 'Sticky CTA duplicates the opening CTA')

  const menu = el('#menuToggle')
  const navLinks = el('a[href^="#"]:visible')
  const visibleLinks = await navLinks.count()
  await menu.click()
  await settle()
  assert.ok(
    (await navLinks.count()) > visibleLinks || (await menu.getAttribute('aria-expanded')) === 'true',
    'Menu did not open',
  )
  await checkLayout()
  await menu.click()
  await el('a[href="#how"]:visible').first().click()
  await page.waitForURL((current) => current.hash === '#how')
  await el('#timeline').evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  for (const width of [320, 430, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await settle()
    await page.waitForFunction(stickyVisible)
    const sticky = await el('#stickyTrial').boundingBox()
    assert.ok(sticky.x + sticky.width <= width - 84, width + 'px CTA covers accessibility button')
  }
  const period = el('#timeline li').first().locator('summary')
  await period.click()
  assert.equal(
    await el('#timeline li details')
      .first()
      .evaluate((n) => n.open),
    true,
  )
  await period.click()

  for (const zoom of await el('.zoom').all()) {
    await zoom.evaluate((n) => n.scrollIntoView({ block: 'center' }))
    await zoom.click()
    const enlarged = el('dialog[open] img')
    await enlarged.evaluate((n) => n.decode())
    assert.equal(await enlarged.evaluate((n) => n.naturalWidth), 780)
    await page.keyboard.press('Escape')
    assert.equal(await el('dialog[open]').count(), 0)
  }
  const icons = (tab) =>
    tab
      .locator('link[rel="icon"]')
      .evaluateAll((tags) => tags.map((n) => [n.getAttribute('href'), n.type, n.sizes.value]).sort())
  const homeIcons = await icons(page)
  assert.ok(homeIcons.some(([src]) => new URL(src, url).pathname === '/favicon.ico'))
  const ico = await page.request.get(new URL('/favicon.ico', url).href)
  assert.equal(ico.status(), 200)
  assert.equal((await ico.body()).subarray(0, 4).toString('hex'), '00000100')
  for (const size of [16, 32]) {
    const png = el(`link[rel="icon"][sizes="${size}x${size}"][href*=".png"]`)
    const dims = await png.evaluate(async (link) => {
      const img = new Image()
      img.src = link.href
      await img.decode()
      return [img.naturalWidth, img.naturalHeight]
    })
    assert.deepEqual(dims, [size, size])
  }
  const checkFooter = async (tab) => {
    const footer = tab.locator('footer.siteFooter')
    const text = (await footer.innerText()).replace(/\s+/g, ' ')
    assert.match(text, /לשימוש לא מסחרי.*קרדיט/)
    assert.ok(text.includes('© ' + new Date().getFullYear()))
    assert.equal(await footer.locator('time').getAttribute('datetime'), legalUpdated)
    assert.ok(await footer.locator('a[href^="mailto:support@ai-gemara.org"]').first().isVisible())
    assert.match(await footer.locator(`a[href="${app}"]`).innerText(), /התחלת לימוד/)
    for (const id of infoPages) {
      const link = footer.locator(`a[href="/${id}/"]`).first()
      assert.ok(await link.isVisible(), id + ' footer link')
      assert.equal(await link.innerText(), legalPages[id] ?? 'דיווח על טעות')
    }
    return text
  }
  const footerText = await checkFooter(page)
  const info = await context.newPage()
  for (const path of infoPages) {
    const response = await info.goto(new URL('/' + path + '/', url).href)
    assert.equal(response.status(), 200, path)
    assert.ok(await info.locator('[data-widget-settings]').isVisible())
    assert.equal(widgetLoads, 0, path + ' loads Negishot before consent')
    assert.deepEqual(await icons(info), homeIcons, path + ' favicons')
    assert.equal(
      await info.locator('link[rel=canonical]').getAttribute('href'),
      website + '/' + path + '/',
    )
    assert.equal(await info.locator('html[lang|=he][dir=rtl]').count(), 1)
    assert.match(await info.locator('main h1').innerText(), /[א-ת]/)
    assert.equal(await checkFooter(info), footerText, path + ' footer')
    assert.doesNotMatch(
      await info.locator('body').innerText(),
      /\b(TODO|TBD|Lorem ipsum)\b|\{\{|\[\[|example\.com/i,
    )
    if (path === 'privacy' || path === 'cookies') {
      const names = await info.locator('main code').allTextContents()
      for (const cookie of ['__Host-gemara-oauth', '__Host-gemara-session', 'negishot_prefs'])
        assert(names.includes(cookie), path + ' documents ' + cookie)
      assert.match(await info.locator('main #measurement').locator('..').innerText(), /90 (?:יום|הימים)/)
      if (path === 'cookies') assert.ok(names.includes('gemara.guestActivityAt'))
      else assert.match(await info.locator('main #management').locator('..').innerText(), /מחברת האישית/)
    }
    if (path === 'contact') {
      assert.ok(await info.locator('main a[href^="mailto:support@ai-gemara.org"]').first().isVisible())
      continue
    }
    assert.equal(await info.locator('main time').getAttribute('datetime'), legalUpdated, path)
    const toc = info.locator('main nav[aria-label="תוכן העניינים"] a')
    const valid = await toc.evaluateAll(
      (links) =>
        links.length > 0 &&
        links.every((a) => a.hash && document.getElementById(decodeURIComponent(a.hash.slice(1)))),
    )
    assert.ok(valid, path + ' table of contents')
  }
  await info.close()

  // Explicit activation persists on the document pages. Revoking it must keep study data.
  async function checkEnlargedLayout() {
    for (const width of [320, 790, 1280]) {
      await page.setViewportSize({ width, height: 844 })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Negishot zoom overflow at ' + width,
      )
    }
    await page.setViewportSize({ width: 390, height: 844 })
  }
  await launcher.click()
  await el('#widgetToggle').click()
  await el('#negishot-ui-host').waitFor({ state: 'attached' })
  assert.equal(widgetLoads, 1)
  await checkEnlargedLayout()
  await page.goto(new URL('/cookies/', url).href)
  await el('#negishot-ui-host').waitFor({ state: 'attached' })
  assert.equal(widgetLoads, 2)
  await checkEnlargedLayout()
  await page.evaluate(() => localStorage.setItem('study-test', 'keep'))
  await el('[data-widget-settings]').click()
  assert.ok(await el('#widgetDisable').isVisible())
  await Promise.all([page.waitForEvent('load'), el('#widgetToggle').click()])
  assert.equal(widgetLoads, 2)
  assert.ok(await launcher.isVisible())
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), {
    'study-test': 'keep',
    'gemara.cookieConsent': consent,
  })
  assert.ok(!(await page.context().cookies()).some((c) => c.name === 'negishot_prefs'))
  await page.goto(url.href)
  await settle()
  assert.equal(widgetLoads, 2)
  const sitemap = await page.request.get(new URL('/sitemap.xml', url).href)
  assert.equal(sitemap.status(), 200)
  const locations = await page.evaluate(
    (xml) => {
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      return Array.from(doc.querySelectorAll('urlset > url > loc'), (node) => node.textContent)
    },
    await sitemap.text(),
  )
  const expected = [
    website + '/',
    ...infoPages.map((id) => website + '/' + id + '/'),
    app,
    ...allTargets().map(({ path }) => website + path),
  ]
  assert.deepEqual(locations.sort(), expected.sort())
  assert.ok(locations.includes(trial))
  const robots = await page.request.get(new URL('/robots.txt', url).href)
  assert.equal(robots.status(), 200)
  const rules = await robots.text()
  assert.match(rules, /^Disallow: \/api\/$/m)
  assert.match(rules, /^Disallow: \/auth\/$/m)
  assert.match(rules, /^Sitemap: https:\/\/ai-gemara\.org\/sitemap\.xml$/m)
  assert.doesNotMatch(rules, /^Disallow: \/(?:learn\/|s\/|$)/m)
  for (const question of await el('#faq details').all()) {
    const summary = question.locator('summary').first()
    await summary.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const initial = await question.evaluate((node) => node.open)
    await summary.click()
    assert.equal(await question.evaluate((node) => node.open), !initial)
    await checkLayout()
    await summary.click()
    assert.equal(await question.evaluate((node) => node.open), initial)
  }
  const share = el('#conclusion').getByRole('link', { name: 'שיתוף בוואטסאפ', exact: true })
  assert.equal(await share.getAttribute('target'), '_blank')
  const whatsapp = new URL(await share.getAttribute('href'))
  assert.equal(whatsapp.origin + whatsapp.pathname, 'https://wa.me/')
  assert.deepEqual([...whatsapp.searchParams.keys()], ['text'])
  const invite = whatsapp.searchParams.get('text')
  assert.doesNotMatch(invite, absolutePromise)
  assert.match(invite, /כאורחים.*Google/)
  assert.deepEqual(invite.match(/https?:\/\/\S+/g), [website + '/'])
  expectedNavigation = whatsapp.href
  const [popup] = await Promise.all([page.context().waitForEvent('page'), share.click()])
  await popup.waitForURL(whatsapp.href, { timeout: 8000 })
  await popup.close()
  expectedNavigation = null

  const pictures = el('img')
  assert.ok((await pictures.count()) > 0, 'Missing screenshots')
  for (const image of await pictures.all()) {
    if (await image.isVisible()) await image.scrollIntoViewIfNeeded()
    await image.evaluate(async (node) => {
      node.loading = 'eager'
      await node.decode()
    })
  }
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 })
    await settle()
    await checkLayout()
    const login = await google.boundingBox()
    assert.ok(
      login && login.height >= 44 && login.x >= 0 && login.x + login.width <= width + 1,
      width + 'px Google entry must be visible and touch-friendly',
    )
    if (await menu.isVisible()) {
      const logo = await el('.logo').boundingBox()
      assert.ok((await menu.boundingBox()).x >= logo.x + logo.width - 1, width + 'px menu right of logo')
    }
    const offsets = await el('.how small').evaluateAll((badges) =>
      badges.map((badge) => {
        const range = document.createRange()
        range.selectNodeContents(badge)
        const text = range.getBoundingClientRect()
        const box = badge.getBoundingClientRect()
        return Math.abs(text.x + text.width / 2 - (box.x + box.width / 2))
      }),
    )
    assert.equal(offsets.length, 3)
    assert.ok(
      offsets.every((dx) => dx <= 1),
      width + 'px step number offsets: ' + offsets.join(', '),
    )
  }
  // Never initiate a real OAuth flow, even when checking the public site.
  async function followEntry(link, destination) {
    assert.equal(await link.evaluate((node) => node.href), destination)
    expectedNavigation = destination
    await Promise.all([page.waitForURL(destination), link.click()])
    expectedNavigation = null
  }
  await followEntry(google, new URL('/auth/google/start?returnTo=%2Flearn%2F', url).href)
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto(url.href)
  await google.waitFor()
  async function restoreWith(status, link) {
    accountStatus = status
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    )
    await link.waitFor()
    await checkLayout()
  }
  const fallback = entry('כניסה ללימוד')
  for (const status of [{ enabled: false, authenticated: false }, null]) {
    await restoreWith(status, fallback)
    assert.equal(await fallback.evaluate((node) => node.pathname), '/learn/')
    await restoreWith(guest, google)
  }
  const personal = entry('הלימוד שלי')
  await restoreWith({ enabled: true, authenticated: true }, personal)
  const destination = new URL(await personal.getAttribute('href'), url)
  assert.ok([url.origin, website].includes(destination.origin))
  assert.equal(destination.pathname + destination.search + destination.hash, '/learn/')
  await followEntry(personal, destination.href)
  accountStatus = guest
  await page.goto(url.href)
  await google.waitFor()
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await settle()
  const hero = el('h1').locator('xpath=following::a[@data-try and not(@id="stickyTrial")][1]')
  assert.equal(await hero.getAttribute('href'), trial)
  assert.match(await hero.innerText(), /נסה\s+שלב\s+אחד/)
  expectedNavigation = trial
  await Promise.all([
    page.context().waitForEvent('request', {
      predicate: (req) => req.isNavigationRequest() && req.url() === trial,
      timeout: 8000,
    }),
    hero.click(),
  ])
  assert.deepEqual(errors, [])
  console.log(
    'Marketing page passed: account entry, study links, legal pages, footer, sitemap, navigation, FAQ, screenshots and ' +
      widths.length +
      ' viewport widths. Negishot opt-in and revocation (stubbed).',
  )
} finally {
  await browser.close()
}

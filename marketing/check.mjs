import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { allTargets } from '../src/utils/sharing.ts'

const url = new URL(process.env.MARKETING_URL ?? 'http://127.0.0.1:5190/')
const localPreview = ['127.0.0.1', 'localhost'].includes(url.hostname)
const widget = 'https://negishot.co.il/cdn/widget.php?code='
const website = 'https://ai-gemara.org'
const app = website + '/learn/'
const trial = website + '/s/megillah/step/4a-5-1/'
const infoPages = ['sources', 'contact', 'privacy', 'accessibility']
const widths = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})

try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  // Intercept clicks before same-origin requests so this works on the live domain too.
  let expectedNavigation = null
  await page.context().route('**/*', async (route) => {
    const request = route.request()
    const dest = new URL(request.url())
    if (dest.href === expectedNavigation && request.isNavigationRequest()) {
      return route.fulfill({ contentType: 'text/html', body: '<title>Link destination</title>' })
    }
    if (dest.origin === url.origin || dest.protocol === 'data:') return route.continue()
    // Local previews check the embed without depending on an external provider.
    if (localPreview && dest.href.startsWith(widget) && request.resourceType() === 'script') {
      return route.fulfill({ contentType: 'text/javascript', body: '' })
    }
    // Negishot accessibility widget: allow its script, panel calls and fonts.
    if (['https://negishot.co.il', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com', 'https://cdn.jsdelivr.net', 'https://media.getmood.io'].includes(dest.origin)) return route.continue()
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
  await settle()
  assert.equal(await el(`script[defer][src^="${widget}"]`).count(), 1)
  assert.equal(await el('html').getAttribute('dir'), 'rtl')
  assert.match(await el('html').getAttribute('lang'), /^he(\-|$)/i)
  assert.equal(await el('h1').count(), 1)
  assert.match((await el('h1').innerText()).replace(/\s/g, ''), /גמראברורה/)
  for (const id of ['how', 'features', 'screens', 'timeline', 'faq']) {
    assert.equal(await el('#' + id).count(), 1, '#' + id)
  }
  assert.equal(await el('#timeline ol > li').count(), 7)
  assert.equal(await el('#faq details').count(), 7)
  assert.equal(await el('html').evaluate((n) => getComputedStyle(n).scrollBehavior), 'auto')
  const faq = JSON.parse(await el('script[type="application/ld+json"]').textContent())
  assert.equal(faq['@type'], 'FAQPage')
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
  const studyLinks = await el('a.studyLink').evaluateAll((links) => links.map((a) => a.href))
  assert.deepEqual(studyLinks, [app, app])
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
  await page.waitForFunction(stickyVisible)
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
  const icons = (html) =>
    page.evaluate((source) => {
      const doc = source ? new DOMParser().parseFromString(source, 'text/html') : document
      const tags = doc.querySelectorAll('link[rel="icon"]')
      return Array.from(tags, (n) => [n.getAttribute('href'), n.type, n.sizes.value]).sort()
    }, html)
  const homeIcons = await icons()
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
  for (const path of infoPages) {
    const response = await page.request.get(new URL(path + '/', url).href)
    assert.equal(response.status(), 200)
    const html = await response.text()
    assert.deepEqual(await icons(html), homeIcons, path + ' favicons')
    assert.ok(html.includes(website + '/' + path + '/'))
    assert.ok(html.includes('href="' + app + '"'))
    if (path === 'contact') assert.ok(html.includes('mailto:support@ai-gemara.org'))
  }
  const sitemap = await page.request.get(new URL('/sitemap.xml', url).href)
  assert.equal(sitemap.status(), 200)
  const locations = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    return Array.from(doc.querySelectorAll('urlset > url > loc'), (node) => node.textContent)
  }, await sitemap.text())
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
  assert.match(invite, /[א-ת]/)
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
    'Marketing page passed: study links, sitemap, navigation, FAQ, screenshots, privacy and ' +
      widths.length +
      ' viewport widths.' + (localPreview ? ' Negishot embed only (local preview).' : ''),
  )
} finally {
  await browser.close()
}

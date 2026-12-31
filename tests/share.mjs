import { brand, slogan, dedication, domain, support } from '../src/brand.ts'
import assert from 'node:assert/strict'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import jsQR from 'jsqr'
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import {
  allTargets,
  canonicalFor,
  origin,
  targetFor,
  resolveTarget,
  shareMetadata,
  printFor,
} from '../src/utils/sharing.ts'
import { sourceUrl } from '../src/data/megillah/folio.ts'
import { lessonSummaries } from '../src/data/megillah/summaries.ts'
import { tosafotFor } from '../src/data/megillah/tosafot.ts'
import { escapeHTML } from '../scripts/study-reference.mjs'
import { appURL as url } from './app-url.mjs'

const site = new URL(url).origin
// Read the QR from the actual compressed card, including its quiet zone.
const qrCanvas = createCanvas(248, 248).getContext('2d')
for (const t of allTargets()) {
  const html = readFileSync('dist' + t.path + 'index.html', 'utf8')
  const titles = [...html.matchAll(/<title>(.*?)<\/title>/g)]
  assert.equal(titles.length, 1, t.path)
  const title = titles[0][1]
  assert.equal(title.split(brand).length, 2, t.path)
  const properties = [...html.matchAll(/<meta property="(og:[^"]+)" content="([^"]*)"/g)]
  const og = Object.fromEntries(properties.map(([, key, value]) => [key, value]))
  assert.equal(properties.length, Object.keys(og).length, 'Duplicate OG tags on ' + t.path)
  assert.equal(og['og:site_name'], brand)
  assert.equal(og['og:title'], title)
  assert.equal(og['og:url'], t.url)
  assert.equal(og['og:image'], origin + t.imagePath)
  assert.deepEqual(
    [...html.matchAll(/<meta name="description" content="([^"]*)"/g)].map(([, value]) => value),
    [og['og:description']],
  )
  const metadata = shareMetadata(t)
  assert.equal(title, escapeHTML(metadata.title))
  assert.equal(og['og:description'], escapeHTML(metadata.description))
  assert.deepEqual(html.match(/<link rel="canonical"[^>]+>/g), [
    '<link rel="canonical" href="' + canonicalFor(t) + '">',
  ])
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])[
    '@graph'
  ]
  const crumbs = graph.find((n) => n['@type'] === 'BreadcrumbList').itemListElement
  assert.equal(crumbs.at(-1).item, t.url)
  const resource = graph.find((n) => n['@type'] === 'LearningResource')
  assert.equal(resource.url, canonicalFor(t))
  assert.equal(resource.name, metadata.title)
  assert.equal(resource.description, metadata.description)
  assert.equal(html.match(/<h1>/g)?.length, 1)
  assert.match(html, /<details id="study-reference" [^>]*open /)
  const article = html.match(/<article>([\s\S]+?)<\/article>/)[1]
  const { entries, path } = printFor(t.scope, t.entry)
  assert.ok(article.includes('href="/megillah/"'))
  assert.ok(article.includes('href="' + path + '"'))
  assert.ok(article.includes('href="mailto:' + support + '?subject='))
  assert.ok(article.includes(encodeURIComponent(t.url)))
  assert.ok(article.includes('בינה מלאכותית'))
  assert.ok(article.includes(escapeHTML(t.entry.text)))
  const child = { daf: 'page', page: 'lesson', lesson: 'step' }[t.scope]
  if (child) {
    for (const entry of entries) {
      const next = targetFor(child, entry).path
      assert.ok(article.includes('href="' + next + '"'), t.path + ' → ' + next)
    }
  }
  if (t.scope === 'lesson' || t.scope === 'step') {
    if (t.scope === 'lesson') {
      for (const text of Object.values(lessonSummaries[t.entry.id]))
        assert.ok(article.includes(escapeHTML(text)), t.path)
    }
    for (const entry of entries) {
      assert.ok(article.includes(escapeHTML(entry.explanation)), t.path)
      assert.ok(article.includes('href="' + sourceUrl(entry.ref) + '"'), t.path)
      if (entry.rashiGuide) assert.ok(article.includes(escapeHTML(entry.rashiGuide)), t.path)
      for (const note of tosafotFor(entry.id)) {
        assert.ok(article.includes('href="' + note.url + '"'), t.path)
        assert.ok(article.includes(escapeHTML(note.summary)), t.path)
      }
    }
  }
  assert.ok(html.includes('src="/learn/assets/'))
  assert.ok(!html.includes('="/assets/'))
  for (const text of [brand, slogan, domain, dedication]) {
    assert.ok(og['og:image:alt'].includes(text))
    assert.ok(t.message.includes(text))
  }
  const jpeg = readFileSync('dist' + t.imagePath)
  assert.equal(jpeg[0], 255)
  assert.equal(jpeg[1], 216)
  assert.ok(jpeg.length < 300000)
  const card = await loadImage(jpeg)
  assert.deepEqual([card.width, card.height], [1200, 1200])
  qrCanvas.drawImage(card, 20, 952, 248, 248, 0, 0, 248, 248)
  const qr = jsQR(qrCanvas.getImageData(0, 0, 248, 248).data, 248, 248)
  assert.equal(qr?.data, t.url, 'QR mismatch on ' + t.path)
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
  const plain = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 740 },
  })
  for (const path of ['daf/4', 'page/4b', 'lesson/4a-11', 'step/4a-5-1']) {
    await plain.goto(site + '/s/megillah/' + path + '/')
    assert.ok(await plain.locator('#study-reference article h1').isVisible())
    assert.ok(await plain.locator('blockquote').first().isVisible())
    assert.equal(await plain.locator('.launch button').isVisible(), false)
    assert.ok(await plain.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await plain.close()
  const page = await browser.newPage({ viewport: { width: 390, height: 808 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  const target = resolveTarget('/s/megillah/step/4a-5-2/')
  const key = 'gemara-haya.megillah.v1'
  const stored = { current: '4b.21', done: ['4a.1'], notes: { '4a.5-2': 'הערה פרטית' }, saved: ['4b.1'] }
  await page.goto(url)
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [key, stored])
  await page.goto(site + target.path)
  const el = (s) => page.locator(s)
  const source = async () => (await el('.reader [data-source-part]').allTextContents()).join(' ')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const checkMetadata = async (target) => {
    const metadata = shareMetadata(target)
    assert.equal(await page.title(), metadata.title, target.path)
    assert.equal(await el('meta[name="description"]').getAttribute('content'), metadata.description)
  }
  await el('.reader').waitFor()
  await checkMetadata(target)
  assert.equal(await el('#study-reference').count(), 1)
  assert.equal(await el('#study-reference').evaluate((node) => node.open), false)
  await el('#study-reference > summary').click()
  assert.ok(await el('#study-reference article').isVisible())
  await el('#study-reference > summary').click()
  assert.equal(await el('h1').textContent(), target.title)
  assert.equal(await source(), target.entry.text)
  assert.equal(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).current, key),
    stored.current,
  )
  await page.evaluate(() => {
    Object.defineProperties(navigator, {
      canShare: { value: () => true },
      share: {
        value: async (data) => {
          window.shared = [data.text, data.files[0].type, data.files[0].size]
        },
      },
      clipboard: {
        value: {
          writeText: async (text) => {
            window.copied = text
          },
        },
      },
    })
  })
  await click('שיתוף בוואטסאפ')
  for (const [scope, label] of [
    ['step', 'השלב הזה'],
    ['lesson', 'הסוגיה'],
    ['page', 'העמוד'],
    ['daf', 'הדף כולו'],
  ]) {
    const t = targetFor(scope, target.entry)
    await click(label)
    await el('.shareSample img').waitFor()
    const href = new URL(await el('.sendWhatsApp').getAttribute('href'))
    assert.equal(href.origin, 'https://wa.me')
    assert.equal(href.searchParams.get('text'), t.message)
    assert.ok(!href.href.includes(encodeURIComponent('הערה פרטית')))
    await click('העתקת קישור')
    assert.equal(await page.evaluate(() => window.copied), t.url)
    await click('שיתוף כתמונה')
    assert.deepEqual(await page.evaluate(() => window.shared), [
      t.message,
      'image/jpeg',
      readFileSync('dist' + t.imagePath).length,
    ])
    assert.equal(
      await el('.shareSample img').evaluate(async (img) => {
        await img.decode()
        return img.naturalWidth
      }),
      1200,
    )
    const dl = page.waitForEvent('download')
    await el('a[download]').click()
    assert.ok((await dl).suggestedFilename().endsWith('.jpg'))
    for (const width of [320, 390, 1024]) {
      await page.setViewportSize({ width, height: 750 })
      assert.equal(await el('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth + 1), true)
    }
  }
  await click('סגירה')
  await el('.next').click()
  assert.equal(page.url(), url + '#study')
  assert.equal(await el('#study-reference').count(), 0)
  await page.reload()
  await el('.reader').waitFor()
  assert.equal(await el('.progress>span').textContent(), 'שלב 2 מתוך 3')
  const cross = resolveTarget('/s/megillah/step/4b-3/')
  await page.goto(site + targetFor('lesson', cross.entry).path)
  await el('.fullStep').first().waitFor()
  await checkMetadata(targetFor('lesson', cross.entry))
  assert.equal(await el('.fullStep').count(), cross.entry.lesson.steps.length)
  await el('dialog .shareButton').click()
  await el('.shareSample img').waitFor()
  assert.equal(await el('.shareScopes [aria-pressed=true]').textContent(), 'הסוגיה')
  await page.keyboard.press('Escape')
  await el('.fullStep').first().waitFor()
  await page.goto(site + targetFor('page', cross.entry).path)
  await el('.reader').waitFor()
  await checkMetadata(targetFor('page', cross.entry))
  assert.equal(await source(), targetFor('page', cross.entry).entry.text)
  await page.goto(site + targetFor('daf', cross.entry).path)
  await el('main.sitePage .listRow').first().waitFor()
  await checkMetadata(targetFor('daf', cross.entry))
  assert.equal(await el('main.sitePage .listRow').count(), 9)
  await el('main.sitePage').getByRole('button', { name: 'דף ה׳', exact: true }).click()
  assert.equal(await el('main.sitePage .listRow').count(), 12)
  await el('main.sitePage .shareButton').click()
  await el('.shareSample img').waitFor()
  assert.ok(
    decodeURIComponent(await el('.sendWhatsApp').getAttribute('href')).endsWith('/s/megillah/daf/5/'),
  )
  await page.keyboard.press('Escape')
  await page.goto(site + '/s/megillah/page/5a/')
  await el('.reader').waitFor()
  assert.equal(await source(), resolveTarget('/s/megillah/page/5a/').entry.text)
  await el('.brand').click()
  await el('.continueStudy').waitFor()
  assert.equal(page.url(), url)
  await page.reload()
  await el('.continueStudy').waitFor()
  const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  assert.deepEqual(after.notes, stored.notes)
  assert.deepEqual(after.saved, stored.saved)
  assert.deepEqual(errors, [])
  console.log(
    'Verified all link previews, share actions, mobile layout, deep links and private progress',
  )
} finally {
  await browser.close()
}

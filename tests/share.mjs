import { slogan, dedication } from '../src/brand.ts'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { allTargets, origin, targetFor, resolveTarget } from '../src/utils/sharing.ts'
import { appURL as url } from './app-url.mjs'

const site = new URL(url).origin
for (const t of allTargets()) {
  const html = readFileSync('dist' + t.path + 'index.html', 'utf8')
  assert.deepEqual(html.match(/<link rel="canonical"[^>]+>/g), [
    '<link rel="canonical" href="' + t.url + '">',
  ])
  assert.ok(html.includes('src="/learn/assets/'))
  assert.ok(!html.includes('="/assets/'))
  assert.ok(html.includes('property="og:url" content="' + t.url + '"'))
  assert.ok(html.includes('property="og:image" content="' + origin + t.imagePath + '"'))
  assert.ok(html.includes('property="og:title" content="' + t.title))
  assert.ok(html.includes('property="og:description"'))
  assert.ok(html.includes('name="description" content="' + slogan))
  for (const text of [slogan, dedication]) {
    assert.ok(html.includes(text))
    assert.ok(t.message.includes(text))
  }
  const jpeg = readFileSync('dist' + t.imagePath)
  assert.equal(jpeg[0], 255)
  assert.equal(jpeg[1], 216)
  assert.ok(jpeg.length < 300000)
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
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
  await el('.reader').waitFor()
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
  await page.reload()
  await el('.reader').waitFor()
  assert.equal(await el('.progress>span').textContent(), 'שלב 2 מתוך 3')
  const cross = resolveTarget('/s/megillah/step/4b-3/')
  await page.goto(site + targetFor('lesson', cross.entry).path)
  await el('.fullStep').first().waitFor()
  assert.equal(await el('.fullStep').count(), cross.entry.lesson.steps.length)
  await el('dialog .shareButton').click()
  await el('.shareSample img').waitFor()
  assert.equal(await el('.shareScopes [aria-pressed=true]').textContent(), 'הסוגיה')
  await page.keyboard.press('Escape')
  await el('.fullStep').first().waitFor()
  await page.goto(site + targetFor('page', cross.entry).path)
  await el('.reader').waitFor()
  assert.equal(await source(), targetFor('page', cross.entry).entry.text)
  await page.goto(site + targetFor('daf', cross.entry).path)
  await el('main.sitePage .listRow').first().waitFor()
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
    'Verified 101 link previews, share actions, mobile layout, deep links and private progress',
  )
} finally {
  await browser.close()
}

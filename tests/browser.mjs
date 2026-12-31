import { brand, slogan } from '../src/brand.ts'
import { chromium } from 'playwright-core'
import { dafNumber } from '../src/data/megillah/folio.ts'
import { steps, plain } from '../src/data/megillah/lessons.ts'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { appURL as url } from './app-url.mjs'

const executablePath =
  process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.setDefaultTimeout(3500)
  const el = (selector) => page.locator(selector)
  const source = async () => (await el('.reader [data-source-part]').allTextContents()).join(' ')
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const backToStudy = async () => {
    await btn('חזרה').click()
    await el('.reader').waitFor()
  }
  const click = async (selector) => el(selector).click()
  const text = async (selector) => el(selector).textContent()
  async function layout(id) {
    const overflow = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          'body,dialog,.sitePage,.dashboardSide,.card,.tabs,.controls,.cardTop,.options,.calendarGrid,.questionBox,.modalBody,footer,.dedication,.footerLinks',
        ),
      )
        .filter((x) => x.scrollWidth > x.clientWidth + 2)
        .map((x) => x.className || x.nodeName),
    )
    assert.deepEqual(overflow, [], id + ' overflows ' + JSON.stringify(overflow))
  }
  if (process.env.STANDALONE) {
    await page.route('**/*', (route) => {
      if (route.request().isNavigationRequest() && route.request().url() === new URL(url).href)
        return route.fulfill({ path: 'dist/megillah.html', contentType: 'text/html; charset=utf-8' })
      errors.push('Unexpected resource request: ' + route.request().url())
      return route.abort()
    })
  }
  await page.goto(url)
  await page.locator('.continueStudy').click()
  await page.waitForSelector('.reader')
  const logo = await el('.brand img').getAttribute('src')
  if (process.env.STANDALONE) assert.match(logo, /^data:image\/svg\+xml;base64,/)
  else assert.equal(logo, '/learn/book.svg')
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await text('footer .dedication'), 'לעילוי נשמת יפה בת דבורה ז״ל ורחמים בן ממה ז״ל')
  assert.equal(await text('.brandName'), brand)
  assert.equal(await text('.brand small'), slogan)
  assert.equal((await text('.brand')).split(slogan).length - 1, 1)
  assert.equal(await page.title(), 'מסכת מגילה דף ד׳ — ' + brand)
  const description = await el('meta[name="description"]').getAttribute('content')
  assert.equal(description, 'סוגיות דף ד׳ במסכת מגילה עם ביאור צעד אחר צעד, מושגי יסוד וחזרה.')
  console.log('Reading aids and images')
  await el('.word').last().click()
  assert.ok((await text('.definition')).includes('היו'))
  await btn('סגירת פירוש').click()
  await btn('רש״י').click()
  assert.ok((await text('.rashi')).includes('בנימין'))
  await btn('מילון').click()
  assert.equal(await el('dt').count(), 3)
  await btn('ביאור').click()
  await btn('מפת האזור').click()
  await el('.areaMap').waitFor()
  await click('.zoom')
  await el('dialog .areaMap').waitFor()
  await btn('סגירה').click()
  await el('#study').getByRole('button', { name: 'ציר הזמן', exact: true }).click()
  await el('.timeline button').nth(2).click()
  assert.ok((await text('.detail')).includes('אלפעל'))
  await btn('הגדרות תצוגה').click()
  await click('button[role=switch]:first-of-type')
  await btn('הגדלת טקסט').click()
  await backToStudy()
  assert.equal(await source(), plain(await source()))
  await btn('הגדרות תצוגה').click()
  await btn('איפוס הגדרות תצוגה').click()
  await backToStudy()
  await btn('הסתרת ביאורים').click()
  assert.equal(await el('.commentary').count(), 0)
  await btn('הצגת ביאורים').click()
  console.log('Bookmarks, notes, progress, quiz and resume')
  await btn('סימנייה').click()
  await btn('הערה אישית').click()
  await el('textarea').fill('חומות העיר')
  await btn('שמירת הערה').click()
  await click('.questionBox > button')
  await btn('גילוי התשובה').click()
  await btn('סימון לחזרה').click()
  await click('.next')
  await page.reload()
  await el('.reader [data-source-part]').first().waitFor()
  assert.equal(await source(), steps[1].text)
  await btn('המחברת שלי').click()
  assert.ok((await text('.noteItem')).includes('חומות העיר'))
  await click('.noteItem')
  await click('.notebookSource')
  assert.equal(await el('.tools button').last().getAttribute('aria-pressed'), 'true')
  await click('.noteSnippet')
  await btn('מחיקה').click()
  await btn('אישור מחיקה').click()
  assert.equal(await el('.noteSnippet').count(), 0)
  await btn('חזרה על הלימוד').click()
  await el('main.sitePage').getByRole('button', { name: 'לא הבנתי', exact: true }).click()
  await el('main.sitePage .unclearEmpty').waitFor()
  await btn('מסומנים').click()
  assert.equal(await text('.flash h3'), steps[0].question)
  await btn('גילוי התשובה').click()
  assert.equal(await text('.flash .rule'), steps[0].answer)
  await btn('הסרה מהחזרה').click()
  await backToStudy()
  console.log('Navigation, search, full lesson and calendars')
  await btn('חיפוש בדפים').click()
  await page.getByRole('searchbox').fill('וּלשנותה')
  await el('main.sitePage .listRow').first().click()
  assert.equal(await text('h1'), steps.find((s) => s.id === '4a.8').lesson.title)
  await btn('הסוגיה המלאה').click()
  await el('.fullStep').first().waitFor()
  assert.equal(await el('.fullStep').count(), 4)
  await btn('לימוד שלב 3').click()
  assert.equal(await el('.nightDay tbody tr').count(), 2)
  await btn('דף ד׳ ע״א').click()
  await btn('מגילה דף ד׳ ע״ב').click()
  assert.equal(await source(), steps.find((s) => s.id === '4b.1').text)
  await btn('מפת המסכת').click()
  await el('.listRow').nth(6).click()
  await el('.options button').nth(2).click()
  assert.deepEqual(await el('.calendarGrid strong').allTextContents(), ['י״ג', 'י״ד', 'י״ג'])
  await el('.dates summary').click()
  assert.equal(await el('tbody tr').count(), 4)
  await btn('דף ד׳ ע״ב').click()
  await btn('מגילה דף ה׳ ע״ב').click()
  assert.equal(await source(), steps.find((s) => s.id === '5b.1').text)
  await btn('חיפוש בדפים').click()
  await page.getByRole('searchbox').fill('מיגניא')
  await el('main.sitePage .listRow').first().click()
  assert.equal(await source(), steps.find((s) => s.id === '5b.16').text)
  await btn('הגנה מאויב').click()
  assert.match(await text('.fiveAnswer'), /העיר מוגנת/)
  await btn('מפת המסכת').click()
  await btn('דף ד׳').click()
  await el('.listRow').first().click()
  console.log('Walking all 867 steps and checking every dictionary link on a mobile viewport')
  await page.setViewportSize({ width: 360, height: 780 })
  await btn('מפה').click()
  await el('main.sitePage .dafCell').first().waitFor()
  await layout('map')
  await backToStudy()
  for (const s of steps) {
    assert.equal(
      await el('main > .lessonSummary dd').count(),
      s.index === s.lesson.steps.length - 1 ? 3 : 0,
      s.id,
    )
    assert.equal(await source(), [s.before, s.text, s.after].filter(Boolean).join(' '), s.id)
    const words = (await el('.reader .word').allTextContents()).map((w) =>
      plain(w).replace(/[^א-ת ]/g, ''),
    )
    for (const t in s.words) assert.ok(words.includes(t), s.id + ' ' + t)
    if (parseInt(s.id) >= 5) {
      await el('.visualToggle').click()
      await el('.fiveChoices button').last().click()
      assert.ok((await text('.fiveAnswer')).length > 10, s.id)
      await layout(s.id + ' diagram')
      await el('.visualToggle').click()
    }
    await layout(s.id)
    await btn('רש״י').click()
    assert.equal(await el('.rashi p').count(), s.comments.length)
    await layout('Rashi ' + s.id)
    await click('.markDone')
    await click('.next')
    const next = steps[steps.indexOf(s) + 1]
    if (next && parseInt(s.id) !== parseInt(next.id))
      await btn('לדף ' + dafNumber(parseInt(next.id))).click()
  }
  assert.match(await text('dialog .modalBody > h3'), /יישר כוח/)
  await btn('לתחילת הדף').click()
  await layout('restart')
  for (const width of [320, 390, 768, 820, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await el(width <= 790 ? '.bottomNav' : '.dashboardSide').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await layout(width)
    const height = await el('.dedication').evaluate((node) => node.offsetHeight)
    assert.ok(
      height <= 38,
      'Dedication should fit a single line at ' + width + 'px, got ' + height + 'px',
    )
  }
  assert.deepEqual(errors, [])
  console.log('All browser checks passed')
} finally {
  await browser.close()
}

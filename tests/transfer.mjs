// Exercise two isolated browser contexts. Files only cross through the public UI.
import { chromium } from 'playwright-core'
import { existsSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { appURL as to } from './app-url.mjs'

const from = process.env.SOURCE_URL ?? to
const executablePath =
  process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
const button = (page, name) => page.getByRole('button', { name, exact: true })
async function tools(page) {
  if (page.viewportSize().width <= 790) await button(page, 'עוד').click()
  await button(page, 'כלים').click()
  await page.locator('main.sitePage .backup').waitFor()
}
async function readState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('gemara-haya.megillah.v1')))
}
async function addNote(page, note) {
  await button(page, 'הערה אישית').click()
  await page.locator('textarea').fill(note)
  await button(page, 'שמירת הערה').click()
}
const comment = '4a.1.1'
async function annotateTosafot(page, note, markDone, markUnclear) {
  await button(page, 'תוספות').click()
  const card = page.locator(`.tosafotPanel [data-comment="${comment}"]`)
  const toggle = card.locator('.tosafotToggle')
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
  await button(card, 'הערה לתוספות').click()
  await card.locator('textarea').fill(note)
  await button(card, 'שמירה').click()
  if (markDone) await button(card, 'למדתי').click()
  if (markUnclear) await button(card, 'לא הבנתי').click()
  await button(page, 'ביאור').click()
}
try {
  const source = await browser.newPage()
  await source.goto(from)
  await source.locator('.reader,.continueStudy').first().waitFor()
  if (await source.locator('.continueStudy').count()) await source.locator('.continueStudy').click()
  await button(source, 'סימנייה').click()
  await addNote(source, 'הערה מהמחשב')
  // SOURCE_URL may still serve the version released before Tosafot support.
  const legacy = from !== to && !(await button(source, 'תוספות').count())
  const supportsFlags = from === to || (await source.locator('.studyReview .unclearToggle').count()) > 0
  if (!legacy) await annotateTosafot(source, 'תוספות מהמחשב', true, supportsFlags)
  await button(source, 'שאלת חזרה').click()
  await button(source, 'סימון לחזרה').click()
  await source.locator('.next').click()
  if (supportsFlags) await button(source, 'לא הבנתי').click()
  await button(source, 'הגדרות תצוגה').click()
  await source.getByRole('switch').first().click()
  if (from !== to && (await source.locator('dialog[open]').count())) {
    await button(source, 'סגירה').click()
    await button(source, 'המחברת שלי').click()
  } else {
    await button(source, 'חזרה').click()
    await tools(source)
  }
  const [download] = await Promise.all([
    source.waitForEvent('download'),
    button(source, 'ייצוא גיבוי').click(),
  ])
  const file = {
    name: download.suggestedFilename(),
    mimeType: 'application/json',
    buffer: readFileSync(await download.path()),
  }
  const old = await readState(source)
  if (supportsFlags) {
    assert.deepEqual(old.unclear, ['4a.2'])
    assert.deepEqual(old.tosafotUnclear, [comment])
  }
  if (!legacy) {
    assert.deepEqual(old.tosafotDone, [comment])
    assert.deepEqual(old.tosafotNotes, { [comment]: 'תוספות מהמחשב' })
  }
  assert.deepEqual(JSON.parse(file.buffer.toString()).data, old)
  const phone = await browser.newContext({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
  })
  const target = await phone.newPage()
  await target.goto(to)
  await target.locator('.continueStudy').click()
  await addNote(target, 'הערה מהטלפון')
  await button(target, 'לא הבנתי').click()
  await annotateTosafot(target, 'תוספות מהטלפון', false, !supportsFlags)
  const before = await readState(target)
  await tools(target)
  const input = target.locator('input[type=file]')
  await input.setInputFiles({ ...file, buffer: Buffer.from('{}') })
  await target.getByText(/לא ניתן לקרוא/).waitFor()
  assert.deepEqual(await readState(target), before)
  await input.setInputFiles(file)
  await button(target, 'ביטול').click()
  assert.deepEqual(await readState(target), before)
  for (let n = 0; n < 2; n++) {
    await input.setInputFiles(file)
    await target.locator('.importSummary').waitFor()
    const summary = await target.locator('.importSummary').innerText()
    assert.ok(summary.includes('הערה אחת לתוספות'))
    assert.ok(summary.includes((supportsFlags ? 3 : 2) + ' סימונים ״לא הבנתי״'))
    assert.ok(summary.includes(legacy ? '0 פירושי תוספות שנלמדו' : 'פירוש תוספות אחד שנלמד'))
    assert.ok(
      await target.locator('main.sitePage').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    )
    await button(target, 'אישור ומיזוג').click()
    await target.getByText(/הייבוא הושלם/).waitFor()
  }
  await button(target, 'חזרה').click()
  await target.waitForURL('**/#/more')
  await button(target, 'חזרה').click()
  await target.waitForSelector('.reader')
  await target.reload()
  await target.waitForSelector('.reader')
  const result = await readState(target)
  const separator = '\n\n──── הערה נוספת ────\n\n'
  const note = 'תוספות מהטלפון' + (legacy ? '' : separator + 'תוספות מהמחשב')
  const expected = {
    ...old,
    notes: { '4a.1': 'הערה מהטלפון' + separator + 'הערה מהמחשב' },
    tosafotDone: legacy ? [] : [comment],
    unclear: supportsFlags ? ['4a.1', '4a.2'] : ['4a.1'],
    tosafotUnclear: [comment],
    tosafotNotes: { [comment]: note },
  }
  assert.deepEqual(result, expected)
  await button(target, 'מחברת').click()
  const filters = target.getByRole('group', { name: 'סינון המחברת' })
  await button(filters, 'סימניות').click()
  assert.equal(await target.locator('.tosafotNoteItem').count(), 0)
  await button(filters, 'הערות').click()
  assert.equal(await target.locator('.noteItem').count(), 2)
  await button(filters, 'תוספות').click()
  assert.equal(await target.locator('.noteItem').count(), 1)
  assert.equal(await target.locator('.tosafotNoteItem span').textContent(), note)
  await target.locator('.tosafotNoteItem').click()
  await target.locator('.notebookSource').click()
  const card = target.locator(`.tosafotPanel [data-comment="${comment}"]`)
  assert.equal(await card.locator('.tosafotSaved').textContent(), note)
  assert.equal(await card.locator('.tosafotDone').getAttribute('aria-pressed'), String(!legacy))
  assert.equal(await button(card, 'לא הבנתי').getAttribute('aria-pressed'), 'true')
  assert.equal((await readState(target)).current, '4a.1')
  console.log('Verified notebook transfer:', from, '->', to)

  // A title alone is still a draft. Navigating away should also flush a body
  // entered immediately before switching pages, without pressing Save.
  await target.locator('.next').click()
  await button(target, 'מחברת').click()
  await button(target, 'הערה חדשה').click()
  const title = target.locator('.notebookPage .noteTitle input')
  const body = target.locator('.notebookPage .noteEditor textarea')
  const visitMap = async () => {
    await button(target, 'מפה').click()
    await target.locator('main.sitePage .dafCell').first().waitFor()
    await target.goBack()
    await title.waitFor()
  }
  await title.fill('כותרת לפני כתיבה')
  await visitMap()
  assert.equal(await title.inputValue(), 'כותרת לפני כתיבה')
  await body.fill('הערה במעבר למפה')
  await visitMap()
  await target.reload()
  assert.equal(await title.inputValue(), 'כותרת לפני כתיבה')
  assert.equal(await body.inputValue(), 'הערה במעבר למפה')
  assert.equal((await readState(target)).notes['4a.2'], 'הערה במעבר למפה')
  await target.locator('.notebookSource').click()

  // Reset the transferred progress, keeping private notes and review markers.
  await target.locator('.markDone').click()
  await target.evaluate(() => {
    localStorage.setItem('gemara.install.after', '123')
    sessionStorage.setItem('havruta.test', 'untouched')
  })
  const peer = await phone.newPage()
  await peer.goto(to)
  await peer.locator('.continueStudy').waitFor()
  const prior = await readState(target)
  await tools(target)
  const reset = button(target, 'איפוס התקדמות')
  const confirm = button(target, 'אישור איפוס')
  await reset.click()
  assert.ok(await button(target, 'ביטול').evaluate((el) => document.activeElement === el))
  await target.keyboard.press('Escape')
  assert.deepEqual(await readState(target), prior)
  await reset.click()
  await confirm.click()
  await target.getByText(/ההתקדמות אופסה/).waitFor()
  const fresh = { ...prior, current: '4a.1', done: [], tosafotDone: [], manualDafim: [] }
  assert.deepEqual(await readState(target), fresh)
  assert.deepEqual(
    await target.evaluate(() => [
      localStorage.getItem('gemara.started'),
      localStorage.getItem('gemara.install.after'),
      sessionStorage.getItem('havruta.test'),
    ]),
    [null, '123', 'untouched'],
  )
  await button(target, 'חזרה').click()
  await target.reload()
  await button(target, 'התחילו ללמוד').waitFor()
  await target.goBack()
  await button(target, 'התחילו ללמוד').waitFor()
  assert.deepEqual(await readState(target), fresh)
  await peer.locator('.continueStudy').click()
  await peer.locator('.markDone').click()
  assert.deepEqual(await readState(target), { ...fresh, done: ['4a.1'] })
  await peer.close()
  await target.evaluate(() => localStorage.setItem('gemara-haya.megillah.v1', '{'))
  await target.reload()
  await tools(target)
  await reset.click()
  await confirm.click()
  await target.getByText(/האיפוס לא בוצע/).waitFor()
  assert.equal(await target.evaluate(() => localStorage.getItem('gemara-haya.megillah.v1')), '{')
  console.log('Verified cancellation, selective reset, cross-tab updates and unreadable data protection')
} finally {
  await browser.close()
}

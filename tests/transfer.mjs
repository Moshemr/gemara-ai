// Exercise two isolated browser contexts. Files only cross through the public UI.
import { chromium } from 'playwright-core'
import { existsSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const from = process.env.SOURCE_URL ?? process.env.APP_URL ?? 'http://localhost:3000'
const to = process.env.APP_URL ?? from
const executablePath =
  process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
const button = (page, name) => page.getByRole('button', { name, exact: true })
async function readState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('gemara-haya.megillah.v1')))
}
async function addNote(page, note) {
  await button(page, 'הערה אישית').click()
  await page.locator('textarea').fill(note)
  await button(page, 'שמירת הערה').click()
}
try {
  const source = await browser.newPage()
  await source.goto(from)
  await button(source, 'סימנייה').click()
  await addNote(source, 'הערה מהמחשב')
  await button(source, 'שאלת חזרה').click()
  await button(source, 'סימון לחזרה').click()
  await source.locator('.next').click()
  await button(source, 'הגדרות תצוגה').click()
  await source.getByRole('switch').first().click()
  await button(source, 'סגירה').click()
  await button(source, 'המחברת שלי').click()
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
  assert.deepEqual(JSON.parse(file.buffer.toString()).data, old)
  const target = await browser.newPage({
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
  })
  await target.goto(to)
  await addNote(target, 'הערה מהטלפון')
  const before = await readState(target)
  await button(target, 'תפריט').click()
  await button(target, 'המחברת שלי').click()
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
    assert.ok(await target.locator('.modalBody').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await button(target, 'אישור ומיזוג').click()
    await target.getByText(/הייבוא הושלם/).waitFor()
  }
  await target.reload()
  await target.waitForSelector('.reader')
  const result = await readState(target)
  const expected = { ...old, notes: { '4a.1': 'הערה מהטלפון\n\n──── הערה נוספת ────\n\nהערה מהמחשב' } }
  assert.deepEqual(result, expected)
  console.log('Verified notebook transfer:', from, '->', to)
} finally {
  await browser.close()
}

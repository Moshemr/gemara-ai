import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import jsQR from 'jsqr'
import { chromium } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { preview } from '../scripts/room-preview.mjs'
import { storageKey } from '../src/utils/state.ts'

const server = process.env.ROOM_URL ? null : preview()
const base = new URL('/learn/', process.env.ROOM_URL ?? (await server.ready).origin).href
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
const secret = 'PRIVATE_NOTE_320'
const errors = []
const outbound = []
async function device(width) {
  const page = await browser.newPage({ viewport: { width, height: 780 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('websocket', (ws) => ws.on('framesent', ({ payload }) => outbound.push(String(payload))))
  return page
}
const role = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => role(p, name).click()
const ready = (p, selector) => p.locator(selector).first().waitFor()
const close = (p) => p.keyboard.press('Escape')
const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), storageKey)
async function layout(p) {
  await p.evaluate(() => document.fonts.ready)
  const bad = await p
    .locator('body,.hvHeader,.hvForm,.roomStudy,.modalBody,.roomStudyBar,.roomRecap,.hvPeople')
    .evaluateAll((nodes) =>
      nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className || n.tagName),
    )
  assert.deepEqual(bad, [])
  if (await p.locator('.roomStudyBar').count())
    assert((await p.locator('.roomStudyBar').boundingBox()).height <= 72)
}
async function name(p, n) {
  await p.locator('#hv-name').fill(n)
  await p.locator('.hvForm .primary').click()
}
async function scanInvite(dialog) {
  const image = await loadImage(await dialog.locator('.hvQr svg').screenshot({ animations: 'disabled' }))
  const { width, height } = image
  const ctx = createCanvas(width, height).getContext('2d')
  ctx.drawImage(image, 0, 0)
  const qr = jsQR(ctx.getImageData(0, 0, width, height).data, width, height)
  assert(qr, 'The displayed invitation QR must be readable')
  return qr.data
}
async function join(p, url, n, host) {
  await p.goto(url)
  await name(p, n)
  await p.getByText('ממתינים לאישור המנחה', { exact: true }).waitFor()
  assert.equal(await p.locator('.roomStudy, .hvQr').count(), 0)
  await click(host, 'אישור ' + n)
  await ready(p, '.roomStudy')
  assert.equal(await p.locator('.hvInvitation, .hvQr').count(), 0)
}
try {
  const host = await device(390),
    first = await device(320),
    second = await device(1240)
  await host.goto(base)
  await click(host, 'תפריט')
  await click(host.getByRole('dialog'), 'חברותא')
  await ready(host, '.hvForm')
  await layout(host)
  await name(host, 'משה')
  const invite = host.getByRole('dialog', { name: 'הזמנת חברים' })
  const url = await invite.locator('#hv-link').inputValue()
  assert.match(new URL(url).hash, /^#havruta=[0-9a-f]{32}$/)
  assert.equal(url, base + new URL(url).hash)
  await layout(host)
  const scanned = await scanInvite(invite)
  assert.equal(scanned, url)
  await first.goto(base)
  await first.locator('.continueStudy').click()
  await ready(first, '.reader')
  await first.evaluate(
    ([key, note]) => {
      const old = JSON.parse(localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify({
          ...old,
          current: '5b.3',
          notes: { '4a.1': note },
          unclear: ['5a.1'],
          manualDafim: [2],
        }),
      )
    },
    [storageKey, secret],
  )
  // Load the saved notebook, then open a same-document invite.
  await first.reload()
  await ready(first, '.reader')
  await join(first, scanned, 'דוד', invite)
  const inviteCode = await invite.locator('.hvJoinCode').innerText()
  await click(invite, 'ללימוד בחדר')
  const before = await saved(first)
  const code = inviteCode.trim()
  assert.match(code, /^\d{8}$/)
  await second.goto(base)
  await click(second, 'כלי עזר')
  await click(second.getByRole('dialog'), 'חברותא')
  await click(second, 'הצטרפות בקוד')
  await second.locator('#hv-code').fill(code)
  await name(second, 'יעל')
  await second.getByText('ממתינים לאישור המנחה', { exact: true }).waitFor()
  assert.equal(await second.locator('.roomStudy').count(), 0)
  await click(host, 'אישור יעל')
  await ready(second, '.roomStudy')
  assert.equal(await second.locator('.hvQr, .hvJoinCode').count(), 0)
  console.log('Approved two learners, nothing private in the invitation')
  for (const p of [host, first, second]) await layout(p)
  await first.locator('.roomFlag').click()
  await ready(host, '.roomFlag b:text-is("1")')
  await click(host, 'תוספות')
  await ready(first, '.tosafotCard[data-open=true]')
  await first.locator('.roomFlag').click()
  await ready(host, '.roomFlag b:text-is("1")')
  assert.equal(await second.locator('.roomFlag b').count(), 0)
  await host.locator('.questionBox > button').click()
  await first.locator('.roomDraft').fill(secret)
  await first.locator('.roomReady').click()
  await ready(host, '.roomCounts strong:text-is("1 מתוך 2")')
  await click(host, 'גילוי התשובה')
  await ready(second, '.roomAnswer')
  assert.equal(await second.locator('.roomDraft').inputValue(), '')
  assert(!outbound.some((s) => s.includes(secret)))
  await first.locator('.roomFollow').click()
  await ready(first, '.roomStudy[data-following=false]')
  await host.locator('.roomStudyNext').click()
  await ready(second, '.roomStudy[data-step="4a.2"]')
  assert.equal(await first.locator('.roomStudy').getAttribute('data-step'), '4a.1')
  await first.locator('.roomFollow').click()
  await ready(first, '.roomStudy[data-step="4a.2"]')
  assert.deepEqual(await saved(first), before)
  console.log('Verified synchronization, anonymous marks, local answers and independent reading')
  const people = 'משתתפים וניהול החדר'
  await click(host, people)
  await click(host, 'נעילת החדר')
  await role(host, 'פתיחת החדר').waitFor()
  await click(host, 'הזמנה')
  await invite.getByText('החדר נעול', { exact: true }).waitFor()
  assert.equal(await invite.locator('.hvQr svg').count(), 0)
  await close(host)
  await click(host, people)
  const visitor = await device(375)
  await visitor.goto(url)
  await name(visitor, 'אורח')
  await ready(visitor, '.hvForm [role=alert]')
  assert.match(await visitor.locator('[role=alert]').textContent(), /נעול/)
  await click(host, 'פתיחת החדר')
  await role(host, 'נעילת החדר').waitFor()
  await close(host)
  await name(visitor, 'אורח')
  await click(host, 'דחיית אורח')
  await ready(visitor, '.hvGateway [role=alert]')
  assert.equal(await visitor.locator('.roomStudy').count(), 0)
  await visitor.close()
  await click(host, people)
  const member = (p, n) => p.locator('.hvPerson').filter({ hasText: n })
  await click(member(host, 'יעל'), 'מינוי מחליף')
  await role(host, 'ביטול מחליף').waitFor()
  await close(host)
  await host.goto('about:blank')
  await role(second, 'סיום השיעור').waitFor({ timeout: 25000 })
  await host.goto(url)
  await ready(host, '.roomFollow')
  await click(second, people)
  await click(member(second, 'משה'), 'העברת הנחיה')
  await click(second, 'העברה')
  await role(host, 'סיום השיעור').waitFor()
  await role(second, 'סיום השיעור').waitFor({ state: 'detached' })
  console.log('Verified locking, rejection, automatic succession, reconnect and manual transfer')
  await click(host, 'סיום השיעור')
  await click(host, 'סיום והצגת סיכום')
  await ready(first, '.roomRecap')
  await layout(first)
  assert.deepEqual(
    await first.locator('.recapFlag').evaluateAll((nodes) => nodes.map((n) => n.dataset.id)),
    ['4a.1', '4a.1.1'],
  )
  const [download] = await Promise.all([
    first.waitForEvent('download', { timeout: 45000 }),
    first.locator('.recapDownload .primary').click(),
  ])
  const data = readFileSync(await download.path())
  assert(!data.includes(secret))
  const pdf = await PDFDocument.load(data)
  assert.equal(pdf.getPageCount(), 3)
  assert.deepEqual(await saved(first), before)
  for (const id of ['4a.1', '4a.1.1'])
    await first.locator('.recapChoices input[value="' + id + '"]').check()
  await click(first, 'סימון הבחירה כנלמדת')
  await first.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).done.length === 1, storageKey)
  assert.deepEqual(await saved(first), { ...before, done: ['4a.1'], tosafotDone: ['4a.1.1'] })
  for (const page of [first, host, second]) {
    await ready(page, '.roomRecap')
    await click(page, 'חזרה ללימוד האישי')
    await ready(page, '.reader, .continueStudy')
    assert.equal(new URL(page.url()).pathname, '/learn/')
  }
  assert.equal((await saved(first)).current, '5b.3')
  assert.deepEqual(errors, [])
  console.log('Checked recap PDF, explicit progress selection and personal notebook preservation')
} finally {
  await browser.close()
  await server?.dispose()
}

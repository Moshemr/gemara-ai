import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import jsQR from 'jsqr'
import { chromium } from 'playwright-core'
import { PDFDocument } from 'pdf-lib'
import { preview } from '../scripts/room-preview.mjs'
import { brand, slogan } from '../src/brand.ts'
import { storageKey } from '../src/utils/state.ts'

const server = process.env.ROOM_URL ? null : preview()
const base = new URL('/learn/', process.env.ROOM_URL ?? (await server.ready).origin).href
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
const secret = 'PRIVATE_NOTE_320'
const errors = []
const outbound = []
const sockets = new WeakMap()
async function device(width) {
  const page = await browser.newPage({ viewport: { width, height: 780 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('websocket', (ws) => {
    if (!ws.url().includes('/api/rooms/')) return
    sockets.set(page, (sockets.get(page) ?? 0) + 1)
    ws.on('framesent', ({ payload }) => outbound.push(String(payload)))
  })
  return page
}
const role = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => role(p, name).click()
const ready = (p, selector) => p.locator(selector).first().waitFor()
const close = (p) => p.keyboard.press('Escape')
const saved = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), storageKey)
const roomDescription = 'לומדים גמרא יחד, בזמן אמת, כל אחד מהמכשיר שלו.'
const description = (p) => p.locator('meta[name="description"]').getAttribute('content')
async function layout(p) {
  await p.evaluate(() => document.fonts.ready)
  const bad = await p
    .locator(
      'body,.hvHeader,.hvName,.hvTagline,.hvForm,.roomStudy,.modalBody,.roomStudyBar,.roomRecap,.hvPeople',
    )
    .evaluateAll((nodes) =>
      nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className || n.tagName),
    )
  assert.deepEqual(bad, [])
  if (await p.locator('.roomStudyBar').count()) {
    const controls = await p.locator('.roomStudyBar').boundingBox()
    assert(controls.height <= 72)
    if (p.viewportSize().width <= 790) {
      const nav = await p.locator('.bottomNav').boundingBox()
      assert(controls.y + controls.height <= nav.y + 1, 'Room controls must not cover navigation')
    } else {
      const sidebar = await p.locator('.dashboardSide').boundingBox()
      assert(controls.x + controls.width <= sidebar.x + 1, 'Room controls must not cover the sidebar')
    }
  }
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
  await click(host.locator('.bottomNav'), 'חברותא')
  await ready(host, '.hvForm')
  assert.equal(await host.title(), 'חברותא — ' + brand)
  assert.equal(await description(host), roomDescription)
  await layout(host)
  await name(host, 'משה')
  const invite = host.getByRole('dialog', { name: 'הזמנת חברים' })
  const url = await invite.locator('#hv-link').inputValue()
  assert.match(new URL(url).hash, /^#havruta=[0-9a-f]{32}$/)
  assert.equal(url, base + new URL(url).hash)
  const whatsapp = new URL(await invite.getByRole('link', { name: 'וואטסאפ' }).getAttribute('href'))
  assert.equal(whatsapp.origin, 'https://wa.me')
  assert.equal(
    whatsapp.searchParams.get('text'),
    `מזמין אותך ללמוד איתי חברותא ב״${brand}״. נכנסים לקישור ומצטרפים לחדר: ${url}`,
  )
  await layout(host)
  const scanned = await scanInvite(invite)
  assert.equal(scanned, url)
  await click(invite, 'ללימוד בחדר')
  await click(host, 'יציאה מהחדר')
  await role(host, 'סיום השיעור לכולם').waitFor()
  assert.equal(await host.getByRole('radio').count(), 0)
  await click(host, 'חזרה לחדר')
  await click(host, 'הזמנת חברים')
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
  await second.goto(base + '#personal')
  await click(second.locator('.dashboardSide'), 'חברותא')
  await ready(second, '.hvForm')
  await ready(second, '.dashboardSide [aria-current="page"]:has-text("חברותא")')
  await layout(second)
  await click(second, 'הצטרפות בקוד')
  await second.locator('#hv-code').fill(code)
  await name(second, 'יעל')
  await second.getByText('ממתינים לאישור המנחה', { exact: true }).waitFor()
  assert.equal(await second.locator('.roomStudy').count(), 0)
  await click(host, 'אישור יעל')
  await ready(second, '.roomStudy')
  assert.equal(await second.locator('.hvQr, .hvJoinCode').count(), 0)
  console.log('Approved two learners, nothing private in the invitation')
  for (const p of [host, first, second]) {
    await layout(p)
    assert.equal(await p.title(), 'חברותא — ' + brand)
    assert.equal(await description(p), roomDescription)
    assert.equal(await p.locator('.hvHeader .hvName').innerText(), brand)
    const tagline = p.locator('.hvHeader .hvTagline')
    assert.equal(await tagline.textContent(), slogan)
    assert.equal(await tagline.isVisible(), p.viewportSize().width > 790)
  }
  await first.locator('.roomFlag').click()
  await ready(host, '.roomFlag b:text-is("1")')
  await click(host, 'תוספות')
  await ready(first, '.tosafotCard[data-open=true]')
  await first.locator('.roomFlag').click()
  await ready(host, '.roomFlag b:text-is("1")')
  assert.equal(await second.locator('.roomFlag b').count(), 0)
  await host.locator('.questionBox > button').click()
  await first.locator('.roomDraft').fill(secret)
  const firstSocketCount = sockets.get(first)
  assert(firstSocketCount > 0)
  await click(first.locator('.bottomNav'), 'מחברת')
  await ready(first, '.sitePage[data-page="notes"]')
  assert.notEqual(await description(first), roomDescription)
  const active = first.locator('.activeRoomBar')
  await active.getByText('חברותא פעילה').waitFor()
  const strip = await active.boundingBox()
  const nav = await first.locator('.bottomNav').boundingBox()
  assert(strip.y + strip.height <= nav.y + 1, 'Active room indicator must sit above navigation')
  assert.equal(await first.locator('dialog[open]').count(), 0)
  await first.goBack()
  await ready(first, '.roomDraft')
  await first.goForward()
  await click(active, 'חזרה לחדר')
  await ready(first, '.roomDraft')
  assert.equal(await description(first), roomDescription)
  assert.equal(await first.locator('.roomDraft').inputValue(), secret)
  assert.equal(
    sockets.get(first),
    firstSocketCount,
    'Internal navigation should not reconnect the room socket',
  )
  await click(second.locator('.dashboardSide'), 'מושגי יסוד')
  await ready(second, '.sitePage[data-page="concepts"]')
  await second.reload()
  await ready(second, '.sitePage[data-page="concepts"]')
  await second.locator('.activeRoomBar').getByText('חברותא פעילה').waitFor()
  await first.locator('.roomReady').click()
  await ready(host, '.roomCounts strong:text-is("1 מתוך 2")')
  await click(host, 'גילוי התשובה')
  await click(second.locator('.activeRoomBar'), 'חזרה לחדר')
  await ready(second, '.roomAnswer')
  assert.equal(new URL(second.url()).hash, new URL(url).hash)
  assert.equal(await second.locator('.roomDraft').inputValue(), '')
  assert(!outbound.some((s) => s.includes(secret)))
  // Enter and exit the focused view without losing the private quiz draft.
  await click(first, 'מצב לימוד')
  await ready(first, '.roomFocusBar[data-following=true]')
  assert.equal(await first.locator('.hvHeader').isVisible(), false)
  assert.equal(await first.locator('.bottomNav').isVisible(), false)
  await first.locator('.focusExit').click()
  await ready(first, '.roomDraft')
  assert.equal(await first.locator('.roomDraft').inputValue(), secret)
  await first.locator('.roomFollow').click()
  await ready(first, '.roomStudy[data-following=false]')
  for (const p of [host, first]) {
    await click(p, 'מצב לימוד')
    await ready(p, '.roomFocusBar[data-step="4a.1"]')
    assert.equal(p.url(), url)
  }
  // The answer, private draft and controls may occupy several lower pages.
  // Even a host's sub-page movements must stay on their own device.
  const hostNext = host.locator('.focusNext')
  for (let part = 0; (await hostNext.textContent()) === 'המשך'; part++) {
    assert.ok(part < 10, 'host review pagination stalled')
    const beforePart = await host.locator('.focusReader').getAttribute('data-part')
    await hostNext.click()
    assert.notEqual(await host.locator('.focusReader').getAttribute('data-part'), beforePart)
    assert.equal(await second.locator('.roomStudy').getAttribute('data-step'), '4a.1')
    assert.equal(await host.locator('.roomFocusBar').getAttribute('data-step'), '4a.1')
  }
  assert.equal(await hostNext.textContent(), 'לשלב הבא')
  await hostNext.click()
  await ready(second, '.roomStudy[data-step="4a.2"]')
  assert.equal(await first.locator('.roomFocusBar').getAttribute('data-step'), '4a.1')
  await first.locator('.roomFollow').click()
  await ready(first, '.roomFocusBar[data-step="4a.2"][data-following=true]')
  await ready(host, '.roomFocusBar[data-step="4a.2"]')
  // Local pagination on a smaller phone must not move the host or other readers.
  await first.setViewportSize({ width: 320, height: 480 })
  await ready(first, '.focusNext')
  const sent = outbound.length
  await click(first, 'הגדלת טקסט')
  const afterResize = { ...before, focusSize: 3 }
  assert.deepEqual(await saved(first), afterResize)
  assert.ok(await role(first, 'הגדלת טקסט').isDisabled())
  assert.ok(await role(host, 'הגדלת טקסט').isEnabled())
  await first.locator('.focusNext').click()
  await first.locator('.roomReady').click()
  await ready(host, '.roomCounts strong:text-is("1 מתוך 2")')
  assert(!outbound.slice(sent).some((s) => JSON.parse(s).type === 'move'))
  assert(!outbound.some((s) => s.includes('focusSize')))
  assert(!outbound.some((s) => s.includes(secret)))
  assert.equal(await second.locator('.roomStudy').getAttribute('data-step'), '4a.2')
  await first.setViewportSize({ width: 320, height: 780 })
  await first.goBack()
  await ready(first, '.roomStudy[data-step="4a.2"]')
  await host.locator('.focusExit').click()
  await ready(host, '.roomStudy[data-step="4a.2"]')
  assert.equal(first.url(), url)
  assert.equal(host.url(), url)
  assert.equal(sockets.get(first), firstSocketCount, 'Focus mode must preserve the original socket')
  assert.deepEqual(await saved(first), afterResize)
  console.log('Verified focus, local paging, synchronization, anonymous marks and independent reading')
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
  await click(host, 'יציאה מהחדר')
  const handover = host.locator('.hvHandover')
  await handover.getByText('אתה מנחה את החדר').waitFor()
  const transfer = role(handover, 'העברת הנחיה ויציאה')
  assert(await transfer.isDisabled(), 'Never preselect the new host')
  await click(handover, 'ביטול')
  await role(host, 'סיום השיעור').waitFor()
  await click(host, 'יציאה מהחדר')
  await handover.getByRole('radio', { name: /יעל/ }).check()
  await transfer.click()
  await ready(host, '.continueStudy, .reader')
  await role(second, 'סיום השיעור').waitFor()
  assert.equal(await host.locator('.activeRoomBar, .hvApp').count(), 0)
  assert.equal(
    await host.evaluate(
      (hash) => sessionStorage.getItem('havruta.' + hash),
      new URL(url).hash.split('=')[1],
    ),
    null,
  )
  assert(
    outbound.findLastIndex((cmd) => cmd.includes('"type":"leave"')) >
      outbound.findLastIndex((cmd) => cmd.includes('"type":"transfer"')),
  )
  await click(first, 'מצב לימוד')
  await ready(first, '.roomFocusBar')
  assert.ok(await role(first, 'הגדלת טקסט').isDisabled())
  await click(second, 'סיום השיעור')
  await click(second, 'סיום והצגת סיכום')
  await ready(first, '.roomRecap')
  assert.equal(await first.title(), 'סיכום המפגש — ' + brand)
  assert.equal(await first.locator('.roomFocusBar').count(), 0)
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
  assert.deepEqual(await saved(first), afterResize)
  for (const id of ['4a.1', '4a.1.1'])
    await first.locator('.recapChoices input[value="' + id + '"]').check()
  await click(first, 'סימון הבחירה כנלמדת')
  await first.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).done.length === 1, storageKey)
  assert.deepEqual(await saved(first), { ...afterResize, done: ['4a.1'], tosafotDone: ['4a.1.1'] })
  for (const page of [first, second]) {
    await ready(page, '.roomRecap')
    await click(page, 'חזרה ללימוד האישי')
    await ready(page, '.reader:visible, .continueStudy, .dashboardHome')
    assert.equal(new URL(page.url()).pathname, '/learn/')
  }
  assert.equal((await saved(first)).current, '5b.3')
  assert.deepEqual(errors, [])
  console.log('Checked recap PDF, explicit progress selection and personal notebook preservation')
} finally {
  await browser.close()
  await server?.dispose()
}

import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { steps } from '../src/data/megillah/lessons.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { storageKey } from '../src/utils/state.ts'
import { appURL } from './app-url.mjs'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
const errors = []

async function open(width, height, zoom, path = appURL + '#study') {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: 'reduce',
    hasTouch: true,
  })
  page.setDefaultTimeout(8000)
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript((key) => {
    Element.prototype.requestFullscreen = undefined
    localStorage.setItem(key + '.guest.focus.used', 'yes')
  }, storageKey)
  await page.goto(path)
  await page.locator('.focusEnter').waitFor()
  await page.evaluate((scale) => {
    document.documentElement.style.fontSize = 16 * scale + 'px'
    return document.fonts.ready
  }, zoom)
  await page.locator('.focusEnter').click()
  await page.locator('.focusReader').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function readAll(width, height, zoom) {
  const page = await open(width, height, zoom)
  const results = await page.evaluate(async () => {
    const get = (selector) => document.querySelector(selector)
    const source = {}
    let continued = false
    let summaries = 0
    let nextSteps = 0
    for (let i = 0; i < 700; i++) {
      const { step, part } = get('.focusReader').dataset
      const check = (ok, detail) => {
        if (!ok)
          throw new Error(
            innerWidth + '×' + innerHeight + ' step ' + step + ' part ' + part + ' ' + detail,
          )
      }
      const stage = get('.focusStage').getBoundingClientRect()
      const sheet = get('.focusSheet').getBoundingClientRect()
      check(sheet.height <= stage.height + 1, 'vertical overflow ' + sheet.height + ' > ' + stage.height)
      check(document.scrollingElement.scrollHeight <= innerHeight + 1, 'document overflow')
      for (const el of document.querySelectorAll(
        '.focusReader,.focusHead,.focusStage,.focusSheet,.focusPaper,.focusPiece,.focusGloss,.focusLine,.focusLayers,.focusNav,.focusNav button',
      )) {
        if (el.offsetHeight)
          check(el.scrollWidth <= el.clientWidth + 2, 'horizontal overflow ' + el.className)
      }
      check(document.querySelectorAll('.focusNext').length === 1, 'expected a single primary button')
      const next = get('.focusNext')
      if (Number(part) > 1)
        check(get('.focusCount')?.textContent.startsWith('חלק ' + part + ' מתוך '), 'missing count')
      const visible = [...document.querySelectorAll('.focusPiece')].filter((node) => node.offsetHeight)
      if (visible.length) {
        const pieces = (source[step] ??= [])
        for (const piece of visible)
          pieces[Number(piece.dataset.piece)] = piece.querySelector('.source').textContent
        if (visible[0].dataset.continue === 'true') {
          check(visible[0].querySelector('.focusContinues')?.offsetHeight, 'unmarked continuation')
          continued = true
        }
        check(next.textContent === 'המשך', 'incorrect within-step CTA')
      }
      if (get('.focusQuiz h2')?.offsetHeight && get('.focusQuiz h2')?.innerText === 'סיכום הסוגיה')
        summaries++
      if (next.textContent === 'לשלב הבא') nextSteps++
      if (next.textContent === 'יציאה')
        return { source, continued, summaries, nextSteps, screens: i + 1 }
      next.click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    throw new Error('Reader did not reach the end of the tractate')
  })
  assert.deepEqual(
    Object.keys(results.source),
    steps.map((step) => step.id),
  )
  for (const step of steps)
    assert.equal(
      results.source[step.id].join(' '),
      [step.before, step.text, step.after].filter(Boolean).join(' '),
      step.id,
    )
  assert.equal(results.nextSteps, steps.length - 1)
  assert.equal(results.summaries, new Set(steps.map((s) => s.lesson)).size)
  if (zoom > 1) assert.equal(results.continued, true)
  console.log('Focus layout', width, height, zoom, results.screens, 'screens with complete source text')
  await page.close()
}

async function commentary() {
  const page = await open(390, 844, 1, new URL('/s/megillah/step/4a-5-1/', appURL).href)
  const el = (selector) => page.locator(selector)
  const paper = el('.focusPaper')
  const gloss = el('.focusGloss')
  const art = el('.focusOpen')
  assert.ok((await paper.boundingBox()).y < (await gloss.boundingBox()).y)
  if (await art.isVisible()) assert.ok((await gloss.boundingBox()).y < (await art.boundingBox()).y)
  await el('[aria-label="פתיחת המחשה"]:visible').click()
  await el('.focusArt[data-full="true"]').waitFor()
  await el('.focusFold').click()
  await el('#focusTab2').click()
  await el('.focusTosafot select').selectOption('4a.5.3')
  const original = []
  const y = (await paper.boundingBox()).y
  const next = el('.focusPager button:last-child')
  assert.ok(await next.isVisible())
  for (let i = 0; i < 60; i++) {
    assert.ok(Math.abs((await paper.boundingBox()).y - y) < 1, 'source shifted while paging')
    original.push(
      ...(await el('.focusLine[data-original=true]:visible').evaluateAll((lines) =>
        lines.map((line) => line.lastChild.textContent),
      )),
    )
    if (await next.isDisabled()) break
    await next.click()
  }
  assert.equal(original.join(' '), tosafot.find((item) => item.id === '4a.5.3').text)
  const anchor = await el('.focusLine:visible').first().getAttribute('data-piece')
  const visible = el('.focusLine[data-piece="' + anchor + '"]')
  await el('#focusTab0').click()
  await el('#focusTab2').click()
  await visible.waitFor()
  await page.setViewportSize({ width: 844, height: 390 })
  await el('.focusStage[data-split=true]').waitFor()
  await visible.waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await el('.focusStage[data-split=false]').waitFor()
  await visible.waitFor()
  await page.close()
}

try {
  await readAll(320, 568, 2)
  await readAll(844, 390, 1)
  await readAll(1280, 850, 1)
  await commentary()
  assert.deepEqual(errors, [])
  console.log('Long Tosafot, mobile illustration and rotation passed')
} finally {
  await browser.close()
}

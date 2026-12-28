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
    hasTouch: width < 900,
    isMobile: width < 900,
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

async function readAll(width, height, zoom = 1, size = 2) {
  const page = await open(width, height, zoom)
  if (size === 3) await page.getByRole('button', { name: 'הגדלת טקסט', exact: true }).click()
  const results = await page.evaluate(async (size) => {
    const get = (selector) => document.querySelector(selector)
    const source = {}
    const answers = new Set()
    const explanation = {}
    const fonts = {}
    const checkArt = innerWidth >= 1280 || innerWidth === 390
    const illustrations = []
    // Allow React to commit, then let the illustration measure its card.
    const artClick = async (button) => {
      button.click()
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
    }
    let continued = false
    let summaries = 0
    let nextSteps = 0
    for (let i = 0; i < 2000; i++) {
      const { step, part, size: level } = get('.focusReader').dataset
      const check = (ok, detail) => {
        if (!ok)
          throw new Error(
            `${innerWidth}×${innerHeight} size ${level} step ${step} part ${part} ${detail}`,
          )
      }
      check(Number(level) === size, 'size changed on navigation')
      const stage = get('.focusStage').getBoundingClientRect()
      const sheet = get('.focusSheet').getBoundingClientRect()
      const fits = (inner, outer) =>
        inner.top >= outer.top - 1 &&
        inner.bottom <= outer.bottom + 1 &&
        inner.left >= outer.left - 1 &&
        inner.right <= outer.right + 1
      check(fits(sheet, stage), 'sheet outside stage (' + sheet.height + ' vs ' + stage.height + ')')
      check(get('.focusHead').getBoundingClientRect().bottom <= stage.top + 1, 'header overlap')
      check(get('.focusNav').getBoundingClientRect().top >= stage.bottom - 1, 'navigation overlap')
      check(document.scrollingElement.scrollHeight <= innerHeight + 1, 'document overflow')
      check(document.scrollingElement.scrollWidth <= innerWidth + 1, 'document too wide')
      for (const el of document.querySelectorAll(
        '.focusReader,.focusHead,.focusHeading,.focusStage,.focusSheet,.focusPaper,.focusPiece,.focusGloss,.focusLine,.focusLayers,.focusNav,.focusNav button',
      )) {
        if (!el.offsetHeight) continue
        check(el.scrollWidth <= el.clientWidth + 2, 'horizontal overflow ' + el.className)
        check(el.scrollHeight <= el.clientHeight + 2, 'vertical overflow ' + el.className)
      }
      check(document.querySelectorAll('.focusNext').length === 1, 'expected a single primary button')
      const next = get('.focusNext')
      const count = get('.focusCount')
      if (Number(part) > 1 || count) {
        check(
          count?.offsetHeight && count.textContent.startsWith('חלק ' + part + ' מתוך '),
          'missing count',
        )
        const total = Number(count.textContent.split(' ').at(-1))
        check(total > 1 && Number(part) <= total, 'invalid count')
      }
      // Checking scrollHeight alone misses clipped rows in a fixed or overflow-hidden card.
      const capture = (node, card, kind) => {
        const font = getComputedStyle(node).fontSize
        fonts[kind] ??= font
        check(font === fonts[kind], kind + ' changed size from ' + fonts[kind] + ' to ' + font)
        const range = document.createRange()
        range.selectNodeContents(node)
        const ink = range.getBoundingClientRect()
        check(
          ink.height > 0 && fits(ink, card.getBoundingClientRect()) && fits(ink, stage),
          'clipped ' + kind,
        )
      }
      const visible = [...document.querySelectorAll('.focusPiece')].filter((node) => node.offsetHeight)
      if (visible.length) {
        const pieces = (source[step] ??= [])
        for (const piece of visible) {
          const text = piece.querySelector('.source')
          capture(text, get('.focusPaper'), 'source')
          pieces[Number(piece.dataset.piece)] = text.textContent
        }
        if (visible[0].dataset.continue === 'true') {
          check(visible[0].querySelector('.focusContinues')?.offsetHeight, 'unmarked continuation')
          continued = true
        }
        check(next.textContent === 'המשך', 'incorrect within-step CTA')
      }
      for (const line of document.querySelectorAll('.focusLine')) {
        if (!line.offsetHeight) continue
        capture(line, get('.focusGloss'), 'explanation')
        const lines = (explanation[step] ??= [])
        lines[Number(line.dataset.piece)] = line.textContent
      }
      if (checkArt && visible.length && part === '1') {
        const mobile = innerWidth === 390
        if (mobile) await artClick(get('.focusOpenSmall'))
        illustrations.push(step)
        for (let panelNumber = 1; ; panelNumber++) {
          check(panelNumber <= 20, 'illustration pager stalled')
          const art = get('.focusArt')
          check(
            art?.offsetHeight && fits(art.getBoundingClientRect(), stage),
            'missing or clipped illustration',
          )
          const panel = art.getBoundingClientRect()
          const photo = get('.focusArt .picture .art, .focusArt .fiveScene .dafArt')
          const fold = get('.focusFold').getBoundingClientRect()
          if (photo?.offsetHeight) {
            const picture = photo.getBoundingClientRect()
            check(Math.abs(picture.width - panel.width) <= 3, 'illustration width')
            check(Math.abs(picture.top - fold.bottom) <= 2, 'gap above illustration')
          }
          const visual = get('.focusScene .readVisual').getBoundingClientRect()
          check(Math.abs(visual.bottom - panel.bottom) <= 2, 'gap below illustration')
          const advance = get('.focusArtParts button:last-child')
          if (!advance || advance.disabled) break
          await artClick(advance)
        }
        if (mobile) await artClick(get('.focusFold'))
      }
      for (const node of document.querySelectorAll('.focusQuestion,.focusRecall'))
        if (node.offsetHeight) capture(node, get('.focusPaper'), 'source')
      const reveal = get('.focusQuizTools .focusChip')
      if (reveal?.offsetHeight && reveal.textContent === 'גילוי התשובה') {
        answers.add(step)
        reveal.click()
        await new Promise((resolve) => setTimeout(resolve, 0))
        continue
      }
      if (get('.focusQuiz h2')?.offsetHeight && get('.focusQuiz h2')?.innerText === 'סיכום הסוגיה')
        summaries++
      if (next.textContent === 'לשלב הבא') nextSteps++
      if (next.textContent === 'יציאה')
        return {
          source,
          answers: answers.size,
          explanation,
          fonts,
          illustrations: checkArt ? illustrations : null,
          continued,
          summaries,
          nextSteps,
          screens: i + 1,
        }
      next.click()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    throw new Error('Reader did not reach the end of the tractate')
  }, size)
  assert.equal(steps.length, 74)
  if (results.illustrations)
    assert.deepEqual(
      results.illustrations,
      steps.map((step) => step.id),
    )
  for (const texts of [results.source, results.explanation])
    assert.deepEqual(
      Object.keys(texts),
      steps.map((step) => step.id),
    )
  for (const step of steps) {
    assert.equal(
      results.source[step.id].join(' '),
      [step.before, step.text, step.after].filter(Boolean).join(' '),
      step.id,
    )
    assert.equal(results.explanation[step.id].join(' '), step.title + ' ' + step.explanation, step.id)
  }
  assert.equal(results.nextSteps, steps.length - 1)
  assert.equal(results.answers, steps.length)
  assert.equal(results.summaries, new Set(steps.map((s) => s.lesson)).size)
  if (zoom > 1) assert.equal(results.continued, true)
  console.log(
    'Focus layout',
    width,
    height,
    { zoom, size, ...results.fonts },
    results.screens,
    'screens with complete source and explanation',
  )
  await page.close()
  return parseFloat(results.fonts.source)
}

async function commentary() {
  const page = await open(390, 844, 1, new URL('/s/megillah/step/4a-5-1/', appURL).href)
  const el = (selector) => page.locator(selector)
  const paper = el('.focusPaper')
  const gloss = el('.focusGloss')
  assert.ok((await paper.boundingBox()).y < (await gloss.boundingBox()).y)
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
  // Exiting returns to the same speaker. Re-entry should also restore
  // the exact original reading unit in a multi-screen commentary.
  await el('.focusExit').click()
  await el('.focusEnter:focus').waitFor()
  await el('.focusEnter').click()
  await visible.waitFor()
  await page.close()
}

try {
  for (const [width, height] of [
    [390, 844],
    [1920, 1080],
  ]) {
    const normal = await readAll(width, height)
    const largest = await readAll(width, height, 1, 3)
    assert.ok(largest > normal, 'maximum size must enlarge the source')
  }
  await readAll(320, 568, 2)
  await readAll(568, 320, 1, 3)
  await readAll(320, 480, 1, 3)
  await readAll(844, 390)
  await readAll(844, 390, 1, 3)
  await readAll(1280, 850)
  await commentary()
  assert.deepEqual(errors, [])
  console.log('Long Tosafot, mobile illustration and rotation passed')
} finally {
  await browser.close()
}

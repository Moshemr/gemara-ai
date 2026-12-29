import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { steps } from '../src/data/megillah/lessons.ts'
import { lessonSummaries } from '../src/data/megillah/summaries.ts'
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
  const resize = page.getByRole('button', { name: size < 2 ? 'הקטנת טקסט' : 'הגדלת טקסט', exact: true })
  for (let i = 0; i < Math.abs(size - 2); i++) await resize.click()
  const results = await page.evaluate(async (size) => {
    const get = (selector) => document.querySelector(selector)
    const texts = { source: {}, explanation: {}, question: {}, answer: {}, summary: {} }
    const revealed = new Set()
    const checkedArt = new Set()
    const fonts = {}
    const mobile = innerWidth < 900
    // Let React commit and measure the page, without a frame delay for every click.
    const click = async (button) => {
      button.click()
      if (window.scheduler?.yield) await window.scheduler.yield()
      else await new Promise((resolve) => setTimeout(resolve, 0))
    }
    const fits = (inner, outer) =>
      inner.top >= outer.top - 1 &&
      inner.bottom <= outer.bottom + 1 &&
      inner.left >= outer.left - 1 &&
      inner.right <= outer.right + 1
    const close = (a, b) => Math.abs(a - b) <= 1
    let baseline
    let continued = false
    let nextSteps = 0
    for (let i = 0; i < 15000; i++) {
      const { step, part, size: level } = get('.focusReader').dataset
      const quiz = get('.focusGloss .focusQuiz')
      const phase = quiz?.querySelector('h2')?.innerText ?? 'reading'
      const check = (ok, detail) => {
        if (!ok)
          throw new Error(
            `${innerWidth}×${innerHeight} size ${level} step ${step} ${phase} part ${part} ${detail}`,
          )
      }
      check(Number(level) === size, 'size changed on navigation')
      const stage = get('.focusStage').getBoundingClientRect()
      const sheet = get('.focusSheet').getBoundingClientRect()
      const paper = get('.focusPaper')?.getBoundingClientRect()
      const gloss = get('.focusGloss')?.getBoundingClientRect()
      check(paper?.height && gloss?.height, 'missing source or lower card')
      check(fits(sheet, stage), 'sheet outside stage (' + sheet.height + ' vs ' + stage.height + ')')
      check(fits(paper, sheet) && fits(gloss, sheet), 'card outside sheet')
      check(close(paper.top, stage.top) && close(gloss.bottom, stage.bottom), 'unused stage height')
      check(
        paper.bottom <= gloss.top && close(paper.left, gloss.left) && close(paper.right, gloss.right),
        'expected source above lower card',
      )
      const edges = [paper.top, paper.bottom, gloss.top, gloss.bottom, paper.left, paper.right]
      baseline ??= edges
      check(
        edges.every((edge, n) => close(edge, baseline[n])),
        'cards moved ' + edges + ' vs ' + baseline,
      )
      check(get('.focusHead').getBoundingClientRect().bottom <= stage.top + 1, 'header overlap')
      check(get('.focusNav').getBoundingClientRect().top >= stage.bottom - 1, 'navigation overlap')
      check(document.scrollingElement.scrollHeight <= innerHeight + 1, 'document overflow')
      check(document.scrollingElement.scrollWidth <= innerWidth + 1, 'document too wide')
      for (const el of document.querySelectorAll(
        '.focusReader,.focusHead,.focusHeading,.focusStage,.focusSheet,.focusBody,.focusTools,.focusPaper,.focusPiece,.focusGloss,.focusLine,.focusLayers,.focusQuiz,.focusQuizTools,.focusNav,.focusNav button',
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
      // Range bounds catch clipped text in a fixed-height or overflow-hidden card.
      // Piece IDs are positions in the original text. Some positions share a page
      // or a single rendered unit, and a pinned source can appear more than once.
      const capture = (node, card, kind) => {
        const font = getComputedStyle(node).fontSize
        fonts[kind] ??= font
        check(font === fonts[kind], kind + ' changed size from ' + fonts[kind] + ' to ' + font)
        const range = document.createRange()
        range.selectNodeContents(node)
        const ink = range.getBoundingClientRect()
        check(
          node.checkVisibility({ visibilityProperty: true }) &&
            ink.height > 0 &&
            fits(ink, card) &&
            fits(ink, stage),
          'clipped ' + kind,
        )
        const id = node.closest('[data-piece]')?.dataset.piece
        check(/^\d+$/.test(id), 'missing piece ID for ' + kind)
        const units = (texts[kind][step] ??= {})
        check(!(id in units) || units[id] === node.textContent, 'piece changed ' + kind + ' ' + id)
        units[id] = node.textContent
      }
      const visible = (selector) =>
        [...document.querySelectorAll(selector)].filter((node) => node.offsetHeight)
      check(get('.focusLayers [role=tablist]').children.length === 4, 'unstable tab list')
      for (const selector of ['.sourceCount', '.focusPager']) {
        const label = get(selector)
        if (!label || label.getAttribute('aria-hidden') === 'true') continue
        check(/^חלק [0-9]+ מתוך [0-9]+$/.test(label.textContent.trim()), 'missing label ' + selector)
        check(
          [...label.querySelectorAll('button svg')].filter(
            (svg) => svg.getBoundingClientRect().width > 0,
          ).length === 2,
          'missing paging arrows ' + selector,
        )
      }
      const pieces = visible('.focusPaper .focusPiece')
      check(pieces.length, 'empty source')
      for (const piece of pieces) capture(piece.querySelector('.source'), paper, 'source')
      if (pieces[0].dataset.continue === 'true') {
        check(pieces[0].querySelector('.focusContinues')?.offsetHeight, 'unmarked continuation')
        continued = true
      }
      if (quiz) {
        const summary = phase === 'סיכום הסוגיה'
        check(quiz.offsetHeight && fits(quiz.getBoundingClientRect(), gloss), 'quiz outside lower card')
        for (const line of visible('.focusQuiz p')) {
          if (summary) capture(line, gloss, 'summary')
          else if (line.matches('.focusQuestion')) capture(line, gloss, 'question')
          else if (line.matches('.focusAnswer')) capture(line, gloss, 'answer')
        }
      } else {
        const lines = visible('.focusGloss .focusLine')
        check(lines.length, 'empty explanation')
        for (const line of lines) capture(line, gloss, 'explanation')
        check(next.textContent === 'המשך', 'incorrect within-step CTA')
      }
      // The illustration must remain available on reading, question, answer
      // and summary pages, even on a short landscape phone.
      if (mobile) {
        const openArt = get('.focusOpenSmall')
        check(
          !get('.focusArt') && openArt?.offsetHeight && fits(openArt.getBoundingClientRect(), stage),
          'expected collapsed illustration',
        )
      }
      const artKey = [step, phase, revealed.has(step)].join('/')
      if (!mobile || !checkedArt.has(artKey)) {
        checkedArt.add(artKey)
        if (mobile) await click(get('.focusOpenSmall'))
        for (let panelNumber = 1; ; panelNumber++) {
          check(panelNumber <= 20, 'illustration pager stalled')
          const art = get('.focusArt')
          check(art?.offsetHeight && art.dataset.full === String(mobile), 'wrong illustration mode')
          const panel = art.getBoundingClientRect()
          check(
            fits(panel, stage) && close(panel.top, stage.top) && close(panel.bottom, stage.bottom),
            'illustration does not fill stage height',
          )
          if (mobile) {
            const frame = get('.focusArtFrame').getBoundingClientRect()
            check(close(frame.left, stage.left) && close(frame.right, stage.right), 'partial overlay')
          } else {
            check(panel.right <= sheet.left, 'illustration overlaps reading cards')
          }
          if (!mobile || innerWidth === 390) {
            const photo = get('.focusArt .picture .art, .focusArt .fiveScene .dafArt')
            const fold = get('.focusFold').getBoundingClientRect()
            if (photo?.offsetHeight) {
              const picture = photo.getBoundingClientRect()
              check(Math.abs(picture.width - panel.width) <= 3, 'illustration width')
              check(Math.abs(picture.top - fold.bottom) <= 2, 'gap above illustration')
            }
            const visual = get('.focusScene .readVisual').getBoundingClientRect()
            check(Math.abs(visual.bottom - panel.bottom) <= 2, 'gap below illustration')
          }
          const advance = get('.focusArtParts button:last-child')
          if (!advance || advance.disabled) break
          await click(advance)
        }
        if (mobile) {
          await click(get('.focusFold'))
          check(!get('.focusArt'), 'overlay stayed open')
        }
      }
      const reveal = get('.focusQuizTools .focusChip')
      if (reveal?.offsetHeight && reveal.textContent === 'גילוי התשובה') {
        check(!revealed.has(step), 'answer failed to open')
        revealed.add(step)
        await click(reveal)
        continue
      }
      if (next.textContent === 'לשלב הבא') nextSteps++
      if (next.textContent === 'יציאה')
        return { texts, revealed: revealed.size, fonts, continued, nextSteps, screens: i + 1 }
      await click(next)
    }
    throw new Error('Reader did not reach the end of the tractate')
  }, size)
  assert.equal(steps.length, 484)
  const { source, explanation, question, answer, summary } = results.texts
  for (const texts of [source, explanation, question, answer])
    assert.deepEqual(
      Object.keys(texts),
      steps.map((step) => step.id),
    )
  const endings = steps.filter((s) => s.index === s.lesson.steps.length - 1)
  assert.deepEqual(
    Object.keys(summary),
    endings.map((s) => s.id),
  )
  const join = (units) => Object.values(units).join(' ')
  for (const step of steps) {
    assert.equal(
      join(source[step.id]),
      [step.before, step.text, step.after].filter(Boolean).join(' '),
      step.id,
    )
    assert.equal(join(explanation[step.id]), step.title + ' ' + step.explanation, step.id)
    assert.equal(join(question[step.id]), step.question, step.id)
    assert.equal(join(answer[step.id]), step.answer, step.id)
  }
  for (const { id, lesson } of endings) {
    const expected = lessonSummaries[lesson.steps[0].id]
    for (const text of [expected.question, expected.conclusion, expected.open])
      assert.ok(join(summary[id]).includes(text), 'incomplete summary for ' + id)
  }
  assert.equal(results.nextSteps, steps.length - 1)
  assert.equal(results.revealed, steps.length)
  if (zoom > 1) assert.equal(results.continued, true)
  console.log(
    'Focus layout',
    width,
    height,
    { zoom, size, ...results.fonts },
    results.screens,
    'screens with complete source, explanation, review and summary',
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
  const original = {}
  const y = (await paper.boundingBox()).y
  const next = el('.focusPager button:last-child')
  assert.ok(await next.isVisible())
  for (let i = 0; i < 60; i++) {
    assert.ok(Math.abs((await paper.boundingBox()).y - y) < 1, 'source shifted while paging')
    Object.assign(
      original,
      await el('.focusLine[data-original=true]:visible').evaluateAll((lines) =>
        Object.fromEntries(lines.map((line) => [line.dataset.piece, line.lastChild.textContent])),
      ),
    )
    if (await next.isDisabled()) break
    await next.click()
  }
  assert.equal(Object.values(original).join(' '), tosafot.find((item) => item.id === '4a.5.3').text)
  const anchor = await el('.focusLine:visible').first().getAttribute('data-piece')
  const visible = el('.focusLine[data-piece="' + anchor + '"]')
  const fragment = await visible.evaluate((line) =>
    line.lastChild.textContent.split(' ').slice(0, 5).join(' '),
  )
  await el('#focusTab0').click()
  await el('#focusTab2').click()
  await visible.waitFor()
  for (const [width, height] of [
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    // ResizeObserver can regroup the original units after rotation.
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    const top = await paper.boundingBox()
    assert.ok(top.y + top.height <= (await gloss.boundingBox()).y)
    const lines = await el('.focusLine:visible').allTextContents()
    assert.ok(lines.join(' ').includes(fragment), 'lost original passage on rotation')
  }
  // Exiting returns to the same speaker. Re-entry should also restore
  // the exact original reading unit in a multi-screen commentary.
  await el('.focusExit').click()
  await el('.focusEnter:focus').waitFor()
  await el('.focusEnter').click()
  await visible.waitFor()
  await page.close()
}

try {
  const group = process.env.FOCUS_GROUP
  for (const [name, width, height] of [
    ['phone', 390, 844],
    ['desktop', 1920, 1080],
  ]) {
    if (group && group !== name) continue
    let previous = 0
    for (let size = 0; size < 4; size++) {
      const font = await readAll(width, height, 1, size)
      assert.ok(font > previous, 'each size must enlarge the source')
      previous = font
    }
  }
  if (!group || group === 'small') {
    await readAll(320, 568, 2)
    await readAll(320, 480, 1, 3)
  }
  if (!group || group === 'landscape') {
    await readAll(568, 320, 1, 3)
    await readAll(844, 390)
    await readAll(844, 390, 1, 3)
    await readAll(1280, 850)
  }
  if (!group || group === 'commentary') await commentary()
  assert.deepEqual(errors, [])
  console.log('Verified focus layout', group ?? 'all groups')
} finally {
  await browser.close()
}

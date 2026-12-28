// Start the study app with /learn/ and /s/ on port 5301, then run
// STUDY_ORIGIN=http://127.0.0.1:5301 node marketing/capture.mjs
// Requires Chromium and ImageMagick with WebP support. No room is created.
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { studyPath } from '../src/urls.ts'
import { trialPath } from './content.mjs'

const origin = process.env.STUDY_ORIGIN || 'http://127.0.0.1:5301'
const directory = new URL('./public/screens/', import.meta.url)
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
})

try {
  for (const [name, path, ready] of [
    ['home', studyPath, '#home .continueStudy'],
    ['study', trialPath, '.passage'],
    ['map', studyPath + '#map', '.studyTotals'],
    ['timeline', studyPath + '#timeline/אמוראים', '.eraTimeline li[aria-current]'],
    ['havruta', studyPath, '#hv-name'],
  ]) {
    // New isolated context for every screen, with no existing study or form data.
    const page = await browser.newPage({
      viewport: { width: 390, height: 852 },
      deviceScaleFactor: 2,
      locale: 'he-IL',
      timezoneId: 'Asia/Jerusalem',
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    await page.goto(new URL(path, origin).href, { waitUntil: 'networkidle' })
    const notice = page.locator('#cookieBanner')
    if (await notice.isVisible()) await notice.getByRole('button', { name: 'רק הכרחיות' }).tap()
    if (name === 'havruta') {
      await page.getByRole('button', { name: 'חברותא', exact: true }).tap()
      if (await page.locator(ready).inputValue()) throw new Error('Expected an empty room form')
    }
    await page.locator(ready).first().waitFor()
    if (name === 'map' || name === 'timeline') {
      await page
        .getByRole('heading', { name: name === 'map' ? 'מפת המסכת' : 'ציר הזמן', exact: true })
        .first()
        .tap()
    }
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].filter((img) => img.clientWidth).map((img) => img.decode()))
    })
    const png = await page.screenshot({ animations: 'disabled' })
    const image = execFileSync(
      'convert',
      ['png:-', '-quality', '91', '-define', 'webp:method=6', 'webp:-'],
      { input: png },
    )
    await writeFile(new URL(name + '.webp', directory), image)
    console.log(name, image.length, 'bytes')
    await page.close()
  }
} finally {
  await browser.close()
}

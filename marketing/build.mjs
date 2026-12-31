import { build } from 'vite'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { indexTargets } from '../src/utils/sharing.ts'
import { brand, domain } from '../src/brand.ts'
import { app, documents, metadata, pageIds, publicPages, render, website } from './content.mjs'
import { chromium } from 'playwright-core'

const root = fileURLToPath(new URL('.', import.meta.url))
const dir = join(root, 'dist')
const base = read(join(root, 'index.html'), 'utf8').replace('<!--BRAND-->', brand)
const layout = (id) =>
  base.replace('<!--META-->', () => metadata(id)).replace('<!--BODY-->', () => render(id))
await build({
  root,
  configFile: false,
  build: { modulePreload: false, assetsInlineLimit: 0 },
  plugins: [{ name: 'static-html', transformIndexHtml: { order: 'pre', handler: () => layout() } }],
})
const file = (path) => join(dir, path)
const load = (path) => read(file(path), 'utf8')
const home = load('index.html')
const moduleScript = home.match(/<script type="module"[^>]*src="[^"]+"><\/script>/)[0]
const imageNames = ['home', 'study', 'map', 'timeline', 'havruta']
for (const id of imageNames) {
  const source = await loadImage(file('screens/' + id + '.webp'))
  const width = id === 'home' ? 520 : 390
  const thumb = createCanvas(width, Math.round((source.height * width) / source.width))
  const ctx = thumb.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, width, thumb.height)
  write(file('screens/' + id + '-small.webp'), thumb.toBuffer('image/webp', 91))
}
// Keep full resolution for the local copy and for enlarged screenshots.
const optimized = home.replace(/src="\/screens\/(\w+)\.webp"/g, (original, id) => {
  const hero = id === 'home'
  return (
    original +
    ' srcset="/screens/' +
    id +
    '-small.webp ' +
    (hero ? 520 : 390) +
    'w, /screens/' +
    id +
    '.webp 780w" sizes="' +
    (hero ? '(max-width: 600px) 195px, 245px' : '(max-width: 570px) 150px, 220px') +
    '"'
  )
})
const css = home.match(/<link rel="stylesheet"[^>]*href="([^"]+)"/)[1]
const fonts = [...load(css).matchAll(/url\((\/assets\/[^)]*-hebrew-[^)]*woff2)\)/g)]
  .map(([, src]) => '<link rel="preload" href="' + src + '" as="font" type="font/woff2" crossorigin>')
  .join('')
write(file('index.html'), optimized.replace('<link rel="icon"', fonts + '<link rel="icon"'))
for (const id of pageIds) {
  mkdirSync(file(id), { recursive: true })
  write(
    file(id + '/index.html'),
    layout(id)
      .replace('/design.css', css)
      .replace(/<script type="module".*?<\/script>/g, moduleScript)
      .replace(/<link rel="preload" href="\/etching.svg"[^>]*>/, ''),
  )
}
// This is a local candidate. Production keeps the previous XML until both
// Workers have served the verified catalog (scripts/deploy-marketing.mjs).
const urls = [
  website + '/',
  ...pageIds.map((id) => website + '/' + id + '/'),
  app,
  ...indexTargets().map((target) => target.url),
]
write(
  file('sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => '<url><loc>' + u + '</loc></url>').join('')}</urlset>`,
)
write(
  file('robots.txt'),
  'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /auth/\nDisallow: /admin\nSitemap: ' +
    website +
    '/sitemap.xml\n',
)
const licenses = ['frank-ruhl-libre', 'heebo']
  .map((f) => read(join(root, '../node_modules/@fontsource-variable', f, 'LICENSE'), 'utf8'))
  .join('\n\n')
write(file('NOTICE.txt'), licenses)
const mime = { '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp' }
function inline(path) {
  return 'data:' + mime[extname(path)] + ';base64,' + read(file(path)).toString('base64')
}
const pages = Object.entries(documents)
  .map(([id, [title, html]]) => `<template id="portable-${id}" data-title="${title}">${html}</template>`)
  .join('')
// Guides and the learning catalog require the online site, just like the reader.
const offlineHome = home.replace(/href="\/([a-z-]+)\/"/g, (href, slug) =>
  Object.hasOwn(publicPages, slug) ? `href="${website}/${slug}/"` : href,
)
const portable = offlineHome
  // The standalone offline file must not load the external accessibility widget.
  .replace(/<meta name="negishot"[^>]*>/g, '')
  .replace('class="sfBrand" href="/"', 'class="sfBrand" href="#top"')
  .replace('href="/#story"', 'href="#story"')
  // Embed the vector book once instead of carrying each desktop icon in the offline file.
  .replace(/(?:<link rel="icon"[^>]*>\s*)+/, '<link rel="icon" href="/logo.svg" type="image/svg+xml">')
  .replace(
    /<link rel="stylesheet"[^>]*>/,
    () =>
      '<style>' +
      load(css).replace(/url\(["']?(\/[^)"']+)["']?\)/g, (_, f) => 'url(' + inline(f) + ')') +
      '</style>',
  )
  .replace(
    /<script type="module"[^>]*src="([^"]+)"><\/script>/,
    (_, src) => '<script type="module">' + load(src) + '</script>',
  )
  .replace(/(href|src)="(\/[^"]+\.(?:webp|svg))"/g, (_, key, path) => key + '="' + inline(path) + '"')
  .replace(
    '</body>',
    () =>
      pages +
      '<div hidden>' +
      licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</div></body>',
  )
  .replace(/<button [^>]*data-cookie-settings[^>]*>[^<]*<\/button>/g, '')
if (/(?:src="|url\()\//.test(portable)) throw Error('External resource in portable build')
const offline = join(root, 'dist-offline')
mkdirSync(offline, { recursive: true })
write(join(offline, 'gemara.html'), portable)
// Render the actual opening screen for link previews. JPEG supports WhatsApp and older scrapers.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  await page.setContent(portable, { waitUntil: 'load' })
  await page.addStyleTag({
    content:
      '.topbar,.actions,.trust{display:none!important}.heroGrid{height:630px;padding:0}.hero .label{font-size:22px}.hero .lead{font-size:23px}.hero .showHome{width:246px}.hero .mark{width:44px}',
  })
  await page.locator('.hero .label').evaluate((label, address) => {
    label.replaceChildren(document.querySelector('.identity .mark').cloneNode(true), address)
  }, domain)
  await page.evaluate(async () => {
    await document.fonts.ready
    await document.querySelector('.showHome img').decode()
  })
  await page.screenshot({ type: 'jpeg', quality: 91, path: file('share.jpg') })
} finally {
  await browser.close()
}

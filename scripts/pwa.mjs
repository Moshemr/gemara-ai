import { createCanvas, loadImage } from '@napi-rs/canvas'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { brand, shortName, slogan } from '../src/brand.ts'
import { studyPath as base } from '../src/urls.ts'

const navy = '#0B1F3A'
const artwork = new URL('../marketing/public/', import.meta.url)
const favicons = ['favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png']
const touchIcon = 'apple-touch-icon.png'
const installPath = (file) => base + 'book-' + file
const icons = [
  ['icon-192.png', 192, 'any'],
  ['icon-512.png', 512, 'any'],
  ['maskable-512.png', 512, 'maskable'],
]
export const homeBudget = 450_000
export const weight = (path, bytes) =>
  /\.(?:woff2|webp|png|jpg)$/.test(path) ? bytes.length : gzipSync(bytes).length

export async function appIdentity() {
  const files = new Map()
  for (const file of favicons) files.set(base + file, readFileSync(new URL(file, artwork)))
  const book = await loadImage(readFileSync(new URL('logo.svg', artwork)))
  for (const [file, size, purpose] of [...icons, [touchIcon, 180, 'any']]) {
    const canvas = createCanvas(size, size)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = navy
    ctx.fillRect(0, 0, size, size)
    // Keep the star and both pages inside Android's circular mask.
    const inset = Math.round(size * (purpose === 'maskable' ? 0.125 : 0.05))
    ctx.drawImage(book, inset, inset, size - 2 * inset, size - 2 * inset)
    // Refresh cached icon URLs while still serving older manifests and Apple's default path.
    const png = canvas.toBuffer('image/png')
    files.set(installPath(file), png)
    files.set(base + file, png)
  }
  const manifest = {
    id: base,
    name: brand,
    short_name: shortName,
    description: slogan,
    lang: 'he',
    dir: 'rtl',
    display: 'standalone',
    start_url: base,
    scope: base,
    background_color: navy,
    theme_color: navy,
    icons: icons.map(([file, size, purpose]) => ({
      src: installPath(file),
      sizes: size + 'x' + size,
      type: 'image/png',
      purpose,
    })),
  }
  files.set(base + 'manifest.webmanifest', JSON.stringify(manifest))
  return files
}

export async function buildPwa(dir = 'dist') {
  const read = (path) => readFileSync(dir + (path === base ? base + 'index.html' : path))
  const html = read(base).toString()
  if (!html.includes('<h1>' + brand + '</h1>') || !html.includes('<p>' + slogan + '</p>'))
    throw new Error('Update the launch screen to match src/brand.ts')

  for (const [path, bytes] of await appIdentity()) writeFileSync(dir + path, bytes)

  // Initial HTML, direct imports, preloaded fonts and the home artwork.
  // The browser test also checks actual requests, including assets added by JS.
  const paths = (folder) => readdirSync(dir + base + folder).map((file) => base + folder + '/' + file)
  const assets = paths('assets')
  const art = paths('art')
  const home = [
    base,
    base + 'book.svg',
    ...favicons.map((file) => base + file),
    base + 'manifest.webmanifest',
    ...assets.filter((file) => html.includes(file)),
    ...art.filter((file) => file.endsWith('.svg')),
  ]
  const bytes = home.reduce((total, file) => total + weight(file, read(file)), 0)
  console.log('Home assets (gzip) ' + bytes + ' / ' + homeBudget + ' bytes')
  if (bytes > homeBudget) throw new Error('Home page exceeds the 450 KB budget')

  // Precache both normal Latin faces and the reader for offline lessons. Rare
  // symbols, math and extended Latin are cached only if the browser uses them.
  const optionalFonts = assets.filter((file) => /-(math|symbols|latin-ext)-wght-/.test(file))
  const shell = [
    ...new Set([
      ...home,
      installPath(touchIcon),
      ...icons.map(([file]) => installPath(file)),
      ...assets.filter(
        (file) => !file.startsWith(base + 'assets/composePdf-') && !optionalFonts.includes(file),
      ),
    ]),
  ]
  const pictures = art.filter((file) => file.endsWith('.webp'))
  const template = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
  const hash = createHash('sha256').update(template)
  for (const file of [...shell, ...pictures, ...optionalFonts]) hash.update(file).update(read(file))
  const config = { shell, pictures, optionalFonts, version: hash.digest('hex').slice(0, 20) }
  writeFileSync(dir + base + 'sw.js', 'const bundle = ' + JSON.stringify(config) + '\n' + template)
  // This entry also works under a legacy cache-first worker, which only
  // intercepts the old /learn/ path. Restore the regular URL before routing.
  mkdirSync(dir + base + 'open', { recursive: true })
  writeFileSync(
    dir + base + 'open/index.html',
    html.replace(
      '<head>',
      `<head><script>history.replaceState(history.state,'','/learn/'+location.search+location.hash)</script>`,
    ),
  )
  // The companion handles deep links without controlling the marketing site.
  // It follows the active study release, including while an update is waiting.
  mkdirSync(dir + '/s', { recursive: true })
  writeFileSync(dir + '/s/sw.js', 'const bundle = null\n' + template)
}

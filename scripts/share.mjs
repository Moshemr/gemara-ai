import { brand, slogan, dedication, domain } from '../src/brand.ts'
// Static pages so link preview crawlers get the same lesson as the reader, without running JS.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import QRCode from 'qrcode'
import woff from 'wawoff2'
import { allTargets, origin, shareMetadata } from '../src/utils/sharing.ts'
import { studyPath } from '../src/urls.ts'
import { illustrations } from '../src/data/megillah/art.ts'
import { dates } from '../src/data/megillah/calendar.ts'

for (const [family, name] of [
  ['HeeboShare', 'heebo'],
  ['FrankShare', 'frank-ruhl-libre'],
]) {
  for (const script of ['hebrew', 'latin']) {
    const path =
      'node_modules/@fontsource-variable/' +
      name +
      '/files/' +
      name +
      '-' +
      script +
      '-wght-normal.woff2'
    if (!GlobalFonts.register(Buffer.from(await woff.decompress(readFileSync(path))), family))
      throw new Error('Cannot load ' + path)
  }
}
const drawings = new Map()
for (const name of new Set(Object.values(illustrations))) {
  const svg = readFileSync('public/art/' + name + '.svg', 'utf8').replace(
    '<svg ',
    '<svg width="1200" height="600" ',
  )
  drawings.set(name, await loadImage(Buffer.from(svg)))
}
const art = await loadImage('public/art/scenes.webp')
const city = await loadImage('public/art/city.webp')
const road = await loadImage('public/art/road.webp')
const book = await loadImage(
  Buffer.from(
    readFileSync('public/book.svg', 'utf8').replace('<svg ', '<svg width="156" height="140" '),
  ),
)
const navy = '#142f49',
  cream = '#fffaf0',
  gold = '#deb977'
const canvas = createCanvas(1200, 1200)
const ctx = canvas.getContext('2d')
ctx.direction = 'rtl'
ctx.textBaseline = 'middle'
ctx.imageSmoothingQuality = 'high'

function box(x, y, w, h, color, r = 0) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fill()
}
function text(str, x, y, width, size, opts = {}) {
  const { align = 'center', color = navy, weight = 600, font = 'HeeboShare', lines = 1 } = opts
  for (let px = size; px >= 24; px -= 1) {
    ctx.font = weight + ' ' + px + 'px ' + font
    const parts = ['']
    for (const word of str.split(' ')) {
      const line = (parts.at(-1) + ' ' + word).trim()
      if (ctx.measureText(line).width > width) parts.push(word)
      else parts[parts.length - 1] = line
    }
    if (parts.length > lines || parts.some((s) => ctx.measureText(s).width > width)) continue
    // Balance Hebrew lines, especially short final words below a long quotation.
    for (let i = parts.length - 1; i > 0; i--) {
      const pair = parts[i - 1] + ' ' + parts[i]
      let best = Infinity
      for (let k = pair.indexOf(' '); k >= 0; k = pair.indexOf(' ', k + 1)) {
        const a = pair.slice(0, k),
          b = pair.slice(k + 1)
        const left = ctx.measureText(a).width,
          right = ctx.measureText(b).width
        if (Math.max(left, right) <= width && Math.abs(left - right) < best) {
          parts[i - 1] = a
          parts[i] = b
          best = Math.abs(left - right)
        }
      }
    }
    ctx.fillStyle = color
    ctx.textAlign = align
    parts.forEach((s, i) => ctx.fillText(s, x, y + (i - (parts.length - 1) / 2) * px * 1.34))
    return
  }
  throw new Error('Card text does not fit: ' + str)
}

function illustration({ entry }) {
  const visual = entry.lesson.visual
  const drawing = drawings.get(illustrations[visual])
  if (drawing) {
    box(0, 106, 1200, 398, '#faf6e9')
    ctx.drawImage(drawing, 202, 106, 796, 398)
    return
  }
  const calendar = ['order', 'friday', 'sabbath'].includes(visual)
  const scene = calendar ? 'scroll' : visual === 'road' && entry.index >= 2 ? 'village' : visual
  const sheet = ['esther', 'study', 'scroll', 'village'].indexOf(scene)
  const img = sheet >= 0 ? art : scene === 'walls' ? city : road
  const width = sheet >= 0 ? img.width / 2 : img.width
  const height = sheet >= 0 ? img.height / 2 : img.height
  const left = sheet % 2 === 1 ? width : 0
  const top = sheet >= 2 ? height : 0
  const crop = ((width - 10) * 398) / 1200
  ctx.drawImage(img, left + 5, top + (height - crop) * 0.35, width - 10, crop, 0, 106, 1200, 398)
  if (!calendar) return
  box(0, 106, 1200, 398, '#0a233ac4')
  const ordered = visual === 'order'
  const days =
    visual === 'friday' ? ['רביעי', 'חמישי', 'שישי', 'שבת'] : ['חמישי', 'שישי', 'שבת', 'ראשון']
  text(ordered ? 'ימי הקריאה במגילה' : 'י״ד באדר חל ב' + days[2], 600, 178, 1050, 48, { color: cream })
  const count = ordered ? 5 : 4
  for (let i = 0; i < count; i++) {
    const day = i + (count === 5 ? 11 : 12)
    const x = 600 + ((count - 1) / 2 - i) * 206
    box(x - 89, 242, 178, 192, day === 14 && count === 4 ? gold : cream, 17)
    text(dates[day], x, 310, 165, 65, { font: 'FrankShare', weight: 750 })
    text(count === 5 ? 'באדר' : days[i], x, 385, 160, 34)
  }
}
function card(target) {
  box(0, 0, 1200, 1200, cream)
  box(0, 0, 1200, 106, navy)
  ctx.drawImage(book, 1060, 16, 78, 70)
  text(brand, 1036, 34, 350, 48, { align: 'right', color: cream, font: 'FrankShare', weight: 750 })
  text(slogan, 1036, 80, 534, 29, { align: 'right', color: cream, weight: 450 })
  text(target.pageTitle, 60, 34, 425, 36, { align: 'left', color: gold })
  text(domain, 60, 78, 425, 28, { align: 'left', color: cream, weight: 450 })
  illustration(target)
  box(0, 504, 1200, 6, gold)
  text(target.title, 600, 582, 1100, 74, { font: 'FrankShare', weight: 750 })
  text(target.subtitle, 600, 656, 1080, 34, { color: '#896124' })
  text(target.quote, 600, 808, 1070, 55, { font: 'FrankShare', weight: 550, lines: 3 })
  box(0, 952, 1200, 248, navy)
  text(target.explanation, 1142, 1034, 866, 34, { align: 'right', color: cream, weight: 400, lines: 3 })
  text('גמרא מתוך ספריא · מהדורת ויליאם דוידסון · סרקו ללימוד', 1142, 1126, 866, 26, {
    align: 'right',
    color: gold,
  })
  text(dedication, 1142, 1168, 866, 30, { align: 'right', color: cream, font: 'FrankShare' })
  const qr = QRCode.create(target.url, { errorCorrectionLevel: 'M' }).modules
  const unit = Math.floor(214 / (qr.size + 8))
  const len = unit * (qr.size + 8)
  const x = 144 - len / 2,
    y = 1076 - len / 2
  box(x, y, len, len, 'white', 12)
  for (let row = 0; row < qr.size; row++)
    for (let col = 0; col < qr.size; col++)
      if (qr.get(row, col)) box(x + (col + 4) * unit, y + (row + 4) * unit, unit, unit, navy)
  return canvas.toBuffer('image/jpeg', 79)
}

const escape = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const base = readFileSync('dist/learn/index.html', 'utf8')
  .replace(/<link rel="canonical"[^>]+>/, '')
  .replace(/<meta\s+name="description"[^>]+>/, '')
  .replace(/<meta\s+property="og:[^>]+>/g, '')
// A shared link goes straight into the reader. Start the route and its static
// imports alongside the shell, without requesting them on a visit to home.
const manifest = JSON.parse(readFileSync('dist/learn/.vite/manifest.json', 'utf8'))
const modules = new Set()
function preload(key) {
  const chunk = manifest[key]
  if (chunk.isEntry || modules.has(chunk.file)) return
  modules.add(chunk.file)
  for (const dependency of chunk.imports ?? []) preload(dependency)
}
preload('src/features/StudyTools.ts')
const targets = allTargets()
for (const target of targets) {
  const { path, title, subtitle, pageTitle, quote, explanation, url, imagePath } = target
  const folder = 'dist' + path
  mkdirSync(folder, { recursive: true })
  const jpg = card(target)
  if (jpg.length > 300000) throw new Error('Image too large ' + path)
  writeFileSync('dist' + imagePath, jpg)
  const name = title + ' | ' + pageTitle
  const { title: pageHeading, description } = shareMetadata(target)
  const properties = {
    'og:type': 'article',
    'og:locale': 'he_IL',
    'og:site_name': brand,
    'og:url': url,
    'og:title': pageHeading,
    'og:description': description,
    'og:image': origin + imagePath,
    'og:image:type': 'image/jpeg',
    'og:image:width': '1200',
    'og:image:height': '1200',
    'og:image:alt': [brand, slogan, domain, title, quote, dedication].join(' · '),
  }
  const tags = [
    ...Array.from(
      modules,
      (file) => '<link rel="modulepreload" crossorigin href="' + studyPath + file + '">',
    ),
    '<title>' + escape(pageHeading) + '</title>',
    '<link rel="canonical" href="' + url + '">',
    '<meta name="description" content="' + escape(description) + '">',
    ...Object.entries(properties).map(
      ([key, value]) => '<meta property="' + key + '" content="' + escape(value) + '">',
    ),
  ].join('\n    ')
  writeFileSync(
    folder + 'index.html',
    base
      .replace(/<title>.*?<\/title>/, () => tags)
      .replace(
        '</body>',
        () =>
          '<noscript><main class="staticLesson"><h1>' +
          escape(name) +
          '</h1><p>' +
          escape(subtitle) +
          '</p><blockquote>' +
          escape(target.scope === 'step' ? target.entry.text : quote) +
          '</blockquote><h2>ביאור</h2><p>' +
          escape(target.scope === 'step' ? target.entry.explanation : explanation) +
          '</p><p>נוסח הגמרא מתוך ספריא · מהדורת ויליאם דוידסון</p><a href="' +
          studyPath +
          '">' +
          brand +
          '</a></main></noscript></body>',
      ),
  )
}
console.log('Generated ' + targets.length + ' share pages with JPEG cards')

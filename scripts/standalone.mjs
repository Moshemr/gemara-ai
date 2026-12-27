// Package the Vite production build as one portable HTML document.
import { readFileSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
const read = (path) => readFileSync('dist' + path, 'utf8')
const types = { '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' }
function embed(path) {
  const mime = types[extname(path)]
  if (!mime) throw new Error('Unexpected asset ' + path)
  return 'data:' + mime + ';base64,' + readFileSync('dist' + path).toString('base64')
}
const notice = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'qrcode.react',
  '@fontsource-variable/frank-ruhl-libre',
  '@fontsource-variable/heebo',
]
  .map((pkg) => pkg + '\n' + readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'))
  .concat(
    [
      'pdf-lib/LICENSE.md',
      '@pdf-lib/standard-fonts/LICENSE.md',
      '@pdf-lib/upng/LICENSE',
      'pako/LICENSE',
      'pdf-lib/node_modules/tslib/LICENSE.txt',
    ].map((file) => file + '\n' + readFileSync('node_modules/' + file, 'utf8')),
  )
  .join('\n\n')
writeFileSync('dist/NOTICE.txt', notice)
const html = read('/index.html')
  .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]+>/g, '')
  .replace('<html ', '<html data-portable ')
  .replace(/<link rel="stylesheet"[^>]+href="([^"]+)">/, (_, asset) => {
    const css = read(asset).replace(/url\((\/[^)]+)\)/g, (_, file) => 'url(' + embed(file) + ')')
    return '<style>' + css + '</style>'
  })
  .replace(/<script type="module"[^>]+src="([^"]+)"><\/script>/, (_, asset) => {
    const script = read(asset).replace(/<\/script/gi, '<\\/script')
    return '<script type="module">' + script + '</script>'
  })
  .replaceAll('/book.svg', embed('/book.svg'))
  .replace(
    '</body>',
    () => '<div hidden>' + notice.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</div></body>',
  )
if (html.includes('/assets/') || html.includes('/art/')) throw new Error('Unresolved path in HTML')
writeFileSync('dist/megillah.html', html)

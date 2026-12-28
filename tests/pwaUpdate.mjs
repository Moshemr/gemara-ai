import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { chromium } from 'playwright-core'
import { initial, storageKey } from '../src/utils/state.ts'

// A legacy cached document only registers the worker on load. It knows
// nothing about new update messages and cannot be asked to reload itself.
const legacy = `
  self.oninstall = e => e.waitUntil(caches.open('gemara-study-old').then(cache =>
    cache.put('/learn/', new Response(
      '<!doctype html><script>navigator.serviceWorker.register("/learn/sw.js",{updateViaCache:"none"})</script>',
      { headers: { 'Content-Type': 'text/html' } }))))
  self.onactivate = e => e.waitUntil(caches.open('gemara-study').then(cache =>
    cache.put('/learn/.active', new Response('gemara-study-old'))).then(() => clients.claim()))
  self.onfetch = e => {
    if (e.request.mode === 'navigate' && new URL(e.request.url).pathname === '/learn/')
      e.respondWith(caches.match('/learn/'))
  }
`
const source = readFileSync('dist/learn/sw.js', 'utf8')
const config = JSON.parse(source.split('\n')[0].slice('const bundle = '.length))
const entry = config.shell.find(
  (path) => path.startsWith('/learn/assets/index-') && path.endsWith('.js'),
)
const alias = (n) => '/learn/assets/index-' + String(n).padStart(8, '0') + '.js'
const version = (n) => String(n).padStart(20, '0')
let worker = 0
let html = 0
function script() {
  if (!worker) return legacy
  const bundle = { ...config, version: version(worker), shell: [alias(worker), ...config.shell] }
  if (worker === 3) bundle.shell = [...bundle.shell, '/learn/missing.js']
  return 'const bundle = ' + JSON.stringify(bundle) + source.slice(source.indexOf('\n'))
}
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
}
// Serve real build outputs. Vary the HTML entry independently so a warm
// navigation must reach the network before a new worker can take control.
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = path.endsWith('/') ? path + 'index.html' : path
  const ext = extname(file)
  try {
    // Thin entry aliases leave the Vite chunk graph intact.
    let bytes
    if (file === '/learn/sw.js') bytes = script()
    else if (file === alias(html)) bytes = 'import "' + entry + '"'
    else bytes = readFileSync('dist' + file)
    if (ext === '.html') bytes = bytes.toString().replace(entry, alias(html))
    res.writeHead(200, {
      'Content-Type': types[ext] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(bytes)
  } catch {
    res.writeHead(404).end()
  }
})
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
})
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const value = JSON.stringify({
    ...initial,
    current: '4a.5-2',
    done: ['4a.1'],
    saved: ['4a.3'],
    notes: { '4a.1': 'הערה שמורה' },
    tosafotDone: ['4a.1.1'],
  })
  const context = await browser.newContext({
    baseURL: origin,
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: storageKey, value }] }] },
  })
  context.setDefaultTimeout(15000)
  const editor = await context.newPage()
  await editor.goto('/learn/#study')
  await editor.waitForFunction(() => navigator.serviceWorker.controller)
  await editor.getByRole('button', { name: 'הערה אישית', exact: true }).click()
  const draft = editor.getByLabel('כותרת (לא חובה)', { exact: true })
  await draft.fill('טיוטה ללא גוף')
  let reloads = 0
  editor.on('load', () => reloads++)

  const page = await context.newPage()
  async function activated(n) {
    const name = 'gemara-study-' + version(n)
    await page.evaluate(async (expected) => {
      const reg = await navigator.serviceWorker.getRegistration('/learn/')
      for (let i = 0; i < 300; i++) {
        const marker = await caches.match('/learn/.active', { cacheName: 'gemara-study' })
        const ready = !reg.installing && !reg.waiting && reg.active?.state === 'activated'
        if (ready && (await marker?.text()) === expected) return
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      throw new Error('No automatic activation for ' + expected)
    }, name)
  }
  const share = '/s/megillah/step/4a-1/'
  async function visit(path, expected) {
    await page.goto(path)
    await page.locator(path === share ? '.reader' : '.continueStudy').waitFor()
    assert.equal(await page.locator('script[type="module"][src]').getAttribute('src'), alias(expected))
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), storageKey), value)
  }

  // The migration entry bypasses even a legacy controller and restores the URL.
  await visit('/learn/open/?from=test#home', 0)
  assert.equal(page.url(), origin + '/learn/?from=test#home')
  await page.goto('about:blank')
  // The old cache-first worker answers an ordinary visit. Activation must not
  // wait for the editing tab to close or require a click on an update banner.
  html = worker = 1
  await page.goto('/learn/')
  await activated(1)
  await visit('/learn/', 1)
  html = 2
  await visit('/learn/', 2)
  await visit(share, 2)
  await activated(1)
  worker = 2
  await visit('/learn/', 2)
  await activated(2)

  // An incomplete bundle must never replace the last working offline version.
  html = worker = 3
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration('/learn/')
    function observe() {
      const pending = reg.installing
      pending.onstatechange = () => {
        window.updateFailed = pending.state === 'redundant'
      }
    }
    reg.addEventListener('updatefound', observe, { once: true })
    await reg.update()
  })
  await page.waitForFunction(() => window.updateFailed)
  await activated(2)
  await context.setOffline(true)
  await visit('/learn/', 2)
  await visit(share, 2)
  assert.equal(reloads, 0)
  assert.equal(await draft.inputValue(), 'טיוטה ללא גוף')
  console.log('Automatic upgrades, live note draft, fresh navigation and offline rollback passed')
} finally {
  await browser.close()
  server.close()
}

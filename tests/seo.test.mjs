import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  publicPath,
  locations,
  checkRobots,
  inspectPage,
  checkLinks,
  checkRemoval,
  sitemap,
} from '../scripts/seo-checks.mjs'
import { readLive } from '../scripts/seo.mjs'
import { release, withSitemap } from '../scripts/deploy-marketing.mjs'
import { reviewNote } from '../scripts/study-reference.mjs'
import { origin } from '../src/urls.ts'

const xml = (urls) =>
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
  urls.map((url) => '<url><loc>' + url + '</loc></url>').join('') +
  '</urlset>'
test('sitemap accepts only unique canonical public addresses', () => {
  const home = origin + '/'
  assert.deepEqual([...locations(xml([home, home + 'megillah/']))], ['/', '/megillah/'])
  for (const url of [
    'https://other.invalid/',
    home + 'admin/',
    home + 'api/rooms/',
    home + 'auth/',
    home + '?ref=me',
    home + 'learn/#/notes',
    home + '%2E%2E/',
  ])
    assert.throws(() => publicPath(url))
  for (const value of [xml([]), xml([home, home]), xml([home]).slice(0, -2), '<html>loading</html>'])
    assert.throws(() => locations(value))
})

test('robots directives are checked separately per search bot', () => {
  const txt =
    'User-agent: *\nDisallow: /api/\nDisallow: /auth/\nDisallow: /admin\nSitemap: ' + sitemap + '\n'
  assert.deepEqual(checkRobots(txt, ['/', '/learn/', '/s/megillah/page/10a/']), [])
  const blocked = checkRobots(txt + '\nUser-agent: OAI-SearchBot\nDisallow: /', ['/learn/'])
  assert.equal(blocked.length, 1)
  assert.match(blocked[0], /OAI-SearchBot/)
})

test('a 200 shell, noscript, wrong canonical or restrictive header cannot verify a lesson', () => {
  const path = '/s/megillah/lesson/4a-1/'
  const url = origin + path
  const target = { entry: { id: '4a.1', text: 'אמר', explanation: 'ביאור ללימוד' }, title: 'לוד' }
  const head =
    '<title>מגילה</title><link rel="canonical" href="' +
    url +
    '"><meta name="description" content="סוגיה">'
  const body =
    '<article data-study-path="' +
    path +
    '" data-study-id="4a.1"><h1>לוד</h1><blockquote>אמר</blockquote><p>ביאור ללימוד</p><a href="/megillah/">דפים</a></article>'
  const inspect = (html, headers = {}) => inspectPage(html, path, url, new Headers(headers), target)
  assert.deepEqual(inspect(head + body).errors, [])
  assert.deepEqual(inspect(head + body).links, ['/megillah/'])
  for (const html of [
    head,
    head + '<noscript>' + body + '</noscript>',
    head.replace(url, origin) + body,
    head + body.replace('4a.1', '4a.2'),
    head + body.replace('ביאור ללימוד', ''),
    head + body.replace('אמר', ''),
    head + '<meta name="googlebot" content="noindex">' + body,
  ])
    assert.ok(inspect(html).errors.length)
  assert.ok(inspect(head + body, { 'X-Robots-Tag': 'none' }).errors.length)
})

test('sitemap entries must be discoverable without JavaScript', () => {
  const pages = [
    { path: '/', title: 'A', description: 'a', links: ['/megillah/'] },
    { path: '/megillah/', title: 'B', description: 'b', links: [] },
  ]
  const listed = new Set(pages.map((p) => p.path))
  assert.deepEqual(checkLinks(pages, listed, new Map()), [])
  pages[0].links = ['/broken/']
  assert.equal(checkLinks(pages, listed, new Map()).length, 2)
})

test('only a deliberate canonical alias can leave the published sitemap', () => {
  const previous = new Set(['/', '/one/', '/two/'])
  const next = new Set(['/', '/one/'])
  assert.throws(() => checkRemoval(previous, next, new Map()))
  assert.throws(() => checkRemoval(previous, next, new Map([['/two/', origin + '/three/']])))
  checkRemoval(previous, next, new Map([['/two/', origin + '/one/']]))
})

test('read-only live checks reject unexpected responses, redirects and challenges', async () => {
  for (const [status, headers] of [
    [301, {}],
    [404, {}],
    [429, { 'retry-after': '60' }],
    [503, { 'retry-after': '60' }],
    [200, { 'content-type': 'text/html', 'cf-mitigated': 'challenge' }],
    [200, { 'content-type': 'application/json' }],
  ]) {
    await assert.rejects(
      readLive('/learn/', async (url, options) => {
        assert.equal(url.href, origin + '/learn/')
        assert.equal(options.redirect, 'manual')
        return new Response('not a page', { status, headers })
      }),
      /HTTP/,
    )
  }
})

test('print links must point to PDF content rather than an HTML fallback', async () => {
  const pdf = '/pdf/megillah/lesson/4a-1.pdf'
  const file = (type, body) => async () => new Response(body, { headers: { 'content-type': type } })
  await readLive(pdf, file('application/pdf', '%PDF-1.7'))
  await assert.rejects(readLive(pdf, file('text/html', '<html>')), /HTTP/)
  await assert.rejects(readLive(pdf, file('application/pdf', 'oops')), /not a PDF/)
})

test('a failure before release makes no changes, a failed staged check preserves the old sitemap', async () => {
  for (const stop of ['before', 'staged', 'never']) {
    const events = []
    const run = release(
      'next',
      async (mode) => {
        events.push(mode)
        if (mode === stop) throw Error('service unavailable')
        return mode === 'verify' ? 'next' : 'old'
      },
      async (xml) => {
        events.push(xml)
      },
      async () => 'old',
    )
    if (stop === 'never') await run
    else await assert.rejects(run, /unavailable/)
    assert.deepEqual(
      events,
      stop === 'before'
        ? ['before']
        : stop === 'staged'
          ? ['before', 'old', 'staged']
          : ['before', 'old', 'staged', 'next', 'verify'],
    )
  }
})

test('staging packages the old inventory but still checks the new build on disk', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'gemara-map-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = join(dir, 'sitemap.xml')
  const old = xml([origin + '/'])
  const next = xml([origin + '/', origin + '/megillah/'])
  await writeFile(file, next)
  const read = () => readFile(file, 'utf8')
  const uploads = []
  const current = async () => uploads.at(-1) ?? old
  await release(
    next,
    async () => {
      assert.equal(await read(), next)
      return current()
    },
    (value) => withSitemap(file, value, async () => uploads.push(await read())),
    current,
  )
  assert.deepEqual(uploads, [old, next])
  await assert.rejects(
    withSitemap(file, old, () => {
      throw Error('offline')
    }),
    /offline/,
  )
  assert.equal(await read(), next)
})

test('concurrent changes to the sitemap cannot be overwritten after a long scan', async () => {
  for (const candidate of ['old', 'next']) {
    const writes = []
    const current = async () => (candidate === 'next' && !writes.length ? 'old' : 'changed')
    await assert.rejects(
      release(
        candidate,
        async () => 'old',
        async (xml) => writes.push(xml),
        current,
      ),
      /changed before final publication/,
    )
    assert.deepEqual(writes, candidate === 'old' ? [] : ['old'])
  }
})

test('stale or absent human reviews never appear in the study text', () => {
  const record = { revision: 'v1', reviewer: 'בדיקה לדוגמה', date: '2024-01-01' }
  assert.equal(reviewNote(undefined, 'v1'), '')
  assert.equal(reviewNote(record, 'v2'), '')
  assert.throws(() => reviewNote({ ...record, date: '2024-02-31' }, 'v1'))
  assert.ok(reviewNote(record, 'v1').includes(record.reviewer))
})

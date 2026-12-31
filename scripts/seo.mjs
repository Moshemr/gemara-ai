import { access, readFile, mkdir, writeFile } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import { pageIds } from '../marketing/content.mjs'
import { allTargets, canonicalFor, indexTargets, shareMetadata } from '../src/utils/sharing.ts'
import { origin, studyPath } from '../src/urls.ts'
import { studyReference } from './study-reference.mjs'
import {
  checkLinks,
  checkRemoval,
  checkRobots,
  inspectPage,
  locations,
  publicPath,
} from './seo-checks.mjs'

const shares = new Map(allTargets().map((t) => [t.path, t]))
const aliases = new Map(
  [...shares].filter(([, t]) => canonicalFor(t) !== t.url).map(([path, t]) => [path, canonicalFor(t)]),
)
const expected = new Set([
  '/',
  ...pageIds.map((id) => '/' + id + '/'),
  studyPath,
  ...indexTargets().map((t) => t.path),
])
const isStudy = (path) => path === studyPath || shares.has(path)
const types = { '/sitemap.xml': /^(?:application|text)\/xml\b/i, '/robots.txt': /^text\/plain\b/i }
const printPath = /^\/pdf\/megillah\/(?:step|lesson|page|daf)\/[a-z0-9-]+\.pdf$/

export async function readLive(path, request = fetch) {
  const url = new URL(path, origin)
  if (url.origin !== origin) throw Error('Unexpected origin')
  const pdf = printPath.test(path)
  const type = pdf ? /^application\/pdf\b/i : (types[path] ?? /^text\/html\b/i)
  // Public, cache-revalidated reads only. Stop on redirects or interstitials.
  for (let attempt = 0; ; attempt++) {
    const response = await request(url, {
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': 'GemaraSiteCheck/1.0 (+https://ai-gemara.org/contact/)' },
    })
    const { status, headers } = response
    if (
      status !== 200 ||
      !type.test(headers.get('content-type') ?? '') ||
      headers.get('cf-mitigated') === 'challenge'
    ) {
      await response.body?.cancel()
      if (attempt === 0 && (status === 429 || status >= 500) && !headers.has('retry-after')) {
        await pause(2000)
        continue
      }
      throw Error(path + ' HTTP ' + status + ' (' + headers.get('content-type') + ')')
    }
    if (pdf) {
      const data = new Uint8Array(await response.arrayBuffer())
      if (new TextDecoder().decode(data.subarray(0, 5)) !== '%PDF-') throw Error(path + ' is not a PDF')
      return { text: '', headers }
    }
    return { text: await response.text(), headers }
  }
}

const filePath = (path) =>
  (isStudy(path) ? 'dist' : 'marketing/dist') + path + (path.endsWith('/') ? 'index.html' : '')
async function readFilePage(path) {
  return { text: await readFile(filePath(path), 'utf8'), headers: new Headers() }
}

function matchMap(paths) {
  for (const path of paths) if (!expected.has(path)) throw Error('Unexpected sitemap URL: ' + path)
  for (const path of expected) if (!paths.has(path)) throw Error('Missing sitemap URL: ' + path)
}

export async function scan(mode, remote = readLive) {
  // audit discovers production independently of the proposed catalog.
  // before verifies all study URLs against production + the marketing candidate.
  // staged verifies both live Workers while the previous sitemap is still public.
  const local = mode === 'local'
  const discover = mode === 'audit'
  const inventory = local ? readFilePage : remote
  const xml = (await inventory('/sitemap.xml')).text
  const previous = locations(xml)
  if (mode === 'before' || mode === 'staged') {
    const candidate = locations((await readFilePage('/sitemap.xml')).text)
    matchMap(candidate)
    checkRemoval(previous, candidate, aliases)
  } else if (!discover) matchMap(previous)
  // A canonical one-step lesson still has a direct QR/reader link. Only
  // consider its alias during discovery if the lesson itself was published.
  const directLinks = discover
    ? new Map([...aliases].filter(([path, url]) => previous.has(publicPath(url)) && !previous.has(path)))
    : aliases
  const listed = discover ? previous : expected
  const paths = [...listed, ...directLinks.keys()]
  const robots = (await (mode === 'before' ? readFilePage : inventory)('/robots.txt')).text
  const errors = checkRobots(robots, paths)
  if (errors.length && !discover) throw Error(errors.join('\n'))
  const pages = []
  const queue = paths.values()
  let stopped = false
  // Limit concurrency on the public site. On failures abort deployment without
  // treating a partially read inventory as evidence of a smaller catalog.
  async function inspect() {
    for (const path of queue) {
      if (stopped) return
      const fromDisk = local || (mode === 'before' && !isStudy(path))
      const { text, headers } = await (fromDisk ? readFilePage : remote)(path)
      const target = shares.get(path)
      const page = inspectPage(text, path, directLinks.get(path) ?? origin + path, headers, target)
      if (!target && path.startsWith('/s/')) page.errors.push('Unrecognized study URL')
      if (target && !discover) {
        const meta = shareMetadata(target)
        if (page.title !== meta.title || page.description !== meta.description)
          page.errors.push('Study metadata does not match release')
        if (page.revision !== studyReference(target).revision)
          page.errors.push('Study content does not match release')
      }
      for (const link of page.links.filter((href) => href.startsWith('/pdf/'))) {
        if (!printPath.test(link)) page.errors.push('Unexpected PDF URL: ' + link)
        else if (local) await access('dist' + link).catch(() => page.errors.push('Missing PDF: ' + link))
        // Verify downloads advertised directly on the marketing site before linking them.
        else if (!isStudy(path)) await remote(link)
      }
      if (!discover && !fromDisk && !isStudy(path)) {
        const draft = await readFilePage(path)
        const expectedPage = inspectPage(draft.text, path, origin + path, draft.headers)
        if (page.title !== expectedPage.title || page.description !== expectedPage.description)
          page.errors.push('Marketing metadata does not match release')
      }
      pages.push(page)
      for (const message of page.errors) errors.push(path + ': ' + message)
      if (!fromDisk && remote === readLive) await pause(150)
    }
  }
  try {
    await Promise.all(Array.from({ length: 3 }, inspect))
  } finally {
    stopped = true
  }
  pages.sort((a, b) => a.path.localeCompare(b.path))
  errors.push(...checkLinks(pages, listed, directLinks))
  function countUnits(paths) {
    const counts = {}
    for (const path of paths) {
      const unit = path.match(/^\/s\/megillah\/(daf|page|lesson|step)\//)?.[1]
      if (unit) counts[unit] = (counts[unit] ?? 0) + 1
    }
    return counts
  }
  const counts = countUnits(pages.filter((p) => !p.errors.length).map((p) => p.path))
  return { xml, errors, counts, pages, listed: listed.size, listedCounts: countUnits(listed) }
}

export async function runCheck(mode) {
  const directory = 'test-results'
  const report = { mode, checkedAt: new Date().toISOString(), origin, errors: [] }
  try {
    const result = await scan(mode)
    report.counts = result.counts
    report.listed = result.listed
    report.listedCounts = result.listedCounts
    report.pages = result.pages
    report.errors = result.errors
    if (!result.errors.length) return result.xml
  } catch (error) {
    report.errors.push([error.message, error.cause?.message].filter(Boolean).join(' — '))
  } finally {
    await mkdir(directory, { recursive: true })
    const file = directory + '/seo-' + mode + '.json'
    await writeFile(file, JSON.stringify(report, null, 2) + '\n')
    console.log(mode, report.pages?.length ?? 0, 'pages checked,', report.errors.length, 'issues.', file)
    if (report.counts) console.log(report.counts)
  }
  throw Error(report.errors.slice(0, 10).join('\n'))
}

if (import.meta.main) {
  const mode = process.argv[2]
  if (!['local', 'audit', 'verify'].includes(mode)) throw Error('Expected local, audit or verify')
  await runCheck(mode)
}

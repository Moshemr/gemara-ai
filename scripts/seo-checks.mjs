import { parse } from 'parse5'
import robotsParser from 'robots-parser'
import { SaxesParser } from 'saxes'
import { origin } from '../src/urls.ts'

export const bots = ['Googlebot', 'bingbot', 'OAI-SearchBot', 'PerplexityBot']
export const sitemap = origin + '/sitemap.xml'

// Only this site's canonical public routes may be read from XML. Never follow
// sitemap-supplied origins, redirects, personal routes, parameters or hashes.
export function publicPath(url) {
  const path = new URL(url).pathname
  if (
    origin + path !== url ||
    !/^\/(?:[a-z0-9-]+\/)*$/.test(path) ||
    /^\/(?:api|auth|admin|pdf|assets)(?:\/|$)/.test(path)
  ) {
    throw Error('Unexpected public URL: ' + url)
  }
  return path
}

export function locations(xml) {
  const paths = new Set()
  const parser = new SaxesParser({ xmlns: true })
  const stack = []
  let value = ''
  let count = 0
  parser.on('doctype', () => {
    throw Error('Unexpected DTD')
  })
  parser.on('opentag', (tag) => {
    stack.push(tag.local)
    if (
      stack.length === 1 &&
      (tag.local !== 'urlset' || tag.uri !== 'http://www.sitemaps.org/schemas/sitemap/0.9')
    )
      throw Error('Expected a sitemap urlset')
    if (stack.join('/') === 'urlset/url') count++
    value = ''
  })
  parser.on('text', (text) => {
    value += text
  })
  parser.on('cdata', (text) => {
    value += text
  })
  parser.on('closetag', () => {
    if (stack.join('/') === 'urlset/url/loc') {
      const path = publicPath(value.trim())
      if (paths.has(path)) throw Error('Duplicate sitemap entry: ' + path)
      paths.add(path)
    }
    stack.pop()
  })
  parser.write(xml).close()
  if (!count || count !== paths.size || !paths.has('/')) throw Error('Empty or incomplete sitemap')
  return paths
}

export function checkRobots(txt, paths) {
  const rules = robotsParser(origin + '/robots.txt', txt)
  const errors = []
  if (!rules.getSitemaps().includes(sitemap)) errors.push('Missing Sitemap directive')
  for (const bot of bots) {
    for (const path of ['/auth/status', '/api/rooms', '/admin/']) {
      if (!rules.isDisallowed(origin + path, bot)) errors.push(bot + ' allowed on ' + path)
    }
    const blocked = [...paths].filter((path) => !rules.isAllowed(origin + path, bot))
    if (blocked.length)
      errors.push(bot + ' blocked on ' + blocked.length + ' paths including ' + blocked[0])
  }
  return errors
}

const compact = (s) => s.replace(/\s+/gu, ' ').trim()
const bodyText = (node) => node.value ?? (node.childNodes ?? []).map(bodyText).join('')

export function inspectPage(html, path, canonical, headers, target) {
  const errors = []
  const links = new Set()
  const titles = [],
    descriptions = [],
    canonicals = []
  let ref,
    headingCount = 0
  const directives = [headers.get('x-robots-tag') || '']
  function walk(node) {
    if (['noscript', 'template', 'style', 'script'].includes(node.tagName)) return
    const attrs = Object.fromEntries((node.attrs ?? []).map((a) => [a.name, a.value]))
    if (node.tagName === 'title' && node.parentNode.tagName === 'head')
      titles.push(compact(bodyText(node)))
    if (node.tagName === 'h1' && compact(bodyText(node))) headingCount++
    if (node.tagName === 'meta') {
      const name = attrs.name?.toLowerCase()
      if (name === 'description') descriptions.push(compact(attrs.content ?? ''))
      if (name === 'robots' || bots.some((bot) => bot.toLowerCase() === name))
        directives.push(attrs.content || '')
    }
    if (node.tagName === 'link' && attrs.rel?.split(/\s+/).includes('canonical'))
      canonicals.push(attrs.href)
    if (node.tagName === 'a' && attrs.href && !attrs.href.startsWith('#')) {
      const url = new URL(attrs.href, origin + path)
      if (url.origin === origin) links.add(url.pathname)
    }
    if (attrs['data-study-path']) ref = { attrs, text: compact(bodyText(node)) }
    for (const child of node.childNodes ?? []) walk(child)
  }
  walk(parse(html))
  if (directives.some((d) => /\b(noindex|none|nosnippet|nofollow)\b|max-snippet:\s*0\b/i.test(d)))
    errors.push('Restrictive robot directives')
  if (!titles[0] || titles.length !== 1) errors.push('Missing or repeated title')
  if (!descriptions[0] || descriptions.length !== 1) errors.push('Missing or repeated description')
  if (canonicals.length !== 1 || canonicals[0] !== canonical)
    errors.push('Wrong canonical: ' + (canonicals.join(', ') || '(none)'))
  if (!headingCount) errors.push('Missing visible h1')
  // A generic SPA shell may return HTTP 200 for an unknown path.
  if (
    target &&
    (ref?.attrs['data-study-path'] !== path ||
      ref.attrs['data-study-id'] !== target.entry.id ||
      !ref.text.includes(
        compact(['page', 'daf'].includes(target.scope) ? target.folio : target.title),
      ) ||
      !ref.text.includes(compact(target.entry.text)) ||
      !ref.text.includes(compact(target.entry.explanation)))
  )
    errors.push('Could not verify the public reading text and identifier for this URL')
  return {
    path,
    revision: ref?.attrs['data-study-revision'],
    title: titles[0],
    description: descriptions[0],
    canonical: canonicals[0],
    links: [...links],
    errors,
  }
}

export function checkLinks(pages, expected, aliases) {
  const errors = []
  const byPath = new Map(pages.map((page) => [page.path, page]))
  const seen = new Set(['/'])
  for (const path of seen) {
    for (const link of byPath.get(path)?.links ?? []) {
      if (/^\/(?:pdf|assets)\//.test(link)) continue
      if (!byPath.has(link)) errors.push('Broken link from ' + path + ' to ' + link)
      else seen.add(link)
    }
  }
  const titles = new Map(),
    descriptions = new Map()
  for (const path of expected) {
    const page = byPath.get(path)
    if (!page || !seen.has(path)) errors.push('Unreachable from home: ' + path)
    if (!page) continue
    for (const [field, entries] of [
      ['title', titles],
      ['description', descriptions],
    ]) {
      if (entries.has(page[field]))
        errors.push('Duplicate ' + field + ': ' + path + ' and ' + entries.get(page[field]))
      entries.set(page[field], path)
    }
  }
  for (const [path, canonical] of aliases) {
    if (!byPath.has(path) || !expected.has(publicPath(canonical)) || expected.has(path))
      errors.push('Invalid alias: ' + path)
  }
  return errors
}

// A newly released set can grow. Removing a previously published address
// requires an intentional, tested alias to a canonical URL in the new set.
export function checkRemoval(previous, next, aliases) {
  for (const path of previous) {
    if (next.has(path)) continue
    const target = aliases.get(path)
    if (!target || !next.has(publicPath(target))) throw Error('Refusing to drop published path: ' + path)
  }
}

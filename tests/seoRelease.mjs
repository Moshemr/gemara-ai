// Exercise the release sequence against real build output without contacting
// production, modifying the build, or running the Cloudflare CLI.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { release } from '../scripts/deploy-marketing.mjs'
import { scan, readLive } from '../scripts/seo.mjs'
import { locations } from '../scripts/seo-checks.mjs'
import { origin } from '../src/urls.ts'

const next = await readFile('marketing/dist/sitemap.xml', 'utf8')
const previous = next.replace('<url><loc>' + origin + '/megillah/</loc></url>', '')
assert.equal(locations(previous).size + 1, locations(next).size)
const publications = []
let withheld = '/s/megillah/daf/4/'
let brokenDownload = false
const current = async () => publications.at(-1) ?? previous
async function remote(path) {
  if (path === '/sitemap.xml') return { text: await current() }
  if (path === withheld) throw Error('Study route unavailable')
  if (path.startsWith('/pdf/')) {
    if (brokenDownload) throw Error('Missing download')
    return readLive(
      path,
      async () =>
        new Response(await readFile('dist' + path), { headers: { 'content-type': 'application/pdf' } }),
    )
  }
  const dir = path.startsWith('/s/') || path === '/learn/' ? 'dist' : 'marketing/dist'
  const text = await readFile(dir + path + (path.endsWith('/') ? 'index.html' : ''), 'utf8')
  return { text, headers: new Headers() }
}
async function check(mode) {
  const result = await scan(mode, remote)
  assert.deepEqual(result.errors, [])
  return result.xml
}
const publish = async (xml) => publications.push(xml)
await assert.rejects(release(next, check, publish, current), /Study route unavailable/)
withheld = null
brokenDownload = true
await assert.rejects(release(next, check, publish, current), /Missing download/)
assert.deepEqual(publications, [])
brokenDownload = false
await release(next, check, publish, current)
assert.deepEqual(publications, [previous, next])
console.log('Verified two-stage release and refusal to publish missing study or print routes')

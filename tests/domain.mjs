import assert from 'node:assert/strict'
import { preview } from '../scripts/room-preview.mjs'
import { origin, studyPath } from '../src/urls.ts'

const server = preview()
const previous = 'https://gemara-ai.moshikorr.workers.dev'
const sample = '/s/megillah/step/4a-5-1/'
const pdf = '/pdf/megillah/step/4a-5-1.pdf'
try {
  const get = async (path, host = origin) => {
    const response = await server.dispatchFetch(host + path, { redirect: 'manual' })
    // Read each body before disposing the preview server, including binary assets.
    return { status: response.status, headers: response.headers, bytes: await response.arrayBuffer() }
  }
  const text = (response) => new TextDecoder().decode(response.bytes)
  const home = await get(studyPath)
  assert.equal(home.status, 200)
  const html = text(home)
  assert.ok(html.includes('rel="canonical" href="' + origin + studyPath + '"'))
  assert.ok(html.includes('href="/learn/manifest.webmanifest"'))
  for (const path of [sample, pdf, sample + 'card.jpg', '/s/sw.js', '/learn/sw.js']) {
    const resource = await get(path)
    assert.equal(resource.status, 200, path)
    if (path === sample) {
      const share = text(resource)
      assert.equal(share.match(/rel="canonical"/g)?.length, 1)
      assert.ok(share.includes('rel="canonical" href="' + origin + sample + '"'))
      assert.ok(share.includes('rel="modulepreload" crossorigin href="/learn/assets/'))
    }
    if (path === pdf) assert.equal(resource.headers.get('content-type'), 'application/pdf')
  }
  for (const [from, to] of [
    ['/?x=1', studyPath + '?x=1'],
    [sample, sample],
    [pdf, pdf],
  ]) {
    const response = await get(from, previous)
    assert.equal(response.status, 301)
    assert.equal(response.headers.get('location'), origin + to)
  }
  const update = await get('/sw.js', previous)
  assert.equal(update.status, 200)
  assert.ok(text(update).includes('unregister()'))
  const canonical = await get('/learn?x=1')
  assert.equal(canonical.headers.get('location'), origin + studyPath + '?x=1')
  assert.equal((await get('/sw.js')).status, 404)
  assert.equal((await get('/learn/.vite/manifest.json')).status, 404)
  assert.equal((await get('/api/rooms')).status, 403)
  console.log('Verified study paths, static assets, canonicals, legacy redirects and same-origin API')
} finally {
  await server.dispose()
}

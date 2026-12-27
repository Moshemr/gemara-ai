import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Miniflare, convertV4MiniflareOptions } from 'miniflare'
import { steps } from '../src/data/megillah/lessons.ts'
import { guideFor } from '../src/data/megillah/dialogue.ts'
import { tosafot } from '../src/data/megillah/tosafot.ts'
import { atStep } from '../src/room/protocol.ts'
import { turnCounts, parentSteps } from './catalog.ts'
import { apply, create, elect, lifetime, summaryTime, limit, snapshot } from './room.ts'

test('worker catalog covers every turn and matches split-step commentary IDs in order', () => {
  assert.deepEqual(
    Object.entries(turnCounts),
    steps.map((e) => [e.id, guideFor(e).turns.length]),
  )
  assert.deepEqual(
    Object.entries(parentSteps),
    tosafot.map((t) => [t.id, t.stepId]),
  )
})

const member = (id) => ({ id, name: id, flags: [], ready: false, pendingUntil: 1e6 })
test('the invitation code is visible only to the current host of an open room', () => {
  const host = member('host'),
    guest = member('guest')
  const s = create(host, '4a.1', 0)
  const online = new Set(['host', 'guest'])
  s.members.push(guest)
  s.invitation = { code: '00123007', room: 'hidden' }
  assert.equal(snapshot(s, host, online).code, '00123007')
  assert.ok(!JSON.stringify(snapshot(s, guest, online)).includes('00123007'))
  assert.ok(!JSON.stringify(snapshot(s, host, online)).includes('hidden'))
  apply(s, host, { type: 'transfer', id: guest.id }, online, 1)
  assert.equal(snapshot(s, host, online).code, undefined)
  assert.equal(snapshot(s, guest, online).code, '00123007')
  apply(s, guest, { type: 'lock', value: true }, online, 2)
  assert.equal(snapshot(s, guest, online).code, undefined)
})
test('disconnect grace, appointed deputy, oldest approved fallback and empty-room recovery', () => {
  const s = create(member('host'), '4a.1', 0)
  assert.equal(s.expires, lifetime)
  s.members.push(member('old'), member('young'))
  const online = new Set(['old', 'young'])
  s.deputy = 'young'
  elect(s, online, 0)
  elect(s, online, 9999)
  assert.equal(s.host, 'host')
  elect(s, new Set(['host']), 9999)
  assert.equal(s.transferAt, null)
  elect(s, online, 10000)
  elect(s, online, 20000)
  assert.equal(s.host, 'young')
  assert.equal(s.deputy, null)
  elect(s, new Set(), 21000)
  elect(s, new Set(), 31000)
  assert.equal(s.host, 'young')
  elect(s, new Set(['old', 'host']), 32000)
  assert.equal(s.host, 'host')
  assert.equal(apply(s, s.members[0], { type: 'leave' }, online, 33000), undefined)
  assert.equal(s.host, 'old')
})

test('approval cap cannot be bypassed by simultaneous pending requests', () => {
  const host = member('host')
  const s = create(host, '4a.1', 0)
  for (let i = 0; i < limit; i++) s.pending.push(member(String(i)))
  for (let i = 0; i < limit; i++) {
    const error = apply(s, host, { type: 'approve', id: String(i) }, new Set(), 1)
    assert.equal(!!error, i === limit - 1)
  }
  assert.equal(s.members.length, 12)
})

const origin = 'https://study.example'
const base = origin + '/api/rooms'
test('SQLite room isolates pending sockets, authenticates reconnects and restricts exported data', async (t) => {
  const { outputFiles } = await build({
    entryPoints: ['worker/index.ts'],
    bundle: true,
    format: 'esm',
    external: ['cloudflare:workers'],
    write: false,
  })
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      cf: false,
      workers: [
        {
          name: 'study',
          modules: true,
          script: outputFiles[0].text,
          compatibilityDate: '2026-12-17',
          ratelimits: { ROOM_CREATES: { namespace_id: '1111', simple: { limit: 8, period: 60 } } },
          durableObjects: { ROOMS: { className: 'HavrutaRoom', useSQLite: true } },
        },
      ],
    }),
  )
  t.after(() => mf.dispose())
  const post = (data, room, from = origin) =>
    mf.dispatchFetch(base + (room ? '/' + room + '/join' : ''), {
      method: 'POST',
      headers: { Origin: from, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const args = { name: 'Host', step: '4a.2' }
  const joinCode = (code) =>
    mf.dispatchFetch(base + '/by-code', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Guest', code }),
    })
  assert.equal((await post(args, null, 'https://foreign.example')).status, 403)
  assert.equal((await post({ ...args, step: 'bad' })).status, 400)
  const creds = await (await post(args)).json()
  const { room } = creds
  assert.match(room, /^[a-f0-9]{32}$/)
  const join = async (name) => (await post({ name }, room)).json()
  async function connect({ token }) {
    const response = await mf.dispatchFetch(base + '/' + room + '/ws', {
      headers: { Origin: origin, Upgrade: 'websocket' },
    })
    assert.equal(response.status, 101)
    const socket = response.webSocket
    const inbox = []
    const send = (cmd) => socket.send(JSON.stringify(cmd))
    socket.addEventListener('message', (e) => inbox.push(JSON.parse(e.data)))
    socket.accept()
    send({ type: 'auth', token })
    async function next(match, timeout = 3500) {
      const until = Date.now() + timeout
      while (Date.now() < until) {
        while (inbox.length) {
          const event = inbox.shift()
          assert.ok(!JSON.stringify(event).includes(token))
          if (match(event)) return event
        }
        await new Promise((r) => setTimeout(r, 15))
      }
      assert.fail('Timed out waiting for ' + match)
    }
    return {
      socket,
      send,
      next,
      state: async (predicate = () => true, timeout) =>
        (await next((e) => e.type === 'state' && predicate(e.room), timeout)).room,
    }
  }
  const host = await connect(creds)
  const start = await host.state()
  assert.match(start.code, /^\d{8}$/)
  assert.equal((await joinCode('1234')).status, 400)
  const otherCode = (start.code[0] === '1' ? '0' : '1') + start.code.slice(1)
  assert.equal((await joinCode(otherCode)).status, 410)
  assert.equal(start.me, start.host)
  assert.deepEqual(start.steps, ['4a.2'])
  host.send({ type: 'ping' })
  await host.next((e) => e.type === 'pong')
  const fake = await connect({ token: '0'.repeat(64) })
  await fake.next((e) => e.type === 'error' && e.fatal)
  const guestCredentials = await (await joinCode(start.code)).json()
  assert.equal(guestCredentials.room, room)
  assert.deepEqual(Object.keys(guestCredentials).sort(), ['room', 'token'])
  const guest = await connect(guestCredentials)
  assert.deepEqual(await guest.next(() => true), { type: 'pending' })
  guest.send({ type: 'move', cursor: atStep('4a.1') })
  assert.equal((await guest.next(() => true)).type, 'error')
  const pending = await host.state((r) => r.pending.length === 1)
  const id = pending.pending[0].id
  assert.deepEqual(Object.keys(pending.pending[0]).sort(), ['id', 'name'])
  host.send({ type: 'approve', id })
  assert.equal((await guest.state()).me, id)
  // Rejected or removed credentials cannot re-open the room.
  for (const type of ['reject', 'remove']) {
    const ticket = await join(type)
    const visitor = await connect(ticket)
    assert.deepEqual(await visitor.next(() => true), { type: 'pending' })
    const queue = await host.state((r) => r.pending[0]?.name === type)
    const who = queue.pending[0].id
    if (type === 'remove') {
      host.send({ type: 'approve', id: who })
      assert.deepEqual((await visitor.state()).pending, [])
    }
    host.send({ type, id: who })
    await visitor.next((e) => e.type === 'error' && e.fatal)
    const retry = await connect(ticket)
    assert.ok((await retry.next(() => true)).fatal)
  }
  host.send({ type: 'lock', value: true })
  await host.state((r) => r.locked)
  assert.equal((await joinCode(start.code)).status, 410)
  assert.equal((await post({ name: 'New' }, room)).status, 403)
  guest.send({ type: 'flag', id: '4a.1', value: true })
  await guest.next((e) => e.type === 'error')
  guest.send({ type: 'ready', value: true })
  await host.state((r) => r.ready === 1)
  host.send({
    type: 'move',
    cursor: { ...atStep('4a.1'), tab: 'tosafot', tosafot: '4a.1.1', privateNote: 'LOCAL' },
  })
  const moved = await guest.state((r) => r.cursor.step === '4a.1')
  assert.deepEqual(moved.steps, ['4a.1', '4a.2'])
  assert.deepEqual(moved.tosafot, ['4a.1.1'])
  assert.equal(moved.ready, 0)
  assert.ok(!/proof|LOCAL|token/.test(JSON.stringify(moved)))
  guest.send({ type: 'flag', id: '4a.1.1', value: true })
  const own = await guest.state((r) => r.mine.length === 1)
  assert.deepEqual(own.counts, {})
  const counted = await host.state((r) => r.counts['4a.1.1'] === 1)
  assert.deepEqual(counted.mine, [])
  assert.deepEqual(Object.keys(counted.members[1]).sort(), ['id', 'name', 'online'])
  for (const cursor of [
    atStep('unknown'),
    { ...atStep('4a.1'), turn: 1 },
    { ...atStep('4a.5-2'), tab: 'tosafot', tosafot: '4a.5.1' },
  ]) {
    host.send({ type: 'move', cursor })
    await host.next((e) => e.type === 'error' && !e.fatal)
  }
  host.send({ type: 'deputy', id })
  await guest.state((r) => r.deputy === id)
  host.socket.close(1000)
  await guest.state((r) => r.host === id, 15000)
  const returned = await connect(creds)
  assert.equal((await returned.state()).host, id)
  returned.send({ type: 'move', cursor: atStep('4a.2') })
  await returned.next((e) => e.type === 'error')
  guest.send({ type: 'transfer', id: start.host })
  await returned.state((r) => r.host === start.host)
  guest.send({ type: 'end' })
  await guest.next((e) => e.type === 'error')
  returned.send({ type: 'end' })
  const summary = await guest.state((r) => r.ended)
  assert.equal(summary.counts['4a.1.1'], 1)
  assert.ok(summary.expires <= Date.now() + summaryTime)
  assert.equal((await post({ name: 'Late' }, room)).status, 410)
  assert.equal((await joinCode(start.code)).status, 410)
  // The disconnect grace above can take this test across a minute boundary.
  let limited = false
  for (let i = 0; i < 33; i++) {
    const result = await joinCode(start.code)
    if (result.status === 429) {
      limited = true
      break
    }
    assert.equal(result.status, 410)
  }
  assert.ok(limited, 'repeated code guesses must be rate limited')
  guest.send({ type: 'leave' })
  const afterLeave = await returned.state((r) => r.ended && r.members.length === 1)
  assert.deepEqual(afterLeave.counts, summary.counts)
  returned.send({ type: 'leave' })
  await returned.next((e) => e.type === 'error' && e.fatal)
  const closed = await mf.dispatchFetch(base + '/' + room + '/ws', {
    headers: { Origin: origin, Upgrade: 'websocket' },
  })
  assert.equal(closed.status, 101)
  const event = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('No expiry response')), 3500)
    closed.webSocket.addEventListener('message', (e) => {
      clearTimeout(timer)
      resolve(JSON.parse(e.data))
    })
    closed.webSocket.accept()
  })
  assert.equal(event.fatal, true)
})

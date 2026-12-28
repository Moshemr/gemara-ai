import { initial, restoreProgress, type Progress } from '../utils/state.ts'
import type { Field, Item, Note } from './types.ts'

const lists = [
  'saved',
  'done',
  'review',
  'unclear',
  'tosafotUnclear',
  'tosafotDone',
  'tosafotStarred',
  'manualDafim',
] as const
const scalars = ['current', 'size', 'focusSize', 'vowels', 'explain', 'mode'] as const
const books = ['notes', 'tosafotNotes'] as const

export const nameOf = ({ field, key }: Pick<Item, 'field' | 'key'>) => field + ':' + key

function values(state: Progress) {
  const values = new Map<string, Pick<Item, 'field' | 'key' | 'value'>>()
  function set(field: Field, key: string, value: Item['value']) {
    values.set(nameOf({ field, key }), { field, key, value })
  }
  for (const field of scalars) set(field, '', state[field] ?? null)
  for (const field of lists) for (const key of state[field] ?? []) set(field, String(key), true)
  for (const field of books)
    for (const [key, body] of Object.entries(state[field])) {
      const meta = state.noteMeta?.[key]
      if (body.trim())
        set(field, key, {
          body,
          title: meta?.title ?? '',
          tags: meta?.tags ?? [],
          pinned: meta?.pinned ?? false,
        })
    }
  return values
}

// Send only changed fields. In particular, a device that didn't see a note cannot delete it.
export function changed(before: Progress, after: Progress, now: number, guest = false) {
  const old = values(before),
    next = values(after)
  const updates: Item[] = []
  for (const name of new Set([...old.keys(), ...next.keys()])) {
    const record = next.get(name) ?? { ...old.get(name)!, value: null }
    if (JSON.stringify(old.get(name)?.value ?? null) === JSON.stringify(record.value)) continue
    // Existing backups carry no completion dates. Never count them as study this week.
    const note = record.field === 'notes' || record.field === 'tosafotNotes'
    const date = note ? (after.noteMeta?.[record.key]?.updatedAt ?? 0) : 0
    const updatedAt = guest ? Math.min(date, now) : now
    updates.push({ ...record, id: crypto.randomUUID(), updatedAt })
  }
  return updates
}

function newer(item: Item, old: Item) {
  return item.updatedAt > old.updatedAt || (item.updatedAt === old.updatedAt && item.id > old.id)
}

// Predict the server merge while the first request is pending. In particular,
// never display a deleted note or move a returning reader to a stale position.
export function preview(items: Item[], guest: Item[]) {
  const existing = new Map(items.map((item) => [nameOf(item), item]))
  const accepted = guest.filter((item) => {
    const old = existing.get(nameOf(item))
    return !old || (item.key !== '' && old.value !== null && item.value !== null && newer(item, old))
  })
  return [...items, ...accepted]
}

export function progress(items: Item[], pending: Item[] = []): Progress {
  // Recovered queues may predate a later edit or deletion on another device.
  const byKey = new Map(items.map((item) => [nameOf(item), item]))
  for (const item of pending) {
    const name = nameOf(item),
      old = byKey.get(name)
    if (!old || newer(item, old)) byKey.set(name, item)
  }
  const data: Record<string, unknown> = {}
  const meta: Record<string, unknown> = {}
  for (const { field, key, value, updatedAt } of byKey.values()) {
    if (value === null) continue
    if (!key) data[field] = value
    else if (field === 'notes' || field === 'tosafotNotes') {
      const { body, ...other } = value as Note
      const notes = (data[field] ??= {}) as Record<string, string>
      notes[key] = body
      meta[key] = { ...other, updatedAt }
    } else {
      const list = (data[field] ??= []) as (number | string)[]
      list.push(field === 'manualDafim' ? Number(key) : key)
    }
  }
  return restoreProgress({ ...initial, ...data, noteMeta: meta })
}

// Stay below the Worker request limit even with multi-byte Hebrew and long legacy backups.
export function batch(items: Item[]) {
  const chunk: Item[] = []
  const encoder = new TextEncoder()
  let bytes = 20
  for (const item of items) {
    bytes += encoder.encode(JSON.stringify(item)).length + 1
    const tooLong =
      typeof item.value === 'object' && item.value !== null && item.value.body.length > 524288
    if (tooLong || bytes > 1_750_000 || chunk.length >= 500) {
      if (!chunk.length) throw new RangeError('Item too large')
      break
    }
    chunk.push(item)
  }
  return chunk
}

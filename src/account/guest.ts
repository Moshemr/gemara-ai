import { exportProgress, parseBackup } from '../utils/backup.ts'
import { initial, type Progress } from '../utils/state.ts'
import { batch, changed, nameOf, progress } from './records.ts'
import type { Item } from './types.ts'

// The uploaded records are derived from this exact, restorable v1 notebook.
// Store only their UUIDs alongside it, not a second copy of the notes.
type Approval = { owner: string; at: number; ids: Record<string, string> }

export function approveGuest(key: string, owner: string, guest: Progress) {
  const at = Date.now()
  const items = changed(initial, guest, at, true)
  // Check all chunks before writing the receipt or making the first request.
  let offset = 0
  while (offset < items.length) offset += batch(items.slice(offset)).length
  const ids = Object.fromEntries(items.map((item) => [nameOf(item), item.id]))
  const receipt: Approval = { owner, at, ids }
  const archive = key + '.guest'
  const previous = localStorage.getItem(archive)
  localStorage.setItem(archive, exportProgress(guest))
  try {
    localStorage.setItem(key + '.merge', JSON.stringify(receipt))
  } catch (cause) {
    // A full device may fit the backup but not its receipt. In that case no
    // upload can begin, and the last usable recovery copy must stay intact.
    if (previous === null) localStorage.removeItem(archive)
    else localStorage.setItem(archive, previous)
    throw cause
  }
  return items
}

export function resumeGuest(key: string, owner: string): Item[] {
  const raw = localStorage.getItem(key + '.merge')
  // Old builds wrote a lone UUID before asking. That isn't consent.
  if (!raw?.startsWith('{')) return []
  const { owner: approved, at, ids }: Approval = JSON.parse(raw)
  if (approved !== owner || !Number.isSafeInteger(at) || !ids) throw new Error('Invalid approval')
  const backup = parseBackup(localStorage.getItem(key + '.guest') ?? '')
  const items = changed(initial, backup, at, true)
  if (!items.length || items.length !== Object.keys(ids).length) throw new Error('Incomplete backup')
  return items.map((item) => {
    const id = ids[nameOf(item)]
    if (!id) throw new Error('Missing record')
    return { ...item, id }
  })
}

export function savedGuest(key: string) {
  const text = localStorage.getItem(key + '.guest')
  if (!text) return
  // Pre-consent builds archived the record array. Permit recovery, never upload it.
  if (text.startsWith('[')) return progress(JSON.parse(text))
  return parseBackup(text)
}

export function downloadGuest(guest: Progress) {
  const file = new Blob([exportProgress(guest)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = 'gemara-megillah-before-merge-' + new Date().toISOString().slice(0, 10) + '.json'
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

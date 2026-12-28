import { useEffect, useRef, useState } from 'react'
import { steps } from '../data/megillah/lessons.ts'
import { tosafot } from '../data/megillah/tosafot.ts'
export const modes = ['guided', 'standard', 'independent'] as const
export type Mode = (typeof modes)[number]
export type FocusSize = 0 | 1 | 2 | 3
export const isTextSize = (value: unknown): value is FocusSize =>
  typeof value === 'number' && [0, 1, 2, 3].includes(value)
export type Settings = {
  size: number
  focusSize?: FocusSize
  vowels: boolean
  explain: boolean
  mode?: Mode
}
export type NoteMeta = { title: string; tags: string[]; pinned: boolean; updatedAt: number }
export type Progress = Settings & {
  current: string
  saved: string[]
  notes: Record<string, string>
  done: string[]
  review: string[]
  unclear: string[]
  tosafotUnclear: string[]
  tosafotDone: string[]
  tosafotNotes: Record<string, string>
  manualDafim: number[]
  noteMeta?: Record<string, NoteMeta>
  tosafotStarred?: string[]
}
// Keep the original key across name changes and additive upgrades.
export const storageKey = 'gemara-haya.megillah.v1'
export const startedKey = 'gemara.started'
export const initial: Progress = {
  current: steps[0].id,
  saved: [],
  notes: {},
  done: [],
  review: [],
  unclear: [],
  tosafotUnclear: [],
  tosafotDone: [],
  tosafotNotes: {},
  manualDafim: [],
  size: 1,
  vowels: true,
  explain: true,
}

function knownId(items: readonly { id: string }[]) {
  const ids = new Set(items.map(({ id }) => id))
  return (id: unknown): id is string => typeof id === 'string' && ids.has(id)
}
export const isStep = knownId(steps)
export const isTosafot = knownId(tosafot)
export const isDaf = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 2 && v <= 32

// A note belongs either to a Gemara step or to a Tosafot comment. Their stable IDs are disjoint.
export function isNoteMeta(value: unknown): value is NoteMeta {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const meta = value as Record<string, unknown>
  return (
    typeof meta.title === 'string' &&
    meta.title.length <= 160 &&
    Array.isArray(meta.tags) &&
    meta.tags.length <= 20 &&
    meta.tags.every((tag) => typeof tag === 'string' && tag.trim() && tag.length <= 40) &&
    typeof meta.pinned === 'boolean' &&
    typeof meta.updatedAt === 'number' &&
    Number.isSafeInteger(meta.updatedAt) &&
    meta.updatedAt >= 0
  )
}

// Local storage may contain part of an older notebook. Recover each valid item
// independently, while uploaded files are checked in full before importing.
export function restoreProgress(value: unknown): Progress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return initial
  const saved = value as Record<string, unknown>
  function list(v: unknown, valid = isStep) {
    return Array.isArray(v) ? [...new Set(v.filter(valid))] : []
  }
  function notes(v: unknown, valid = isStep) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(
      Object.entries(v).filter(([id, note]) => valid(id) && typeof note === 'string' && note.trim()),
    )
  }
  const gemara = notes(saved.notes)
  const comments = notes(saved.tosafotNotes, isTosafot)
  const meta: Record<string, NoteMeta> = {}
  if (saved.noteMeta && typeof saved.noteMeta === 'object') {
    for (const [id, value] of Object.entries(saved.noteMeta)) {
      if ((Object.hasOwn(gemara, id) || Object.hasOwn(comments, id)) && isNoteMeta(value))
        meta[id] = value
    }
  }
  return {
    ...initial,
    current: isStep(saved.current) ? saved.current : initial.current,
    saved: list(saved.saved),
    done: list(saved.done),
    review: list(saved.review),
    unclear: list(saved.unclear),
    tosafotUnclear: list(saved.tosafotUnclear, isTosafot),
    notes: gemara,
    ...(Object.keys(meta).length ? { noteMeta: meta } : {}),
    ...(Array.isArray(saved.tosafotStarred)
      ? { tosafotStarred: list(saved.tosafotStarred, isTosafot) }
      : {}),
    tosafotDone: list(saved.tosafotDone, isTosafot),
    tosafotNotes: comments,
    manualDafim: Array.isArray(saved.manualDafim) ? [...new Set(saved.manualDafim.filter(isDaf))] : [],
    size: isTextSize(saved.size) ? saved.size : initial.size,
    ...(isTextSize(saved.focusSize) ? { focusSize: saved.focusSize } : {}),
    ...(modes.includes(saved.mode as Mode) ? { mode: saved.mode as Mode } : {}),
    vowels: saved.vowels !== false,
    explain: saved.explain !== false,
  }
}

export const resetProgress = (state: Progress): Progress => ({
  ...state,
  current: initial.current,
  done: [],
  tosafotDone: [],
  manualDafim: [],
})

type Notebook = { state: Progress; raw?: string | null; error: boolean }
export function read(): Notebook {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw === null) return { state: initial, raw, error: false }
    const saved = JSON.parse(raw)
    const state = restoreProgress(saved)
    // Older notebooks may omit newer fields. If recovery dropped data, keep
    // the original intact and allow reading and exporting the valid parts.
    if (
      !saved ||
      typeof saved !== 'object' ||
      Array.isArray(saved) ||
      Object.entries(saved).some(
        ([k, v]) => JSON.stringify(state[k as keyof Progress]) !== JSON.stringify(v),
      )
    )
      return { state, error: true }
    return { state, raw, error: false }
  } catch {
    return { state: initial, error: true }
  }
}
export function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((v) => v !== id) : [...list, id]
}
export function useProgress() {
  const [notebook, replace] = useState(read)
  const latest = useRef(notebook)
  function publish(next: Notebook) {
    latest.current = next
    replace(next)
  }
  const change: Change = (patch, action) => {
    const before = latest.current
    const state = action === 'reset' ? resetProgress(before.state) : { ...before.state, ...patch }
    try {
      // Never replay an old tab's notebook over a reset or a newer edit.
      if (before.raw === undefined || localStorage.getItem(storageKey) !== before.raw) {
        throw new Error('Notebook changed or unreadable')
      }
      const raw = JSON.stringify(state)
      localStorage.setItem(storageKey, raw)
      if (action === 'reset') {
        try {
          localStorage.removeItem(startedKey)
        } catch (error) {
          if (before.raw === null) localStorage.removeItem(storageKey)
          else localStorage.setItem(storageKey, before.raw)
          throw error
        }
      }
      publish({ state, raw, error: false })
      return true
    } catch {
      // Normal study still works in memory. Import and reset require a
      // successful write before changing anything on screen.
      if (!action) publish({ ...before, state, error: true })
      return false
    }
  }
  useEffect(() => {
    if (latest.current.raw === null) change({})
    function sync(event: StorageEvent) {
      if (event.key === storageKey && !latest.current.error) publish(read())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  return { state: notebook.state, change, error: notebook.error }
}
export type Change = {
  (patch: Partial<Progress>, action?: 'reset' | 'import'): boolean
  account?: boolean
  owner?: Change
}

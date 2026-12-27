import { useEffect, useState } from 'react'
import { steps } from '../data/megillah/lessons.ts'
import { tosafot } from '../data/megillah/tosafot.ts'
export const modes = ['guided', 'standard', 'independent'] as const
export type Mode = (typeof modes)[number]
export type Settings = { size: number; vowels: boolean; explain: boolean; mode?: Mode }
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
}
// Keep the original key across name changes and additive upgrades.
export const storageKey = 'gemara-haya.megillah.v1'
const initial: Progress = {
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
  return {
    ...initial,
    current: isStep(saved.current) ? saved.current : initial.current,
    saved: list(saved.saved),
    done: list(saved.done),
    review: list(saved.review),
    unclear: list(saved.unclear),
    tosafotUnclear: list(saved.tosafotUnclear, isTosafot),
    notes: notes(saved.notes),
    tosafotDone: list(saved.tosafotDone, isTosafot),
    tosafotNotes: notes(saved.tosafotNotes, isTosafot),
    manualDafim: Array.isArray(saved.manualDafim)
      ? [...new Set(saved.manualDafim.filter(isDaf))]
      : [],
    size: typeof saved.size === 'number' && [0, 1, 2, 3].includes(saved.size) ? saved.size : 1,
    ...(modes.includes(saved.mode as Mode) ? { mode: saved.mode as Mode } : {}),
    vowels: saved.vowels !== false,
    explain: saved.explain !== false,
  }
}

function read() {
  try {
    return restoreProgress(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
  } catch {
    return initial
  }
}
export function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((v) => v !== id) : [...list, id]
}
export function useProgress() {
  const [state, replace] = useState<Progress>(read)
  const [error, fail] = useState(false)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state))
      fail(false)
    } catch {
      fail(true)
    }
  }, [state])
  function change(p: Partial<Progress>) {
    replace((old) => ({ ...old, ...p }))
  }
  return { state, change, error }
}
export type Change = (patch: Partial<Progress>) => void

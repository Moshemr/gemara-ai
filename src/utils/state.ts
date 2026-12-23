import { useEffect, useState } from 'react'
import { steps } from '../data/megillah/lessons.ts'
export const modes = ['guided', 'standard', 'independent'] as const
export type Mode = (typeof modes)[number]
export type Settings = { size: number; vowels: boolean; explain: boolean; mode?: Mode }
export type Progress = Settings & {
  current: string
  saved: string[]
  notes: Record<string, string>
  done: string[]
  review: string[]
}
export const storageKey = 'gemara-haya.megillah.v1'
const initial: Progress = {
  current: steps[0].id,
  saved: [],
  notes: {},
  done: [],
  review: [],
  size: 1,
  vowels: true,
  explain: true,
}
const known = (v: any) => steps.some((s) => s.id === v)
function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!saved) return initial
    const list = (v: unknown) => (Array.isArray(v) ? v.filter(known) : [])
    return {
      ...initial,
      current: known(saved.current) ? saved.current : initial.current,
      saved: list(saved.saved),
      done: list(saved.done),
      review: list(saved.review),
      size: [0, 1, 2, 3].includes(saved.size) ? saved.size : 1,
      ...(modes.includes(saved.mode) ? { mode: saved.mode as Mode } : {}),
      vowels: saved.vowels !== false,
      explain: saved.explain !== false,
      notes: Object.fromEntries(
        Object.entries(saved.notes ?? {}).filter(([id, v]) => known(id) && typeof v === 'string'),
      ) as Record<string, string>,
    }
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

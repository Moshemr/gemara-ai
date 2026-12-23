import { steps } from '../data/megillah/lessons.ts'
import { modes, type Progress, type Mode } from './state.ts'

const version = 1
const app = 'gemara-haya.megillah'
const validIds = new Set<string>(steps.map((step) => step.id))
const isStep = (id: unknown): id is string => typeof id === 'string' && validIds.has(id)
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
const separator = '\n\n──── הערה נוספת ────\n\n'

export function exportProgress(data: Progress) {
  return JSON.stringify({ app, version, data })
}

export function parseBackup(text: string): Progress {
  const file: unknown = JSON.parse(text)
  if (!object(file) || file.app !== app || file.version !== version || !object(file.data)) {
    throw new Error('Unsupported backup')
  }
  const { current, saved, done, review, notes, size, vowels, explain, mode } = file.data
  function stepList(value: unknown): string[] {
    if (!Array.isArray(value) || !value.every(isStep)) throw new Error('Unknown entry')
    return [...new Set(value)]
  }
  if (
    !isStep(current) ||
    typeof size !== 'number' ||
    ![0, 1, 2, 3].includes(size) ||
    (mode !== undefined && !modes.includes(mode as Mode)) ||
    typeof vowels !== 'boolean' ||
    typeof explain !== 'boolean' ||
    !object(notes)
  ) {
    throw new Error('Missing or invalid progress')
  }
  const validNotes: Record<string, string> = {}
  for (const [id, note] of Object.entries(notes)) {
    if (!isStep(id) || typeof note !== 'string' || !note.trim()) throw new Error('Invalid note')
    validNotes[id] = note
  }
  return {
    current,
    saved: stepList(saved),
    review: stepList(review),
    done: stepList(done),
    notes: validNotes,
    ...(mode === undefined ? {} : { mode: mode as Mode }),
    size,
    vowels,
    explain,
  }
}

export function mergeBackup(local: Progress, incoming: Progress) {
  const notes = { ...local.notes }
  let conflicts = 0
  const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]
  for (const [id, note] of Object.entries(incoming.notes)) {
    if (!notes[id]) notes[id] = note
    else {
      const joined = union(notes[id].split(separator), note.split(separator)).join(separator)
      if (notes[id] !== joined) conflicts++
      notes[id] = joined
    }
  }
  const data: Progress = {
    ...incoming,
    notes,
    saved: union(local.saved, incoming.saved),
    done: union(local.done, incoming.done),
    review: union(local.review, incoming.review),
  }
  return { data, conflicts }
}

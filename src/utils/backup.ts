import {
  isStep,
  isTosafot,
  isDaf,
  isNoteMeta,
  isTextSize,
  modes,
  type NoteMeta,
  type Progress,
  type Mode,
} from './state.ts'

// These identify the original backup format, independently of the display name.
const version = 1
const app = 'gemara-haya.megillah'
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)
const separator = '\n\n──── הערה נוספת ────\n\n'

export function exportProgress(data: Progress) {
  return JSON.stringify({ app, version, data })
}

function readList(value: unknown, valid = isStep): string[] {
  if (!Array.isArray(value) || !value.every(valid)) throw new Error('Unknown entry')
  return [...new Set(value)]
}

function readNotes(value: unknown, valid = isStep) {
  if (!object(value)) throw new Error('Invalid notes')
  const notes: Record<string, string> = {}
  for (const [id, note] of Object.entries(value)) {
    if (!valid(id) || typeof note !== 'string' || !note.trim()) throw new Error('Invalid note')
    notes[id] = note
  }
  return notes
}

export function parseBackup(text: string): Progress {
  const file: unknown = JSON.parse(text)
  if (!object(file) || file.app !== app || file.version !== version || !object(file.data)) {
    throw new Error('Unsupported backup')
  }
  const { current, saved, done, review, notes, size, focusSize, vowels, explain, mode } = file.data
  const {
    unclear = [],
    tosafotUnclear = [],
    tosafotDone = [],
    tosafotNotes = {},
    manualDafim = [],
  } = file.data
  if (
    !isStep(current) ||
    !isTextSize(size) ||
    (focusSize !== undefined && !isTextSize(focusSize)) ||
    (mode !== undefined && !modes.includes(mode as Mode)) ||
    typeof vowels !== 'boolean' ||
    typeof explain !== 'boolean'
  ) {
    throw new Error('Missing or invalid progress')
  }
  const gemara = readNotes(notes)
  const comments = readNotes(tosafotNotes, isTosafot)
  const meta: Record<string, NoteMeta> = {}
  if (file.data.noteMeta !== undefined) {
    if (!object(file.data.noteMeta)) throw new Error('Invalid notebook metadata')
    for (const [id, value] of Object.entries(file.data.noteMeta)) {
      if ((!Object.hasOwn(gemara, id) && !Object.hasOwn(comments, id)) || !isNoteMeta(value))
        throw new Error('Invalid note metadata')
      meta[id] = value
    }
  }
  return {
    current,
    saved: readList(saved),
    review: readList(review),
    unclear: readList(unclear),
    tosafotUnclear: readList(tosafotUnclear, isTosafot),
    done: readList(done),
    notes: gemara,
    ...(Object.keys(meta).length ? { noteMeta: meta } : {}),
    ...(file.data.tosafotStarred !== undefined
      ? { tosafotStarred: readList(file.data.tosafotStarred, isTosafot) }
      : {}),
    tosafotDone: readList(tosafotDone, isTosafot),
    tosafotNotes: comments,
    manualDafim: (() => {
      if (!Array.isArray(manualDafim) || !manualDafim.every(isDaf)) throw new Error('Invalid dafim')
      return [...new Set(manualDafim)]
    })(),
    ...(mode === undefined ? {} : { mode: mode as Mode }),
    ...(focusSize === undefined ? {} : { focusSize }),
    size,
    vowels,
    explain,
  }
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]
export function mergeBackup(local: Progress, incoming: Progress) {
  let conflicts = 0
  function mergeNotes(existing: Record<string, string>, imported: Record<string, string>) {
    const notes = { ...existing }
    for (const [id, note] of Object.entries(imported)) {
      if (!notes[id]) notes[id] = note
      else if (notes[id] !== note) {
        // Keep the original note intact and append only versions not already present.
        const seen = new Set(notes[id].split(separator))
        const extra = [...new Set(note.split(separator))].filter((part) => !seen.has(part))
        if (extra.length) {
          notes[id] += separator + extra.join(separator)
          conflicts++
        }
      }
    }
    return notes
  }
  const meta = { ...local.noteMeta }
  for (const [id, note] of Object.entries(incoming.noteMeta ?? {})) {
    const other = meta[id]
    if (!other) meta[id] = note
    else {
      const newest = other.updatedAt >= note.updatedAt ? other : note
      meta[id] = {
        updatedAt: newest.updatedAt,
        title: newest.title || other.title || note.title,
        pinned: other.pinned || note.pinned,
        tags: union(other.tags, note.tags).slice(0, 20),
      }
    }
  }
  const data: Progress = {
    ...local,
    ...incoming,
    ...(Object.keys(meta).length ? { noteMeta: meta } : {}),
    ...(local.tosafotStarred || incoming.tosafotStarred
      ? { tosafotStarred: union(local.tosafotStarred ?? [], incoming.tosafotStarred ?? []) }
      : {}),
    notes: mergeNotes(local.notes, incoming.notes),
    saved: union(local.saved, incoming.saved),
    done: union(local.done, incoming.done),
    review: union(local.review, incoming.review),
    unclear: union(local.unclear, incoming.unclear),
    tosafotUnclear: union(local.tosafotUnclear, incoming.tosafotUnclear),
    tosafotDone: union(local.tosafotDone, incoming.tosafotDone),
    tosafotNotes: mergeNotes(local.tosafotNotes, incoming.tosafotNotes),
    manualDafim: [...new Set([...local.manualDafim, ...incoming.manualDafim])],
  }
  return { data, conflicts }
}

import { steps } from '../data/megillah/lessons.ts'
import type { Item } from '../account/types.ts'

const day = 86400000
function localDay(timestamp: number) {
  const date = new Date(timestamp)
  // Consecutive local dates can be 23 or 25 hours apart at a DST boundary.
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / day
}

// localDay has already converted the learner's civil date to a UTC day index.
// Use the same index for Shabbat and the browser's Hebrew calendar.
const hebrew = new Intl.DateTimeFormat('en-US-u-ca-hebrew', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
})
function restDay(index: number) {
  const date = new Date(index * day)
  if (date.getUTCDay() === 6) return true
  const parts = hebrew.formatToParts(date)
  const month = parts.find((p) => p.type === 'month')?.value
  const n = Number(parts.find((p) => p.type === 'day')?.value)
  // Hebcal's CHAG dates include Israel and the extra days observed abroad.
  if (month === 'Tishri' || month === 'Tishrei') return [1, 2, 10, 15, 16, 22, 23].includes(n)
  if (month === 'Nisan') return [15, 16, 21, 22].includes(n)
  return month === 'Sivan' && (n === 6 || n === 7)
}

// A daf or amud counts in the week of the last required step, or when
// manually marked. Undated legacy marks are never treated as new study.
export function studyPace(items: Item[], now = Date.now()) {
  const today = localDay(now)
  const sunday = today - new Date(now).getDay()
  const dates = new Set<number>()
  const marks = new Map<string, number>()
  const manual = new Map<number, number>()
  const thisWeek = (date: number) => date >= sunday && date <= today
  let stages = 0
  for (const { field, key, value, updatedAt } of items) {
    if (!value || !['done', 'manualDafim', 'tosafotDone'].includes(field)) continue
    const date = localDay(updatedAt)
    if (updatedAt && date <= today) dates.add(date)
    if (field === 'done') {
      marks.set(key, date)
      if (thisWeek(date)) stages++
    }
    if (field === 'manualDafim') manual.set(Number(key), date)
  }
  const parts = new Map<string, number[]>()
  for (const step of steps) {
    const page = step.ref.split('.')[0]
    const list = parts.get(page) ?? []
    list.push(marks.get(step.id) ?? Infinity)
    parts.set(page, list)
  }
  const completed = (page: string, daf: number) =>
    Math.min(manual.get(daf) ?? Infinity, Math.max(...(parts.get(page) ?? [Infinity])))
  let dafim = 0,
    amudim = 0
  for (let n = 2; n <= 32; n++) {
    const a = completed(n + 'a', n)
    const b = n === 32 ? a : completed(n + 'b', n)
    if (thisWeek(a)) amudim++
    if (n !== 32 && thisWeek(b)) amudim++
    if (thisWeek(Math.max(a, b))) dafim++
  }
  let streak = 0
  // A rest day can bridge study days. Only days with actual study count.
  for (let date = Math.max(...dates); streak < dates.size; date--) {
    if (dates.has(date)) streak++
    else if (!restDay(date)) break
  }
  return { dafim, amudim, stages, streak }
}

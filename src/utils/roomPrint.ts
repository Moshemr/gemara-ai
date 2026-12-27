import { lessons, steps, type Entry } from '../data/megillah/lessons.ts'
import { tosafotFor, type Tosafot } from '../data/megillah/tosafot.ts'
import { unclearSheets } from './printSheets.ts'

export type StudyPart = { id: string; entry: Entry; comment?: Tosafot }
export type Topic = { lesson: Entry['lesson']; complete: boolean }

// PDF points. Each strip is its own vector page in the fixed, public master.
// No participant or session identifiers are sent when a packet is composed.
export const roomStrips = lessons.flatMap((lesson) => [
  { lesson, complete: true, height: 185 },
  { lesson, complete: false, height: 83 },
])

export function roomStudy(studied: string[], comments: string[], counts: Record<string, number>) {
  const seen = new Set(studied)
  const read = new Set(comments)
  const parts: StudyPart[] = []
  for (const entry of steps) {
    if (seen.has(entry.id)) parts.push({ id: entry.id, entry })
    for (const comment of tosafotFor(entry.id)) {
      if (read.has(comment.id)) parts.push({ id: comment.id, entry, comment })
    }
  }
  const touched = new Set(parts.map((p) => p.entry.lesson))
  const topics = lessons
    .filter((lesson) => touched.has(lesson))
    .map((lesson) => ({
      lesson,
      complete: lesson.steps.every((step) => seen.has(step.id)),
    }))
  const flagged = parts.filter((part) => counts[part.id] > 0)
  // A session without marks still has useful material to take home.
  const review = flagged.length
    ? flagged
    : parts.filter(
        (part) => !topics.some((topic) => topic.lesson === part.entry.lesson && topic.complete),
      )
  const sheets = unclearSheets(
    review.filter((p) => !p.comment).map((p) => p.id),
    review.filter((p) => p.comment).map((p) => p.id),
  ).filter((page) => page.kind !== 'cover' && page.kind !== 'review')
  return { topics, parts, flagged, sheets }
}

import { pageName, type Entry } from '../data/megillah/lessons.ts'
export function label(s: Entry) {
  return 'דף ' + pageName(s.ref) + ' · ' + s.lesson.title + ' · שלב ' + (s.index + 1)
}

import { studyRange } from './brand.ts'

// Pages have stable URLs under /learn/ in the installed app, offline and in standalone HTML.
// Existing reader actions and room invitation fragments are intentionally separate.
export const pageTitles = {
  map: 'מפת המסכת',
  notes: 'המחברת שלי',
  backup: 'גיבוי ושחזור',
  review: 'חזרה על הלימוד',
  unclear: 'לא הבנתי',
  settings: 'הגדרות תצוגה',
  search: 'חיפוש בדפים ' + studyRange,
  sources: 'מקורות וקרדיטים',
  concepts: 'מושגי יסוד',
  timeline: 'ציר הזמן',
  deepen: 'תוספות וסיכומים',
  tools: 'כלים',
  print: 'הדפסה לשבת',
  more: 'עוד',
  account: 'הגדרות החשבון',
} as const
export type Page = keyof typeof pageTitles
export type Panel = Page | 'note' | 'page' | 'full' | 'finish'

export function isPage(name: string | null): name is Page {
  return !!name && Object.hasOwn(pageTitles, name)
}

export function pageHash(panel: Panel, name = '') {
  return (isPage(panel) ? '#/' : '#') + panel + (name ? '/' + encodeURIComponent(name) : '')
}

export function readPanel(hash: string): Panel | null {
  const key = hash.replace(/^#\/?/, '').split('/')[0]
  if (isPage(key) || key === 'full' || key === 'finish' || key === 'page') return key
  return null
}

export function migrateHash() {
  const hash = location.hash
  if (hash.startsWith('#/') || !isPage(readPanel(hash))) return
  history.replaceState(history.state, '', '#/' + hash.slice(1))
}

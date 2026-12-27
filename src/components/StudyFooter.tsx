import { BookOpenText } from 'lucide-react'
import { pageName, sourceUrl } from '../data/megillah/lessons.ts'
import { SiteFooter } from './SiteFooter.ts'

export function StudyFooter({ passage, showSources }: { passage?: string; showSources?: () => void }) {
  return (
    <SiteFooter room={!showSources}>
      {passage && (
        <>
          <a href={sourceUrl(passage)} target="_blank" rel="noreferrer">
            מגילה {pageName(passage)} בספריא
          </a>
          <span>
            מהדורת ויליאם דוידסון · ניקוד דיקטה · <bdi>CC BY-NC</bdi> · חלוקה לשלבי לימוד
          </span>
        </>
      )}
      {showSources && (
        <button type="button" onClick={showSources}>
          <BookOpenText aria-hidden="true" />
          מקורות וקרדיטים
        </button>
      )}
      <span>ללימוד בלבד · אין לפסוק הלכה מהביאורים</span>
    </SiteFooter>
  )
}

import { ArrowRight, ChevronLeft, FileText, NotebookPen, Printer } from 'lucide-react'
import type { Entry } from '../data/megillah/lessons.ts'
import type { Change, Progress } from '../utils/state.ts'
import { pageHash } from '../navigation.ts'
import { Backup } from './Backup.tsx'
import { notebookEntries, printNotebook } from './Notebook.tsx'
import { Print } from './Print.tsx'

type Section = 'tools' | 'backup' | 'print'
type Props = {
  entry: Entry
  state: Progress
  change: Change
  section: Section
  open: (target: Section) => void
}

export function Tools({ entry, state, change, section, open }: Props) {
  const notes = notebookEntries(state)
  const back = () => open('tools')
  return (
    <div className="toolsPage" data-section={section}>
      {section !== 'tools' && (
        <button className="textButton" onClick={back}>
          <ArrowRight aria-hidden="true" /> לכל הכלים
        </button>
      )}
      {section === 'print' ? (
        <Print
          key={location.hash}
          entry={entry}
          close={back}
          startCustom={location.hash !== pageHash('print', 'lesson')}
          embedded
        />
      ) : (
        <>
          {section === 'tools' && (
            <section aria-label="הדפסה לשבת">
              <h2>
                <Printer aria-hidden="true" />
                הדפסה לשבת
              </h2>
              <div className="toolRows">
                <button onClick={() => open('print')}>
                  <FileText aria-hidden="true" />
                  בחירת חומר להדפסה
                  <ChevronLeft aria-hidden="true" />
                </button>
                <button disabled={!notes.length} onClick={() => printNotebook(notes)}>
                  <NotebookPen aria-hidden="true" />
                  הדפסת המחברת
                  <ChevronLeft aria-hidden="true" />
                </button>
              </div>
              {!notes.length && (
                <p className="muted">אפשר להדפיס את המחברת אחרי שמירת הערה או סימנייה.</p>
              )}
            </section>
          )}
          <Backup
            state={state}
            change={change}
            more={section === 'tools' ? () => open('backup') : undefined}
          />
        </>
      )}
    </div>
  )
}

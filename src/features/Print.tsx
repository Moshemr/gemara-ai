import { useState } from 'react'
import { ChevronLeft, ChevronRight, Download, FileText, Maximize2, RotateCcw } from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { pageName, type Entry } from '../data/megillah/lessons.ts'
import { origin, printFor, scopes, type Scope } from '../utils/sharing.ts'

export function PrintButton({ open }: { open: () => void }) {
  return (
    <button
      className="secondary printOpen"
      aria-label="הורדת דפי לימוד ב־PDF"
      aria-haspopup="dialog"
      title="הורדת דפי לימוד ב־PDF"
      onClick={open}
    >
      <FileText aria-hidden="true" />
      <bdi>PDF</bdi>
    </button>
  )
}

function PageImage({ src, alt }: { src: string; alt: string }) {
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading')
  if (status === 'error') {
    return (
      <div className="printUnavailable" role="status">
        התצוגה המקדימה לא נטענה.
        <button className="textButton" onClick={() => setStatus('loading')}>
          <RotateCcw aria-hidden="true" />
          ניסיון נוסף
        </button>
      </div>
    )
  }
  return (
    <a
      href={src}
      target="_blank"
      rel="noreferrer"
      className="printPaper"
      aria-busy={status === 'loading'}
      aria-label={'הגדלת התצוגה בחלון חדש · ' + alt}
      title="הגדלת התצוגה"
    >
      <img alt={alt} src={src} onLoad={() => setStatus('ready')} onError={() => setStatus('error')} />
      <Maximize2 aria-hidden="true" />
    </a>
  )
}

export function Print({ entry, close }: { entry: Entry; close: () => void }) {
  const [scope, select] = useState<Scope>('lesson')
  const [index, show] = useState(0)
  const { entries, previews, path } = printFor(scope, entry)
  const first = entries[0],
    last = entries.at(-1)!,
    current = entries[index]
  const from = pageName(first.ref),
    to = pageName(last.ref)
  const range = from === to ? from : from + '–' + to
  const title =
    scope === 'step' ? first.title : scope === 'lesson' ? first.lesson.title : 'מסכת מגילה · דף ' + range
  const label =
    'מגילה ' +
    range +
    (scope === 'step' || scope === 'lesson' ? ' - ' + first.lesson.title : '') +
    (scope === 'step' ? ' - שלב ' + (first.index + 1) : '')
  const filename = label.replace(/[\\/:*?"<>|]/g, '') + '.pdf'
  const count = entries.length
  const portable = document.documentElement.hasAttribute('data-portable')
  const base = portable ? origin : ''
  const alt = 'מגילה ' + pageName(current.ref) + ' · ' + current.title
  const preview = base + previews[index]

  return (
    <Modal title="דפי לימוד להדפסה" close={close}>
      <div className="printDialog">
        <div className="shareScopes printScopes" role="group" aria-label="מה להוריד?">
          {(Object.keys(scopes) as Scope[]).map((s) => (
            <button
              key={s}
              aria-pressed={scope === s}
              onClick={() => {
                if (s !== scope) {
                  select(s)
                  show(0)
                }
              }}
            >
              {scopes[s]}
            </button>
          ))}
        </div>
        <div className="printDetails">
          <h3>{title}</h3>
          <span>
            {(scope === 'step' || scope === 'lesson') && 'מגילה ' + range + ' · '}
            {count === 1 ? 'עמוד אחד' : count + ' עמודים'} · <bdi>A4</bdi>
          </span>
        </div>
        <div className="printPreview">
          <PageImage key={preview} src={preview} alt={alt} />
        </div>
        <div className="printPager">
          <button
            className="icon"
            disabled={index === 0}
            aria-label="העמוד הקודם בתצוגה"
            onClick={() => show(index - 1)}
          >
            <ChevronRight />
          </button>
          <div aria-live="polite" aria-atomic="true">
            <b className="printCount">
              עמוד {index + 1} מתוך {count}
            </b>
            {count > 1 && <small>{current.title}</small>}
          </div>
          <button
            className="icon"
            disabled={index === count - 1}
            aria-label="העמוד הבא בתצוגה"
            onClick={() => show(index + 1)}
          >
            <ChevronLeft />
          </button>
        </div>
        <a
          className="primary printDownload"
          href={base + path}
          download={filename}
          target={portable ? '_blank' : undefined}
          rel="noreferrer"
        >
          <Download aria-hidden="true" /> הורדת קובץ PDF
        </a>
        {portable && <small className="printOnline">התצוגה וההורדה מהאתר דורשות חיבור לאינטרנט.</small>}
      </div>
    </Modal>
  )
}

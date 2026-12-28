import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ListChecks,
  Printer,
  LoaderCircle,
} from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { steps, pageName, type Entry } from '../data/megillah/lessons.ts'
import {
  PrintSelection,
  type PrintTab,
  type PrintOptions,
  TosafotOptions,
  applicableLevel,
} from './PrintSelection.tsx'
import { brand } from '../brand.ts'
import { printSheets, studyMasters, unclearSheets, type PrintSheet } from '../utils/printSheets.ts'
import { origin, printFor, targetFor, scopes, type Scope } from '../utils/sharing.ts'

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

function PageImage({ src, alt, enlarge }: { src: string; alt: string; enlarge: () => void }) {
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
    <button
      onClick={enlarge}
      aria-haspopup="dialog"
      className="printPaper"
      aria-busy={status === 'loading'}
      aria-label={'הגדלת התצוגה למסך מלא · ' + alt}
      title="הגדלת התצוגה"
    >
      <img alt={alt} src={src} onLoad={() => setStatus('ready')} onError={() => setStatus('error')} />
      <Maximize2 aria-hidden="true" />
    </button>
  )
}

function EnlargedPage({
  src,
  alt,
  index,
  count,
  show,
  close,
}: {
  src: string
  alt: string
  index: number
  count: number
  show: (page: number) => void
  close: () => void
}) {
  const [scale, setScale] = useState(100)
  return (
    <Modal title="תצוגה מקדימה" close={close}>
      <div className="printLarge">
        <div key={src} className="largePaper" tabIndex={0} aria-label="עמוד מוגדל">
          <img src={src} alt={alt} style={{ width: scale + '%' }} />
        </div>
        <div className="pageTools">
          <button
            className="icon"
            aria-label="עמוד קודם"
            disabled={!index}
            onClick={() => show(index - 1)}
          >
            <ChevronRight />
          </button>
          <bdi aria-live="polite">
            {index + 1} / {count}
          </bdi>
          <button
            className="icon"
            aria-label="עמוד הבא"
            disabled={index + 1 === count}
            onClick={() => show(index + 1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="icon"
            aria-label="הקטנת עמוד"
            disabled={scale <= 100}
            onClick={() => setScale(scale - 50)}
          >
            <ZoomOut />
          </button>
          <button className="resetScale" aria-label="התאמה לרוחב" onClick={() => setScale(100)}>
            <bdi>{scale}%</bdi>
          </button>
          <button
            className="icon"
            aria-label="הגדלת עמוד"
            disabled={scale >= 300}
            onClick={() => setScale(scale + 50)}
          >
            <ZoomIn />
          </button>
        </div>
      </div>
    </Modal>
  )
}

function FileActions({
  url,
  filename,
  portable = false,
}: {
  url: string
  filename: string
  portable?: boolean
}) {
  return (
    <div className="printFileActions">
      <a
        className="primary printDownload"
        href={url}
        download={filename}
        target={portable ? '_blank' : undefined}
        rel="noreferrer"
      >
        <Download aria-hidden="true" /> הורדת קובץ PDF
      </a>
      <a
        className="secondary printViewFile"
        target="_blank"
        rel="noreferrer"
        href={url}
        title="פתיחה להדפסה"
        aria-label="פתיחה להדפסה"
      >
        <Printer aria-hidden="true" />
        <span>להדפסה</span>
      </a>
    </div>
  )
}

function CustomFile({ sheets, filename }: { sheets: PrintSheet[]; filename: string }) {
  const [url, setUrl] = useState('')
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let objectUrl = ''
    async function prepare() {
      try {
        const { composePdf } = await import('../utils/composePdf.ts')
        const pdf = await composePdf(sheets, signal)
        if (signal.aborted) return
        objectUrl = URL.createObjectURL(pdf)
        setUrl(objectUrl)
      } catch {
        if (!signal.aborted) fail(true)
      }
    }
    void prepare()
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [sheets, attempt])
  if (failed)
    return (
      <div className="printError" role="alert">
        הכנת הקובץ נכשלה. הבחירה נשמרה.
        <button
          className="textButton"
          onClick={() => {
            fail(false)
            retry((i) => i + 1)
          }}
        >
          <RotateCcw />
          ניסיון נוסף
        </button>
      </div>
    )
  if (!url)
    return (
      <div className="printPreparing" role="status">
        <LoaderCircle aria-hidden="true" />
        מכינים את הקובץ להדפסה…
      </div>
    )
  return <FileActions url={url} filename={filename} />
}

function customHeading(entries: Entry[]) {
  if (entries.length === steps.length) return 'כל חומר הלימוד'
  if (entries.length === 1) return entries[0].title
  const topics = new Set(entries.map((e) => e.lesson))
  const full = [...topics].every(
    (topic) => entries.filter((e) => e.lesson === topic).length === topic.steps.length,
  )
  if (full) return topics.size === 1 ? entries[0].lesson.title : topics.size + ' נושאים נבחרים'
  return 'דפי לימוד לבחירתי'
}

function PrintStage({
  embedded,
  title,
  close,
  children,
}: {
  embedded?: boolean
  title: string
  close: () => void
  children: ReactNode
}) {
  if (!embedded)
    return (
      <Modal title={title} close={close}>
        {children}
      </Modal>
    )
  return (
    <section className="printStage" aria-label={title}>
      {children}
    </section>
  )
}

export function Print({
  entry,
  close,
  startCustom = false,
  embedded = false,
}: {
  entry: Entry
  close: () => void
  startCustom?: boolean
  embedded?: boolean
}) {
  const portable = document.documentElement.hasAttribute('data-portable')
  const [scope, select] = useState<Scope | 'custom'>('lesson')
  const [index, show] = useState(0)
  const [editing, edit] = useState(startCustom && !portable)
  const previous = useRef(editing)
  useEffect(() => {
    if (embedded && previous.current !== editing) {
      const first =
        document.querySelector<HTMLButtonElement>(
          '.printStage .shareScopes button[aria-pressed=true]',
        ) ?? document.querySelector<HTMLButtonElement>('.printStage .printCustom')
      first?.focus()
      first?.scrollIntoView({ block: 'nearest' })
    }
    previous.current = editing
  }, [editing, embedded])
  const [chosen, choose] = useState<Entry[]>([])
  const [tab, setTab] = useState<PrintTab>(0)
  const custom = scope === 'custom'
  const [options, configure] = useState<PrintOptions>({ level: 'none', mode: 'summary' })
  const { mode } = options
  const { entries, path } = useMemo(
    () => (scope === 'custom' ? { entries: chosen, path: '' } : printFor(scope, entry)),
    [scope, chosen, entry],
  )
  const include = applicableLevel(entries, options.level)
  const sheets = useMemo(() => printSheets(entries, include, mode), [entries, include, mode])
  if (editing)
    return (
      <PrintStage embedded={embedded} key="selection" title="בחירה אישית להדפסה" close={close}>
        <PrintSelection
          cancelLabel={embedded && !chosen.length ? 'לפי שלב או דף' : undefined}
          initial={chosen}
          initialTab={tab}
          initialOptions={options}
          cancel={() => edit(false)}
          confirm={(selection, selectedTab, selectedOptions) => {
            configure(selectedOptions)
            choose(selection)
            setTab(selectedTab)
            select('custom')
            show(0)
            edit(false)
          }}
        />
      </PrintStage>
    )
  const first = entries[0],
    last = entries.at(-1)!
  const from = pageName(first.ref),
    to = pageName(last.ref)
  const range = from === to ? from : from + '–' + to
  const title = custom
    ? customHeading(entries)
    : scope === 'step'
      ? first.title
      : scope === 'lesson'
        ? first.lesson.title
        : 'מסכת מגילה · דף ' + range
  const count = sheets.length
  const pageCount = count === 1 ? 'עמוד אחד' : count + ' עמודים'
  const label =
    'מגילה ' +
    (custom ? 'בחירה אישית - ' + pageCount : range) +
    (scope === 'step' || scope === 'lesson' ? ' - ' + first.lesson.title : '') +
    (scope === 'step' ? ' - שלב ' + (first.index + 1) : '') +
    (include === 'none' ? '' : ' - תוספות ' + (mode === 'summary' ? 'בתקציר' : 'עם מקור מלא'))
  const filename = label.replace(/[\\/:*?"<>|]/g, '') + '.pdf'
  return (
    <PacketPreview
      sheets={sheets}
      index={index}
      show={show}
      close={close}
      embedded={embedded}
      dialogTitle="דפי לימוד להדפסה"
      filename={filename}
      path={custom || include !== 'none' ? undefined : path}
    >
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
      {portable ? (
        <a
          className="printCustom"
          href={targetFor('step', entry).url + '#print'}
          target="_blank"
          rel="noreferrer"
        >
          <ListChecks aria-hidden="true" />
          בחירה אישית ותוספות באתר
          <ChevronLeft aria-hidden="true" />
        </a>
      ) : (
        <button className="printCustom" data-selected={custom} onClick={() => edit(true)}>
          <ListChecks aria-hidden="true" />
          <span>{custom ? 'שינוי הבחירה' : 'בחירה אישית'}</span>
          <small>נושאים, דפים וטווחים</small>
          <ChevronLeft aria-hidden="true" />
        </button>
      )}
      {!portable && (
        <TosafotOptions
          entries={entries}
          options={options}
          onChange={(value) => {
            configure(value)
            show(0)
          }}
        />
      )}
      <div className="printDetails">
        <h3>{title}</h3>
        <span>
          {(scope === 'step' || scope === 'lesson') && 'מגילה ' + range + ' · '}
          {pageCount} · <bdi>A4</bdi>
        </span>
      </div>
    </PacketPreview>
  )
}

// Only the two sets of marks are used. Notes and reading progress stay in the notebook.
export function SummaryPrint({ daf, close }: { daf: string; close: () => void }) {
  const sheets = useMemo(
    () =>
      studyMasters
        .flat()
        .filter((sheet) => sheet.kind === 'review' && sheet.source === 'summaries-' + daf),
    [daf],
  )
  if (!sheets.length) return null
  const title = sheets[0].title
  return (
    <PacketPreview
      dialogTitle="הדפסת סיכום הדף"
      sheets={sheets}
      filename={'מגילה - ' + title + '.pdf'}
      index={0}
      show={() => {}}
      close={close}
    >
      <div className="printDetails">
        <h3>{title}</h3>
        <span>עמוד אחד · A4</span>
      </div>
    </PacketPreview>
  )
}

export function UnclearPrint({
  unclear,
  tosafotUnclear,
  close,
}: {
  unclear: string[]
  tosafotUnclear: string[]
  close: () => void
}) {
  const [related, includeRelated] = useState(false)
  const [index, show] = useState(0)
  const marked = useMemo(() => unclearSheets(unclear, tosafotUnclear), [unclear, tosafotUnclear])
  const expanded = useMemo(() => unclearSheets(unclear, tosafotUnclear, true), [unclear, tosafotUnclear])
  const sheets = related ? expanded : marked
  const extra = expanded.length - marked.length
  const count = sheets.length
  const filename = brand + ' - מגילה - חזרה לשבת' + (related ? ' עם הקשר' : '') + '.pdf'
  return (
    <PacketPreview
      dialogTitle="הדפסה לשבת"
      sheets={sheets}
      index={index}
      show={show}
      close={close}
      filename={filename}
    >
      <div className="unclearPacket">
        <div className="printDetails">
          <h3>הקטעים שסימנתי ״לא הבנתי״</h3>
          <span aria-live="polite">
            מקור מלא וביאור · {count === 1 ? 'עמוד אחד' : count + ' עמודים'} · <bdi>A4</bdi>
          </span>
        </div>
        {extra > 0 && (
          <label className="includeRelated">
            <input
              type="checkbox"
              checked={related}
              onChange={(e) => {
                show(0)
                includeRelated(e.target.checked)
              }}
            />
            <span>
              הוספת גמרא ותוספות להקשר
              <small>{extra === 1 ? 'עמוד נוסף אחד' : extra + ' עמודים נוספים'}</small>
            </span>
          </label>
        )}
      </div>
    </PacketPreview>
  )
}

function PacketPreview({
  embedded,
  dialogTitle,
  sheets,
  index,
  show,
  close,
  filename,
  path,
  children,
}: {
  embedded?: boolean
  dialogTitle: string
  sheets: PrintSheet[]
  index: number
  show: (index: number) => void
  close: () => void
  filename: string
  path?: string
  children: ReactNode
}) {
  const [enlarged, enlarge] = useState(false)
  const portable = document.documentElement.hasAttribute('data-portable')
  const count = sheets.length
  const current = sheets[index]
  const base = portable ? origin : ''
  const alt =
    current.kind === 'cover' || current.kind === 'review'
      ? current.title
      : 'מגילה ' + pageName(current.entry.ref) + ' · ' + current.title
  const preview = base + current.preview

  return (
    <>
      <PrintStage embedded={embedded} key="preview" title={dialogTitle} close={close}>
        <div className="printDialog">
          {children}
          <div className="printPreview">
            <PageImage key={preview} src={preview} alt={alt} enlarge={() => enlarge(true)} />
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
          {!path ? (
            <CustomFile
              key={sheets.map((sheet) => sheet.preview).join('|')}
              sheets={sheets}
              filename={filename}
            />
          ) : (
            <FileActions url={base + path} filename={filename} portable={portable} />
          )}
          {portable && (
            <small className="printOnline">התצוגה וההורדה מהאתר דורשות חיבור לאינטרנט.</small>
          )}
        </div>
      </PrintStage>
      {enlarged && (
        <EnlargedPage
          src={preview}
          alt={alt}
          index={index}
          count={count}
          show={show}
          close={() => enlarge(false)}
        />
      )}
    </>
  )
}

import { useState } from 'react'
import {
  Bookmark,
  SquarePen,
  Search,
  MessageCircleQuestion,
  ChevronLeft,
  Pin,
  Printer,
} from 'lucide-react'
import { brand, dedication } from '../brand.ts'
import { steps, plain, type Entry } from '../data/megillah/lessons.ts'
import { tosafot, type Tosafot } from '../data/megillah/tosafot.ts'
import { toggle, type Change, type Progress } from '../utils/state.ts'
import { label } from '../utils/labels.ts'
import { Backup } from './Backup.tsx'
import { NoteEditor } from './NoteEditor.tsx'

// Keep each comment next to its passage, even if several comments share a step.
const entries = steps.flatMap<{ step: Entry; comment?: Tosafot }>((step) => [
  { step },
  ...tosafot.filter((comment) => comment.stepId === step.id).map((comment) => ({ step, comment })),
])

export function notebookEntries(state: Progress) {
  return entries
    .map(({ step, comment }) => {
      const id = comment?.id ?? step.id
      return {
        id,
        step,
        comment,
        tractate: 'מגילה',
        source: (comment ? 'תוספות · ' : '') + label(step),
        title: comment?.title ?? step.title,
        text: comment ? state.tosafotNotes[id] : state.notes[id],
        bookmark: !comment && state.saved.includes(id),
        meta: state.noteMeta?.[id],
      }
    })
    .filter((e) => e.text || e.bookmark)
}

type Entries = ReturnType<typeof notebookEntries>
const normalize = (text: string) =>
  plain(text)
    .toLocaleLowerCase()
    .replace(/['"׳״]/g, '')
    .trim()
export function searchNotes(all: Entries, query: string) {
  const key = normalize(query)
  return key
    ? all.filter(
        (e) =>
          e.text &&
          normalize(
            [e.meta?.title, e.meta?.tags.join(' '), e.text, e.source, e.title].join(' '),
          ).includes(key),
      )
    : all
}

// Use a separate print document to avoid printing behind a modal or truncating
// long notes. User text always goes through textContent, including titles and tags.
export function printNotebook(all: Entries) {
  const frame = document.createElement('iframe')
  frame.title = 'הדפסת המחברת'
  frame.className = 'notebookPrint'
  document.body.append(frame)
  const doc = frame.contentDocument!
  doc.documentElement.lang = 'he'
  doc.dir = 'rtl'
  doc.title = brand + ' · המחברת שלי'
  const style = doc.createElement('style')
  style.textContent = `
    @page { size:A4; margin:18mm 16mm 23mm }
    body { color:#142f49; font:13pt/1.55 Arial,sans-serif; margin:0; overflow-wrap:anywhere }
    h1 { font-size:21pt }
    h2 { font-size:15pt; margin:0; break-after:avoid }
    small { display:block; color:#674b1e; break-after:avoid }
    article { margin-block:1em; padding-top:.8em; border-top:1px solid #c99950; break-inside:avoid }
    p { white-space:pre-wrap; margin:.35em 0 }
    footer { position:fixed; bottom:-14mm; width:100%; text-align:center; font-size:10pt }
  `
  doc.head.append(style)
  function add(parent: HTMLElement, tag: string, content: string) {
    const el = doc.createElement(tag)
    el.textContent = content
    parent.append(el)
  }
  add(doc.body, 'h1', doc.title)
  for (const item of all) {
    const row = doc.createElement('article')
    add(row, 'small', item.tractate + ' · ' + item.source + (item.bookmark ? ' · סימנייה' : ''))
    add(row, 'h2', item.meta?.title || item.title)
    if (item.meta?.tags.length) add(row, 'small', item.meta.tags.join(' · '))
    if (item.text) add(row, 'p', item.text)
    doc.body.append(row)
  }
  add(doc.body, 'footer', dedication)
  frame.contentWindow!.addEventListener('afterprint', () => frame.remove(), { once: true })
  frame.contentWindow!.print()
}

export function Notebook({
  state,
  go,
  goTosafot,
  change,
  write,
  review,
  error,
}: {
  state: Progress
  go: (id: string) => void
  goTosafot: (id: string) => void
  change: Change
  write: () => void
  review: () => void
  error: boolean
}) {
  const [filter, set] = useState('הכול')
  const [query, search] = useState('')
  const [tractate, setTractate] = useState('')
  const [tag, setTag] = useState('')
  const [editing, edit] = useState('')
  const unclear = state.unclear.length + state.tosafotUnclear.length
  const all = notebookEntries(state)
  const tags = [...new Set(all.flatMap((e) => e.meta?.tags ?? []))]
  const selected = all.find((e) => e.id === editing)
  const saved = searchNotes(all, query)
    .filter((e) => {
      if (tractate && tractate !== e.tractate) return false
      if (tag && tags.includes(tag) && !e.meta?.tags.includes(tag)) return false
      if (filter === 'סימניות') return e.bookmark
      if (filter === 'תוספות') return e.comment
      if (filter === 'הערות') return e.text
      return true
    })
    .sort((a, b) => Number(!!b.meta?.pinned) - Number(!!a.meta?.pinned))

  if (selected)
    return (
      <>
        <p>{selected.source}</p>
        <NoteEditor id={editing} state={state} change={change} error={error} close={() => edit('')} />
        <button className="textButton" onClick={() => edit('')}>
          חזרה למחברת
        </button>
      </>
    )
  return (
    <>
      <button className="notebookReview" onClick={review}>
        <MessageCircleQuestion aria-hidden="true" />
        <span>לא הבנתי</span>
        <small>{unclear === 1 ? 'קטע אחד לחזרה' : unclear + ' קטעים לחזרה'}</small>
        <ChevronLeft aria-hidden="true" />
      </button>
      <label className="search notebookSearch">
        <Search aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          aria-label="חיפוש בהערות"
          placeholder="חיפוש בהערות, בכותרות ובתגיות"
        />
      </label>
      <div className="options" role="group" aria-label="סינון המחברת">
        {['הכול', 'הערות', 'סימניות', 'תוספות'].map((t) => (
          <button key={t} aria-pressed={filter === t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {!!all.length && (
        <div className="notebookFilters">
          <select
            aria-label="סינון לפי מסכת"
            value={tractate}
            onChange={(e) => setTractate(e.target.value)}
          >
            <option value="">כל המסכתות</option>
            {[...new Set(all.map((e) => e.tractate))].map((t) => (
              <option key={t} value={t}>
                מסכת {t}
              </option>
            ))}
          </select>
          {!!tags.length && (
            <select
              aria-label="סינון לפי תגית"
              value={tags.includes(tag) ? tag : ''}
              onChange={(e) => setTag(e.target.value)}
            >
              <option value="">כל התגיות</option>
              {tags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {saved.length ? (
        saved.map(({ id, source, title, text, bookmark, comment, meta }) => (
          <div className="listRow notebookEntry" key={id}>
            <button
              className={'noteItem' + (comment ? ' tosafotNoteItem' : '')}
              onClick={() => (comment ? goTosafot(id) : go(id))}
            >
              <small>
                {meta?.pinned && <Pin aria-label="נעוץ" />} {source}
              </small>
              <b>{meta?.title || title}</b>
              {text && <span>{text}</span>}
              {!!meta?.tags.length && <small>{meta.tags.join(' · ')}</small>}
            </button>
            {text && (
              <button className="icon" aria-label={'עריכת הערה עבור ' + title} onClick={() => edit(id)}>
                <SquarePen aria-hidden="true" />
              </button>
            )}
            {!comment && (
              <button
                className="icon"
                aria-label={'סימנייה עבור ' + title}
                aria-pressed={bookmark}
                onClick={() => change({ saved: toggle(state.saved, id) })}
              >
                <Bookmark fill={bookmark ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        ))
      ) : (
        <p className="empty" role="status">
          {query || tag
            ? 'לא נמצאו הערות מתאימות. נסו ביטוי קצר יותר.'
            : filter === 'תוספות'
              ? 'אין עדיין הערות לתוספות. במהלך הלימוד אפשר לפתוח תוספות ולכתוב הערה לצד הפירוש.'
              : 'אין עדיין פריטים כאן. לצד לשון הגמרא אפשר לשמור סימנייה או לכתוב הערה אישית.'}
        </p>
      )}
      <div className="actions">
        <button className="primary" onClick={write}>
          <SquarePen />
          הערה לקטע הנוכחי
        </button>
        {!!all.length && (
          <button className="secondary" onClick={() => printNotebook(all)}>
            <Printer aria-hidden="true" /> הדפסת כל המחברת
          </button>
        )}
      </div>
      <Backup state={state} change={change} />
    </>
  )
}

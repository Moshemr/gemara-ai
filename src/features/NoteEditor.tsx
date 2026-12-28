import { useState, type ReactNode } from 'react'
import { CircleCheck, Ellipsis, LockKeyhole, Pin, Trash2 } from 'lucide-react'
import { isTosafot, type Change, type Progress } from '../utils/state.ts'

type Props = {
  id: string
  state: Progress
  change: Change
  error?: boolean
  close: () => void
  source?: ReactNode
  onDraft?: () => void
}

type Draft = { title: string; body: string; tags: string; pinned: boolean }

// A partial title, an invalid tag or an emptied field cannot be written to a v1
// notebook. Keep these edits across page changes, isolated to this tab and login.
// Never put personal text in history, shared storage or the room connection.
const guest = new Map<string, Draft>()
const sessions = new WeakMap<Change, Map<string, Draft>>()
export function draftsFor(change: Change) {
  if (!change.account) return guest
  const owner = change.owner ?? change
  let drafts = sessions.get(owner)
  if (!drafts) {
    drafts = new Map()
    sessions.set(owner, drafts)
  }
  return drafts
}

const tagsOf = (tags: string) => [
  ...new Set(
    tags
      .split(/[,،]/)
      .map((t) => t.trim())
      .filter(Boolean),
  ),
]
const tooMany = (tags: string[]) => tags.length > 20 || tags.some((t) => t.length > 40)

// Complete notes are committed on input. Clearing text never silently deletes a note.
export function NoteEditor({ id, state, change, error, close, source, onDraft }: Props) {
  const comment = isTosafot(id)
  const field = comment ? 'tosafotNotes' : 'notes'
  const saved = state[field][id]
  const meta = state.noteMeta?.[id]
  const drafts = draftsFor(change)
  const [edited, edit] = useState(() => drafts.get(id))
  const draft = edited ?? {
    title: meta?.title ?? '',
    body: saved ?? '',
    tags: meta?.tags.join(', ') ?? '',
    pinned: meta?.pinned ?? false,
  }
  const [confirm, ask] = useState(false)
  const [expanded, expand] = useState(false)
  const invalid = tooMany(tagsOf(draft.tags))

  function update(patch: Partial<Draft>) {
    const next = { ...draft, ...patch }
    ask(false)
    edit(next)
    const body = next.body.trim()
    const tags = tagsOf(next.tags)
    if (!body) {
      if (saved || next.title || next.tags || next.pinned) drafts.set(id, next)
      else drafts.delete(id)
      onDraft?.()
      return
    }
    if (tooMany(tags)) drafts.set(id, next)
    else drafts.delete(id)
    const details = {
      title: next.title.trim(),
      tags: tooMany(tags) ? (meta?.tags ?? []) : tags,
      pinned: next.pinned,
      updatedAt: Date.now(),
    }
    const extended = meta || details.title || details.tags.length || details.pinned || change.account
    change({
      [field]: { ...state[field], [id]: body },
      ...(extended ? { noteMeta: { ...state.noteMeta, [id]: details } } : {}),
    })
  }

  function discardDraft() {
    drafts.delete(id)
    ask(false)
    edit(undefined)
    onDraft?.()
  }

  function remove() {
    drafts.delete(id)
    const notes = { ...state[field] }
    const noteMeta = { ...state.noteMeta }
    delete notes[id]
    delete noteMeta[id]
    change({ [field]: notes, noteMeta: Object.keys(noteMeta).length ? noteMeta : undefined })
    close()
  }

  const pin = (
    <button
      className={source ? 'icon' : 'textButton'}
      aria-pressed={draft.pinned}
      aria-label={draft.pinned ? 'ביטול נעיצה' : 'נעיצה'}
      onClick={() => update({ pinned: !draft.pinned })}
    >
      <Pin aria-hidden="true" />
      {!source && (draft.pinned ? 'ביטול נעיצה' : 'נעיצה')}
    </button>
  )
  const committed = !error && !invalid && !!saved && draft.body.trim() === saved
  const status = (
    <small role="status">
      {committed && source && <CircleCheck aria-hidden="true" />}
      {error
        ? 'האחסון חסום. השינוי זמין עד לרענון.'
        : invalid
          ? 'התגיות לא נשמרו. אפשר עד 20 תגיות, עד 40 תווים לתגית.'
          : !draft.body.trim()
            ? saved
              ? 'ההערה הקודמת נשמרה. למחיקה יש לאשר.'
              : drafts.has(id)
                ? 'הטיוטה זמינה בלשונית עד לרענון. הוסיפו תוכן לשמירה.'
                : 'השמירה אוטומטית עם כתיבת ההערה'
            : committed
              ? change.account
                ? 'השינויים נשמרו'
                : 'נשמר במכשיר'
              : 'ההערה השתנתה במכשיר אחר'}
    </small>
  )
  const options = (
    <>
      <label>
        תגיות מופרדות בפסיקים
        <input
          value={draft.tags}
          placeholder="לחזרה, שאלה לרב"
          aria-invalid={invalid}
          onChange={(e) => update({ tags: e.target.value })}
        />
      </label>
      {!source && (
        <div className="row">
          {pin}
          {status}
        </div>
      )}
      <div className="actions">
        {!source && (
          <button className="primary" disabled={!draft.body.trim() || invalid} onClick={close}>
            {comment ? 'שמירה' : 'שמירת הערה'}
          </button>
        )}
        {drafts.has(id) && (
          <button className="textButton" onClick={discardDraft}>
            {saved ? 'חזרה לגרסה השמורה' : 'ביטול הטיוטה'}
          </button>
        )}
        {saved && (
          <button
            className="textButton danger"
            aria-label={comment && !confirm ? 'מחיקת הערה לתוספות' : undefined}
            onClick={() => (confirm ? remove() : ask(true))}
          >
            <Trash2 aria-hidden="true" />
            {confirm ? (comment ? 'מחיקה' : 'אישור מחיקה') : 'מחיקה'}
          </button>
        )}
        {confirm && (
          <button className="textButton" onClick={() => ask(false)}>
            ביטול
          </button>
        )}
      </div>
    </>
  )

  return (
    <div className={comment ? 'noteEditor tosafotEditor' : 'noteEditor'}>
      {source && (
        <div className="notebookSourceRow">
          {source}
          {pin}
          <button
            className="icon"
            aria-label="אפשרויות הערה"
            aria-expanded={expanded}
            onClick={() => {
              expand(!expanded)
              ask(false)
            }}
          >
            <Ellipsis aria-hidden="true" />
          </button>
        </div>
      )}
      <label className="noteTitle">
        {!source && 'כותרת (לא חובה)'}
        <input
          maxLength={160}
          value={draft.title}
          aria-label="כותרת (לא חובה)"
          placeholder={source ? 'כותרת ההערה' : undefined}
          onChange={(e) => update({ title: e.target.value })}
        />
      </label>
      {source && expanded && options}
      <textarea
        data-focus
        autoFocus={comment && !source}
        aria-label={comment ? 'הערה אישית לתוספות' : 'תוכן ההערה'}
        placeholder={comment ? 'מה התחדש לי בתוספות?' : 'מה התחדש לך בלימוד?'}
        value={draft.body}
        onChange={(e) => update({ body: e.target.value })}
        rows={source ? 8 : comment ? 3 : 6}
      />
      {source ? (
        <div className="notebookPrivacy">
          <small>
            <LockKeyhole aria-hidden="true" />
            הערה פרטית
          </small>
          {status}
        </div>
      ) : (
        options
      )}
    </div>
  )
}

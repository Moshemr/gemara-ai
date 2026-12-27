import { useState } from 'react'
import { Pin, Trash2 } from 'lucide-react'
import { isTosafot, type Change, type Progress } from '../utils/state.ts'

type Props = {
  id: string
  state: Progress
  change: Change
  error?: boolean
  close: () => void
}

// Commit on input. Closing by Escape, a swipe or the back button is safe, too.
// Clearing a text field is not a deletion; deleting always takes a second click.
export function NoteEditor({ id, state, change, error, close }: Props) {
  const comment = isTosafot(id)
  const field = comment ? 'tosafotNotes' : 'notes'
  const saved = state[field][id]
  const meta = state.noteMeta?.[id]
  const [draft, edit] = useState({
    title: meta?.title ?? '',
    body: saved ?? '',
    tags: meta?.tags.join(', ') ?? '',
    pinned: meta?.pinned ?? false,
  })
  const [confirm, ask] = useState(false)
  const tagsOf = (tags: string) => [
    ...new Set(
      tags
        .split(/[,،]/)
        .map((t) => t.trim())
        .filter(Boolean),
    ),
  ]
  const tooMany = (tags: string[]) => tags.length > 20 || tags.some((t) => t.length > 40)
  const invalid = tooMany(tagsOf(draft.tags))

  function update(patch: Partial<typeof draft>) {
    const next = { ...draft, ...patch }
    ask(false)
    edit(next)
    const body = next.body.trim()
    if (!body) return
    const tags = tagsOf(next.tags)
    const details = {
      title: next.title.trim(),
      tags: tooMany(tags) ? (meta?.tags ?? []) : tags,
      pinned: next.pinned,
      updatedAt: Date.now(),
    }
    const extended =
      meta || details.title || details.tags.length || details.pinned || change.importBackup
    change({
      [field]: { ...state[field], [id]: body },
      ...(extended ? { noteMeta: { ...state.noteMeta, [id]: details } } : {}),
    })
  }

  function remove() {
    const notes = { ...state[field] }
    const noteMeta = { ...state.noteMeta }
    delete notes[id]
    delete noteMeta[id]
    change({ [field]: notes, noteMeta: Object.keys(noteMeta).length ? noteMeta : undefined })
    close()
  }

  return (
    <div className={comment ? 'noteEditor tosafotEditor' : 'noteEditor'}>
      <label>
        כותרת (לא חובה)
        <input maxLength={160} value={draft.title} onChange={(e) => update({ title: e.target.value })} />
      </label>
      <textarea
        data-focus
        autoFocus={comment}
        aria-label={comment ? 'הערה אישית לתוספות' : 'תוכן ההערה'}
        placeholder={comment ? 'מה התחדש לי בתוספות?' : 'מה התחדש לך בלימוד?'}
        value={draft.body}
        onChange={(e) => update({ body: e.target.value })}
        rows={comment ? 3 : 6}
      />
      <label>
        תגיות מופרדות בפסיקים
        <input
          value={draft.tags}
          placeholder="לחזרה, שאלה לרב"
          aria-invalid={invalid}
          onChange={(e) => update({ tags: e.target.value })}
        />
      </label>
      <div className="row">
        <button
          className="textButton"
          aria-pressed={draft.pinned}
          onClick={() => update({ pinned: !draft.pinned })}
        >
          <Pin aria-hidden="true" /> {draft.pinned ? 'ביטול נעיצה' : 'נעיצה'}
        </button>
        <small role="status">
          {error
            ? 'האחסון חסום. השינוי זמין עד לרענון.'
            : invalid
              ? 'התגיות לא נשמרו. אפשר עד 20 תגיות, עד 40 תווים לתגית.'
              : !draft.body.trim()
                ? saved
                  ? 'ההערה הקודמת נשמרה. למחיקה יש לאשר.'
                  : 'השמירה אוטומטית עם כתיבת ההערה'
                : draft.body.trim() === saved
                  ? 'נשמר במכשיר'
                  : 'ההערה השתנתה במכשיר אחר'}
        </small>
      </div>
      <div className="actions">
        <button className="primary" disabled={!draft.body.trim() || invalid} onClick={close}>
          {comment ? 'שמירה' : 'שמירת הערה'}
        </button>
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
    </div>
  )
}

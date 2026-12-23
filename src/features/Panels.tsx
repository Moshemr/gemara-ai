import { ShareButton } from './Share.tsx'
import { type Scope } from '../utils/sharing.ts'
import { Notebook } from './Notebook.tsx'
import { Review } from './Review.tsx'
import { label } from '../utils/labels.ts'
import { useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ExternalLink,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { lessons, plain, steps, pageName, sourceUrl, type Entry } from '../data/megillah/lessons.ts'
import { modes, type Progress, type Change } from '../utils/state.ts'
import { Modal } from '../components/ui.tsx'
import { guideFor } from '../data/megillah/dialogue.ts'
import { TurnTag } from './StudyFlow.tsx'

const headings = {
  map: 'מפת המסכת',
  notes: 'המחברת שלי',
  review: 'חזרה על הלימוד',
  note: 'הערה אישית',
  full: 'הסוגיה המלאה',
  settings: 'הגדרות תצוגה',
  search: 'חיפוש בדף ד׳',
  sources: 'מקורות וקרדיטים',
  finish: 'סיום דף ד׳',
  page: 'בחירת עמוד',
}
export type Panel = keyof typeof headings
type Props = {
  panel: Panel
  share: (scope: Scope) => void
  open: (name: Panel | null) => void
  entry: Entry
  state: Progress
  change: Change
  go: (id: string) => void
  error: boolean
}
function Sources({ entry }: { entry: Entry }) {
  return (
    <div className="credits">
      <h3>מקור הקטע הנוכחי</h3>
      <a className="link" href={sourceUrl(entry.ref)} target="_blank" rel="noreferrer">
        מגילה {pageName(entry.ref)}, קטע {entry.ref.split('.')[1]} בספריא <ExternalLink />
      </a>
      <p>
        הלימוד מקיף את דף ד׳, שני העמודים. דברי רבי יהושע בן לוי בתחילת הלימוד מתחילים ב
        <a href={sourceUrl('3b.17')} target="_blank" rel="noreferrer">
          סוף ג׳ ע״ב
        </a>
        . סיום המשפט על שמחת פורים מובא מ
        <a href={sourceUrl('5a.1')} target="_blank" rel="noreferrer">
          תחילת ה׳ ע״א
        </a>
        .
      </p>
      <h3>נוסח הגמרא</h3>
      <p>
        מתוך{' '}
        <a href="https://www.sefaria.org/Megillah.4a?lang=he" target="_blank" rel="noreferrer">
          ספריא
        </a>
        , מהדורת ויליאם דוידסון הדיגיטלית של תלמוד קורן נואֶה עם פירוש הרב עדין אבן־ישראל שטיינזלץ. ניקוד
        מאת דיקטה.
      </p>
      <p dir="ltr">
        William Davidson Edition – Vocalized Aramaic ·{' '}
        <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noreferrer">
          CC BY-NC
        </a>
      </p>
      <p>
        לשימוש לא מסחרי ובמתן קרדיט. הנוסח חולק לשלבי לימוד ונוספו סימוני מילון. אפשר להסתיר את הניקוד.
      </p>
      <h3>רש״י וביאורים</h3>
      <p>
        רש״י על מגילה, מהדורת וילנא, נחלת הכלל, דרך{' '}
        <a href={sourceUrl('4a', true)} target="_blank" rel="noreferrer">
          ספריא
        </a>
        . הביאורים בעברית, שאלות החזרה והתרשימים נכתבו עבור אתר זה בסיוע בינה מלאכותית. האיורים הם המחשות
        אמנותיות. התוכן מיועד ללימוד ואינו פסק הלכה.
      </p>
    </div>
  )
}
const normalized = (s: string) =>
  plain(s)
    .replace(/["'׳״]/g, '')
    .replace(/[^א-ת0-9]+/g, ' ')
    .trim()
function Find({ go }: { go: Props['go'] }) {
  const [query, set] = useState('')
  const key = normalized(query)
  const matches = key
    ? steps.filter((s) =>
        normalized(
          [
            s.lesson.title,
            s.title,
            s.text,
            s.explanation,
            s.before,
            s.after,
            ...s.comments,
            ...Object.values(s.words),
            ...guideFor(s).turns.map((t) => [t.speaker, t.about, t.source].join(' ')),
          ].join(' '),
        ).includes(key),
      )
    : []
  return (
    <>
      <label className="search">
        <Search />
        <input
          data-focus
          aria-label="חיפוש"
          type="search"
          value={query}
          placeholder="מילה בגמרא, ברש״י או בביאור"
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {key ? (
        <>
          <p className="muted">
            {matches.length ? matches.length + ' תוצאות' : 'לא נמצאו תוצאות. נסו ביטוי קצר יותר.'}
          </p>
          {matches.map((s) => (
            <button className="listRow" key={s.id} onClick={() => go(s.id)}>
              <span>
                <small>{label(s)}</small>
                <b>{s.title}</b>
                <span className="excerpt">{s.text}</span>
              </span>
              <ChevronLeft />
            </button>
          ))}
        </>
      ) : (
        <div className="actions">
          {['מוקפות חומה', 'ולשנותה', 'יום הכניסה', 'רב יוסף'].map((w) => (
            <button key={w} className="secondary" onClick={() => set(w)}>
              {w}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
export function Panels({ panel, entry, open, share, state, change, go, error }: Props) {
  const [draft, edit] = useState(state.notes[entry.id] ?? '')
  const [confirm, ask] = useState(false)
  const close = () => open(null)
  function save(value: string) {
    const notes = { ...state.notes }
    if (value) notes[entry.id] = value
    else delete notes[entry.id]
    change({ notes })
    close()
  }
  const incomplete = steps.find((s) => !state.done.includes(s.id))
  return (
    <Modal key={panel} title={headings[panel]} close={close} wide={panel === 'full'}>
      {panel === 'map' && (
        <>
          <div className="row">
            <h3>מסכת מגילה · דף ד׳</h3>
            <span>
              {state.done.length} מתוך {steps.length} שלבים
            </span>
          </div>
          <progress max={steps.length} value={state.done.length} aria-label="התקדמות בדף" />
          {lessons.map((lesson, i) => {
            const count = lesson.steps.filter((s) => state.done.includes(s.id)).length
            return (
              <button
                className={'listRow ' + (i === entry.unit ? 'current' : '')}
                key={lesson.title}
                onClick={() => go(lesson.steps[0].id)}
              >
                <span className="num">{count === lesson.steps.length ? <Check /> : i + 1}</span>
                <span>
                  <b>{lesson.title}</b>
                  <small>
                    {pageName(lesson.steps[0].ref)}
                    {lesson.steps[0].ref[1] !== lesson.steps.at(-1)!.ref[1] ? ' – ד׳ ע״ב' : ''} · {count}{' '}
                    מתוך {lesson.steps.length} שלבים
                  </small>
                </span>
                <ChevronLeft />
              </button>
            )
          })}
          <div className="row">
            <p className="muted">במהדורה הנוכחית זמינים שני העמודים של דף ד׳.</p>
            <ShareButton onClick={() => share('daf')} />
          </div>
        </>
      )}
      {panel === 'page' && (
        <>
          {['4a', '4b'].map((page) => (
            <button key={page} className="listRow" onClick={() => go(page + '.1')}>
              <b>מגילה דף {pageName(page)}</b>
              {entry.ref.startsWith(page) && <Check />}
              <ChevronLeft />
            </button>
          ))}
          <button className="link" onClick={() => open('map')}>
            לכל הסוגיות בדף <ArrowLeft />
          </button>
        </>
      )}
      {panel === 'full' && (
        <>
          <div className="row">
            <h3>{entry.lesson.title}</h3>
            <ShareButton onClick={() => share('lesson')} />
          </div>
          {entry.lesson.steps.map((s, i) => {
            const item = steps.find((e) => e.id === s.id)!
            const turns = guideFor(item).turns
            return (
              <section key={s.id} className="fullStep">
                <h4>
                  {i + 1} · {s.title}
                </h4>
                {turns.map((t, n) => {
                  const text = [n === 0 && s.before, t.text, n === turns.length - 1 && s.after]
                    .filter(Boolean)
                    .join(' ')
                  return (
                    <div className="fullVoice" key={n}>
                      <div className="flowWho">
                        <TurnTag kind={t.kind} />
                        <b>{t.speaker}</b>
                        {t.about}
                        {t.source && <small>{t.source}</small>}
                      </div>
                      <p className="source">{state.vowels ? text : plain(text)}</p>
                    </div>
                  )
                })}
                {state.explain && <p>{s.explanation}</p>}
                <button className="textButton" onClick={() => go(s.id)}>
                  לימוד שלב {i + 1} <ArrowLeft />
                </button>
              </section>
            )
          })}
        </>
      )}
      {panel === 'review' && <Review state={state} go={go} change={change} />}
      {panel === 'notes' && (
        <Notebook state={state} go={go} change={change} write={() => open('note')} />
      )}
      {panel === 'search' && <Find go={go} />}
      {panel === 'sources' && <Sources entry={entry} />}
      {panel === 'note' && (
        <>
          <p>{label(entry)}</p>
          <textarea
            data-focus
            aria-label="תוכן ההערה"
            rows={6}
            value={draft}
            onChange={(e) => edit(e.target.value)}
            placeholder="מה התחדש לך בלימוד?"
          />
          <p className="muted">
            {error ? 'האחסון חסום. ההערה זמינה רק עד רענון העמוד.' : 'ההערה תישמר בדפדפן במכשיר הזה.'}
          </p>
          <div className="row">
            <button className="primary" disabled={!draft.trim()} onClick={() => save(draft.trim())}>
              שמירת הערה
            </button>
            {state.notes[entry.id] && (
              <button
                className="textButton danger"
                onClick={() => {
                  if (confirm) save('')
                  else ask(true)
                }}
              >
                <Trash2 />
                {confirm ? 'אישור מחיקה' : 'מחיקה'}
              </button>
            )}
          </div>
        </>
      )}
      {panel === 'settings' && (
        <>
          <div className="modeBox">
            <b>סגנון הלימוד</b>
            <div role="group" aria-label="סגנון הלימוד">
              {modes.map((mode, i) => (
                <button
                  key={mode}
                  aria-pressed={(state.mode ?? 'guided') === mode}
                  onClick={() => change({ mode })}
                >
                  {['מודרך', 'רגיל', 'עצמאי'][i]}
                </button>
              ))}
            </div>
            <p>
              {state.mode === 'independent'
                ? 'קריאה רציפה של הגמרא. אפשר לפתוח את כלי הלימוד בכל שלב.'
                : state.mode === 'standard'
                  ? 'דוברים וביאור, עם הרחבות לפי בחירה.'
                  : 'שאלת הסוגיה, זהות הדוברים והסבר לכל אמירה. לחצו על פסקה כדי להתמקד בה.'}
            </p>
          </div>
          <div className="row setting">
            <b>גודל הטקסט</b>
            <div className="flex">
              <button
                className="icon"
                disabled={!state.size}
                aria-label="הקטנת טקסט"
                onClick={() => change({ size: state.size - 1 })}
              >
                <Minus />
              </button>
              <span className="fontDemo">אב</span>
              <button
                className="icon"
                disabled={state.size === 3}
                aria-label="הגדלת טקסט"
                onClick={() => change({ size: state.size + 1 })}
              >
                <Plus />
              </button>
            </div>
          </div>
          {(['vowels', 'explain'] as const).map((k) => (
            <button
              className="row setting"
              key={k}
              role="switch"
              aria-checked={state[k]}
              onClick={() => change({ [k]: !state[k] })}
            >
              <b>{k === 'vowels' ? 'ניקוד הגמרא' : 'הצגת ביאורים'}</b>
              <span className="switch" />
            </button>
          ))}
          <p>ניתן ללחוץ על הביטויים המסומנים בקו מקווקו בגמרא כדי לראות את פירושם.</p>
          <button
            className="link"
            onClick={() => change({ vowels: true, size: 1, explain: true, mode: 'guided' })}
          >
            <RotateCcw />
            איפוס הגדרות תצוגה
          </button>
        </>
      )}
      {panel === 'finish' && (
        <>
          <h3>{incomplete ? 'הגעת לסוף דף ד׳' : 'יישר כוח! השלמת את דף ד׳'}</h3>
          <p>
            השלמת {state.done.length} מתוך {steps.length} שלבי לימוד.
          </p>
          <progress max={steps.length} value={state.done.length} aria-label="התקדמות בדף" />
          <div className="actions">
            <ShareButton onClick={() => share('daf')} />
            {incomplete && (
              <button className="primary" onClick={() => go(incomplete.id)}>
                לשלב הראשון שנשאר
              </button>
            )}
            <button className="secondary" onClick={() => open('review')}>
              שאלות חזרה
            </button>
            <button className="secondary" onClick={() => go(steps[0].id)}>
              לתחילת הדף
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

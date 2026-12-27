import { summaries, LessonSummary, DafSummary } from './Summary.tsx'
import { tosafot } from '../data/megillah/tosafot.ts'
import { ShareButton } from './Share.tsx'
import { type Scope } from '../utils/sharing.ts'
import { Notebook } from './Notebook.tsx'
import { Backup } from './Backup.tsx'
import { Review } from './Review.tsx'
import { UnclearPrint } from './Print.tsx'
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
import { dafNumber } from '../data/megillah/folio.ts'
import {
  lessons,
  pages,
  folios,
  plain,
  steps,
  pageName,
  sourceUrl,
  type Entry,
} from '../data/megillah/lessons.ts'
import { modes, type Progress, type Change } from '../utils/state.ts'
import { Modal } from '../components/ui.tsx'
import { guideFor } from '../data/megillah/dialogue.ts'
import { TurnTag } from './StudyFlow.tsx'
import { TractateProgress } from './TractateProgress.tsx'
import { DafMarking, Timeline, usePanelTarget, followPanel } from './Helpers.tsx'
import { Concepts } from './Concepts.tsx'

const headings = {
  map: 'מפת המסכת',
  notes: 'המחברת שלי',
  backup: 'גיבוי ושחזור',
  review: 'חזרה על הלימוד',
  unclear: 'חזרה על הלימוד',
  note: 'הערה אישית',
  full: 'הסוגיה המלאה',
  settings: 'הגדרות תצוגה',
  search: 'חיפוש בדפים ד׳–ה׳',
  sources: 'מקורות וקרדיטים',
  finish: 'סיום הדף',
  page: 'בחירת עמוד',
  concepts: 'מושגי יסוד',
  timeline: 'ציר הזמן',
}
export type Panel = keyof typeof headings
type Props = {
  panel: Panel
  share: (scope: Scope, target?: Entry) => void
  open: (name: Panel | null) => void
  entry: Entry
  state: Progress
  change: Change
  go: (id: string) => void
  goTosafot: (id: string) => void
  error: boolean
  timelineEra?: string
}
function Sources({ entry }: { entry: Entry }) {
  return (
    <div className="credits">
      <h3>מקור הקטע הנוכחי</h3>
      <a className="link" href={sourceUrl(entry.ref)} target="_blank" rel="noreferrer">
        מגילה {pageName(entry.ref)}, קטע {entry.ref.split('.')[1]} בספריא <ExternalLink />
      </a>
      <p>
        הלימוד מקיף את דפים ד׳ וה׳ על שני עמודיהם. דברי רבי יהושע בן לוי בתחילת הלימוד מתחילים ב
        <a href={sourceUrl('3b.17')} target="_blank" rel="noreferrer">
          סוף ג׳ ע״ב
        </a>
        . סיום המשפט של רבי יוחנן מובא מ
        <a href={sourceUrl('6a.1')} target="_blank" rel="noreferrer">
          תחילת ו׳ ע״א
        </a>
        .
      </p>
      <h3>נוסח הגמרא</h3>
      <p>
        מתוך{' '}
        <a href={sourceUrl(entry.ref.split('.')[0])} target="_blank" rel="noreferrer">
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
      <h3>רש״י, תוספות וביאורים</h3>
      <p>
        רש״י ותוספות על מגילה, מהדורת וילנא, נחלת הכלל. המקורות בספריא ·{' '}
        <a href={sourceUrl(entry.ref.split('.')[0], true)} target="_blank" rel="noreferrer">
          רש״י
        </a>
        {' · '}
        <a
          href={'https://www.sefaria.org/Tosafot_on_Megillah.' + entry.ref.split('.')[0] + '?lang=he'}
          target="_blank"
          rel="noreferrer"
        >
          תוספות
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
function Find({ go, goTosafot }: Pick<Props, 'go' | 'goTosafot'>) {
  const [query, set] = useState('')
  const [selected, select] = useState<(typeof summaries)[number]>()
  if (selected)
    return (
      <div className="summaryMatch">
        <button className="textButton" onClick={() => select(undefined)}>
          חזרה לתוצאות
        </button>
        {selected.lesson ? (
          <>
            <h3>{selected.title}</h3>
            <LessonSummary lesson={selected.lesson} />
            <button className="primary" onClick={() => go(selected.lesson!.steps[0].id)}>
              לימוד הסוגיה <ArrowLeft />
            </button>
          </>
        ) : (
          <DafSummary daf={selected.daf} go={go} />
        )}
      </div>
    )
  const key = normalized(query)
  const summaryMatches = key
    ? summaries.filter((s) => normalized([s.caption, s.title, s.text].join(' ')).includes(key))
    : []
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
  const commentMatches = key
    ? tosafot.filter((t) =>
        normalized(
          [
            'תוספות',
            t.title,
            t.heading,
            t.text,
            t.summary,
            t.question,
            t.answer,
            t.insight,
            t.rashi,
          ].join(' '),
        ).includes(key),
      )
    : []
  const total = matches.length + commentMatches.length + summaryMatches.length
  return (
    <>
      <label className="search">
        <Search />
        <input
          data-focus
          aria-label="חיפוש"
          type="search"
          value={query}
          placeholder="חיפוש מילה או ביטוי"
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {key ? (
        <>
          <p className="muted">{total ? total + ' תוצאות' : 'לא נמצאו תוצאות. נסו ביטוי קצר יותר.'}</p>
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
          {commentMatches.map((item) => (
            <button className="listRow tosafotResult" key={item.id} onClick={() => goTosafot(item.id)}>
              <span>
                <small>תוספות · מגילה {pageName(item.id)}</small>
                <b>{item.title}</b>
                <span className="excerpt">{item.heading ?? item.summary}</span>
              </span>
              <ChevronLeft />
            </button>
          ))}
          {summaryMatches.map((item) => (
            <button
              key={item.title}
              className="listRow summaryResult"
              onClick={(e) => {
                e.currentTarget.closest('dialog')?.scrollTo(0, 0)
                select(item)
              }}
            >
              <span>
                <small>{item.caption}</small>
                <b>{item.title}</b>
              </span>
              <ChevronLeft />
            </button>
          ))}
        </>
      ) : (
        <div className="actions">
          <p className="searchHelp">חיפוש בגמרא, ברש״י, בתוספות, בביאור ובסיכומים</p>
          {[
            'סיכום',
            'תוספות',
            'מוקפות חומה',
            'ולשנותה',
            'יום הכניסה',
            'רב יוסף',
            'טבריא',
            'עשרה בטלנין',
          ].map((w) => (
            <button key={w} className="secondary" onClick={() => set(w)}>
              {w}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
export function Panels({
  panel,
  entry,
  open,
  share,
  state,
  change,
  go,
  goTosafot,
  error,
  timelineEra,
}: Props) {
  // Another tab can reset the reading position while this note is being edited.
  const [noteEntry] = useState(entry)
  const [draft, edit] = useState(state.notes[noteEntry.id] ?? '')
  const [confirm, ask] = useState(false)
  const close = () => open(null)
  function save(value: string) {
    const notes = { ...state.notes }
    if (value) notes[noteEntry.id] = value
    else delete notes[noteEntry.id]
    change({ notes })
    close()
  }
  const [daf, selectDaf] = useState(entry.ref.split('.')[0].slice(0, -1))
  const currentSteps = steps.filter((s) => s.ref.split('.')[0].slice(0, -1) === daf)
  const currentLessons = [...new Set(currentSteps.map((s) => s.lesson))]
  const completed = currentSteps.filter((s) => state.done.includes(s.id)).length
  const nextDaf = folios[folios.indexOf(daf) + 1]
  const nextEntry = nextDaf && steps.find((s) => s.ref.startsWith(nextDaf + 'a.'))
  const dafTitle = 'דף ' + dafNumber(Number(daf))
  const incomplete = currentSteps.find((s) => !state.done.includes(s.id))
  const [printingList, setPrintingList] = useState(false)
  const conceptName = usePanelTarget('concepts')
  if (panel === 'concepts')
    return (
      <Concepts
        central
        entry={entry}
        done={state.done}
        initial={conceptName}
        close={close}
        onJump={go}
        onTimeline={(period) => {
          followPanel('timeline', period)
        }}
      />
    )
  if (panel === 'review' || panel === 'unclear')
    return (
      <>
        <Modal title={headings.review} close={close}>
          <Review
            initialUnclear={panel === 'unclear'}
            currentSteps={currentSteps}
            state={state}
            go={go}
            goTosafot={goTosafot}
            change={change}
            printList={() => setPrintingList(true)}
          />
        </Modal>
        {printingList && (
          <UnclearPrint
            unclear={state.unclear}
            tosafotUnclear={state.tosafotUnclear}
            close={() => setPrintingList(false)}
          />
        )}
      </>
    )
  return (
    <Modal
      key={panel}
      title={panel === 'finish' ? 'סיום ' + dafTitle : headings[panel]}
      close={close}
      wide={panel === 'full'}
    >
      {panel === 'map' && (
        <>
          <TractateProgress state={state} />
          <div className="studyTotals">
            <span>
              גמרא{' '}
              <b>
                {state.done.length} מתוך {steps.length}
              </b>
              <progress max={steps.length} value={state.done.length} aria-label="התקדמות בשלבי הגמרא" />
            </span>
            <span>
              תוספות{' '}
              <b>
                {state.tosafotDone.length} מתוך {tosafot.length}
              </b>
              <progress
                max={tosafot.length}
                value={state.tosafotDone.length}
                aria-label="התקדמות בתוספות במסכת"
              />
            </span>
          </div>
          <DafMarking
            state={state}
            change={change}
            current={entry.ref.split('.')[0].slice(0, -1)}
            selected={daf}
            select={selectDaf}
          >
            <div className="row">
              <span>
                {completed} מתוך {currentSteps.length} שלבים בדף {dafNumber(Number(daf))}
              </span>
              <ShareButton onClick={() => share('daf', currentSteps[0])} />
            </div>
            <progress max={currentSteps.length} value={completed} aria-label="התקדמות בדף" />
            {currentLessons.map((lesson) => {
              const count = lesson.steps.filter((s) => state.done.includes(s.id)).length
              return (
                <div key={lesson.steps[0].id} className="dafTopic">
                  <button
                    className={'listRow ' + (lesson === entry.lesson ? 'current' : '')}
                    onClick={() => go(lesson.steps[0].id)}
                  >
                    <span className="num">
                      {count === lesson.steps.length ? <Check /> : lessons.indexOf(lesson) + 1}
                    </span>
                    <span>
                      <b>{lesson.title}</b>
                      <small>
                        {pageName(lesson.steps[0].ref)}
                        {pageName(lesson.steps[0].ref) !== pageName(lesson.steps.at(-1)!.ref)
                          ? ' – ' + pageName(lesson.steps.at(-1)!.ref)
                          : ''}{' '}
                        · {count} מתוך {lesson.steps.length} שלבים
                      </small>
                    </span>
                    <ChevronLeft />
                  </button>
                  {lesson.steps.length > 1 && (
                    <details>
                      <summary>
                        בחירת שלב <ChevronLeft aria-hidden="true" />
                      </summary>
                      {lesson.steps.map((step, i) => (
                        <button key={step.id} className="mapStep" onClick={() => go(step.id)}>
                          <span>
                            {i + 1} · {step.title}
                          </span>
                          {state.done.includes(step.id) ? (
                            <Check aria-label="הושלם" />
                          ) : (
                            <ChevronLeft aria-hidden="true" />
                          )}
                        </button>
                      ))}
                    </details>
                  )}
                </div>
              )
            })}
          </DafMarking>
        </>
      )}
      {panel === 'page' && (
        <>
          {pages.map((page) => (
            <button
              key={page}
              className="listRow"
              onClick={() => go(steps.find((s) => s.ref.startsWith(page + '.'))!.id)}
            >
              <b>מגילה דף {pageName(page)}</b>
              {entry.ref.startsWith(page) && <Check />}
              <ChevronLeft />
            </button>
          ))}
          <button className="link" onClick={() => open('map')}>
            למפת המסכת <ArrowLeft />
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
          <LessonSummary lesson={entry.lesson} />
        </>
      )}
      {panel === 'backup' && <Backup state={state} change={change} />}
      {panel === 'notes' && (
        <Notebook
          goTosafot={goTosafot}
          state={state}
          go={go}
          change={change}
          write={() => open('note')}
          review={() => open('unclear')}
        />
      )}
      {panel === 'search' && <Find go={go} goTosafot={goTosafot} />}
      {panel === 'timeline' && <Timeline entry={entry} go={go} highlight={timelineEra} />}
      {panel === 'sources' && <Sources entry={entry} />}
      {panel === 'note' && (
        <>
          <p>{label(noteEntry)}</p>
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
            {state.notes[noteEntry.id] && (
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
          <h3>{incomplete ? 'הגעת לסוף ' + dafTitle : 'יישר כוח! השלמת את ' + dafTitle}</h3>
          <p>
            השלמת {completed} מתוך {currentSteps.length} שלבי לימוד בדף זה.
          </p>
          <progress max={currentSteps.length} value={completed} aria-label="התקדמות בדף" />
          <div className="actions">
            {nextEntry && (
              <button className="primary" onClick={() => go(nextEntry.id)}>
                לדף {dafNumber(Number(nextDaf))}
                <ArrowLeft aria-hidden="true" />
              </button>
            )}
            <ShareButton onClick={() => share('daf')} />
            {incomplete && (
              <button className="primary" onClick={() => go(incomplete.id)}>
                לשלב הראשון שנשאר
              </button>
            )}
            <button className="secondary" onClick={() => open('review')}>
              שאלות חזרה
            </button>
            <button className="secondary" onClick={() => go(currentSteps[0].id)}>
              לתחילת הדף
            </button>
          </div>
          <TractateProgress state={state} />
          <DafSummary daf={daf} go={go} />
        </>
      )}
    </Modal>
  )
}

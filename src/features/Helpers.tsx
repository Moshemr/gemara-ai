import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  BookOpenText,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  Circle,
  CircleCheck,
  Columns3,
  Landmark,
  ScrollText,
} from 'lucide-react'
import { steps, type Entry } from '../data/megillah/lessons.ts'
import { topicsFor } from '../data/megillah/concepts.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import type { Change, Progress } from '../utils/state.ts'
import '../styles/helpers.css'

export const totalDafim = 31
const dafim = Array.from({ length: totalDafim }, (_, i) => {
  const number = i + 2
  const entries = steps.filter((s) => s.ref.startsWith(number + 'a.') || s.ref.startsWith(number + 'b.'))
  return { number, entries, name: 'דף ' + dafNumber(number) }
})
export function completedDafim(state: Progress): number[] {
  const done = new Set(state.done)
  return dafim
    .filter(
      ({ number, entries }) =>
        state.manualDafim.includes(number) ||
        (entries.length > 0 && entries.every((s) => done.has(s.id))),
    )
    .map((d) => d.number)
}
export function TractateProgress({ state }: { state: Progress }) {
  const count = completedDafim(state).length
  const percent = Math.round((count / totalDafim) * 1000) / 10
  return (
    <section className="tractateProgress" aria-label="התקדמות במסכת מגילה">
      <div className="tpHead">
        <b className="tpTitle">
          <BookOpenText aria-hidden="true" /> מסכת מגילה
        </b>
        <strong>
          <bdi>{percent}%</bdi>
        </strong>
      </div>
      <div
        className="tpBar"
        role="progressbar"
        aria-valuenow={count}
        aria-valuemin={0}
        aria-valuemax={totalDafim}
        aria-label={count + ' מתוך ' + totalDafim + ' דפים הושלמו'}
      >
        <i style={{ width: percent + '%' }} />
      </div>
      <small>
        {count} מתוך {totalDafim} דפים הושלמו
      </small>
    </section>
  )
}

export function DafMarking({
  state,
  change,
  current,
  selected,
  select,
  children,
}: {
  state: Progress
  change: Change
  current: string
  selected: string
  select: (daf: string) => void
  children: ReactNode
}) {
  const [filter, setFilter] = useState('הכול')
  const [expanded, expand] = useState(true)
  const details = useRef<HTMLDivElement>(null)
  const done = new Set(completedDafim(state))
  const visible = dafim.filter(
    ({ number }) => filter === 'הכול' || done.has(number) === (filter === 'הושלמו'),
  )
  const available = visible.filter((d) => d.entries.length)
  const other = visible.filter((d) => !d.entries.length)
  const show = expanded && available.some((d) => String(d.number) === selected)
  function mark(n: number) {
    change({
      manualDafim: state.manualDafim.includes(n)
        ? state.manualDafim.filter((d) => d !== n)
        : [...state.manualDafim, n],
    })
  }
  function choose(n: number) {
    select(String(n))
    expand(true)
    requestAnimationFrame(() => details.current?.scrollIntoView({ block: 'start' }))
  }
  function tile({ number, entries, name }: (typeof dafim)[number]) {
    const live = entries.length > 0
    const completed = done.has(number)
    const count = entries.filter((s) => state.done.includes(s.id)).length
    const auto = live && count === entries.length
    const manual = state.manualDafim.includes(number)
    const manualLabel = manual ? 'סומן ידנית' : auto ? 'הושלם באתר' : 'למדתי מחוץ לאתר'
    const isCurrent = String(number) === current
    const status = completed ? 'הושלם' : count ? 'בתהליך' : 'טרם נלמד'
    return (
      <article
        key={number}
        className="dafCell"
        data-daf={number}
        data-current={isCurrent}
        data-complete={completed}
      >
        {live ? (
          <>
            <div className="dafFace">
              <span>
                <button
                  className="dafChoose"
                  aria-describedby={`daf-title-${number} daf-status-${number}`}
                  aria-expanded={show && String(number) === selected}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => choose(number)}
                >
                  <strong>{name}</strong>
                </button>
                {isCurrent && <small>כאן לומדים</small>}
                <ChevronLeft aria-hidden="true" />
              </span>
              <span id={'daf-title-' + number} className="dafTitle">
                {entries[0].lesson.title} ועוד {new Set(entries.map((e) => e.lesson)).size - 1} סוגיות
              </span>
              <span id={'daf-status-' + number}>
                {completed && <Check aria-hidden="true" />}
                {status} · {Math.round((count / entries.length) * 100)}% מהשלבים
              </span>
            </div>
            <button
              className="dafManual"
              disabled={auto && !manual}
              aria-label={manualLabel + ' · ' + name}
              aria-pressed={manual}
              onClick={() => mark(number)}
            >
              {manual || auto ? <CircleCheck aria-hidden="true" /> : <Circle aria-hidden="true" />}
              {manualLabel}
            </button>
          </>
        ) : (
          <button className="dafOutside" aria-pressed={manual} onClick={() => mark(number)}>
            <strong>
              {name}
              {number === 32 ? ' ע״א' : ''}
            </strong>
            <small id={'daf-status-' + number}>
              {manual ? <CircleCheck aria-hidden="true" /> : <Circle aria-hidden="true" />}
              {status}
            </small>
          </button>
        )}
      </article>
    )
  }
  return (
    <section className="dafMarking">
      <div className="options dafFilters" role="group" aria-label="סינון דפים">
        {['הכול', 'הושלמו', 'נותרו'].map((name) => (
          <button key={name} aria-pressed={name === filter} onClick={() => setFilter(name)}>
            {name}
          </button>
        ))}
      </div>
      {available.length > 0 && (
        <div className="dafGrid availableDaf" role="group" aria-label="בחירת דף במפה">
          {available.map(tile)}
        </div>
      )}
      {show && (
        <div ref={details} className="dafLessons">
          <button className="textButton dafCollapse" onClick={() => expand(false)}>
            סגירת רשימת הסוגיות <ChevronDown aria-hidden="true" />
          </button>
          {children}
        </div>
      )}
      {other.length > 0 && (
        <>
          <h3>לימוד מחוץ לאתר</h3>
          <p>לדפים האלה עדיין אין שיעורים באתר. לחצו על דף שסיימתם לסימון ידני, ולחצו שוב לביטול.</p>
          <div className="dafGrid externalDaf">{other.map(tile)}</div>
        </>
      )}
      {!visible.length && (
        <div className="empty" role="status">
          {filter === 'הושלמו' ? 'אין עדיין דפים שהושלמו.' : 'כל הדפים הושלמו.'}
          <button className="textButton" onClick={() => setFilter('הכול')}>
            הצגת כל הדפים
          </button>
        </div>
      )}
    </section>
  )
}

// Hash names are Hebrew and shareable. Keep the active screen in sync on browser Back.
function listen(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  window.addEventListener('popstate', onChange)
  return () => {
    window.removeEventListener('hashchange', onChange)
    window.removeEventListener('popstate', onChange)
  }
}
export function followPanel(panel: 'timeline' | 'concepts', name: string) {
  const hash = '#' + panel + (name ? '/' + encodeURIComponent(name) : '')
  if (location.hash === hash) return
  history.pushState(history.state, '', hash)
  window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }))
}
export function usePanelTarget(panel: 'timeline' | 'concepts') {
  const hash = useSyncExternalStore(
    listen,
    () => location.hash,
    () => '',
  )
  const prefix = '#' + panel + '/'
  if (!hash.startsWith(prefix)) return ''
  try {
    return decodeURIComponent(hash.slice(prefix.length))
  } catch {
    return ''
  }
}

const eras = [
  {
    name: 'כנסת הגדולה',
    years: 'תחילת ימי בית שני · עד המאה ה־4 לפנה״ס',
    sage: 'עזרא הסופר',
    note: 'מסירת התורה ותקנות התפילה',
    term: 'תקנת חכמים',
    source: 'אנשי_כנסת_הגדולה',
    Icon: Landmark,
  },
  {
    name: 'תנאים',
    years: 'המאה ה־1 עד ראשית המאה ה־3 לספירה',
    sage: 'רבי יהודה הנשיא',
    note: 'עריכת המשנה',
    term: 'רבי',
    source: 'תנאים',
    Icon: ScrollText,
  },
  {
    name: 'אמוראים',
    years: 'המאות ה־3–5 לספירה',
    sage: 'רבי יוחנן ורב',
    note: 'לימוד המשנה בבבל ובארץ ישראל',
    term: 'אמורא',
    source: 'אמוראים',
    Icon: BookOpenText,
  },
  {
    name: 'סבוראים',
    years: 'סוף המאה ה־5 עד המאה ה־7',
    sage: 'רב סימונא',
    note: 'השלמת עריכת התלמוד הבבלי',
    term: 'הגמרא',
    source: 'סבוראים',
    Icon: BookOpenText,
  },
  {
    name: 'גאונים',
    years: 'סוף המאה ה־7 עד אמצע המאה ה־11',
    sage: 'רב סעדיה גאון',
    note: 'ישיבות בבל ותשובות לקהילות',
    term: null,
    source: 'גאונים',
    Icon: Columns3,
  },
  {
    name: 'ראשונים',
    years: 'המאות ה־11–15',
    sage: 'רש״י ובעלי התוספות',
    note: 'פירוש התלמוד',
    term: null,
    source: 'ראשונים',
    Icon: BookOpenText,
  },
  {
    name: 'אחרונים',
    years: 'מהמאה ה־16 ועד ימינו',
    sage: 'החפץ חיים',
    note: 'פסיקת הלכה וספרות המוסר',
    term: null,
    source: 'אחרונים',
    Icon: ScrollText,
  },
] as const
function periodName(name: string) {
  if (name === 'תנא') return 'תנאים'
  if (name === 'אמורא') return 'אמוראים'
  if (name === 'אנשי כנסת הגדולה') return 'כנסת הגדולה'
  return name
}
export function Timeline({
  highlight,
  go,
}: {
  highlight?: string
  entry: Entry
  go: (id: string) => void
}) {
  const hash = usePanelTarget('timeline')
  const track = useRef<HTMLOListElement>(null)
  const relevant = highlight && periodName(highlight)
  const active = eras.find((e) => e.name === periodName(hash))?.name ?? relevant
  useEffect(() => {
    if (!hash) return
    const id = requestAnimationFrame(() =>
      track.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }),
    )
    return () => cancelAnimationFrame(id)
  }, [active, hash, highlight])
  return (
    <section className="eraTimeline" aria-label="ציר הזמן של חכמי ישראל">
      <div className="eraIntro">
        <div>מסע בזמן</div>
        <h3>
          ציר <em>הזמן</em>
        </h3>
        <p>שבע תקופות, שרשרת אחת של תורה</p>
        <small>השנים בקירוב. קיימות שיטות תיארוך שונות.</small>
      </div>
      <ol ref={track}>
        {eras.map(({ name, years, sage, note, term, source, Icon }) => {
          const here = name === active
          const target = here && term && steps.find((s) => topicsFor(s).some((t) => t.name === term))
          return (
            <li key={name} className={here ? 'active' : ''} aria-current={here ? 'true' : undefined}>
              <span className="tlDot" aria-hidden="true" />
              <div className="eraPanel">
                <button
                  aria-pressed={here}
                  onClick={() => {
                    followPanel('timeline', name)
                  }}
                >
                  <span className="eraName">{name}</span>
                  {name === relevant && <small>התקופה שלי</small>}
                  {here && <Icon aria-hidden="true" />}
                </button>
                <span className="eraYears">
                  <CalendarDays aria-hidden="true" />
                  {years}
                </span>
                <p>
                  {sage} · {note}
                </p>
                {here && (
                  <div className="eraLinks">
                    {!term ? (
                      <a
                        href={'https://he.wikipedia.org/wiki/' + encodeURIComponent(source)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <BookOpenText aria-hidden="true" /> על התקופה בוויקיפדיה
                      </a>
                    ) : (
                      <a
                        href={'#concepts/' + encodeURIComponent(term)}
                        onClick={(e) => {
                          e.preventDefault()
                          followPanel('concepts', term)
                        }}
                      >
                        <BookOpenText aria-hidden="true" />
                        {term}
                      </a>
                    )}
                    {target && (
                      <button onClick={() => go(target.id)}>
                        <ScrollText aria-hidden="true" />
                        דוגמה במסכת
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <details className="eraSources">
        <summary>על התאריכים והמקורות</summary>
        <p>
          אלה תחנות מרכזיות בלימוד התורה. הגבולות בין התקופות משוערים. לקריאה נוספת על התיארוך בוויקיפדיה
          העברית
        </p>
        {eras.map((e) => (
          <a
            key={e.name}
            href={'https://he.wikipedia.org/wiki/' + encodeURIComponent(e.source)}
            target="_blank"
            rel="noreferrer"
          >
            {e.name}
          </a>
        ))}
      </details>
    </section>
  )
}

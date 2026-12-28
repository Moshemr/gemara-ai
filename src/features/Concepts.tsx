import { createPortal } from 'react-dom'
import { brand, dedication, domain, slogan } from '../brand.ts'
import { pageHash } from '../navigation.ts'
import { followPanel } from './Helpers.tsx'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  ChevronLeft,
  Languages,
  Link2,
  ChevronDown,
  Printer,
  Scale,
  ScrollText,
  Search,
  UsersRound,
  Waypoints,
} from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { pageName, plain, steps, type Entry } from '../data/megillah/lessons.ts'
import { topicFor, topicsFor, type Topic } from '../data/megillah/concepts.ts'

const groups = [
  ['מושגי גמרא', BookOpenText],
  ['מידות וכללי פסיקה', Scale],
  ['מושגי מגילה', ScrollText],
  ['חכמים', UsersRound],
  ['ארמית שימושית', Languages],
] as const
const megillah = new Set([
  'מגילת אסתר',
  'מקרא מגילה',
  'פרסום הנס',
  'מתנות לאביונים',
  'סעודת פורים',
  'יום הכניסה',
  'עיירות',
  'כפרים',
  'מוקפים',
  'עשרה בטלנין',
  'מניין',
  'ערב שבת',
  'מגילת תענית',
])
const rules = new Set([
  'תקנת חכמים',
  'גזירת רבה',
  'סברה',
  'מנהג המקום',
  'ארבע אמות',
  'רשות הרבים',
  'תשלומין',
  'ראיה',
  'טעם',
  'פסוק',
])
function category(topic: Topic) {
  if (topic.category === 'חכמים') return 'חכמים'
  if (topic.category === 'ביטויים') return 'ארמית שימושית'
  if (megillah.has(topic.name)) return 'מושגי מגילה'
  return rules.has(topic.name) ? 'מידות וכללי פסיקה' : 'מושגי גמרא'
}
const scopes = ['הקטע הזה', 'העמוד', 'הדף כולו', 'שלמדתי', 'כל המסכת'] as const

function normalize(text: string) {
  return plain(text)
    .replace(/['"׳״]/g, '')
    .replace(/ברייתה/g, 'ברייתא')
    .trim()
}

type Props = {
  entry: Entry
  turnIndex?: number
  done?: string[]
  initial: string
  close: () => void
  onJump: (id: string) => void
  central?: boolean
  onTimeline?: (period: string) => void
}

type Occurrence = { step: Entry; topic: Topic }

export function Concepts({
  entry,
  initial,
  onJump,
  close,
  done = [],
  turnIndex = 0,
  central = false,
  onTimeline,
}: Props) {
  const [scope, setScope] = useState(central ? 4 : 0)
  const [print, preview] = useState(false)
  const [kind, setKind] = useState('הכול')
  const [query, search] = useState('')
  const [local, choose] = useState(() => initial && (topicFor(entry, initial)?.name ?? initial))
  const selected = central ? initial : local
  function select(name: string) {
    if (central) followPanel('concepts', name)
    else choose(name)
  }
  const book = useRef<HTMLDivElement>(null)
  const previous = useRef('')
  useLayoutEffect(() => {
    const box = book.current
    if (!box) return
    if (selected) {
      if (central) {
        const selectedRow = box.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
        selectedRow?.focus({ preventScroll: true })
        selectedRow?.scrollIntoView({ block: 'nearest' })
        return
      }
      const dialog = box.closest('dialog')
      if (dialog) dialog.scrollTop = 0
      box.closest('.modalBody')?.scrollTo(0, 0)
      box.querySelector<HTMLButtonElement>('.conceptCard button')?.focus({ preventScroll: true })
    } else if (previous.current) {
      const buttons = Array.from(box.querySelectorAll<HTMLButtonElement>('.conceptRow'))
      const old = buttons.find((b) => b.textContent === previous.current)
      const target = old ?? box.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'center' })
    }
    previous.current = selected
  }, [selected])
  // The selected passage takes precedence when the same term has different examples.
  const index = useMemo(() => {
    const daf = entry.ref.split('.')[0].slice(0, -1)
    const terms = new Map<string, Occurrence[]>()
    for (const step of central
      ? [entry, ...steps.filter((s) => s.id !== entry.id)]
      : [entry, ...steps.filter((s) => s.id !== entry.id && s.ref.split('.')[0].slice(0, -1) === daf)]) {
      for (const topic of topicsFor(step, step.id === entry.id ? turnIndex : 0)) {
        const list = terms.get(topic.name) ?? []
        list.push({ step, topic })
        terms.set(topic.name, list)
      }
    }
    return terms
  }, [entry, turnIndex, central])
  const filter = ({ step }: Occurrence) => {
    switch (scope) {
      case 0:
        return step.id === entry.id
      case 1:
        return step.ref.split('.')[0] === entry.ref.split('.')[0]
      case 2:
        return step.ref.match(/^\d+/)?.[0] === entry.ref.match(/^\d+/)?.[0]
      case 3:
        return done.includes(step.id)
      default:
        return true
    }
  }
  const filtered = index.get(selected)?.filter(filter)
  const active = scope === 0 || !filtered?.length ? index.get(selected) : filtered
  const jump = (id: string) => {
    if (!central) close()
    onJump(id)
  }
  const key = normalize(query)
  const visible: Topic[] = []
  const samples = new Map<string, Occurrence>()
  for (const occurrences of index.values()) {
    const sample = occurrences.find((o) => filter(o) && (kind === 'הכול' || o.topic.category === kind))
    if (sample && normalize(sample.topic.name + ' ' + sample.topic.definition).includes(key)) {
      visible.push(sample.topic)
      samples.set(sample.topic.name, sample)
    }
  }
  visible.sort((a, b) => a.name.localeCompare(b.name, 'he'))

  if (central) {
    const name = selected && samples.has(selected) ? selected : visible[0]?.name
    const item = (target: string) => {
      const matches = index.get(target)?.filter(filter)
      return matches?.length ? (
        <TopicCard
          key={target}
          occurrences={matches}
          current={entry.id}
          onJump={jump}
          back={() => select('')}
          onTimeline={onTimeline}
          central
        />
      ) : null
    }
    return (
      <div className="conceptBook glossary" ref={book}>
        {print ? (
          <ConceptPrint entry={entry} index={index} visible={samples} back={() => preview(false)} />
        ) : (
          <>
            <div className="glossaryHead">
              <label className="conceptSearch">
                <Search aria-hidden="true" />
                <input
                  type="search"
                  aria-label="חיפוש במושגים"
                  placeholder="חיפוש מושג או חכם"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <select
                aria-label="טווח המושגים"
                value={scope}
                onChange={(e) => setScope(Number(e.target.value))}
              >
                {[4, 2, 1, 3].map((i) => (
                  <option key={i} value={i}>
                    {scopes[i]}
                  </option>
                ))}
              </select>
            </div>
            <div className="conceptScope" role="group" aria-label="סוג המושג">
              {['הכול', 'מושגים', 'חכמים', 'ביטויים'].map((k) => (
                <button key={k} aria-pressed={k === kind} onClick={() => setKind(k)}>
                  {k}
                </button>
              ))}
            </div>
            <div className="conceptTools">
              <small role="status">{visible.length} תוצאות</small>
              <button className="textButton" onClick={() => preview(true)}>
                <Printer aria-hidden="true" />
                הדפסת מושגים
              </button>
            </div>
            {visible.length ? (
              <div className="glossaryContent">
                <div className="glossaryList">
                  {visible.map((t) => (
                    <div key={t.name}>
                      <button
                        className="conceptRow"
                        aria-expanded={selected === t.name}
                        data-current={name === t.name}
                        onClick={() => select(selected === t.name ? '' : t.name)}
                      >
                        <span>{t.name}</span>
                        {selected === t.name ? <ChevronDown /> : <ChevronLeft />}
                      </button>
                      {selected === t.name && <div className="glossaryInline">{item(t.name)}</div>}
                    </div>
                  ))}
                </div>
                {name && <div className="glossaryDetail">{item(name)}</div>}
              </div>
            ) : (
              <p className="empty">
                {scope === 3 && !done.length
                  ? 'אחרי סימון שלב כנלמד יופיעו כאן המושגים שלו.'
                  : 'לא נמצאו מושגים מתאימים.'}
              </p>
            )}
          </>
        )}
      </div>
    )
  }
  return (
    <Modal sheet title="מושגי הדף" close={close}>
      <div className="conceptBook" ref={book}>
        {active?.length ? (
          <TopicCard
            occurrences={active}
            current={entry.id}
            onJump={jump}
            back={() => select('')}
            onTimeline={onTimeline}
            central={central}
          />
        ) : (
          <>
            <div className="conceptScope" role="group" aria-label="טווח המושגים">
              {[0, 1, 2, 3].map((i) => (
                <button key={i} aria-pressed={scope === i} onClick={() => setScope(i)}>
                  {scopes[i]}
                </button>
              ))}
            </div>
            <label className="conceptSearch">
              <Search />
              <input
                type="search"
                aria-label="חיפוש במושגים"
                placeholder="חיפוש חכם, מושג או ביטוי"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {groups.map(([group, Icon]) => {
              const matches = visible.filter((t) => category(t) === group)
              return (
                matches.length > 0 && (
                  <section key={group}>
                    <h3>
                      <Icon />
                      {group}
                    </h3>
                    {matches.map((topic) => (
                      <button key={topic.name} className="conceptRow" onClick={() => select(topic.name)}>
                        <span>{topic.name}</span>
                        <ChevronLeft />
                      </button>
                    ))}
                  </section>
                )
              )
            })}
            {!visible.length && (
              <div className="empty" role="status">
                {scope === 3 && !done.length
                  ? 'אחרי סימון שלב כנלמד יופיעו כאן המושגים שלו.'
                  : 'לא נמצאו מושגים מתאימים.'}
                {scope !== 2 && (
                  <button className="link" onClick={() => setScope(2)}>
                    חיפוש בכל הדף
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

function TopicCard({
  occurrences,
  current,
  onJump,
  back,
  onTimeline,
  central,
}: {
  central: boolean
  occurrences: Occurrence[]
  current: string
  onJump: (id: string) => void
  back: () => void
  onTimeline?: (period: string) => void
}) {
  const [{ topic, step }, ...others] = occurrences
  const here = current === step.id
  const [copied, report] = useState('')
  async function copyLink() {
    const url = new URL(pageHash('concepts', topic.name), location.href)
    try {
      await navigator.clipboard.writeText(url.href)
      report('הקישור הועתק')
    } catch {
      report('לא ניתן להעתיק קישור')
    }
  }
  return (
    <section className="conceptCard">
      {central ? (
        <button className="textButton copyConcept" onClick={copyLink}>
          <Link2 aria-hidden="true" />
          <span role="status">{copied || 'העתקת קישור'}</span>
        </button>
      ) : (
        <button className="textButton" onClick={back}>
          <ArrowRight />
          לרשימת המושגים
        </button>
      )}
      <h3>{topic.name}</h3>
      {central && <strong className="explanationLabel">ביאור</strong>}
      <p>{topic.definition}</p>
      {topic.period && onTimeline && (
        <button className="textButton" onClick={() => onTimeline(topic.period!)}>
          <Waypoints aria-hidden="true" /> {topic.period} · לראות בציר הזמן
        </button>
      )}
      <div className="conceptContext">
        <strong>{here ? 'בקטע הזה' : 'מגילה ' + pageName(step.ref) + ' · ' + step.title}</strong>
        <p>{topic.example}</p>
        {(!here || central) && (
          <button className="textButton" onClick={() => onJump(step.id)}>
            לימוד הקטע
            <ArrowLeft />
          </button>
        )}
      </div>
      {topic.detail && <p>{topic.detail}</p>}
      {others.length > 0 && (
        <details>
          <summary>עוד מקומות ({others.length})</summary>
          {others.map(({ step: s }) => (
            <button className="conceptRow" key={s.id} onClick={() => onJump(s.id)}>
              <span>
                <small>
                  {pageName(s.ref)} · {s.lesson.title}
                </small>
                {s.title}
              </span>
              <ChevronLeft />
            </button>
          ))}
        </details>
      )}
    </section>
  )
}

function ConceptPrint({
  entry,
  index,
  visible,
  back,
}: {
  entry: Entry
  index: Map<string, Occurrence[]>
  visible: Map<string, Occurrence>
  back: () => void
}) {
  const [range, setRange] = useState('הדף הנוכחי')
  const [page, setPage] = useState(0)
  const daf = entry.ref.split('.')[0].slice(0, -1)
  const list: Occurrence[] = []
  for (const [name, items] of index) {
    const match =
      range === 'תוצאות החיפוש'
        ? visible.get(name)
        : range === 'הדף הנוכחי'
          ? items.find(({ step }) => step.ref.split('.')[0].slice(0, -1) === daf)
          : items[0]
    if (match) list.push(match)
  }
  list.sort((a, b) => a.topic.name.localeCompare(b.topic.name, 'he'))
  const count = Math.ceil(list.length / 5)
  function sheet(i: number) {
    return (
      <article className="conceptPaper" key={i}>
        <div className="conceptImprint">
          <b>{brand}</b>
          <small>{slogan}</small>
        </div>
        <h3>מושגי יסוד · מסכת מגילה</h3>
        {list.slice(5 * i, 5 * i + 5).map(({ step, topic }) => (
          <section key={topic.name}>
            <h4>{topic.name}</h4>
            <p>{topic.definition}</p>
            <p>
              <b>דוגמה ממגילה {pageName(step.ref)} · </b>
              {topic.example}
            </p>
          </section>
        ))}
        <div className="conceptFoot">
          {dedication}
          <bdi dir="ltr">{domain}</bdi>
          <small>
            עמוד {i + 1} מתוך {count}
          </small>
        </div>
      </article>
    )
  }
  return (
    <div className="conceptPreview">
      <button className="textButton" onClick={back}>
        <ArrowRight />
        לרשימת המושגים
      </button>
      <h3>תצוגה מקדימה להדפסה</h3>
      <div className="options" role="group" aria-label="היקף ההדפסה">
        {['הדף הנוכחי', 'כל המושגים', 'תוצאות החיפוש'].map((text) => (
          <button
            key={text}
            aria-pressed={text === range}
            disabled={text === 'תוצאות החיפוש' && !visible.size}
            onClick={() => {
              setRange(text)
              setPage(0)
            }}
          >
            {text}
          </button>
        ))}
      </div>
      <div className="conceptPaging">
        <button
          className="icon"
          disabled={!page}
          aria-label="עמוד קודם"
          onClick={() => setPage(page - 1)}
        >
          <ArrowRight />
        </button>
        <span aria-live="polite">
          {page + 1} מתוך {count}
        </span>
        <button
          className="icon"
          disabled={page + 1 >= count}
          aria-label="עמוד הבא"
          onClick={() => setPage(page + 1)}
        >
          <ArrowLeft />
        </button>
        <button className="primary" onClick={() => window.print()}>
          <Printer />
          הדפסה
        </button>
      </div>
      {sheet(page)}
      {createPortal(
        <div className="conceptPages" dir="rtl">
          {Array.from({ length: count }, (_, i) => sheet(i))}
        </div>,
        document.body,
      )}
    </div>
  )
}

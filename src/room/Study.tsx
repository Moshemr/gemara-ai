import { learning } from '../learning.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  ExternalLink,
  Eye,
  Flag,
  Image,
  Languages,
  Library,
  LibraryBig,
  Lightbulb,
  LockKeyhole,
  Maximize,
  Pause,
  Radio,
  Square,
  Star,
  UserPlus,
  Volume2,
} from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { guideFor } from '../data/megillah/dialogue.ts'
import { lessons, pageName, steps, sourceUrl, type Entry } from '../data/megillah/lessons.ts'
import { tosafotFor, type Tosafot } from '../data/megillah/tosafot.ts'
import { Concepts } from '../features/Concepts.tsx'
import { Passage } from '../features/Passage.tsx'
import { LessonSummary } from '../features/Summary.tsx'
import { Visuals } from '../features/Visuals.tsx'
import { FocusReader } from '../features/FocusReader.tsx'
import { useStudyFocus } from '../features/useStudyFocus.ts'
import type { Change, Progress } from '../utils/state.ts'
import { atStep, type Cursor, type Room, type Send } from './protocol.ts'

const layers = [
  ['explanation', 'ביאור', Lightbulb],
  ['rashi', 'רש״י', BookMarked],
  ['tosafot', 'תוספות', Library],
  ['dictionary', 'מילון', Languages],
  ['visual', 'המחשה', Image],
] as const

type StudyProps = {
  room: Room
  visible: boolean
  scope: string
  change: Change
  notice: string
  send: Send
  compact: boolean
  online: boolean
  state: Progress
  finish: () => void
}

// Only the turn number is synchronized. Speech stays on the reader's device.
function useReading(entry: Entry, cursor: Cursor, send: Send, enabled: boolean) {
  const current = useRef<SpeechSynthesisUtterance | null>(null)
  const [reading, setReading] = useState(false)
  const [speed, setSpeed] = useState(0.9)
  const [notice, inform] = useState('')
  function stop() {
    if (current.current) {
      current.current = null
      window.speechSynthesis.cancel()
    }
    setReading(false)
    inform('')
  }
  useEffect(() => stop, [entry, enabled])
  function read(rate = speed) {
    if (!enabled) return
    const speech = window.speechSynthesis
    if (!speech || !window.SpeechSynthesisUtterance) {
      inform('הדפדפן הזה אינו תומך בהקראה.')
      return
    }
    const voices = speech.getVoices()
    const hebrew = voices.find((v) => /^(he|iw)(-|_|$)/i.test(v.lang))
    if (voices.length && !hebrew) {
      inform('לא נמצא קול בעברית. אפשר להוסיף קול עברי בהגדרות ההקראה של המכשיר.')
      return
    }
    const { turns } = guideFor(entry)
    const failure = () => {
      stop()
      inform('לא ניתן להקריא. כדאי לבדוק שהותקן קול בעברית במכשיר.')
    }
    const speak = (turn: number) => {
      const utterance = new SpeechSynthesisUtterance(turns[turn].text)
      current.current = utterance
      utterance.lang = 'he-IL'
      if (hebrew) utterance.voice = hebrew
      utterance.rate = rate
      utterance.onend = () => {
        if (current.current !== utterance) return
        current.current = null
        if (turn + 1 === turns.length) setReading(false)
        else {
          send({ type: 'move', cursor: { ...cursor, turn: turn + 1 } })
          speak(turn + 1)
        }
      }
      utterance.onerror = () => {
        if (current.current === utterance) failure()
      }
      try {
        speech.speak(utterance)
      } catch {
        failure()
      }
    }
    inform('')
    setReading(true)
    speak(cursor.turn)
  }
  function adjust(rate: number) {
    setSpeed(rate)
    if (reading) {
      stop()
      read(rate)
    }
  }
  return { read, stop, reading, notice, speed, adjust }
}

function Commentary({ item }: { item: Tosafot }) {
  const fields = [
    ['question', 'קושיה', item.question],
    ['answer', 'תירוץ', item.answer],
    ['insight', 'חידוש', item.insight],
    ['rashi', 'רש״י', item.rashi],
  ] as const
  return (
    <div className="tosafotContent">
      {item.heading && (
        <div className="tosafotHeading">
          <span>דיבור המתחיל</span> ״{item.heading}״
        </div>
      )}
      <p>{item.summary}</p>
      {fields.map(
        ([key, label, value]) =>
          value && (
            <p className={'tosafotField ' + key} key={key}>
              <b>{label}</b> {value}
            </p>
          ),
      )}
      {!item.rashi && <small className="tosafotAside">אין התייחסות ישירה לרש״י</small>}
      <details className="tosafotOriginal">
        <summary>
          <BookOpen />
          לשון התוספות
          <ChevronDown />
        </summary>
        <p>{item.text}</p>
        <a className="link" href={item.url} target="_blank" rel="noreferrer">
          תוספות בספריא · מהדורת וילנא <ExternalLink />
        </a>
      </details>
    </div>
  )
}

function Layer({
  cursor,
  entry,
  move,
  compact,
  locked,
}: {
  cursor: Cursor
  entry: Entry
  move: (patch: Partial<Cursor>) => void
  compact: boolean
  locked: boolean
}) {
  const items = tosafotFor(entry.id)
  return (
    <>
      <div className="tabs" role="group" aria-label="שכבות לימוד">
        {layers.map(([tab, name, Icon]) => (
          <button
            key={tab}
            className={tab === 'tosafot' && items.length ? 'hasTosafot' : undefined}
            aria-pressed={cursor.tab === tab}
            disabled={locked}
            onClick={() =>
              move({ tab, tosafot: tab === 'tosafot' ? (items[0]?.id ?? null) : null, quiz: 'closed' })
            }
          >
            <Icon />
            {name}
          </button>
        ))}
      </div>
      <div className="commentary">
        {cursor.tab === 'explanation' && <p>{entry.explanation}</p>}
        {cursor.tab === 'dictionary' && (
          <dl>
            {Object.entries(entry.words).map(([word, meaning]) => (
              <div key={word}>
                <dt>{word}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        )}
        {cursor.tab === 'rashi' && (
          <>
            <div className="rashi">
              {entry.comments.map((c) => {
                const [heading, ...rest] = c.split(' - ')
                return (
                  <p key={c}>
                    <strong>{heading}</strong>
                    {rest.length ? ' — ' + rest.join(' - ') : ''}
                  </p>
                )
              })}
            </div>
            {!entry.comments.length && <p>אין פירוש רש״י נפרד לקטע הזה במהדורת וילנא.</p>}
            {entry.rashiGuide && (
              <>
                <h4>רש״י בעברית פשוטה</h4>
                <p>{entry.rashiGuide}</p>
              </>
            )}
            <a
              className="link"
              href={sourceUrl(entry.comments.length ? entry.ref : entry.ref.split('.')[0], true)}
              target="_blank"
              rel="noreferrer"
            >
              רש״י בספריא <ExternalLink />
            </a>
          </>
        )}
        {cursor.tab === 'tosafot' && (
          <section className="tosafotPanel" aria-label="תוספות">
            {!items.length && <p>אין פירוש תוספות נפרד לקטע הזה במהדורת וילנא.</p>}
            {items.map((item) => {
              const open = item.id === cursor.tosafot
              return (
                <div className="tosafotCard" key={item.id} data-open={open} data-comment={item.id}>
                  <button
                    className="tosafotToggle"
                    aria-expanded={open}
                    disabled={locked}
                    onClick={() => move({ tosafot: open ? null : item.id, quiz: 'closed' })}
                  >
                    <span>
                      {item.recommended && (
                        <small className="tosafotPick">
                          <Star fill="currentColor" />
                          מומלץ
                        </small>
                      )}
                      <strong>{item.title}</strong>
                    </span>
                    <ChevronDown />
                  </button>
                  {open && <Commentary item={item} />}
                </div>
              )
            })}
          </section>
        )}
        {cursor.tab === 'visual' &&
          (compact ? (
            <div className="roomIllustration">
              <Visuals compact={false} entry={entry} turnIndex={cursor.turn} />
            </div>
          ) : (
            <p>{guideFor(entry).turns[cursor.turn].summary}</p>
          ))}
      </div>
    </>
  )
}

export function PlacePicker({
  entry,
  close,
  jump,
}: {
  entry: Entry
  close: () => void
  jump: (id: string) => void
}) {
  return (
    <Modal title="מעבר לשלב בלימוד" close={close}>
      <div className="roomPlaces">
        {lessons.map((lesson) => (
          <details key={lesson.steps[0].id} open={entry.lesson === lesson}>
            <summary>
              <small>דף {pageName(lesson.steps[0].ref)}</small>
              {lesson.title}
              <ChevronDown />
            </summary>
            {lesson.steps.map((s, i) => (
              <button
                key={s.id}
                aria-current={s.id === entry.id ? 'step' : undefined}
                onClick={() => jump(s.id)}
              >
                <span>{i + 1}</span>
                {s.title}
                {s.id === entry.id && <Check />}
              </button>
            ))}
          </details>
        ))}
      </div>
    </Modal>
  )
}

export function Study({
  room,
  visible,
  send,
  compact,
  online,
  state,
  finish,
  change,
  scope,
  notice,
}: StudyProps) {
  const host = room.host === room.me
  const [paused, pause] = useState<Cursor>()
  const following = !host && !paused
  const cursor = host ? room.cursor : (paused ?? room.cursor)
  const locked = following || (host && !online)
  const index = steps.findIndex((s) => s.id === cursor.step)
  const entry = steps[index]
  const focus = useStudyFocus(scope, entry.id, cursor.turn, true)
  const { lesson } = entry
  const guide = guideFor(entry)
  const [topic, showTopic] = useState<string>()
  const [sources, showSources] = useState(false)
  const [picker, pick] = useState(false)
  // Never pass a quiz draft to send(), the personal notebook or a URL.
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const speech = useReading(entry, cursor, send, host && online && visible)
  const study = useRef<HTMLDivElement>(null)
  const previous = useRef<Cursor | null>(null)
  useEffect(() => {
    if (host) pause(undefined)
  }, [host])
  useLayoutEffect(() => {
    if (!visible) {
      showTopic(undefined)
      showSources(false)
      pick(false)
      if (focus.active) focus.exit()
      return
    }
    // The focus reader maps synchronized content to local pages. Leave scroll
    // restoration to the shared hook even if the host moved while we read.
    if (focus.active) {
      previous.current = cursor
      return
    }
    const last = previous.current?.step === cursor.step ? previous.current : atStep(cursor.step)
    if (previous.current?.step !== cursor.step) {
      showTopic(undefined)
      showSources(false)
      window.scrollTo(0, 0)
    }
    previous.current = cursor
    function reveal(selector: string, block: ScrollLogicalPosition = 'nearest') {
      study.current?.querySelector(selector)?.scrollIntoView({ block })
    }
    if (cursor.quiz !== 'closed' && last.quiz !== cursor.quiz) reveal('.questionBox')
    else if (last.tab !== cursor.tab || last.tosafot !== cursor.tosafot) {
      if (cursor.tosafot) reveal('.tosafotCard[data-open="true"]', 'start')
      else if (cursor.tab === 'visual' && !compact) reveal('.visual')
      else reveal('.tabs', 'start')
    } else if (last.turn !== cursor.turn) reveal('.speech[data-active="true"]')
  }, [cursor, compact, visible, focus.active])

  // Keep private answers and the independent cursor in memory, without
  // mounting dialogs, media or a second reader underneath another page.
  if (!visible) return null

  function move(patch: Partial<Cursor>) {
    if (locked) return
    speech.stop()
    const next = { ...cursor, ...patch }
    if (host) send({ type: 'move', cursor: next })
    else pause(next)
  }
  function jump(id: string) {
    pick(false)
    if (id !== entry.id) move(atStep(id))
  }
  const total = room.members.filter((m) => m.online && m.id !== room.host).length
  const target = cursor.tosafot ?? entry.id
  const visited = (cursor.tosafot ? room.tosafot : room.steps).includes(target)
  const flagged = room.mine.includes(target)
  const count = room.counts[target] ?? 0
  const final = index === steps.length - 1
  function editDraft(text: string) {
    setDrafts((prev) => ({ ...prev, [entry.id]: text }))
  }
  const roomStatus = (
    <>
      {!host && (
        <button
          className={'roomFollow ' + (following ? 'secondary' : 'primary')}
          aria-label={following ? 'עיון עצמאי' : 'חזרה למנחה'}
          onClick={() => pause(following ? cursor : undefined)}
        >
          {following ? (
            <>
              <Pause />
              <span>עיון עצמאי</span>
            </>
          ) : (
            <>
              <Radio />
              <span>חזרה למנחה</span>
            </>
          )}
        </button>
      )}
      {host && (
        <span className="roomCounts" role="status">
          <strong>
            {room.ready} מתוך {total}
          </strong>{' '}
          מוכנים
        </span>
      )}
    </>
  )
  const flagButton = (
    <button
      className="roomFlag"
      aria-pressed={flagged}
      aria-label={flagged ? 'סומן לחזרה' : 'לא הבנתי'}
      aria-description={
        (cursor.tosafot ? 'תוספות' : 'גמרא') +
        (host ? ' · ' + count + ' סימונים' : ' · המנחה רואה רק את מספר הסימונים')
      }
      disabled={!online || !visited}
      title={!visited ? 'אפשר לסמן רק קטע שנלמד עם המנחה' : flagged ? 'הסרת סימון' : 'לא הבנתי'}
      onClick={() => send({ type: 'flag', id: target, value: !flagged })}
    >
      <Flag fill={flagged ? 'currentColor' : 'none'} />
      <span>
        {flagged ? 'סומן לחזרה' : 'לא הבנתי'}
        {cursor.tosafot && <small>תוספות</small>}
      </span>
      {host && <b>{count}</b>}
    </button>
  )
  const readyButton = following && (
    <button
      className="primary roomReady"
      aria-pressed={room.myReady}
      disabled={!online}
      onClick={() => send({ type: 'ready', value: !room.myReady })}
    >
      <Check />
      {room.myReady ? 'מוכן' : 'מוכן להמשיך'}
    </button>
  )
  if (focus.active) {
    const hostOnline = room.members.some((member) => member.id === room.host && member.online)
    const label = !online
      ? 'מתחברים מחדש…'
      : !hostOnline
        ? 'המנחה התנתק'
        : paused && !host
          ? 'עיון עצמאי'
          : 'חברותא פעילה'
    const bar = (
      <div className="roomFocusBar" data-following={following} data-step={entry.id} data-online={online}>
        <span role="status">{notice || label}</span>
        {host && room.pending.length > 0 && (
          <button onClick={focus.exit} aria-label="יציאה ממצב לימוד לניהול בקשות הצטרפות">
            <UserPlus aria-hidden="true" />
            {room.pending.length}
          </button>
        )}
        {roomStatus}
        {readyButton}
      </div>
    )
    return (
      <FocusReader
        entry={entry}
        state={state}
        change={change}
        active={cursor.turn}
        select={(turn) => {
          if (turn !== cursor.turn) move({ turn })
        }}
        go={(id) => {
          if (id) jump(id)
          else if (host && !locked && final) {
            speech.stop()
            focus.exit()
            finish()
          }
        }}
        place={focus.place}
        exit={focus.exit}
        hint={focus.hint}
        dismissHint={focus.dismissHint}
        scope={scope}
        room={{
          cursor,
          move,
          locked,
          host,
          bar,
          flag: flagButton,
          visited: room.steps,
          audio:
            host && online
              ? {
                  listen: () => (speech.reading ? speech.stop() : speech.read()),
                  playing: speech.reading,
                  error: speech.notice,
                }
              : undefined,
          draft: drafts[entry.id] ?? '',
          editDraft,
        }}
      />
    )
  }
  const meter = (
    <>
      דף {pageName(entry.ref)} · שלב {entry.index + 1} מתוך {lesson.steps.length}
    </>
  )
  return (
    <div ref={study} className="roomStudy" data-step={entry.id} data-following={following}>
      <div className="roomStudyIntro">
        <div className="row">
          <button
            className="roomPlace"
            title="מעבר לשלב בלימוד"
            disabled={locked}
            onClick={() => pick(true)}
          >
            {meter}
            {!locked && <ChevronDown />}
          </button>
          <span className="roomFocus" data-paused={!!paused && !host}>
            {host ? (
              <>
                <Radio />
                בהנחייתך
              </>
            ) : following ? (
              <>
                <Eye />
                עם המנחה
              </>
            ) : (
              <>
                <Pause />
                עיון עצמאי
              </>
            )}
          </span>
        </div>
        <div className="roomStudyTitle">
          <h1 aria-live="polite">{lesson.title}</h1>
          <button className="focusEnter" aria-label="מצב לימוד" onClick={focus.enter}>
            <Maximize aria-hidden="true" />
            {focus.offer ? 'המשך במצב לימוד' : 'מצב לימוד'}
          </button>
        </div>
        <p className="guideQuestion">
          <CircleHelp aria-label="שאלת הסוגיה" />
          {guide.question}
        </p>
      </div>
      <div className="workspace" key={entry.id}>
        <article className="card reader">
          <div className="row cardTop">
            <h2>
              <BookOpen />
              לשון הגמרא
            </h2>
            <div className="tools flex">
              {host && (
                <>
                  <button
                    className="roomSpeech"
                    onClick={() => (speech.reading ? speech.stop() : speech.read())}
                    aria-pressed={speech.reading}
                    disabled={!online}
                    title="הקראה בעברית מהאמירה המסומנת, במכשיר המנחה בלבד"
                  >
                    {speech.reading ? (
                      <>
                        <Square fill="currentColor" />
                        עצירה
                      </>
                    ) : (
                      <>
                        <Volume2 />
                        הקראה
                      </>
                    )}
                  </button>
                  <select
                    className="roomSpeed"
                    aria-label="מהירות הקראה"
                    title="מהירות הקראה"
                    dir="ltr"
                    value={speech.speed}
                    onChange={(e) => speech.adjust(Number(e.target.value))}
                  >
                    {[0.75, 0.9, 1, 1.25].map((rate) => (
                      <option key={rate} value={rate}>
                        {rate}×
                      </option>
                    ))}
                  </select>
                </>
              )}
              <button
                className="icon"
                aria-label="מושגי הדף"
                title="מושגי הדף"
                onClick={() => showTopic('')}
              >
                <LibraryBig />
              </button>
            </div>
          </div>
          {speech.notice && (
            <p className="muted" role="status">
              {speech.notice}
            </p>
          )}
          {speech.reading && (
            <p className="muted" role="status">
              השמע במכשיר שלך בלבד. ההדגשה משותפת לכולם.
            </p>
          )}
          <Passage
            entry={entry}
            vowels={state.vowels}
            active={cursor.turn}
            select={(turn) => {
              if (turn !== cursor.turn) move({ turn })
            }}
            origin={() => showSources(true)}
            more={showTopic}
            quiet={false}
            showReason={guide.turns.length > 1}
          />
          <Layer cursor={cursor} entry={entry} move={move} compact={compact} locked={locked} />
          <div className="questionBox">
            <button
              className="row"
              aria-expanded={cursor.quiz !== 'closed'}
              disabled={locked}
              onClick={() => move({ quiz: cursor.quiz === 'closed' ? 'question' : 'closed' })}
            >
              <span className="flex">
                <CircleHelp />
                שאלת חזרה
              </span>
              <ChevronDown className={cursor.quiz !== 'closed' ? 'up' : ''} />
            </button>
            {cursor.quiz !== 'closed' && (
              <div>
                <b>{entry.question}</b>
                <label className="roomDraftBox">
                  <span>
                    <LockKeyhole />
                    טיוטה פרטית לשיעור הזה בלבד
                  </span>
                  <textarea
                    rows={2}
                    className="roomDraft"
                    placeholder="התשובה שלי…"
                    value={drafts[entry.id] ?? ''}
                    onChange={(e) => editDraft(e.target.value)}
                  />
                </label>
                {cursor.quiz === 'answer' && <p className="roomAnswer">{entry.answer}</p>}
                {!locked && (
                  <button
                    className="textButton"
                    onClick={() => {
                      if (cursor.quiz === 'question') learning.action('review_revealed', entry.id)
                      move({ quiz: cursor.quiz === 'question' ? 'answer' : 'question' })
                    }}
                  >
                    {cursor.quiz === 'question' ? 'גילוי התשובה' : 'הסתרת התשובה'}
                  </button>
                )}
              </div>
            )}
          </div>
        </article>
        {!compact && (
          <aside className="card visual" aria-label="המחשה" data-focus-visual={cursor.tab === 'visual'}>
            <Visuals compact={false} entry={entry} turnIndex={cursor.turn} />
          </aside>
        )}
      </div>
      {entry.index === lesson.steps.length - 1 && <LessonSummary lesson={lesson} />}
      <nav className="roomStudyBar" aria-label="בקרת השיעור">
        <div className="wrap">
          {!following && (
            <button
              className="secondary roomStudyPrev"
              aria-label="השלב הקודם"
              disabled={locked || index === 0}
              onClick={() => jump(steps[index - 1].id)}
            >
              <ArrowRight />
              <span>הקודם</span>
            </button>
          )}
          {roomStatus}
          {flagButton}
          {readyButton}
          {!following && (
            <button
              className="primary roomStudyNext"
              disabled={locked || (!host && final)}
              aria-label={final && host ? 'סיום וסיכום השיעור' : 'השלב הבא'}
              onClick={() => {
                if (final) {
                  speech.stop()
                  finish()
                } else jump(steps[index + 1].id)
              }}
            >
              {final && host ? (
                'סיכום'
              ) : (
                <>
                  <span>הבא</span>
                  <ArrowLeft />
                </>
              )}
            </button>
          )}
        </div>
      </nav>
      {topic !== undefined && (
        <Concepts
          entry={entry}
          initial={topic}
          done={room.steps}
          turnIndex={cursor.turn}
          close={() => showTopic(undefined)}
          onJump={(id) => {
            if (following && id !== entry.id) pause(atStep(id))
            else jump(id)
          }}
        />
      )}
      {picker && <PlacePicker entry={entry} jump={jump} close={() => pick(false)} />}
      {sources && (
        <Modal title="המשך הגמרא" close={() => showSources(false)}>
          <p>
            {entry.before
              ? 'תחילת המשפט נמצאת בסוף דף ג׳ ע״ב.'
              : entry.ref === '5b.18'
                ? 'המשך המשפט נמצא בתחילת דף ו׳ ע״א.'
                : 'המשך המשפט נמצא בתחילת דף ט״ז ע״א.'}
          </p>
          <a
            className="link"
            target="_blank"
            rel="noreferrer"
            href={sourceUrl(entry.before ? '3b' : entry.ref === '5b.18' ? '6a' : '16a')}
          >
            למקור בספריא
            <ExternalLink />
          </a>
        </Modal>
      )}
    </div>
  )
}

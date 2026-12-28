import { learning } from '../learning.ts'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Image,
  MessageCircleQuestion,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Square,
  SquarePen,
  Star,
  Volume2,
  X,
  BookOpen,
  ScrollText,
} from 'lucide-react'
import { guideFor, turnKinds } from '../data/megillah/dialogue.ts'
import { sourceParts, commentaryParts } from '../data/megillah/focusBreaks.ts'
import { steps, pageName, plain, type Entry } from '../data/megillah/lessons.ts'
import { lessonSummaries, dafPoints } from '../data/megillah/summaries.ts'
import { tosafotFor, type Tosafot } from '../data/megillah/tosafot.ts'
import type { Cursor } from '../room/protocol.ts'
import { toggle, type Change, type FocusSize, type Progress } from '../utils/state.ts'
import { DictionaryText } from './Passage.tsx'
import type { FocusPlace } from './useStudyFocus.ts'
import { FocusNote } from './FocusNote.tsx'
import { useSourceAudio } from './Reader.tsx'
import { Art } from './FocusArt.tsx'
import { canDock, initialLayout, measureReader, pageOf } from './focusPagination.ts'

type RoomControls = {
  cursor: Cursor
  move: (patch: Partial<Cursor>) => void
  locked: boolean
  host: boolean
  bar: ReactNode
  flag: ReactNode
  visited?: string[]
  audio?: { listen: () => void; playing: boolean; error: string }
  draft: string
  editDraft: (text: string) => void
}

type Props = {
  entry: Entry
  state: Progress
  change: Change
  active: number
  place: RefObject<FocusPlace | null>
  select: (i: number) => void
  go: (id: string) => void
  exit: () => void
  scope: string
  error?: boolean
  tab?: number
  onTabChange?: (tab: number) => void
  initialTosafot?: string
  onTosafotChange?: (id: string) => void
  hint: boolean
  dismissHint: () => void
  room?: RoomControls
}

const tabs = ['ביאור', 'רש״י', 'תוספות', 'מילון']
const layers = ['explanation', 'rashi', 'tosafot', 'dictionary'] as const
const pendingEditor = new Map<string, string>()

// Only explanatory prose is already punctuated. Source texts have their
// own reviewed boundaries, including references that contain periods.
function sentences(text: string) {
  return text.split(/(?<=[.!?])\s+/u)
}

type Line = { title?: string; text: string; original?: boolean }
function paragraphs(entry: Entry, tab: number, t?: Tosafot): Line[] {
  const body = (text: string, title?: string) =>
    sentences(text).map((text, i) => ({ text, title: i === 0 ? title : undefined }))
  const original = (text: string, title?: string) =>
    commentaryParts(text).map((text, i) => ({
      text,
      original: true,
      title: i === 0 ? title : undefined,
    }))
  if (tab === 1)
    return [
      ...entry.comments.flatMap((c) => original(c)),
      ...(entry.rashiGuide ? body(entry.rashiGuide, 'רש״י בעברית פשוטה') : []),
    ]
  if (tab === 2 && t)
    return [
      ...body(t.summary, t.title),
      ...(t.question ? body(t.question, 'קושיה') : []),
      ...(t.answer ? body(t.answer, 'תירוץ') : []),
      ...(t.insight ? body(t.insight, 'חידוש') : []),
      ...(t.rashi ? body(t.rashi, 'רש״י') : [{ text: 'אין התייחסות ישירה לרש״י' }]),
      ...original(t.text, 'לשון התוספות'),
    ]
  if (tab === 3) return Object.entries(entry.words).map(([title, text]) => ({ title, text }))
  return body(entry.explanation, entry.title)
}

export function FocusReader(props: Props) {
  return createPortal(<FocusedStep key={props.scope + '/' + props.entry.id} {...props} />, document.body)
}

function FocusedStep({
  entry,
  state,
  change,
  active,
  place,
  select,
  go,
  exit,
  scope,
  error,
  tab: preferred,
  onTabChange,
  initialTosafot,
  onTosafotChange,
  hint,
  dismissHint,
  room,
}: Props) {
  const { id, lesson, index } = entry
  const size = state.focusSize ?? 2
  function resize(delta: -1 | 1) {
    const next = size + delta
    if (next >= 0 && next <= 3) change({ focusSize: next as FocusSize })
  }
  const pos = steps.findIndex((s) => s.id === id)
  const next = steps[pos + 1]
  const last = index === lesson.steps.length - 1
  const daf = entry.ref.split('.')[0].slice(0, -1)
  const endDaf = next?.ref.split('.')[0].slice(0, -1) !== daf
  const { turns } = useMemo(() => guideFor(entry), [entry])
  const parts = useMemo(() => sourceParts(entry), [entry])
  const items = useMemo(() => tosafotFor(id), [id])
  const [selected, setComment] = useState(initialTosafot)
  const comment =
    items.find((t) => t.id === (room ? room.cursor.tosafot : selected)) ??
    items.find((t) => t.recommended) ??
    items[0]
  const available = [
    0,
    ...(entry.comments.length ? [1] : []),
    ...(items.length ? [2] : []),
    ...(Object.keys(entry.words).length ? [3] : []),
  ]
  const [localTab, setTab] = useState(preferred ?? 0)
  const chosen = room ? layers.findIndex((layer) => layer === room.cursor.tab) : localTab
  const tab = available.includes(chosen) ? chosen : 0
  const key = tab === 2 ? comment.id : String(tab)
  const lines = useMemo(() => paragraphs(entry, tab, comment), [entry, tab, comment])
  const [resume] = useState(() => {
    const saved = place.current
    return saved?.step === id && saved.scope === scope && saved.turn === active ? saved : null
  })
  const [anchors, setAnchors] = useState<Record<string, number>>(resume?.anchors ?? {})
  const noteAnchor = anchors[key] ?? 0
  function showLine(i: number, k = key) {
    setAnchors((prev) => ({ ...prev, [k]: i }))
  }
  const [term, define] = useState('')
  const [quiz, setQuiz] = useState<Cursor['quiz']>('closed')
  const [summary, end] = useState(false)
  const question = room?.cursor.quiz ?? quiz
  const reading = question === 'closed' && !summary
  const locked = !!room?.locked
  const [extra, paginateExtra] = useState(0)
  const editorKey = scope + '/' + id
  const [editor, edit] = useState(() => (room ? undefined : pendingEditor.get(editorKey)))
  function note(target?: string) {
    if (target) pendingEditor.set(editorKey, target)
    else pendingEditor.delete(editorKey)
    edit(target)
  }
  const [visual, expand] = useState(room?.cursor.tab === 'visual')
  const [folded, fold] = useState(() => {
    try {
      return localStorage.getItem(scope + '.focus.folded') === 'yes'
    } catch {
      return false
    }
  })
  function setFolded(value: boolean) {
    fold(value)
    try {
      localStorage.setItem(scope + '.focus.folded', value ? 'yes' : 'no')
    } catch {
      /* optional device preference */
    }
  }
  const audio = useSourceAudio(entry, !room)
  const speech = room ? room.audio : audio
  const [anchor, locate] = useState(
    () =>
      resume?.anchor ??
      Math.max(
        0,
        parts.findIndex((t) => t.turn === active),
      ),
  )
  const [detail, showDetail] = useState(resume?.layer === key && resume.detail)
  useLayoutEffect(() => {
    if (reading) place.current = { scope, step: id, turn: active, anchor, detail, layer: key, anchors }
  }, [reading, place, scope, id, active, anchor, detail, key, anchors])
  const [layout, arrange] = useState(initialLayout)
  const stage = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number; gloss: boolean } | null>(null)
  const seenTurn = useRef(active)
  const sourcePage = pageOf(layout.source, reading ? anchor : extra)
  const notePage = pageOf(layout.notes, noteAnchor)
  const separate = reading && layout.separate
  const detailOnly = separate && detail
  // The main button also traverses overflow in the default explanation.
  // Optional commentary has a local pager and never advances a study step.
  const lastSource = layout.source.length - 1
  const extraExplanation = reading && tab === 0 && !separate
  const current = detailOnly
    ? layout.source.length + notePage
    : sourcePage + (extraExplanation && sourcePage === lastSource ? notePage : 0)
  const total =
    layout.source.length +
    (separate ? layout.notes.length : extraExplanation ? layout.notes.length - 1 : 0)
  const more = current < total - 1
  const first = layout.source[sourcePage]
  const until = layout.source[sourcePage + 1] ?? Infinity
  const visible = (i: number) => i >= first && i < until
  const turnIndex = parts[anchor]?.turn ?? active
  const canBack = current > 0 || (!locked && (!reading || pos > 0))
  const finished = summary && !next && !more
  const canNext = more || (!locked && (!finished || !!room?.host))
  const partLabel = total > 1 ? 'חלק ' + (current + 1) + ' מתוך ' + total : ''
  const stepLabel = 'שלב ' + (index + 1) + ' מתוך ' + lesson.steps.length
  const summaryData = lessonSummaries[lesson.steps[0].id]
  const complete = lesson.steps.filter((s) => (room?.visited ?? state.done).includes(s.id)).length
  const [draftOpen, openDraft] = useState(false)
  // Navigation can remove the focused word or control, e.g. when starting a
  // quiz. Keep the next arrow key in the reader, without stealing dialog focus.
  useLayoutEffect(() => {
    if (!editor && document.activeElement === document.body)
      document.getElementById('focusTitle')?.focus({ preventScroll: true })
  })
  useLayoutEffect(() => {
    // Remote moves target a semantic turn. Local page changes never call move.
    if (active !== seenTurn.current) {
      seenTurn.current = active
      locate(
        Math.max(
          0,
          parts.findIndex((p) => p.turn === active),
        ),
      )
      showDetail(false)
    }
  }, [active, parts])
  useLayoutEffect(() => {
    if (room) {
      expand(room.cursor.tab === 'visual')
      end(false)
      showDetail(false)
    }
  }, [room?.cursor.tab, room?.cursor.turn, room?.cursor.quiz, room?.locked])
  useLayoutEffect(() => {
    paginateExtra(0)
    openDraft(false)
  }, [question, summary])

  useLayoutEffect(() => {
    const el = stage.current!
    let live = true
    function measure() {
      if (!live || !el.clientHeight) return
      const size = measureReader(el, reading && !folded, tab !== 0)
      if (size.aside && room?.cursor.tab !== 'visual') expand(false)
      arrange((old) => (JSON.stringify(old) === JSON.stringify(size) ? old : size))
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(el)
    // Text-only zoom can change the type without resizing the viewport.
    resize.observe(el.querySelector('.focusRuler')!)
    document.fonts.ready.then(measure)
    document.fonts.addEventListener('loadingdone', measure)
    window.visualViewport?.addEventListener('resize', measure)
    return () => {
      live = false
      resize.disconnect()
      document.fonts.removeEventListener('loadingdone', measure)
      window.visualViewport?.removeEventListener('resize', measure)
    }
  }, [
    entry,
    tab,
    comment,
    question,
    summary,
    folded,
    reading,
    size,
    state.vowels,
    speech?.error,
    room?.locked,
    hint,
  ])

  function layer(to: number, t = comment) {
    if (locked) return
    if (room) room.move({ tab: layers[to], tosafot: to === 2 ? t.id : null, quiz: 'closed' })
    else {
      setTab(to)
      onTabChange?.(to)
      if (to === 2) {
        setComment(t.id)
        onTosafotChange?.(t.id)
      }
    }
    if (to !== 3) define('')
    showDetail(true)
  }
  function showQuestion(value: Cursor['quiz']) {
    if (value === 'answer') learning.action('review_revealed', id)
    if (room) room.move({ quiz: value })
    else setQuiz(value)
  }
  function toSource(i: number) {
    const unit = layout.source[i]
    locate(unit)
    if (!room) {
      seenTurn.current = parts[unit].turn
      select(seenTurn.current)
    }
    showDetail(false)
    if (tab === 0 && i !== lastSource) showLine(0)
  }
  function move(forward: boolean) {
    if (hint) dismissHint()
    if (editor) return
    if (visual) {
      closeArt()
      return
    }
    if (draftOpen) {
      openDraft(false)
      return
    }
    const to = current + (forward ? 1 : -1)
    if (to >= 0 && to < total) {
      if (!reading) paginateExtra(layout.source[to])
      else if (extraExplanation && to >= lastSource && sourcePage === lastSource) {
        showLine(layout.notes[to - lastSource])
      } else if (to >= layout.source.length) {
        showDetail(true)
        showLine(layout.notes[to - layout.source.length])
      } else toSource(to)
      return
    }
    if (locked) return
    if (!forward) {
      if (summary) end(false)
      else if (question !== 'closed') showQuestion('closed')
      else if (pos) go(steps[pos - 1].id)
    } else if (summary) {
      if (next) go(next.id)
      else if (room?.host) go('')
      else exit()
    } else if (reading) showQuestion('question')
    else if (last) end(true)
    else if (next) go(next.id)
  }
  function pageNotes(delta: number) {
    const line = layout.notes[notePage + delta]
    if (line !== undefined) showLine(line)
  }
  function closeArt() {
    if (visual) {
      expand(false)
      if (room?.cursor.tab === 'visual' && !locked) layer(0)
    } else setFolded(true)
  }
  function openArt() {
    setFolded(false)
    expand(!stage.current || !canDock(stage.current))
  }

  const pageTitle = summary ? 'סיכום הסוגיה' : reading ? lesson.title : 'שאלת חזרה'
  const nextLabel =
    more || reading || (!summary && last) ? 'המשך' : finished ? 'סיום השיעור' : 'לשלב הבא'
  const marked = state.done.includes(id)
  const unclear = state.unclear.includes(id)
  const saved = state.saved.includes(id)
  const content: ReactNode[] = summary
    ? [
        <h2>
          <BookOpen aria-hidden="true" />
          סיכום הסוגיה
        </h2>,
        <p>
          {room ? 'נלמדו' : 'הושלמו'} {complete} מתוך {lesson.steps.length} שלבים
        </p>,
        <p>
          <b>השאלה</b> {summaryData.question}
        </p>,
        <p>
          <b>המסקנה</b> {summaryData.conclusion}
        </p>,
        <p>
          <b>מצב הדיון</b> {summaryData.open}
        </p>,
        ...(endDaf
          ? dafPoints[daf].map((s, i) => (
              <p>
                <b>
                  {i ? '' : 'סיכום הדף '}
                  {i + 1}.{' '}
                </b>
                {s}
              </p>
            ))
          : []),
        <p>{next ? 'הסוגיה הבאה · ' + next.lesson.title : 'הגעת לסוף החומר הזמין במסכת מגילה.'}</p>,
      ]
    : [
        <h2>
          <CircleHelp aria-hidden="true" />
          שאלת חזרה
        </h2>,
        <>
          <div className="focusRecall" aria-label="מתוך המקור">
            {state.vowels ? entry.text : plain(entry.text)}
          </div>
          <p className="focusQuestion">{entry.question}</p>
        </>,
        ...(room
          ? [
              <button className="focusChip" onClick={() => openDraft(true)}>
                טיוטה פרטית
              </button>,
            ]
          : []),
        ...(question === 'answer' ? [<p>{entry.answer}</p>] : []),
        <div className="focusQuizTools">
          {!locked && (
            <button
              className="focusChip"
              onClick={() => showQuestion(question === 'question' ? 'answer' : 'question')}
            >
              {question === 'answer' ? 'הסתרת התשובה' : 'גילוי התשובה'}
            </button>
          )}
          {!room && (
            <button
              aria-pressed={state.review.includes(id)}
              onClick={() => change({ review: toggle(state.review, id) })}
            >
              <RotateCcw aria-hidden="true" />
              סימון לחזרה
            </button>
          )}
        </div>,
        ...(!locked ? [<small>אפשר להמשיך גם בלי לענות</small>] : []),
      ]
  return (
    <main
      className={'focusReader' + (room ? ' roomFocusStage' : '')}
      data-size={size}
      data-step={id}
      data-part={current + 1}
      dir="rtl"
      aria-label="מצב לימוד"
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.nativeEvent.isComposing) return
        const target = e.target as HTMLElement
        if (target.closest('dialog,textarea,input,select,[contenteditable]')) return
        if (visual || draftOpen) {
          if (e.key === 'Escape') {
            e.preventDefault()
            if (draftOpen) openDraft(false)
            else closeArt()
          }
          return
        }
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== ' ') return
        if (e.key === ' ' && target.closest('button')) return
        e.preventDefault()
        const direction = e.key === 'ArrowRight' ? -1 : 1
        if (target.closest('[role="tablist"]') && !locked) {
          const i = available.indexOf(tab)
          const to = available[(i + direction + available.length) % available.length]
          layer(to)
          document.getElementById('focusTab' + to)?.focus({ preventScroll: true })
        } else if (target.closest('.focusPager')) pageNotes(direction)
        else move(direction > 0)
      }}
      onTouchStart={(e) => {
        const t = e.touches[0]
        touch.current =
          e.touches.length === 1 &&
          t.clientX > 22 &&
          t.clientX < innerWidth - 22 &&
          !(e.target as HTMLElement).closest('textarea,dialog,select,input,.focusArt')
            ? { x: t.clientX, y: t.clientY, gloss: !!(e.target as HTMLElement).closest('.focusGloss') }
            : null
      }}
      onTouchEnd={(e) => {
        const a = touch.current,
          t = e.changedTouches[0]
        touch.current = null
        if (!a || !t || window.getSelection()?.toString()) return
        const dx = t.clientX - a.x
        if (Math.abs(dx) < 50 || Math.abs(dx) < 1.5 * Math.abs(t.clientY - a.y)) return
        if (a.gloss && !separate && layout.notes.length > 1) pageNotes(dx < 0 ? 1 : -1)
        else move(dx < 0)
      }}
    >
      <div className="focusHead">
        <div className="focusHeading">
          <div className="focusMeta">
            <span>מגילה {pageName(entry.ref)}</span>
            <span>{stepLabel}</span>
            {partLabel && <span className="focusCount">{partLabel}</span>}
          </div>
          <h1 tabIndex={-1} id="focusTitle">
            {lesson.title}
          </h1>
        </div>
        <div className="focusSize" role="group" aria-label="גודל טקסט">
          <button
            aria-label="הקטנת טקסט"
            title="הקטנת טקסט"
            disabled={size === 0}
            onClick={() => resize(-1)}
          >
            א<Minus aria-hidden="true" />
          </button>
          <span role="status" aria-live="polite" aria-atomic="true">
            <span className="focusAnnounce">גודל טקסט {size + 1} מתוך 4</span>
            {[0, 1, 2, 3].map((n) => (
              <i key={n} data-on={n <= size} aria-hidden="true" />
            ))}
          </span>
          <button
            aria-label="הגדלת טקסט"
            title="הגדלת טקסט"
            disabled={size === 3}
            onClick={() => resize(1)}
          >
            א<Plus aria-hidden="true" />
          </button>
        </div>
        <button className="focusExit" onClick={exit} aria-label="יציאה ממצב לימוד">
          <Minimize2 aria-hidden="true" />
          <span>יציאה</span>
        </button>
        <div className="focusMeter" aria-hidden="true">
          <i style={{ width: ((index + 1) / lesson.steps.length) * 100 + '%' }} />
        </div>
      </div>
      {hint && (
        <div className="focusHint" role="status">
          החלקה או חצים למעבר, <bdi>Esc</bdi> ליציאה
        </div>
      )}
      <div className="focusAnnounce" aria-live="polite" aria-atomic="true">
        מצב לימוד, {pageTitle}, {stepLabel} {partLabel}
      </div>
      <div
        className="focusStage"
        ref={stage}
        data-split={layout.split}
        data-separate={separate}
        data-aside={layout.aside}
      >
        <span className="focusRuler" aria-hidden="true" />
        <div className="focusSheet" inert={visual || draftOpen}>
          <section
            className={'focusPaper' + (!reading ? ' focusQuiz' : '')}
            hidden={detailOnly}
            aria-label={reading ? 'לשון הגמרא' : pageTitle}
          >
            {reading ? (
              <>
                <div className="focusTools">
                  <strong>
                    <ScrollText aria-hidden="true" />
                    מקור
                  </strong>
                  {speech && (
                    <button
                      onClick={speech.listen}
                      aria-pressed={speech.playing}
                      aria-label={speech.playing ? 'עצירת ההקראה' : 'הקראת המקור'}
                    >
                      {speech.playing ? <Square /> : <Volume2 />}
                    </button>
                  )}
                  {!room && (
                    <>
                      <button
                        onClick={() => note(id)}
                        aria-pressed={!!state.notes[id]}
                        aria-label="הערה אישית"
                      >
                        <SquarePen />
                      </button>
                      <button
                        onClick={() => change({ saved: toggle(state.saved, id) })}
                        aria-pressed={saved}
                        aria-label="סימנייה"
                      >
                        <Bookmark fill={saved ? 'currentColor' : 'none'} />
                      </button>
                    </>
                  )}
                  <button
                    className="focusOpenSmall"
                    aria-label="פתיחת המחשה"
                    onClick={openArt}
                    aria-expanded={visual}
                  >
                    <Image aria-hidden="true" />
                    <span>המחשה</span>
                  </button>
                </div>
                {speech?.error && <div role="status">{speech.error}</div>}
                {parts.map((piece, i) => {
                  const turn = turns[piece.turn]
                  const here = turnIndex === piece.turn
                  return (
                    <div
                      key={i}
                      data-piece={i}
                      hidden={!visible(i)}
                      className="focusPiece"
                      data-join={piece.join}
                      data-continue={piece.continuation}
                      data-active={here}
                    >
                      <div className="focusVoice">
                        {piece.continuation && (
                          <b className="focusContinues">המשך דברי {turn.speaker}</b>
                        )}
                        {!piece.continuation && (
                          <button
                            disabled={locked || parts.length === 1}
                            onClick={() => {
                              locate(i)
                              select(piece.turn)
                            }}
                            aria-pressed={here}
                          >
                            {turn.speaker}
                          </button>
                        )}
                        <span>{turnKinds[turn.kind]}</span>
                      </div>
                      <div
                        className="source"
                        onClick={(e) => {
                          if (
                            !(e.target as HTMLElement).closest('button') &&
                            !window.getSelection()?.toString() &&
                            !locked
                          ) {
                            locate(i)
                            select(piece.turn)
                          }
                        }}
                      >
                        <DictionaryText
                          entry={entry}
                          text={piece.text}
                          vowels={state.vowels}
                          choose={(word) => {
                            if (locked) return
                            define(word)
                            layer(3)
                            showLine(Object.keys(entry.words).indexOf(word), '3')
                          }}
                          word={term}
                        />
                      </div>
                    </div>
                  )
                })}
              </>
            ) : (
              content.map((node, i) => (
                <div key={i} data-piece={i} hidden={!visible(i)}>
                  {node}
                </div>
              ))
            )}
          </section>
          {reading && (
            <section className="focusGloss" aria-label="שכבות לימוד" hidden={separate && !detailOnly}>
              <div className="focusLayers">
                <div role="tablist" aria-label="פירושים">
                  {available.map((n) => (
                    <button
                      role="tab"
                      key={n}
                      id={'focusTab' + n}
                      aria-selected={tab === n}
                      aria-controls="focusExplanation"
                      disabled={locked}
                      tabIndex={tab === n ? 0 : -1}
                      onClick={() => layer(n)}
                    >
                      {tabs[n]}
                    </button>
                  ))}
                </div>
                <div
                  className="focusPager"
                  aria-label={'חלק ' + (notePage + 1) + ' מתוך ' + layout.notes.length + ' בפירוש'}
                  aria-hidden={layout.notes.length <= 1 || separate}
                  style={{ visibility: layout.notes.length > 1 && !separate ? 'visible' : 'hidden' }}
                >
                  <button
                    disabled={!notePage}
                    onClick={() => pageNotes(-1)}
                    aria-label="לחלק הקודם בפירוש"
                  >
                    <ChevronRight />
                  </button>
                  <bdi role="status">
                    {notePage + 1}/{layout.notes.length}
                  </bdi>
                  <button
                    disabled={notePage + 1 >= layout.notes.length}
                    onClick={() => pageNotes(1)}
                    aria-label="לחלק הבא בפירוש"
                  >
                    <ChevronLeft />
                  </button>
                </div>
              </div>
              {tab === 2 && (
                <div className="focusTosafot">
                  <select
                    aria-label="בחירת פירוש תוספות"
                    value={comment.id}
                    disabled={locked}
                    onChange={(e) =>
                      layer(
                        2,
                        items.find((t) => t.id === e.target.value),
                      )
                    }
                  >
                    {items.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  {!room && <CommentTools item={comment} state={state} change={change} note={note} />}
                </div>
              )}
              <div role="tabpanel" id="focusExplanation" aria-labelledby={'focusTab' + tab}>
                {lines.map(({ text, title, original }, i) => (
                  <div
                    key={i}
                    data-piece={i}
                    className="focusLine"
                    hidden={i < layout.notes[notePage] || i >= (layout.notes[notePage + 1] ?? Infinity)}
                    data-original={!!original}
                    data-term={!!term && term === title}
                  >
                    {title && <strong>{title} </strong>}
                    {text}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
        {reading && (layout.aside || visual) && (
          <Art entry={entry} turn={turnIndex} full={visual} close={closeArt} />
        )}
        {draftOpen && room && (
          <div className="focusDraft">
            <label htmlFor="focusAnswer">טיוטה פרטית לשיעור הזה בלבד</label>
            <textarea
              autoFocus
              id="focusAnswer"
              value={room.draft}
              onChange={(e) => room.editDraft(e.target.value)}
            />
            <button className="focusChip" onClick={() => openDraft(false)}>
              חזרה לשאלה
            </button>
          </div>
        )}
      </div>
      {room?.bar}
      <nav className="focusNav" aria-label="פעולות הלימוד">
        <button
          disabled={!canBack}
          className="focusPrevious"
          aria-label="הקודם"
          onClick={() => move(false)}
        >
          <ArrowRight />
          <span>הקודם</span>
        </button>
        {room ? (
          room.flag
        ) : (
          <>
            <button
              aria-pressed={unclear}
              aria-label="לא הבנתי"
              onClick={() => change({ unclear: toggle(state.unclear, id) })}
            >
              <MessageCircleQuestion />
              <span>לא הבנתי</span>
            </button>
            <button
              aria-pressed={marked}
              aria-label="הושלם"
              onClick={() => change({ done: toggle(state.done, id) })}
            >
              <CheckCircle2 />
              <span>הושלם</span>
            </button>
          </>
        )}
        {canNext && (
          <button className="focusNext" onClick={() => move(true)}>
            {nextLabel}
            <ArrowLeft aria-hidden="true" />
          </button>
        )}
        {finished && !room && (
          <button className="focusNext" onClick={exit}>
            יציאה
            <Minimize2 />
          </button>
        )}
      </nav>
      {editor && (
        <FocusNote
          scope={scope}
          id={editor}
          state={state}
          change={change}
          error={error}
          close={() => note()}
        />
      )}
    </main>
  )
}

function CommentTools({
  item: { id },
  state,
  change,
  note,
}: {
  item: Tosafot
  state: Progress
  change: Change
  note: (id: string) => void
}) {
  return (
    <>
      <button
        aria-label="למדתי את הפירוש"
        aria-pressed={state.tosafotDone.includes(id)}
        onClick={() => change({ tosafotDone: toggle(state.tosafotDone, id) })}
      >
        <Check />
      </button>
      <button
        aria-label="סימון הפירוש בכוכב"
        aria-pressed={!!state.tosafotStarred?.includes(id)}
        onClick={() => change({ tosafotStarred: toggle(state.tosafotStarred ?? [], id) })}
      >
        <Star />
      </button>
      <button
        aria-label="לא הבנתי את הפירוש"
        aria-pressed={state.tosafotUnclear.includes(id)}
        onClick={() => change({ tosafotUnclear: toggle(state.tosafotUnclear, id) })}
      >
        <MessageCircleQuestion />
      </button>
      <button aria-label="הערה לתוספות" aria-pressed={!!state.tosafotNotes[id]} onClick={() => note(id)}>
        <SquarePen />
      </button>
    </>
  )
}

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
  BookOpen,
  ScrollText,
} from 'lucide-react'
import { guideFor, turnKinds } from '../data/megillah/dialogue.ts'
import { sourceParts, commentaryParts } from '../data/megillah/focusBreaks.ts'
import { focusPhrases } from '../data/megillah/focusPhrases.ts'
import { FocusFlow, indexBlocks } from './FocusFlow.tsx'
import { steps, pageName, type Entry } from '../data/megillah/lessons.ts'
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

type Line = {
  title?: string
  text: string
  original?: boolean
  kind?: 'question' | 'answer' | 'controls' | 'draft' | 'hint'
}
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
  const summaryData = lessonSummaries[lesson.steps[0].id]
  const hasSource = !!entry.text.trim()
  const turns = useMemo(
    () => (hasSource ? guideFor(entry).turns : [{ speaker: 'הקשר הסוגיה', kind: 'inquiry' as const }]),
    [entry, hasSource],
  )
  const parts = useMemo(() => {
    const units = hasSource
      ? sourceParts(entry)
      : [{ text: summaryData.question || lesson.title, turn: 0, continuation: false }]
    return indexBlocks(units, (part) => (hasSource ? focusPhrases(entry, part) : part.text.split(' ')))
  }, [entry, hasSource, lesson, summaryData])
  const turnStart = (turn: number) => parts.find((p) => p.block.turn === turn)?.start ?? 0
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
  const lines = useMemo(() => {
    const body = paragraphs(entry, tab, comment).filter((line) => line.text.trim())
    return body.length ? body : [{ title: 'הקשר הסוגיה', text: summaryData.conclusion || lesson.title }]
  }, [entry, tab, comment, lesson, summaryData])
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
  const [anchor, locate] = useState(() => resume?.anchor ?? turnStart(active))
  useLayoutEffect(() => {
    if (reading) place.current = { scope, step: id, turn: active, anchor, anchors }
  }, [reading, place, scope, id, active, anchor, anchors])
  const [layout, arrange] = useState(initialLayout)
  const stage = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number; gloss: boolean } | null>(null)
  const seenTurn = useRef(active)
  const sourcePage = pageOf(layout.source, anchor)
  const notePage = pageOf(layout.notes, reading ? noteAnchor : extra)
  const lastSource = layout.source.length - 1
  // Both panels are always present. The main action finishes the source
  // and its explanation, while optional layers can be paged independently.
  const current = !reading
    ? notePage
    : sourcePage + (tab === 0 && sourcePage === lastSource ? notePage : 0)
  const total = (!reading ? 0 : lastSource) + (!reading || tab === 0 ? layout.notes.length : 1)
  const more = current < total - 1
  const turnIndex =
    parts[
      pageOf(
        parts.map((p) => p.start),
        anchor,
      )
    ]?.block.turn ?? active
  const canBack = current > 0 || (!locked && (!reading || pos > 0))
  const finished = summary && !next && !more
  const canNext = more || (!locked && (!finished || !!room?.host))
  const partLabel = total > 1 ? 'חלק ' + (current + 1) + ' מתוך ' + total : ''
  const stepLabel = 'שלב ' + (index + 1) + ' מתוך ' + lesson.steps.length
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
      locate(turnStart(active))
    }
  }, [active, parts])
  useLayoutEffect(() => {
    if (room) {
      expand(room.cursor.tab === 'visual')
      end(false)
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
      const size = measureReader(el, !folded)
      if (size.aside && room?.cursor.tab !== 'visual') expand(false)
      arrange((old) => (JSON.stringify(old) === JSON.stringify(size) ? old : size))
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(el)
    for (const body of el.querySelectorAll('.focusBody')) resize.observe(body)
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
    room?.cursor.tab,
    hint,
  ])

  function layer(to: number, t = comment) {
    if (locked || !available.includes(to)) return
    end(false)
    if (room) room.move({ tab: layers[to], tosafot: to === 2 ? t.id : null, quiz: 'closed' })
    else {
      setQuiz('closed')
      setTab(to)
      onTabChange?.(to)
      if (to === 2) {
        setComment(t.id)
        onTosafotChange?.(t.id)
      }
    }
    if (to !== 3) define('')
  }
  function showQuestion(value: Cursor['quiz']) {
    if (value === 'answer') learning.action('review_revealed', id)
    if (room) room.move({ quiz: value })
    else setQuiz(value)
  }
  function toSource(i: number, resetNotes = false) {
    const unit = layout.source[i]
    if (unit === undefined) return
    locate(unit)
    if (!room) {
      seenTurn.current =
        parts[
          pageOf(
            parts.map((p) => p.start),
            unit,
          )
        ].block.turn
      select(seenTurn.current)
    }
    if (resetNotes && tab === 0 && i !== lastSource) showLine(0)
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
      if (!reading) paginateExtra(layout.notes[to])
      else if (tab === 0 && to >= lastSource && sourcePage === lastSource)
        showLine(layout.notes[to - lastSource])
      else toSource(to, true)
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
    if (line !== undefined) {
      if (reading) showLine(line)
      else paginateExtra(line)
    }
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
  const review: Line[] = summary
    ? [
        {
          text: (room ? 'נלמדו' : 'הושלמו') + ' ' + complete + ' מתוך ' + lesson.steps.length + ' שלבים',
        },
        { title: 'השאלה', text: summaryData.question },
        { title: 'המסקנה', text: summaryData.conclusion },
        { title: 'מצב הדיון', text: summaryData.open },
        ...(endDaf
          ? dafPoints[daf].map((text, i) => ({ title: (i ? '' : 'סיכום הדף ') + (i + 1) + '.', text }))
          : []),
        { text: next ? 'הסוגיה הבאה · ' + next.lesson.title : 'הגעת לסוף החומר הזמין במסכת מגילה.' },
      ]
    : [
        { kind: 'question', text: entry.question },
        ...(room ? [{ kind: 'draft' as const, text: 'טיוטה פרטית' }] : []),
        ...(question === 'answer' ? [{ kind: 'answer' as const, text: entry.answer }] : []),
        ...(!locked
          ? [
              { kind: 'controls' as const, text: ' ' },
              { kind: 'hint' as const, text: 'אפשר להמשיך גם בלי לענות' },
            ]
          : []),
      ]
  const notes = indexBlocks<Line>(reading ? lines : review, (line) =>
    line.kind === 'controls' || line.kind === 'draft' ? [line.text] : line.text.split(' '),
  )
  const reviewTools = (
    <div className="focusQuizTools">
      <button
        className="focusChip"
        onClick={() => showQuestion(question === 'question' ? 'answer' : 'question')}
      >
        {question === 'answer' ? 'הסתרת התשובה' : 'גילוי התשובה'}
      </button>
      {!room && (
        <button
          aria-pressed={state.review.includes(id)}
          onClick={() => change({ review: toggle(state.review, id) })}
        >
          <RotateCcw aria-hidden="true" />
          סימון לחזרה
        </button>
      )}
    </div>
  )
  const reviewTitle = summary ? 'סיכום הסוגיה' : 'שאלת חזרה'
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
        } else if (target.closest('.sourceCount')) toSource(sourcePage + direction)
        else if (target.closest('.focusPager')) pageNotes(direction)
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
        if (a.gloss && layout.notes.length > 1) pageNotes(dx < 0 ? 1 : -1)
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
      <div className="focusStage" ref={stage} data-aside={layout.aside}>
        <span className="focusRuler" aria-hidden="true" />
        <div className="focusSheet" inert={visual || draftOpen}>
          <section className="focusPaper" aria-label={hasSource ? 'לשון הגמרא' : 'הקשר הסוגיה'}>
            <div className="focusTools" data-multiple={layout.source.length > 1}>
              <strong>
                <ScrollText aria-hidden="true" />
                <span>{hasSource ? 'מקור' : 'הקשר'}</span>
                {layout.source.length > 1 && (
                  <span className="sourceCount">
                    <button
                      disabled={!sourcePage}
                      onClick={() => toSource(sourcePage - 1)}
                      aria-label="לחלק הקודם במקור"
                    >
                      <ChevronRight />
                    </button>
                    <bdi role="status">
                      חלק {sourcePage + 1} מתוך {layout.source.length}
                    </bdi>
                    <button
                      disabled={sourcePage === lastSource}
                      onClick={() => toSource(sourcePage + 1)}
                      aria-label="לחלק הבא במקור"
                    >
                      <ChevronLeft />
                    </button>
                  </span>
                )}
              </strong>
              {hasSource && speech && (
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
            <FocusFlow blocks={parts} pages={layout.source} page={sourcePage}>
              {(piece, i, continued, content, probe) => {
                const turn = turns[piece.turn]
                const here = turnIndex === piece.turn
                return (
                  <div
                    key={i}
                    data-start={i}
                    data-piece={probe ? undefined : i}
                    className="focusPiece"
                    data-join={piece.join}
                    data-continue={piece.continuation || continued}
                    data-active={here}
                  >
                    <div className="focusVoice">
                      {(probe || piece.continuation || continued) && (
                        <b className="focusContinues">המשך דברי {turn.speaker}</b>
                      )}
                      {!piece.continuation && !continued && (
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
                      {content((text) => (
                        <DictionaryText
                          entry={entry}
                          text={text}
                          vowels={state.vowels}
                          choose={(word) => {
                            if (locked) return
                            define(word)
                            layer(3)
                            const terms = indexBlocks(paragraphs(entry, 3), (line) =>
                              line.text.split(' '),
                            )
                            showLine(terms.find((t) => t.block.title === word)?.start ?? 0, '3')
                          }}
                          word={term}
                        />
                      ))}
                    </div>
                  </div>
                )
              }}
            </FocusFlow>
          </section>
          <section className="focusGloss" aria-label="שכבות לימוד">
            <div className="focusLayers">
              <div role="tablist" aria-label="פירושים">
                {tabs.map((name, n) => (
                  <button
                    role="tab"
                    key={n}
                    id={'focusTab' + n}
                    aria-selected={reading && tab === n}
                    aria-controls="focusExplanation"
                    disabled={locked || !available.includes(n)}
                    data-missing={!available.includes(n)}
                    tabIndex={tab === n ? 0 : -1}
                    onClick={() => layer(n)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div
                className="focusPager"
                aria-label={'חלק ' + (notePage + 1) + ' מתוך ' + layout.notes.length + ' בפירוש'}
                aria-hidden={layout.notes.length <= 1}
                style={{ visibility: layout.notes.length > 1 ? 'visible' : 'hidden' }}
              >
                <button
                  disabled={!notePage}
                  onClick={() => pageNotes(-1)}
                  aria-label="לחלק הקודם בפירוש"
                >
                  <ChevronRight />
                </button>
                <bdi role="status">
                  חלק {notePage + 1} מתוך {layout.notes.length}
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
            {reading && tab === 2 && (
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
            <div
              className={reading ? 'focusExplanation' : 'focusQuiz'}
              role="tabpanel"
              id="focusExplanation"
              aria-labelledby={reading ? 'focusTab' + tab : 'reviewTitle'}
            >
              {!reading && (
                <h2 id="reviewTitle">
                  {summary ? <BookOpen aria-hidden="true" /> : <CircleHelp aria-hidden="true" />}
                  {reviewTitle}
                </h2>
              )}
              <FocusFlow blocks={notes} pages={layout.notes} page={notePage}>
                {(line, i, continued, content, probe) => {
                  const attrs = { 'data-start': i, 'data-piece': probe ? undefined : i }
                  const text = (
                    <>
                      {!continued && line.title && <strong>{line.title} </strong>}
                      {content()}
                    </>
                  )
                  if (reading)
                    return (
                      <div
                        key={i}
                        {...attrs}
                        className="focusLine"
                        data-original={!!line.original}
                        data-term={!!term && term === line.title}
                      >
                        {text}
                      </div>
                    )
                  if (line.kind === 'controls')
                    return (
                      <div key={i} {...attrs}>
                        {reviewTools}
                      </div>
                    )
                  if (line.kind === 'draft')
                    return (
                      <div key={i} {...attrs}>
                        <button className="focusChip" onClick={() => openDraft(true)}>
                          {line.text}
                        </button>
                      </div>
                    )
                  if (line.kind === 'hint')
                    return (
                      <div key={i} {...attrs}>
                        <small>{text}</small>
                      </div>
                    )
                  return (
                    <p
                      key={i}
                      {...attrs}
                      className={
                        line.kind === 'question'
                          ? 'focusQuestion'
                          : line.kind === 'answer'
                            ? 'focusAnswer'
                            : ''
                      }
                    >
                      {text}
                    </p>
                  )
                }}
              </FocusFlow>
            </div>
          </section>
        </div>
        {(layout.aside || visual) && (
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

import { learning } from '../learning.ts'
import { useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  SquarePen,
  BookOpen,
  BookMarked,
  Library,
  Lightbulb,
  ChevronDown,
  Languages,
  CircleHelp,
  ExternalLink,
  RotateCcw,
  Check,
  LibraryBig,
  PanelTopOpen,
  ArrowUpLeft,
  Scroll,
  Volume2,
  Square,
  Quote,
  NotebookText,
} from 'lucide-react'
import { sourceUrl, type Entry } from '../data/megillah/lessons.ts'
import { TosafotPanel } from './TosafotPanel.tsx'
import { tosafotFor } from '../data/megillah/tosafot.ts'
import { ShareButton } from './Share.tsx'
import { Passage } from './Passage.tsx'
import { Visuals } from './Visuals.tsx'
import { guideFor } from '../data/megillah/dialogue.ts'
import { toggle, type Progress, type Change } from '../utils/state.ts'

const tabs = [
  ['ביאור', BookOpen],
  ['רש״י', Quote],
  ['תוספות', Library],
  ['מילון', NotebookText],
] as const
const cardIcons = [Lightbulb, BookMarked, Library, Languages]

export function useSourceAudio(entry: Entry, visible: boolean) {
  const current = useRef<SpeechSynthesisUtterance | null>(null)
  const [playing, play] = useState(false)
  const [error, report] = useState('')
  function stop() {
    if (current.current) {
      current.current = null
      window.speechSynthesis.cancel()
    }
    play(false)
    report('')
  }
  useEffect(() => stop, [entry, visible])
  function listen() {
    if (playing) return stop()
    const engine = window.speechSynthesis
    if (!engine || !window.SpeechSynthesisUtterance) {
      report('הדפדפן הזה אינו תומך בהקראה.')
      return
    }
    const voices = engine.getVoices()
    const hebrew = voices.find((v) => /^(he|iw)(-|_|$)/i.test(v.lang))
    if (voices.length && !hebrew) {
      report('לא נמצא קול בעברית. אפשר להוסיף קול עברי בהגדרות ההקראה של המכשיר.')
      return
    }
    const text = [entry.before, entry.text, entry.after].filter(Boolean).join(' ')
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'he-IL'
    if (hebrew) utterance.voice = hebrew
    utterance.rate = 0.9
    current.current = utterance
    const finish = (failed: boolean) => {
      if (current.current !== utterance) return
      current.current = null
      play(false)
      if (failed) report('ההקראה לא זמינה כעת. כדאי לבדוק שהותקן קול בעברית במכשיר.')
    }
    utterance.onend = () => finish(false)
    utterance.onerror = () => finish(true)
    report('')
    play(true)
    try {
      engine.speak(utterance)
    } catch {
      finish(true)
    }
  }
  return { listen, playing, error }
}

function Engraving() {
  return (
    <div className="paperEngraving" aria-hidden="true">
      <svg viewBox="0 0 100 20" fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M3 14q10-1 15-5c8-6 11 7 4 5-5-2 1-10 7-7l7 5M97 14q-10-1-15-5c-8-6-11 7-4 5 5-2-1-10-7-7l-7 5" />
        <path d="M12 12q3-7 7-6-2 5-7 6Zm76 0q-3-7-7-6 2 5 7 6Z" />
        <path d="M50 6q-4-4-10-3l-2 12q6-1 12 2 6-3 12-2L60 3q-6-1-10 3v11M42 5l-1 8q5 0 7 2m10-10 1 8q-5 0-7 2" />
      </svg>
    </div>
  )
}

export function Reader({
  entry,
  state,
  change,
  note,
  share,
  origin,
  active,
  select,
  more,
  compact,
  visible = true,
  tab,
  onTabChange,
  initialTosafot,
  goTosafot,
}: {
  entry: Entry
  state: Progress
  change: Change
  note: () => void
  share: () => void
  origin: () => void
  active: number
  select: (index: number) => void
  more: (name: string) => void
  compact: boolean
  visible?: boolean
  tab: number
  onTabChange: (tab: number) => void
  initialTosafot?: string
  goTosafot: (id: string) => void
}) {
  const dictionary = useRef<HTMLButtonElement>(null)
  const [aids, revealAids] = useState(!!initialTosafot)
  const guided = !state.mode || state.mode === 'guided'
  const quiet = state.mode === 'independent' && !aids
  const multiple = guideFor(entry).turns.length > 1
  const [quiz, setQuiz] = useState(false),
    [reveal, answer] = useState(false)
  const { id, comments, rashiGuide, words } = entry
  const audio = useSourceAudio(entry, visible)
  const audioLabel = audio.playing ? 'עצירת ההקראה' : 'הקראת המקור'
  const total = tosafotFor(id).length
  const CardIcon = cardIcons[tab]
  const briefTerms = Object.entries(words)
    .filter(([word, meaning]) => word.length + meaning.length <= 30)
    .slice(0, 2)
  const { saved, notes, review, explain, vowels } = state
  const starred = saved.includes(id),
    flagged = review.includes(id)
  const showTab = (i: number) => {
    onTabChange(i)
    change({ explain: true })
  }
  return (
    <article className="card reader">
      <section className="sourcePaper" aria-label="לשון הגמרא">
        {[0, 1].map((i) => (
          <svg
            key={i}
            className="paperCorner"
            viewBox="0 0 48 48"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path d="M1 2C45 4 11 29 25 23S28 3 15 5M46 47C44 3 19 37 25 23S45 20 43 33M7 2Q11 13 21 13Q18 5 7 2ZM46 41Q35 37 35 27Q43 30 46 41Z" />
          </svg>
        ))}
        <div className="row cardTop">
          <h2>
            <Scroll aria-hidden="true" />
            מקור
          </h2>
          <div className="tools flex">
            <button
              className="icon sourceAudio"
              onClick={audio.listen}
              aria-label={audioLabel}
              aria-pressed={audio.playing}
              title={audioLabel}
            >
              {audio.playing ? <Square /> : <Volume2 />}
            </button>
            <ShareButton onClick={share} />
            <button
              className="icon"
              data-active={!!notes[id]}
              title={notes[id] ? 'עריכת הערה' : 'הוספת הערה'}
              aria-label="הערה אישית"
              onClick={note}
            >
              <SquarePen />
            </button>
            <button
              className="icon"
              title={starred ? 'הסרת סימנייה' : 'הוספת סימנייה'}
              aria-label="סימנייה"
              aria-pressed={starred}
              onClick={() => change({ saved: toggle(saved, id) })}
            >
              <Bookmark fill={starred ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
        {audio.error && (
          <p role="status" className="sourceAudioError">
            {audio.error}
          </p>
        )}
        <Passage
          key={quiet ? 'quiet' : (state.mode ?? 'guided')}
          entry={entry}
          vowels={vowels}
          active={active}
          select={select}
          origin={origin}
          more={more}
          quiet={quiet}
          showReason={guided && explain}
          numbered
        />
        <Engraving />
      </section>
      {state.mode === 'independent' && (
        <button className="secondary aidsToggle" aria-expanded={aids} onClick={() => revealAids(!aids)}>
          <PanelTopOpen />
          {aids ? 'חזרה לקריאה עצמאית' : 'הצגת כלי הלימוד'}
        </button>
      )}
      {!quiet && (
        <>
          <div className="tabs" role="group" aria-label="שכבות לימוד">
            {tabs.map(([name, Icon], i) => (
              <button
                key={name}
                ref={i === 3 ? dictionary : undefined}
                className={i === 2 && total ? 'hasTosafot' : undefined}
                aria-label={name}
                aria-description={i === 2 ? 'העמקה אופציונלית · ' + total + ' פירושים לקטע' : undefined}
                aria-pressed={explain && tab === i}
                onClick={() => showTab(i)}
              >
                <Icon />
                {name}
                {i === 2 && total > 0 && (
                  <span aria-hidden="true" className="commentCount" data-count={total} />
                )}
              </button>
            ))}
            <button
              className={'icon fold ' + (!explain ? 'up' : '')}
              title={explain ? 'הסתרת ביאורים' : 'הצגת ביאורים'}
              aria-label={explain ? 'הסתרת ביאורים' : 'הצגת ביאורים'}
              aria-expanded={explain}
              onClick={() => change({ explain: !explain })}
            >
              <ChevronDown />
            </button>
          </div>
          {explain && (
            <div className="commentary">
              <div className="layerHeading row">
                <h2>
                  <CardIcon aria-hidden="true" />
                  <span>{tabs[tab][0]}</span>
                </h2>
                <button
                  className="topicLibrary"
                  onClick={() => more('')}
                  aria-label="מושגי הדף"
                  title="חכמים ומושגי הדף"
                >
                  <LibraryBig />
                  מושגי הדף
                </button>
              </div>
              {tab === 0 ? (
                <>
                  {!guided && multiple && (
                    <p className="plainSummary" aria-live="polite">
                      {guideFor(entry).turns[active].summary}
                    </p>
                  )}
                  <p className="explanationBody">
                    <strong>{entry.title}</strong> — {entry.explanation}
                  </p>
                  {!!briefTerms.length && (
                    <div className="briefTerms">
                      {briefTerms.map(([word, meaning]) => (
                        <button
                          key={word}
                          onClick={() => {
                            showTab(3)
                            dictionary.current?.focus()
                          }}
                          title="למילון הקטע"
                        >
                          <Languages />
                          <span>
                            <b>{word}</b> — {meaning}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : tab === 1 ? (
                comments.length ? (
                  <>
                    <div className="rashi">
                      {comments.map((c) => {
                        const [heading, ...parts] = c.split(' - ')
                        return (
                          <p key={c}>
                            <strong>{heading}</strong>
                            {parts.length ? ' — ' + parts.join(' - ') : ''}
                          </p>
                        )
                      })}
                    </div>
                    <h4>רש״י בעברית פשוטה</h4>
                    <p>{rashiGuide}</p>
                    <a
                      className="link"
                      target="_blank"
                      rel="noreferrer"
                      href={sourceUrl(entry.ref, true)}
                    >
                      רש״י בספריא <ExternalLink />
                    </a>
                  </>
                ) : (
                  <>
                    <p>אין פירוש רש״י נפרד לקטע הזה במהדורת וילנא שבספריא.</p>
                    <a
                      className="link"
                      target="_blank"
                      rel="noreferrer"
                      href={sourceUrl(entry.ref.split('.')[0], true)}
                    >
                      רש״י לעמוד המלא <ExternalLink />
                    </a>
                  </>
                )
              ) : tab === 2 ? (
                <TosafotPanel
                  entry={entry}
                  state={state}
                  change={change}
                  initial={initialTosafot}
                  goTosafot={goTosafot}
                />
              ) : (
                <dl>
                  {Object.entries(words).map(([term, meaning]) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{meaning}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
        </>
      )}
      {notes[id] && (
        <button className="noteSnippet" onClick={note}>
          <SquarePen />
          <span>{notes[id]}</span>
          <ArrowUpLeft />
        </button>
      )}
      {!quiet && (compact || state.mode === 'independent') && (
        <div className="mobileVisual">
          <Visuals entry={entry} turnIndex={active} compact />
        </div>
      )}
      {!quiet && (
        <div className="questionBox">
          <button className="row" aria-expanded={quiz} onClick={() => setQuiz(!quiz)}>
            <span className="flex">
              <CircleHelp />
              שאלת חזרה{flagged && <RotateCcw />}
            </span>
            <ChevronDown className={quiz ? 'up' : ''} />
          </button>
          {quiz && (
            <div>
              <b>{entry.question}</b>
              {reveal && <p>{entry.answer}</p>}
              <div className="actions">
                <button
                  className="textButton"
                  onClick={() => {
                    if (!reveal) learning.action('review_revealed', entry.id)
                    answer(!reveal)
                  }}
                >
                  {reveal ? 'הסתרת התשובה' : 'גילוי התשובה'}
                </button>
                <button
                  className="textButton"
                  aria-pressed={flagged}
                  onClick={() => change({ review: toggle(review, id) })}
                >
                  {flagged ? <Check /> : <RotateCcw />}
                  {flagged ? 'סומן לחזרה' : 'סימון לחזרה'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  )
}

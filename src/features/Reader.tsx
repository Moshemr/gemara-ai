import { useState } from 'react'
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
} from 'lucide-react'
import { sourceUrl, type Entry } from '../data/megillah/lessons.ts'
import { TosafotPanel } from './TosafotPanel.tsx'
import { UnclearButton } from './Review.tsx'
import { tosafotFor } from '../data/megillah/tosafot.ts'
import { ShareButton } from './Share.tsx'
import { Passage } from './Passage.tsx'
import { Visuals } from './Visuals.tsx'
import { guideFor } from '../data/megillah/dialogue.ts'
import { toggle, type Progress, type Change } from '../utils/state.ts'

const tabs = [
  ['ביאור', Lightbulb],
  ['רש״י', BookMarked],
  ['תוספות', Library],
  ['מילון', Languages],
] as const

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
  initialTosafot?: string
  goTosafot: (id: string) => void
}) {
  const [tab, setTab] = useState(initialTosafot ? 2 : 0)
  const [aids, revealAids] = useState(!!initialTosafot)
  const guided = !state.mode || state.mode === 'guided'
  const quiet = state.mode === 'independent' && !aids
  const multiple = guideFor(entry).turns.length > 1
  const [quiz, setQuiz] = useState(false),
    [reveal, answer] = useState(false)
  const { id, comments, rashiGuide, words } = entry
  const { saved, notes, review, explain, vowels } = state
  const starred = saved.includes(id),
    flagged = review.includes(id)
  const showTab = (i: number) => {
    setTab(i)
    change({ explain: true })
  }
  return (
    <article className="card reader">
      <div className="row cardTop">
        <div className="flex">
          <h2>
            <BookOpen />
            לשון הגמרא
          </h2>
        </div>
        <div className="tools flex">
          <button
            className="topicLibrary"
            onClick={() => more('')}
            aria-label="מושגי הדף"
            title="חכמים ומושגי הדף"
          >
            <LibraryBig />
            <span>מושגים</span>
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
      <Passage
        key={quiet ? 'quiet' : (state.mode ?? 'guided')}
        entry={entry}
        vowels={vowels}
        active={active}
        select={select}
        origin={origin}
        more={more}
        quiet={quiet}
        showReason={guided && explain && multiple}
      />
      {state.mode === 'independent' && (
        <button className="secondary aidsToggle" aria-expanded={aids} onClick={() => revealAids(!aids)}>
          <PanelTopOpen />
          {aids ? 'חזרה לקריאה עצמאית' : 'הצגת כלי הלימוד'}
        </button>
      )}
      {!quiet && (
        <>
          {(compact || state.mode === 'independent') && (
            <div className="mobileVisual">
              <Visuals entry={entry} turnIndex={active} compact />
            </div>
          )}
          <div className="tabs" role="group" aria-label="שכבות לימוד">
            {tabs.map(([name, Icon], i) => (
              <button
                key={name}
                className={i === 2 && tosafotFor(id).length ? 'hasTosafot' : undefined}
                aria-pressed={explain && tab === i}
                onClick={() => showTab(i)}
              >
                <Icon />
                {name}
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
              {tab === 0 ? (
                <>
                  {!guided && multiple && (
                    <p className="plainSummary" aria-live="polite">
                      {guideFor(entry).turns[active].summary}
                    </p>
                  )}
                  <p>{entry.explanation}</p>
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
      <div className="studyReview" role="group" aria-label="חזרה על קטע הגמרא">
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
                  <button className="textButton" onClick={() => answer(!reveal)}>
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
        <UnclearButton id={id} state={state} change={change} />
      </div>
    </article>
  )
}

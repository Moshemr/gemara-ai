import { useState, type ReactNode } from 'react'
import {
  Bookmark,
  SquarePen,
  BookOpen,
  BookMarked,
  Lightbulb,
  ChevronDown,
  Languages,
  CircleHelp,
  ExternalLink,
  RotateCcw,
  Check,
  X,
  ArrowUpLeft,
} from 'lucide-react'
import { plain, sourceUrl, type Entry } from '../data/megillah/lessons.ts'
import { Badge, Ornament } from '../components/ui.tsx'
import { toggle, type Progress, type Change } from '../utils/state.ts'

function DictionaryText({
  entry,
  vowels,
  choose,
  word,
}: {
  entry: Entry
  vowels: boolean
  choose: (s: string) => void
  word: string
}) {
  const words = entry.text.split(' '),
    tokens: ReactNode[] = []
  const raw = words.map((w) => plain(w).replace(/[^א-ת]/g, ''))
  const list = Object.keys(entry.words).sort((a, b) => b.length - a.length)
  for (let i = 0; i < words.length;) {
    const term = list.find((t) => raw.slice(i, i + t.split(' ').length).join(' ') === t)
    const length = term?.split(' ').length ?? 1
    const phrase = words.slice(i, i + length).join(' ')
    const shown = vowels ? phrase : plain(phrase)
    if (i) tokens.push(' ')
    tokens.push(
      term ? (
        <button key={i} className="word" aria-pressed={word === term} onClick={() => choose(term)}>
          {shown}
        </button>
      ) : (
        shown
      ),
    )
    i += length
  }
  return <>{tokens}</>
}

const tabs = [
  ['ביאור', Lightbulb],
  ['רש״י', BookMarked],
  ['מילון ארמי', Languages],
] as const

export function Reader({
  entry,
  state,
  change,
  note,
  origin,
}: {
  entry: Entry
  state: Progress
  change: Change
  note: () => void
  origin: () => void
}) {
  const [tab, setTab] = useState(0)
  const [word, setWord] = useState('')
  const [quiz, setQuiz] = useState(false),
    [reveal, answer] = useState(false)
  const { id, kind, before, after, comments, rashiGuide, words } = entry
  const { saved, notes, review, explain, vowels } = state
  const starred = saved.includes(id),
    flagged = review.includes(id)
  const show = (s: string) => (vowels ? s : plain(s))
  const showTab = (i: number) => {
    setWord('')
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
          <Badge kind={kind} />
        </div>
        <div className="tools flex">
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
      <div className="source">
        {before && (
          <>
            <button className="context" onClick={origin} title="המשך מסוף ג׳ ע״ב">
              {show(before)}
            </button>{' '}
          </>
        )}
        <DictionaryText
          entry={entry}
          vowels={vowels}
          choose={(t) => setWord(word === t ? '' : t)}
          word={word}
        />
        {after && (
          <>
            {' '}
            <button className="context" onClick={origin} title="השלמה מדף ה׳ ע״א">
              {show(after)}
            </button>
          </>
        )}
      </div>
      {word && (
        <div className="definition row" role="status">
          <div>
            <strong>{word}</strong> — {words[word]}
          </div>
          <button aria-label="סגירת פירוש" className="icon" onClick={() => setWord('')}>
            <X />
          </button>
        </div>
      )}
      <Ornament />
      <div className="tabs" role="group" aria-label="שכבות לימוד">
        {tabs.map(([name, Icon], i) => (
          <button key={name} aria-pressed={explain && tab === i} onClick={() => showTab(i)}>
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
            <p>{entry.explanation}</p>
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
                <a className="link" target="_blank" rel="noreferrer" href={sourceUrl(entry.ref, true)}>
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
      {notes[id] && (
        <button className="noteSnippet" onClick={note}>
          <SquarePen />
          <span>{notes[id]}</span>
          <ArrowUpLeft />
        </button>
      )}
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
    </article>
  )
}

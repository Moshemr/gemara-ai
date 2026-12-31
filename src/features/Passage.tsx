import { useState, type ReactNode } from 'react'
import { ArrowUpLeft, BookOpenText, Check, Circle, Info, Lightbulb, X } from 'lucide-react'
import { nextPage, pageName } from '../data/megillah/folio.ts'
import { plain, type Entry } from '../data/megillah/lessons.ts'
import { guideFor, turnKinds } from '../data/megillah/dialogue.ts'
import { topicFor } from '../data/megillah/concepts.ts'
import { TurnTag, voice } from './StudyFlow.tsx'

export function DictionaryText({
  entry,
  text,
  vowels,
  choose,
  word,
}: {
  entry: Entry
  text: string
  vowels: boolean
  choose: (s: string) => void
  word: string
}) {
  const words = text.split(' '),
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

export function Passage({
  entry,
  vowels,
  active,
  select,
  origin,
  more,
  quiet,
  showReason,
  numbered = false,
}: {
  entry: Entry
  vowels: boolean
  active: number
  select: (index: number) => void
  origin: () => void
  more: (name: string) => void
  quiet: boolean
  showReason: boolean
  numbered?: boolean
}) {
  const [help, setHelp] = useState<{ index: number; term: string; word: boolean }>()
  const turns = quiet ? [{ ...guideFor(entry).turns[0], text: entry.text }] : guideFor(entry).turns
  const multiple = turns.length > 1
  const show = (s: string) => (vowels ? s : plain(s))
  return (
    <div
      className={'passage' + (quiet ? ' quietText' : '')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setHelp(undefined)
      }}
    >
      {turns.map((turn, i) => {
        const { tone, Icon } = voice(turn.speaker)
        const current = i === active || quiet
        const visibleHelp = current && help?.index === i ? help : undefined
        const term = visibleHelp?.term ?? ''
        const topic = term ? topicFor(entry, term, i) : undefined
        const openHelp = (name: string, word = false) => {
          if (!quiet) select(i)
          setHelp(term === name ? undefined : { index: i, term: name, word })
        }
        function choose() {
          select(i)
          setHelp(undefined)
        }
        const label = turn.speaker + (turn.about ? ' ' + turn.about : '')
        return (
          <section
            key={i}
            className="speech"
            data-tone={tone}
            data-active={current}
            data-brief={plain(turn.text).length <= 55}
            aria-label={quiet ? 'לשון הגמרא' : label + ' · ' + turnKinds[turn.kind]}
          >
            {!quiet && (
              <div className="voiceLine">
                <button
                  className="voiceName"
                  onClick={() => openHelp(turn.speaker)}
                  aria-expanded={term === turn.speaker}
                >
                  <Icon aria-hidden="true" />
                  <b>{turn.speaker}</b>
                  <Info aria-hidden="true" />
                </button>
                <TurnTag kind={turn.kind} help={openHelp} />
                {turn.about && <span className="relation">{turn.about}</span>}
                {turn.source && (
                  <button className="sourceTag" onClick={() => openHelp(turn.source!)}>
                    {turn.source}
                  </button>
                )}
                {multiple && (
                  <button
                    className="pickTurn"
                    onClick={choose}
                    aria-pressed={current}
                    aria-label={'התמקדות באמירה ' + (i + 1) + ' · ' + label}
                  >
                    {numbered ? (
                      <span aria-hidden="true">{i + 1}</span>
                    ) : current ? (
                      <Check />
                    ) : (
                      <Circle />
                    )}
                  </button>
                )}
              </div>
            )}
            {visibleHelp && !visibleHelp.word && (
              <div className="smallHelp" role="region" aria-label={'הסבר על ' + term}>
                <div className="row">
                  <strong>{topic?.name ?? term}</strong>
                  <button className="icon" aria-label="סגירת הסבר" onClick={() => setHelp(undefined)}>
                    <X />
                  </button>
                </div>
                {topic?.definition && <p>{topic.definition}</p>}
                <p className="inPlace">
                  <b>כאן בסוגיה</b> ·{' '}
                  {visibleHelp.term === turn.speaker || visibleHelp.term === turnKinds[turn.kind]
                    ? turn.summary
                    : topic?.example || turn.summary}
                </p>
                <button className="textButton" onClick={() => more(topic?.name ?? '')}>
                  <BookOpenText />
                  הרחבה ומושגי הדף
                  <ArrowUpLeft />
                </button>
              </div>
            )}
            <div
              className="source"
              data-source-part={i}
              onClick={(event) => {
                if (
                  !quiet &&
                  !(event.target as HTMLElement).closest('button') &&
                  !window.getSelection()?.toString()
                )
                  choose()
              }}
            >
              {i === 0 && entry.before && (
                <>
                  <button className="context" onClick={origin} title="המשך מסוף ג׳ ע״ב">
                    {show(entry.before)}
                  </button>{' '}
                </>
              )}
              <span className="turnInk">
                <DictionaryText
                  entry={entry}
                  text={turn.text}
                  vowels={vowels}
                  choose={(s) => openHelp(s, true)}
                  word={visibleHelp?.word ? term : ''}
                />
              </span>
              {i === turns.length - 1 && entry.after && (
                <>
                  {' '}
                  <button
                    className="context"
                    onClick={origin}
                    title={'השלמה מדף ' + pageName(nextPage(entry.ref))}
                  >
                    {show(entry.after)}
                  </button>
                </>
              )}
            </div>
            {visibleHelp?.word && (
              <div className="definition row" role="status">
                <div>
                  <strong>{term}</strong> — {entry.words[term]}
                  {topic && (
                    <button className="textButton termDetail" onClick={() => more(topic.name)}>
                      הרחבה על {topic.name}
                      <ArrowUpLeft />
                    </button>
                  )}
                </div>
                <button aria-label="סגירת פירוש" className="icon" onClick={() => setHelp(undefined)}>
                  <X />
                </button>
              </div>
            )}
            {showReason && current && !quiet && (!visibleHelp || visibleHelp.word) && (
              <div className="turnReason" aria-live="polite">
                <Lightbulb aria-hidden="true" />
                <span>{turn.summary}</span>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

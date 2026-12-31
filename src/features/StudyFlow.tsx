import { useEffect, useRef } from 'react'
import {
  BookOpenText,
  ChevronLeft,
  CircleCheck,
  CircleHelp,
  CornerDownLeft,
  FileText,
  GitBranch,
  Lightbulb,
  MessageCircleQuestion,
  MessagesSquare,
  Quote,
  Scale,
  Search,
  ScrollText,
  Sparkle,
  Undo2,
  UserRound,
  UsersRound,
  XCircle,
} from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { steps, type Entry } from '../data/megillah/lessons.ts'
import { guideFor, turnKinds, type Turn } from '../data/megillah/dialogue.ts'

const badges = {
  statement: BookOpenText,
  question: CircleHelp,
  answer: CornerDownLeft,
  proof: Search,
  result: CircleCheck,
  idea: Sparkle,
  reason: Lightbulb,
  dispute: Scale,
  ask: MessageCircleQuestion,
  inquiry: MessageCircleQuestion,
  objection: CircleHelp,
  quote: Quote,
  clarify: FileText,
  proposal: Lightbulb,
  refute: XCircle,
}

export function TurnTag({ kind, help }: { kind: Turn['kind']; help?: (name: string) => void }) {
  const Icon = badges[kind]
  const label = turnKinds[kind]
  const content = (
    <>
      <Icon aria-hidden="true" />
      {label}
    </>
  )
  const className = 'turnKind ' + kind
  return help ? (
    <button className={className} aria-label={'מה זה ' + label + '?'} onClick={() => help(label)}>
      {content}
    </button>
  ) : (
    <span className={className}>{content}</span>
  )
}

// These stable accents identify speakers. The kind of argument has its own icon and label.
export function voice(speaker: string) {
  if (speaker === 'הגמרא') return { tone: 'navy', Icon: MessagesSquare }
  if (speaker === 'המשנה' || speaker === 'הברייתא') return { tone: 'umber', Icon: ScrollText }
  if (speaker === 'בני הישיבה' || speaker === 'תנא קמא' || speaker === 'בית הלל')
    return { tone: 'umber', Icon: UsersRound }
  if (
    [
      'רב אסי',
      'בית שמאי',
      'רבי אבא בר זבדא',
      'רבא',
      'רבי יוסי',
      'רב יוסף',
      'רבי ירמיה',
      'רבי אלעזר',
      'רבי חלבו',
    ].includes(speaker)
  )
    return { tone: 'plum', Icon: UserRound }
  return { tone: 'jade', Icon: UserRound }
}

export function FlowMap({
  entry,
  active,
  done,
  hideLater,
  toggle,
  jump,
  close,
}: {
  entry: Entry
  active: number
  done: string[]
  hideLater: boolean
  toggle: () => void
  jump: (id: string, turn: number) => void
  close: () => void
}) {
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const target = current.current
    if (!target) return
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center' })
  }, [])
  const unit = steps.filter((s) => s.lesson === entry.lesson)
  const hidden = unit.filter((e) => hideLater && e.index > entry.index && !done.includes(e.id))
  return (
    <Modal title="מהלך הסוגיה" close={close}>
      <div className="flowIntro">
        <h3>{entry.lesson.title}</h3>
        <p>{guideFor(entry).question}</p>
        <label>
          <input type="checkbox" checked={hideLater} onChange={toggle} />
          הסתרת שלבים שטרם למדתי
        </label>
      </div>
      <ol className="flowList">
        {unit
          .filter((e) => !hidden.includes(e))
          .map((e) => {
            const guide = guideFor(e)
            const here = e.id === entry.id
            return (
              <li key={e.id} className={here ? 'here' : ''}>
                <div className="flowTitle">
                  <span>{e.index + 1}</span>
                  <b>{e.title}</b>
                  {here ? (
                    <small>כאן עכשיו</small>
                  ) : (
                    done.includes(e.id) && <CircleCheck aria-label="נלמד" />
                  )}
                </div>
                {guide.turns.map((t, i) => {
                  const selected = here && i === active
                  const related = steps.find((s) => s.id === t.relatesTo)
                  const later =
                    related &&
                    (related.unit > e.unit || (related.unit === e.unit && related.index > e.index))
                  return (
                    <div key={i} className="flowNode">
                      <button
                        ref={selected ? current : undefined}
                        onClick={() => jump(e.id, i)}
                        aria-current={selected ? 'step' : undefined}
                      >
                        <span className="flowBody">
                          <span className="flowWho">
                            <TurnTag kind={t.kind} />
                            <b>{t.speaker}</b>
                            {t.about}
                            {t.source && <small>{t.source}</small>}
                          </span>
                          {t.summary}
                        </span>
                        <ChevronLeft aria-hidden="true" />
                      </button>
                      {related &&
                        related !== e &&
                        !hidden.includes(related) &&
                        !(later && hideLater && !done.includes(related.id)) && (
                          <button className="related" onClick={() => jump(related.id, 0)}>
                            {later ? <GitBranch /> : <Undo2 />} {later ? 'בהמשך · ' : 'חזרה אל '}
                            {related.lesson === entry.lesson ? 'שלב ' + (related.index + 1) + ' · ' : ''}
                            {related.title}
                          </button>
                        )}
                    </div>
                  )
                })}
              </li>
            )
          })}
      </ol>
      {hidden.length > 0 && (
        <button className="textButton" onClick={toggle}>
          <GitBranch />
          הצגת השלבים הבאים ({hidden.length})
        </button>
      )}
    </Modal>
  )
}

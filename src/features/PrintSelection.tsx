import { useState, type ReactNode } from 'react'
import { ArrowLeft, BookOpen, Layers3, Files } from 'lucide-react'
import { steps, pageName, type Entry } from '../data/megillah/lessons.ts'
import {
  printGroups,
  togglePrintGroup,
  formatPages,
  parsePages,
  type Group,
} from '../utils/printSelection.ts'

const tabs = [
  ['נושאים', Layers3],
  ['דפים', BookOpen],
  ['עמודי הדפסה', Files],
] as const
export type PrintTab = 0 | 1 | 2
const catalog = printGroups(steps)
const numbers = new Map<string, number>(steps.map((s, i) => [s.id, i + 1]))

function countText(count: number) {
  return count === 1 ? 'עמוד הדפסה אחד' : count + ' עמודי הדפסה'
}

function Choice({
  group,
  selected,
  toggle,
  children,
}: {
  group: Group
  selected: Set<string>
  toggle: (ids: string[]) => void
  children?: ReactNode
}) {
  const count = group.ids.filter((id) => selected.has(id)).length
  const partial = count > 0 && count < group.ids.length
  const checked = count === group.ids.length
  const range = formatPages(group.ids.map((id) => numbers.get(id)!))
  return (
    <label className="selectionItem" data-picked={checked || partial}>
      <input
        type="checkbox"
        checked={checked}
        ref={(node) => {
          if (node) node.indeterminate = partial
        }}
        onChange={() => toggle(group.ids)}
      />
      <span>
        <b>{group.title}</b>
        <small>
          {children ??
            (partial ? count + ' מתוך ' + countText(group.ids.length) : countText(group.ids.length))}
        </small>
      </span>
      <bdi className="sheetRange" dir="ltr">
        {range}
      </bdi>
    </label>
  )
}

export function PrintSelection({
  initial,
  initialTab,
  cancel,
  confirm,
}: {
  initial: Entry[]
  initialTab: PrintTab
  cancel: () => void
  confirm: (entries: Entry[], tab: PrintTab) => void
}) {
  const [tab, setTab] = useState(initialTab)
  const [selected, select] = useState<Set<string>>(() => new Set(initial.map((e) => e.id)))
  const [range, setRange] = useState<string | null>(null)
  const invalid = range !== null && parsePages(range, steps.length) === null
  function change(next: Set<string>) {
    setRange(null)
    select(next)
  }
  function toggle(ids: string[]) {
    change(togglePrintGroup(selected, ids))
  }
  const choices = { selected, toggle }
  const checked = steps.filter((e) => selected.has(e.id))
  function edit(value: string) {
    const result = parsePages(value, steps.length)
    setRange(value)
    if (result) select(new Set(result.map((n) => steps[n - 1].id)))
  }
  return (
    <div className="printSelection">
      <div className="selectionTabs shareScopes" role="group" aria-label="בחירה לפי">
        {tabs.map(([title, Icon], i) => (
          <button
            key={title}
            aria-pressed={tab === i}
            onClick={() => {
              if (i !== tab) {
                setRange(null)
                setTab(i as PrintTab)
              }
            }}
          >
            <Icon aria-hidden="true" />
            {title}
          </button>
        ))}
      </div>
      <div className="selectionActions">
        <button onClick={() => change(new Set(numbers.keys()))}>בחירת הכול</button>
        <button onClick={() => change(new Set())}>ניקוי</button>
        <span aria-live="polite">
          {invalid ? 'טווח לא תקין' : checked.length + ' מתוך ' + steps.length + ' עמודים'}
        </span>
      </div>
      {tab === 2 && (
        <div className="rangeInput">
          <label htmlFor="sheetNumbers">מספרי עמודים בחוברת המלאה ללא תוספות</label>
          <input
            className="selectionPages"
            id="sheetNumbers"
            dir="ltr"
            type="text"
            autoComplete="off"
            placeholder="1-3, 7, 10-12"
            aria-invalid={invalid}
            aria-describedby="rangeHint"
            value={range ?? formatPages(checked.map((e) => numbers.get(e.id)!))}
            onChange={(e) => edit(e.target.value)}
          />
          <small id="rangeHint" role={invalid ? 'alert' : undefined}>
            {invalid
              ? 'יש להזין מספרים או טווחים בין 1 ל־' + steps.length + ' ולהפריד בפסיקים.'
              : 'אפשר להקליד טווחים או לסמן שלבי לימוד ברשימה.'}
          </small>
        </div>
      )}
      {tab === 0 && <div className="selectionHint">אפשר לשלב נושאים, דפים ועמודים באותו קובץ.</div>}
      {tab === 1 && <div className="selectionHint">אפשר לבחור דף שלם או עמוד אחד מתוכו.</div>}
      <div key={tab} className="selectionList" role="group" aria-label={tabs[tab][0]}>
        {tab === 0 &&
          catalog.topics.map((group) => <Choice key={group.key} group={group} {...choices} />)}
        {tab === 1 &&
          catalog.dafs.map((group) => (
            <div key={group.key} className="dafFamily">
              <Choice group={group} {...choices} />
              <div className="dafSides">
                {group.sides.map((side) => (
                  <Choice key={side.key} group={side} {...choices} />
                ))}
              </div>
            </div>
          ))}
        {tab === 2 &&
          steps.map((e) => (
            <Choice key={e.id} group={{ key: e.id, ids: [e.id], title: e.title }} {...choices}>
              {pageName(e.ref)} · {e.lesson.title}
            </Choice>
          ))}
      </div>
      <div className="selectionFooter">
        <button className="secondary" onClick={cancel}>
          ביטול
        </button>
        <button
          className="primary selectionConfirm"
          disabled={!checked.length || invalid}
          onClick={() => confirm(checked, tab)}
        >
          לתצוגה מקדימה
          <ArrowLeft aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

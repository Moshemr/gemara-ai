import { useState, type ReactNode } from 'react'
import { tosafotFor } from '../data/megillah/tosafot.ts'
import type { TosafotLevel, TosafotMode } from '../utils/printSheets.ts'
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

export type PrintOptions = { level: TosafotLevel; mode: TosafotMode }

function counts(entries: Entry[]) {
  const available = entries.flatMap((e) => tosafotFor(e.id))
  return { total: available.length, recommended: available.filter((t) => t.recommended).length }
}
export function applicableLevel(entries: Entry[], level: TosafotLevel) {
  const { total, recommended } = counts(entries)
  return !total || (level === 'recommended' && !recommended) ? 'none' : level
}
export function TosafotOptions({
  entries,
  options,
  onChange,
  selecting = false,
}: {
  entries: Entry[]
  options: PrintOptions
  onChange: (value: PrintOptions) => void
  selecting?: boolean
}) {
  const { total, recommended } = counts(entries)
  if (!total && !selecting) return null
  const include = applicableLevel(entries, options.level)
  return (
    <div className="printTosafot" role="group" aria-label="תוספות להדפסה">
      <select
        className="printTosafotLevel"
        aria-label="בחירת תוספות"
        disabled={!total}
        value={include}
        onChange={(e) => onChange({ ...options, level: e.target.value as TosafotLevel })}
      >
        <option value="none">
          {total
            ? 'ללא תוספות'
            : entries.length
              ? 'אין תוספות בבחירה זו'
              : 'תוספות · בחרו תחילה חומר ללימוד'}
        </option>
        <option value="recommended" disabled={!recommended}>
          מומלצים בלבד ({recommended})
        </option>
        <option value="all">כל התוספות ({total})</option>
      </select>
      {include !== 'none' && (
        <select
          className="printTosafotMode"
          aria-label="תוכן התוספות"
          value={options.mode}
          onChange={(e) => onChange({ ...options, mode: e.target.value as TosafotMode })}
        >
          <option value="summary">תקציר</option>
          <option value="full">מקור מלא וביאור</option>
        </select>
      )}
    </div>
  )
}

export function PrintSelection({
  initial,
  initialTab,
  initialOptions,
  cancel,
  cancelLabel = 'ביטול',
  confirm,
}: {
  initial: Entry[]
  initialTab: PrintTab
  initialOptions: PrintOptions
  cancel: () => void
  cancelLabel?: string
  confirm: (entries: Entry[], tab: PrintTab, options: PrintOptions) => void
}) {
  const [options, configure] = useState(initialOptions)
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
          <label htmlFor="sheetNumbers">מספרי שלבי הלימוד בחוברת הבסיסית</label>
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
              : 'המספרים ברשימה אינם כוללים שער, סיכומי דף ותוספות.'}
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
      <TosafotOptions entries={checked} options={options} onChange={configure} selecting />
      <div className="selectionFooter">
        <button className="secondary" onClick={cancel}>
          {cancelLabel}
        </button>
        <button
          className="primary selectionConfirm"
          disabled={!checked.length || invalid}
          onClick={() =>
            confirm(checked, tab, { ...options, level: applicableLevel(checked, options.level) })
          }
        >
          לתצוגה מקדימה
          <ArrowLeft aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

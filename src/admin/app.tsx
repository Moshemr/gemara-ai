import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef, type ReactNode, type MouseEvent } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  ListFilter,
  Search,
  UsersRound,
  BookOpen,
  TrendingUp,
  X,
  ShieldCheck,
  Info,
  CircleCheck,
  RefreshCw,
} from 'lucide-react'
import { brand, dedication, slogan } from '../brand.ts'
import { lessons, steps, folios, pageName } from '../data/megillah/lessons.ts'
import { dafNumber } from '../data/megillah/folio.ts'
import { tosafot } from '../data/megillah/tosafot.ts'
import {
  localDate,
  shift,
  metrics,
  type Student,
  type Dashboard,
  type Metric,
  type StudentList,
  type Profile,
} from './model.ts'
import '@fontsource-variable/frank-ruhl-libre'
import '@fontsource-variable/heebo'
import './admin.css'

const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf"]')?.content ?? ''
const tz = 'Asia/Jerusalem'
const date = (time: number) => new Date(time).toLocaleDateString('he-IL', { timeZone: tz })
const clock = (time: number) =>
  new Date(time).toLocaleTimeString('he-IL', { timeZone: tz, hour: '2-digit', minute: '2-digit' })
const short = (day: string) =>
  new Date(day).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', timeZone: tz })
const num = (n: number) => n.toLocaleString('he-IL')
const percent = (done: number, total = steps.length) =>
  total ? Math.round((100 * done) / total) + '%' : '—'
const pos = (id: string | null) => steps.find((s) => s.id === id)
const place = (id: string | null) => {
  const s = pos(id)
  return s ? pageName(s.ref) + ' · ' + s.lesson.title + ' · שלב ' + (s.index + 1) : 'טרם נשמר מיקום'
}
const pagesLabel = folios.map((n) => dafNumber(+n)).join('–')
const dates = () => new URLSearchParams(location.search)
function path(to: string, params: Record<string, string> = {}) {
  const query = new URLSearchParams(params)
  return to + (query.size ? '?' + query : '')
}
function navigate(href: string, replace = false) {
  history.replaceState({ ...history.state, y: scrollY }, '')
  if (replace) history.replaceState({}, '', href)
  else history.pushState({ listing: location.pathname === '/admin/students' }, '', href)
  dispatchEvent(new PopStateEvent('popstate'))
}
function Link({
  href,
  children,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  function click(e: MouseEvent) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
      e.preventDefault()
      navigate(href)
    }
  }
  return (
    <a {...props} href={href} onClick={click}>
      {children}
    </a>
  )
}
function scrub() {
  document.getElementById('root')!.replaceChildren()
}
window.addEventListener('pagehide', scrub)
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
window.addEventListener('storage', (e) => {
  if (e.key === null || e.key.endsWith('.account.session')) {
    scrub()
    location.reload()
  }
})
function useData<T>(url: string, body?: string, repeat = false) {
  const [result, set] = useState<{ key: string; data?: T; error?: string }>({ key: '' })
  const key = url + (body ?? '')
  useEffect(() => {
    let current = true
    const controller = new AbortController()
    async function load(poll = false) {
      if (!current || (poll && document.hidden)) return
      try {
        const r = await fetch(url, {
          method: body ? 'POST' : 'GET',
          body,
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
          cache: 'no-store',
          redirect: 'error',
          headers: {
            'X-CSRF-Token': csrf,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(poll ? { 'X-Admin-Poll': '1' } : {}),
          },
        })
        if (!current) return
        if (r.status === 401 || r.status === 403) {
          scrub()
          location.reload()
          return
        }
        if (!r.ok) {
          if (r.status === 409 && dates().has('asOf')) {
            const u = new URL(location.href)
            u.searchParams.delete('asOf')
            location.replace(u.href)
            return
          }
          set({
            key,
            error:
              r.status === 404
                ? 'התלמיד לא נמצא.'
                : r.status === 400
                  ? 'טווח התאריכים או הסינון אינו תקין.'
                  : r.status === 429
                    ? 'נסו שוב בעוד דקה.'
                    : 'לא הצלחנו לטעון את הנתונים.',
          })
          return
        }
        const data = (await r.json()) as T
        if (current) set({ key, data })
      } catch {
        if (current) set({ key, error: 'החיבור לשרת נקטע. אפשר לנסות שוב.' })
      }
    }
    void load()
    const refresh = () => void load(true)
    const timer = window.setInterval(refresh, repeat ? 60000 : 300000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      current = false
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [key])
  return result.key === key ? result : { key }
}
function Wait({ error }: { error?: string }) {
  return (
    <section className="panel empty" role="status">
      {error ? (
        <>
          {error}{' '}
          <button className="small" onClick={() => location.reload()}>
            טעינה מחדש
          </button>{' '}
          <Link href="/admin">ללוח הבקרה</Link>
        </>
      ) : (
        'טוענים נתונים…'
      )}
    </section>
  )
}
const roles: Record<string, string> = { student: 'תלמיד', admin: 'מנהל', super_admin: 'מנהל־על' }
const statusNames = { active: 'פעיל', dormant: 'רדום', unknown: 'אין די נתונים' }
function Status({ s }: { s: Student }) {
  return (
    <span className={'status ' + s.status}>
      {s.role === 'student' ? statusNames[s.status] : roles[s.role]}
    </span>
  )
}
function Avatar({ s }: { s: Student }) {
  return (
    <span className="avatar" aria-hidden="true">
      {s.name.trim().slice(0, 1)}
      {s.avatar && (
        <img
          src={s.avatar}
          referrerPolicy="no-referrer"
          alt=""
          loading="lazy"
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
        />
      )}
    </span>
  )
}
function Toggle({ active, onChange }: { active: boolean; onChange: () => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" role="switch" checked={active} onChange={onChange} />
      כלול מנהלים
    </label>
  )
}
function Header({ title, sub, children }: { title: string; sub: ReactNode; children?: ReactNode }) {
  return (
    <header className="heading">
      <div>
        <h1 tabIndex={-1}>{title}</h1>
        <div className="sub">{sub}</div>
      </div>
      {children}
    </header>
  )
}
const dashboardPath = (params: Record<string, string>) => path('/admin/', params)
function Period({ params }: { params: Record<string, string> }) {
  const [custom, show] = useState(false)
  const today = localDate(Date.now())
  const range =
    params.from === 'all'
      ? 'all'
      : !params.from
        ? '7'
        : params.to === today
          ? (['1', '7', '30'].find((x) => shift(today, 1 - Number(x)) === params.from) ?? 'custom')
          : 'custom'
  return (
    <div className="filters">
      <label className="period">
        <CalendarDays />
        <select
          aria-label="תקופת הדוח"
          value={custom ? 'custom' : range}
          onChange={(e) => {
            const x = e.target.value
            if (x === 'custom') {
              show(true)
              return
            }
            show(false)
            navigate(
              dashboardPath({
                ...params,
                from: x === 'all' ? 'all' : shift(today, 1 - Number(x)),
                to: today,
              }),
            )
          }}
        >
          <option value="1">היום</option>
          <option value="7">7 ימים אחרונים</option>
          <option value="30">30 ימים אחרונים</option>
          <option value="all">מאז ההשקה</option>
          <option value="custom">טווח מותאם</option>
        </select>
        <ChevronDown />
      </label>
      <Toggle
        active={params.admins === '1'}
        onChange={() =>
          navigate(dashboardPath({ ...params, admins: params.admins === '1' ? '0' : '1' }))
        }
      />
      {(custom || range === 'custom') && (
        <form
          className="range"
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const from = String(fd.get('from')),
              to = String(fd.get('to'))
            if (from <= to) {
              navigate(dashboardPath({ ...params, from, to }))
              show(false)
            } else alert('תאריך ההתחלה חייב להיות לפני תאריך הסיום')
          }}
        >
          <label>
            מ־
            <input
              type="date"
              name="from"
              required
              max={today}
              defaultValue={params.from === 'all' ? today : params.from || shift(today, -6)}
            />
          </label>
          <label>
            עד <input type="date" name="to" required max={today} defaultValue={params.to || today} />
          </label>
          <button className="small">הצגה</button>
        </form>
      )}
    </div>
  )
}
function Change({ value, prev }: { value: number; prev: number }) {
  if (!prev) return <small>{value ? 'ללא בסיס להשוואה' : 'ללא שינוי'}</small>
  const n = Math.round((100 * (value - prev)) / prev)
  return (
    <small className={n > 0 ? 'up' : n < 0 ? 'down' : ''}>
      <bdi>
        {n > 0 ? '+' : ''}
        {n}%
      </bdi>{' '}
      לעומת התקופה הקודמת
    </small>
  )
}
type Drill = (m: Metric, day?: string) => string
function Trend({ d, drill }: { d: Dashboard; drill: Drill }) {
  const maximum = Math.max(1, ...d.trend.flatMap((x) => [x.active, x.registered]))
  const [i, select] = useState(d.trend.length - 1)
  const sample = d.trend[Math.min(i, d.trend.length - 1)]
  const measured = (day: string) => d.since !== null && localDate(d.since) <= day
  const count = Math.min(31, d.trend.length)
  const start = Math.min(Math.max(0, i - count + 1), d.trend.length - count)
  return (
    <section className="panel trend">
      <div className="between">
        <h2>
          <TrendingUp />
          הרשמות ופעילות
        </h2>
        <span className="sub">לפי יום</span>
      </div>
      {d.trend.some((x) => x.registered || x.active) ? (
        <>
          <div className="legend">
            <Link href={drill('registered', sample.day)}>
              נרשמו <b>{sample.registered}</b>
            </Link>
            <Link href={drill('active', sample.day)}>
              פעילים <b>{measured(sample.day) ? sample.active : '—'}</b>
            </Link>
            <bdi>{short(sample.day)}</bdi>
          </div>
          <div className="plot">
            {d.trend.slice(start, start + count).map((x, j) => (
              <button
                key={x.day}
                aria-pressed={x === sample}
                aria-label={
                  date(Date.parse(x.day)) +
                  ' · נרשמו ' +
                  x.registered +
                  ' · פעילים ' +
                  (measured(x.day) ? x.active : 'אין נתונים')
                }
                onClick={() => select(start + j)}
                onFocus={() => select(start + j)}
              >
                <i style={{ height: (100 * x.registered) / maximum + '%' }} />
                <i style={{ height: (100 * x.active) / maximum + '%' }} />
                {(count <= 8 || j % 5 === 0) && <small>{short(x.day)}</small>}
              </button>
            ))}
          </div>
          {d.trend.length > count && (
            <input
              type="range"
              aria-label="בחירת יום"
              min="0"
              max={d.trend.length - 1}
              value={i}
              onChange={(e) => select(+e.target.value)}
            />
          )}
        </>
      ) : (
        <p className="empty">טרם נרשמו הרשמות או פעולות למידה בתקופה הזו.</p>
      )}
    </section>
  )
}
function DashboardPage() {
  const url = dates()
  const params: Record<string, string> = {}
  for (const k of ['from', 'to', 'admins']) if (url.get(k)) params[k] = url.get(k)!
  const { data: d, error } = useData<Dashboard>(path('/api/admin/dashboard', params), undefined, true)
  const [guests, open] = useState(false)
  const controls = <Period params={params} />
  if (!d)
    return (
      <>
        <Header title="לוח בקרה" sub="מסכת מגילה">
          {controls}
        </Header>
        <Wait error={error} />
      </>
    )
  const { total: t, previous: b } = d
  const drill: Drill = (metric, day) =>
    path('/admin/students', {
      ...params,
      from: day || d.from,
      to: day || d.to,
      asOf: String(d.asOf),
      metric,
    })
  const since = d.since === null ? null : localDate(d.since)
  const enough = !!since && d.to >= since
  const full = !!since && d.from > since
  const span = Math.round((Date.parse(d.to) - Date.parse(d.from)) / 86400000) + 1
  const compare = !!since && shift(d.from, -span) > since
  const count = d.trend.reduce((n, x) => n + x.guests, 0)
  const jump = (m: Metric, value: ReactNode, show = true) =>
    show ? <Link href={drill(m)}>{value}</Link> : <span title="אין די היסטוריה למדד הזה">—</span>
  const delta = (m: Metric) =>
    compare || m === 'registered' ? (
      <Change value={t[m]} prev={b[m]} />
    ) : (
      <small>טרם הצטברה תקופה להשוואה</small>
    )
  return (
    <>
      <Header
        title="לוח בקרה"
        sub={
          <>
            <span>מסכת מגילה</span> ·{' '}
            <bdi>
              {date(Date.parse(d.from))} – {date(Date.parse(d.to))}
            </bdi>{' '}
            · שעון ישראל
          </>
        }
      >
        {controls}
      </Header>
      <div className="eyebrow">
        <span>פעילות באתר</span>
        <small>
          <RefreshCw />
          עודכן ב־{clock(d.asOf)}
        </small>
      </div>
      <section className="cards">
        <button className="stat featured" aria-expanded={guests} onClick={() => open(!guests)}>
          <span>
            <BookOpen />
            מפגשי לימוד כאורח
          </span>
          <strong>{enough ? num(count) : '—'}</strong>
          <small>
            {since ? num(d.guestTotal) + ' מאז תחילת המדידה' : 'המדידה טרם החלה'} <ChevronDown />
          </small>
        </button>
        {(['registered', 'active', 'recent'] as const).map((m, i) => {
          const Icon = [UsersRound, GraduationCap, Activity][i]
          const available = i === 0 || (i === 1 ? enough : !!since)
          return (
            <Link href={drill(m)} className="stat" key={m}>
              <span>
                <Icon />
                {metrics[m]}
              </span>
              <strong>{available ? num(t[m]) : '—'}</strong>
              {m === 'recent' ? <small>מתעדכן בכל דקה</small> : delta(m)}
            </Link>
          )
        })}
      </section>
      {guests && (
        <section className="panel">
          <h2>מפגשי לימוד כאורח</h2>
          <p>
            פעולת למידה ראשונה מתחילה מפגש. אחרי 30 דקות ללא למידה בלשונית מתחיל מפגש חדש. אותו אדם יכול
            להיספר כמה פעמים. נשמר רק הסכום היומי.
          </p>
          {compare && <Change value={count} prev={d.previousGuests} />}
          <div className="daily">
            {d.trend
              .filter((x) => since && x.day >= since)
              .map((x) => (
                <span key={x.day}>
                  {date(Date.parse(x.day))} <b>{x.guests}</b>
                </span>
              ))}
          </div>
        </section>
      )}
      <p className="context">
        <Info />
        {since
          ? 'מדידת פעילות בהסכמה מ־' + date(d.since!) + (full ? '' : ' · הכיסוי לתקופה חלקי או חסר')
          : 'מדידת פעילות עדיין אינה פעילה. הרשמות ומצב ההתקדמות זמינים.'}
      </p>
      <div className="eyebrow">
        <span>התקדמות בלמידה</span>
        <small>הדפים הזמינים במגילה {pagesLabel}</small>
      </div>
      <section className="panel milestones">
        <div>
          <span>התחילו ללמוד</span>
          <strong>{jump('started', num(t.started), !!since)}</strong>
          <small>פתחו שלב מאז תחילת המדידה</small>
        </div>
        {(['sugya', 'daf', 'tractate'] as const).map((m, i) => {
          const now = (['nowSugya', 'nowDaf', 'nowTractate'] as const)[i]
          return (
            <div key={m}>
              <span>{metrics[m]}</span>
              <strong>{jump(m, num(t[m]), enough)}</strong>
              <small>{jump(now, 'כיום ' + num(t[now]))}</small>
              {enough && delta(m)}
            </div>
          )
        })}
      </section>
      <div className="pair">
        <Trend d={d} drill={drill} />
        <section className="panel funnel">
          <h2>
            <ListFilter />
            משפך הלמידה
          </h2>
          <p className="sub">הישגי הנרשמים בתקופה עד לסיומה</p>
          {!t.registered ? (
            <p className="empty">אין נרשמים בטווח שנבחר.</p>
          ) : !full ? (
            <p className="empty">המשפך זמין לטווחים עם מדידה מלאה.</p>
          ) : (
            (['registered', 'cohortStarted', 'cohortSugya', 'cohortDaf', 'cohortTractate'] as const).map(
              (m) => (
                <Link key={m} href={drill(m)}>
                  <span>{m === 'cohortTractate' ? 'השלימו מסכת' : metrics[m]}</span>
                  <b>{num(t[m])}</b>
                  <small>{percent(t[m], t.registered)}</small>
                  <i style={{ width: percent(t[m], t.registered) }} />
                </Link>
              ),
            )
          )}
        </section>
      </div>
      <section className="panel attention">
        <h2>
          <CircleHelp />
          מעקב למידה
        </h2>
        <div>
          {jump(
            'returned',
            <>
              חזרו ללמוד <b>{t.returned}</b>
            </>,
            compare,
          )}
          {!compare && 'חזרו ללמוד · ממתינים לשתי תקופות מלאות'}
        </div>
        <div>
          {jump(
            'dormant',
            <>
              רדומים <b>{t.dormant}</b>
            </>,
            d.since !== null && d.asOf - d.since >= 30 * 86400000,
          )}
          {(d.since === null || d.asOf - d.since < 30 * 86400000) && 'רדומים · נדרשים 30 ימי מדידה'}
        </div>
        <div>
          {jump(
            'unclear',
            <>
              ״לא הבנתי״{' '}
              <b>
                {t.flags} סימונים פתוחים אצל {t.unclear} תלמידים
              </b>
            </>,
          )}
        </div>
      </section>
      <details className="definitions">
        <summary>איך נספרים המדדים?</summary>
        <p>
          נרשמו בחיבור הראשון עם Google. פעילות כוללת פתיחת שלב, השלמה, גילוי תשובה בחזרה או השתתפות
          בחברותא. חזרו ללמוד הם פעילים שלא היו פעילים בתקופה הקודמת באותו אורך. רדומים הם תלמידים שתועדה
          להם פעילות בעבר וחלפו 30 יום מאז הפעולה האחרונה.
        </p>
        <p>
          כל תלמיד נספר פעם אחת במדד. השלמה דורשת את כל השלבים בסוגיה, בדף או בדפים הזמינים. המספר הגדול
          מציג השלמות בתקופה. ״כיום״ מציג את המצב האחרון לאחר סנכרון, גם אם בוטל סימון או נוסף תוכן.
          סימון דף ידני אינו משלים שלבים.
        </p>
        <p>
          הפעילות נמדדת רק בהסכמה ובכפוף לסנכרון. מקף מציין שאין די נתונים. ״פעילים ב־15 הדקות האחרונות״,
          ״התחילו ללמוד״, ״רדומים״ וסימונים פתוחים אינם תלויים בטווח הנבחר.
        </p>
      </details>
    </>
  )
}

const defaults = { q: '', stage: '', status: '', start: '', end: '', sort: 'last', dir: 'desc', page: 1 }
const sortChoices = {
  name: 'תלמיד',
  registered: 'נרשם',
  last: 'פעילות אחרונה',
  current: 'מיקום בלימוד',
  done: 'התקדמות',
  topics: 'סוגיות',
  pages: 'דפים',
  flags: 'לא הבנתי',
  status: 'מצב',
}
function Students() {
  const args = dates()
  const metric = args.get('metric') as Metric
  const admins = args.get('admins') === '1'
  const [filters, update] = useState<typeof defaults>(history.state?.filters ?? defaults)
  const [query, search] = useState(filters.q)
  const [more, expand] = useState(!!(filters.start || filters.end || filters.stage || filters.status))
  const { q, stage, status, start, end, sort, dir, page } = filters
  function edit(changes: Partial<typeof defaults>) {
    const next = { ...filters, page: 1, ...changes }
    history.replaceState({ filters: next }, '')
    update(next)
  }
  useEffect(() => {
    if (query === q) return
    const t = setTimeout(() => edit({ q: query }), 300)
    return () => clearTimeout(t)
  }, [query, q])
  const { data: d, error } = useData<StudentList>(
    '/api/admin/students' + location.search,
    JSON.stringify({ ...filters, metric: metric || '' }),
  )
  const from = args.get('from'),
    to = args.get('to')
  const timed =
    metric &&
    !['recent', 'started', 'dormant', 'unclear', 'nowSugya', 'nowDaf', 'nowTractate'].includes(metric)
  const restoreY = useRef(history.state?.y)
  useEffect(() => {
    if (d && restoreY.current) {
      scrollTo(0, restoreY.current)
      restoreY.current = 0
    }
  }, [d])
  const toggle = () => {
    args.set('admins', admins ? '0' : '1')
    navigate('/admin/students?' + args)
  }
  return (
    <>
      <Header
        title="תלמידים"
        sub={
          <>
            {d ? num(d.count) + ' תלמידים' : 'רשימת תלמידים'}
            {metric === 'unclear' && d ? ' · ' + d.flags + ' סימונים פתוחים' : ''}
            {timed && from && to && (
              <>
                {' '}
                ·{' '}
                <bdi>
                  {short(from)} – {short(to)}
                </bdi>
              </>
            )}
          </>
        }
      >
        <Toggle active={admins} onChange={toggle} />
      </Header>
      <div className="tablebox panel">
        <div className="searchbar">
          <label>
            <Search />
            <input
              type="search"
              value={query}
              maxLength={320}
              onChange={(e) => search(e.target.value)}
              aria-label="חיפוש לפי שם או דוא״ל"
              placeholder="חיפוש לפי שם או דוא״ל"
            />
          </label>
          <button className="period" aria-expanded={more} onClick={() => expand(!more)}>
            <ListFilter />
            סינון
            <ChevronDown />
          </button>
          <select aria-label="מיון" value={sort} onChange={(e) => edit({ sort: e.target.value })}>
            {Object.entries(sortChoices).map(([v, l]) => (
              <option value={v} key={v}>
                {l}
              </option>
            ))}
          </select>
          <button className="period" onClick={() => edit({ dir: dir === 'asc' ? 'desc' : 'asc' })}>
            {dir === 'asc' ? 'סדר עולה ↑' : 'סדר יורד ↓'}
          </button>
        </div>
        {metric && Object.hasOwn(metrics, metric) && (
          <Link
            href={admins ? '/admin/students?admins=1' : '/admin/students'}
            className="tag"
            aria-label="הסרת סינון המדד"
          >
            {metrics[metric]}
            <X />
          </Link>
        )}
        {more && (
          <div className="extra">
            <label>
              מצב פעילות
              <select value={status} onChange={(e) => edit({ status: e.target.value })}>
                <option value="">כל המצבים</option>
                {Object.entries(statusNames).map(([v, l]) => (
                  <option value={v} key={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              התקדמות
              <select value={stage} onChange={(e) => edit({ stage: e.target.value })}>
                <option value="">כל השלבים</option>
                <option value="none">טרם נמדדה התחלה</option>
                <option value="learning">באמצע</option>
                <option value="daf">סיימו דף</option>
                <option value="tractate">סיימו מסכת</option>
              </select>
            </label>
            <label>
              נרשמו מתאריך
              <input
                type="date"
                value={start}
                max={end || localDate(Date.now())}
                onChange={(e) => edit({ start: e.target.value })}
              />
            </label>
            <label>
              עד תאריך
              <input
                type="date"
                value={end}
                min={start}
                max={localDate(Date.now())}
                onChange={(e) => edit({ end: e.target.value })}
              />
            </label>
            <button
              className="small"
              onClick={() => {
                search('')
                edit(defaults)
              }}
            >
              ניקוי מסננים
            </button>
          </div>
        )}
        {!d ? (
          <Wait error={error} />
        ) : !d.items.length ? (
          <p className="empty" role="status">
            לא נמצאו תלמידים בסינון הנוכחי.
          </p>
        ) : (
          <>
            <div className="roster">
              <div className="tableHead">
                {Object.entries(sortChoices).map(([key, l]) => (
                  <button
                    key={key}
                    onClick={() =>
                      edit({ sort: key, dir: sort === key && dir === 'desc' ? 'asc' : 'desc' })
                    }
                  >
                    {l}
                    {sort === key && (dir === 'desc' ? ' ↓' : ' ↑')}
                  </button>
                ))}
              </div>
              {d.items.map((s) => (
                <Link className="row" key={s.id} href={'/admin/students/' + s.id}>
                  <div className="person">
                    <Avatar s={s} />
                    <span>
                      <bdi>{s.name}</bdi>
                      <small dir="ltr">{s.email}</small>
                    </span>
                  </div>
                  <span data-title="נרשם">{date(s.registered)}</span>
                  <span data-title="פעילות אחרונה">
                    {s.last ? (
                      <>
                        {date(s.last)} <small>{clock(s.last)}</small>
                      </>
                    ) : (
                      'טרם נמדדה'
                    )}
                  </span>
                  <span className="place">{place(s.current)}</span>
                  <span className="done">
                    <bdi>{percent(s.done)}</bdi>
                    <progress max={steps.length} value={s.done} />
                  </span>
                  <span data-title="סוגיות">{s.topics}</span>
                  <span data-title="דפים">{s.pages}</span>
                  <span data-title="לא הבנתי" className={s.flags ? 'warn' : ''}>
                    {s.flags}
                  </span>
                  <Status s={s} />
                  <ChevronLeft className="go" />
                </Link>
              ))}
            </div>
            <div className="pager">
              <button
                disabled={page === 1}
                onClick={() => {
                  edit({ page: page - 1 })
                  scrollTo(0, 0)
                }}
              >
                <ChevronRight />
                הקודם
              </button>
              <span>
                עמוד {page} מתוך {Math.ceil(d.count / 25)}
              </span>
              <button
                disabled={page * 25 >= d.count}
                onClick={() => {
                  edit({ page: page + 1 })
                  scrollTo(0, 0)
                }}
              >
                הבא
                <ChevronLeft />
              </button>
            </div>
          </>
        )}
      </div>
      <p className="context">
        אחוז ההתקדמות מחושב מתוך {steps.length} השלבים הזמינים. מצב הפעילות מבוסס על 30 הימים האחרונים.
      </p>
    </>
  )
}
const events: Record<string, string> = {
  step_opened: 'פתיחת שלב',
  step_completed: 'השלמת שלב',
  review_revealed: 'גילוי תשובה בחזרה',
  chavruta_created: 'יצירת חברותא',
  chavruta_joined: 'הצטרפות לחברותא',
  sugya_completed: 'השלמת סוגיה',
  daf_completed: 'השלמת דף',
  tractate_completed: 'השלמת כל הדפים הזמינים',
}
function detail(key: string, kind: string) {
  if (kind === 'daf_completed') return dafNumber(Number(key))
  if (kind === 'tractate_completed' || !key) return ''
  const t = tosafot.find((x) => x.id === key)
  const s = pos(t?.stepId || key)
  if (!s) return ''
  return (
    pageName(s.ref) +
    ' · ' +
    (t ? 'תוספות · ' + t.title : kind === 'sugya_completed' ? s.lesson.title : s.title)
  )
}
function StudentPage({ id }: { id: string }) {
  const { data: d, error } = useData<Profile>('/api/admin/students/' + id)
  const back = (
    <button
      className="back"
      onClick={() => (history.state?.listing ? history.back() : navigate('/admin/students'))}
    >
      <ArrowRight />
      חזרה לתלמידים
    </button>
  )
  if (!d)
    return (
      <>
        {back}
        <Wait error={error} />
      </>
    )
  const s = d.student
  const checked = new Set(d.progress.filter((x) => x.field === 'done').map((x) => x.item_key))
  const flags = d.progress.filter((x) => x.field !== 'done')
  return (
    <div className="profile">
      {back}
      <header className="studentHeader">
        <Avatar s={s} />
        <div>
          <h1 tabIndex={-1}>
            <bdi>{s.name}</bdi>
          </h1>
          <span dir="ltr">{s.email}</span>
        </div>
        <Status s={s} />
        <div className="joined">
          נרשם ב־{date(s.registered)}
          <br />
          פעילות אחרונה · {s.last ? date(s.last) + ' ' + clock(s.last) : 'טרם נמדדה'}
        </div>
      </header>
      <section className="panel profileHero">
        <div>
          <span>מיקום אחרון בלימוד</span>
          <h2>{place(s.current)}</h2>
          <progress max={steps.length} value={s.done} />
          <div>
            {s.done} מתוך {steps.length} שלבים · {percent(s.done)}
          </div>
        </div>
        <div className="summary">
          {[
            [s.topics, 'סוגיות'],
            [s.pages, 'דפים'],
            [d.days, 'ימי לימוד'],
            [d.streak, 'ימים ברצף'],
          ].map(([v, l]) => (
            <div key={l}>
              <strong>{v}</strong>
              {l}
            </div>
          ))}
        </div>
      </section>
      <div className="pair">
        <section className="panel map">
          <h2>
            <BookOpenCheck />
            מפת התקדמות
          </h2>
          {folios.map((f) => {
            const group = lessons.filter(
              (l) => l.steps[0].ref.startsWith(f + 'a.') || l.steps[0].ref.startsWith(f + 'b.'),
            )
            const all = group.flatMap((l) => l.steps)
            return (
              <details key={f} open={s.current?.startsWith(f) ?? f === folios[0]}>
                <summary>
                  דף {dafNumber(+f)}{' '}
                  <small>
                    {all.filter((a) => checked.has(a.id)).length} מתוך {all.length} שלבים
                  </small>
                </summary>
                {group.map((l) => {
                  const n = l.steps.filter((a) => checked.has(a.id)).length
                  return (
                    <div className="topic" key={l.steps[0].id}>
                      {n === l.steps.length ? <CircleCheck /> : <BookOpen />}
                      <span>{l.title}</span>
                      <bdi>
                        {n}/{l.steps.length}
                      </bdi>
                      <progress value={n} max={l.steps.length} />
                    </div>
                  )
                })}
              </details>
            )
          })}
        </section>
        <div className="stack">
          <section className="panel">
            <h2>
              <CircleHelp />
              ״לא הבנתי״ פתוחים · {flags.length}
            </h2>
            {flags.length ? (
              flags.map((f) => (
                <p className="issue" key={f.item_key}>
                  {detail(f.item_key, '')}
                </p>
              ))
            ) : (
              <p className="empty">אין סימונים פתוחים.</p>
            )}
          </section>
          <section className="panel">
            <h2>
              <Clock3 />
              פעילות אחרונה
            </h2>
            {d.events.length ? (
              <ol className="timeline">
                {d.events.map((ev, i) => (
                  <li key={i}>
                    <span>
                      <b>{events[ev.kind]}</b>
                      <small>{detail(ev.item_key, ev.kind)}</small>
                    </span>
                    <time>
                      {date(ev.at)}
                      <br />
                      {clock(ev.at)}
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty">טרם נמדדה פעילות ב־90 הימים האחרונים.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
function App() {
  const [url, set] = useState(location.href)
  useEffect(() => {
    const onPop = () => set(location.href)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const route = new URL(url).pathname.replace(/\/$/, '')
  const dashboard = route === '/admin',
    list = route === '/admin/students'
  useEffect(() => {
    document.title = (dashboard ? 'לוח בקרה' : list ? 'תלמידים' : 'כרטיס תלמיד') + ' | ' + brand
    document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
    scrollTo(0, history.state?.y ?? 0)
  }, [url])
  return (
    <>
      <a className="skip" href="#content">
        דילוג לתוכן
      </a>
      <aside>
        <Link className="logo" href="/admin" aria-label={brand + ' — לוח בקרה'}>
          <img src="/learn/book.svg" alt="" />
          <span>
            {brand}
            <small>{slogan}</small>
          </span>
        </Link>
        <nav aria-label="ניווט ניהול">
          <Link href="/admin" aria-current={dashboard ? 'page' : undefined}>
            <LayoutDashboard />
            לוח בקרה
          </Link>
          <Link href="/admin/students" aria-current={!dashboard ? 'page' : undefined}>
            <UsersRound />
            תלמידים
          </Link>
          <a href="/learn/#personal">
            <ArrowLeft />
            לאזור האישי
          </a>
        </nav>
        <div className="secure">
          <ShieldCheck />
          אזור ניהול<small>מומלץ להפעיל אימות דו־שלבי בחשבון Google.</small>
        </div>
      </aside>
      <main id="content" key={url}>
        {dashboard ? (
          <DashboardPage />
        ) : list ? (
          <Students />
        ) : (
          <StudentPage id={route.split('/').at(-1)!} />
        )}
        <footer>{dedication}</footer>
      </main>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

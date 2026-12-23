import { useState } from 'react'
import {
  ArrowDown,
  Castle,
  History,
  Flame,
  Hammer,
  Crown,
  MapPinned,
  Maximize2,
  Moon,
  Sun,
  CalendarDays,
  ArrowLeft,
  ChevronLeft,
  House,
  Wheat,
  type LucideIcon,
} from 'lucide-react'
import type { Entry } from '../data/megillah/lessons.ts'
import { dates, defaultOpinion, friday, places, sabbath, schedule } from '../data/megillah/calendar.ts'
import { Modal } from '../components/ui.tsx'

const scenes = {
  walls: 'עיר מוקפת חומה בארץ ישראל, איור להמחשה',
  esther: 'אסתר ונשות שושן',
  study: 'דרשה בפני הקהל בשבת',
  scroll: 'מגילה לאור הנר',
  village: 'בני הכפרים מספקים מים ומזון',
  road: 'בדרך אל הבקי עם המגילה ביד',
}
type Scene = keyof typeof scenes
function Artwork({ scene }: { scene: Scene }) {
  return <div className={'art ' + scene} role="img" aria-label={scenes[scene]} />
}

const periods: [string, string, LucideIcon, string][] = [
  ['ימי יהושע', 'מוקפות חומה', Castle, 'כבר בימי יהושע בן נון עמדו חומות סביב שלוש הערים.'],
  ['ימי השופטים', 'חורבן הערים', Flame, 'בעקבות מעשה פילגש בגבעה חרבו ערי בנימין.'],
  [
    'ימי אלפעל',
    'בנייה מחדש',
    Hammer,
    'אלפעל בנה מחדש את הערים החרבות. כך מובן הפסוק בדברי הימים א׳ ח׳, י״ב.',
  ],
  ['ימי אסא', 'שיפוץ החומות', Crown, 'החומות נפלו בשנית ואסא מלך יהודה חיזק אותן.'],
]
function AreaMap() {
  return (
    <svg
      className="areaMap"
      viewBox="0 0 500 314"
      role="img"
      aria-label="מפת התמצאות משוערת. אונו מצפון מערב ללוד, ושתיהן ממזרח לים התיכון."
    >
      <defs>
        <pattern id="waves" patternUnits="userSpaceOnUse" width="32" height="20">
          <path d="M0 10 Q8 5 16 10 T32 10" stroke="#6598a4" opacity=".25" fill="none" />
        </pattern>
        <pattern
          id="hill"
          patternUnits="userSpaceOnUse"
          width="51"
          height="36"
          patternTransform="rotate(7)"
        >
          <path
            d="M3 22L18 6L36 22 M22 22L35 13L49 23 M9 22L18 12L16 20"
            stroke="#9d8e65"
            fill="none"
            opacity=".5"
          />
        </pattern>
        <g id="place">
          <circle r="9" fill="#f8f2de" stroke="#a57936" strokeWidth="2" />
          <circle r="5" fill="#183b57" />
        </g>
      </defs>
      <rect width="500" height="314" fill="#f4ecd4" />
      <path
        fill="#c8cfaa"
        opacity=".75"
        d="M318 0L302 31L326 45L314 85L360 159L340 170L369 214L354 279L372 315H501V0Z"
      />
      <path fill="url(#hill)" d="M331 0L325 37L350 71L341 99L374 160L369 212L386 257L368 315H501V0Z" />
      <path
        stroke="#b8a47d"
        strokeWidth="2"
        strokeDasharray="5 5"
        fill="none"
        d="M144 93L226 144L291 210L401 291 M189 0L226 144L170 249L124 318"
      />
      <path
        d="M0 0H197C171 30 178 74 142 91Q147 156 48 314H0Z"
        fill="#b3d3d7"
        stroke="#80a4a6"
        strokeWidth="2"
      />
      <path d="M0 0H197C171 30 178 74 142 91Q147 156 48 314H0Z" fill="url(#waves)" />
      <g textAnchor="middle" fontSize="17" fill="#506574">
        <text x="82" y="83" transform="rotate(-67 82 83)">
          הים התיכון
        </text>
        <text x="159" y="83">
          יפו
        </text>
        <circle cx="144" cy="93" r="4" fill="#506574" />
        <text x="443" y="35">
          צ׳
        </text>
        <path d="M443 40L434 72L443 65L452 72Z" fill="#17334c" stroke="white" />
        <use href="#place" x="226" y="144" />
        <use href="#place" x="291" y="210" />
        <g fontWeight="700" fontSize="22" fill="#152f48">
          <text x="226" y="123">
            אונו
          </text>
          <text x="291" y="189">
            לוד
          </text>
        </g>
        <text x="271" y="285" fontSize="15">
          מיקום משוער · לא לפי קנה מידה
        </text>
      </g>
    </svg>
  )
}

function Walls({ index }: { index: number }) {
  const [showMap, setMap] = useState(false)
  const [selected, select] = useState<number | null>(null)
  const [zoom, setZoom] = useState(false)
  const active = selected ?? [0, 2, 3, 3][index]
  const image = showMap ? <AreaMap /> : <Artwork scene="walls" />
  return (
    <>
      <div className="picture">
        {image}
        <button
          className="zoom icon"
          aria-label="הגדלת ההמחשה"
          title="הגדלה"
          onClick={() => setZoom(true)}
        >
          <Maximize2 />
        </button>
      </div>
      {zoom && (
        <Modal wide title={showMap ? 'מפת האזור' : scenes.walls} close={() => setZoom(false)}>
          <div className="largeArt">{image}</div>
        </Modal>
      )}
      <div className="wallDetails">
        <div className="row">
          <h3>
            {showMap ? (
              <>
                <MapPinned />
                מפת האזור
              </>
            ) : (
              <>
                <History />
                ציר הזמן
              </>
            )}
          </h3>
          <button className="textButton" onClick={() => setMap(!showMap)}>
            {showMap ? (
              <>
                <History />
                ציר הזמן
              </>
            ) : (
              <>
                <MapPinned />
                מפת האזור
              </>
            )}
          </button>
        </div>
        {showMap ? (
          <p>
            לוד ואונו שכנו במישור החוף, באזור נחלת בנימין. אונו מזוהה בדרך כלל עם כפר עאנה, באזור אור
            יהודה של היום. מיקומו המדויק של גיא החרשים שנוי במחלוקת ולכן לא סומן.
          </p>
        ) : (
          <>
            <div className="timeline">
              {periods.map(([era, action, Icon], i) => (
                <button
                  key={era}
                  aria-pressed={active === i}
                  onClick={() => select(selected === i ? null : i)}
                >
                  <span>
                    <Icon />
                  </span>
                  <b>{era}</b>
                  <small>{action}</small>
                </button>
              ))}
            </div>
            {selected !== null && (
              <p className="detail" role="status">
                {periods[selected][3]}
              </p>
            )}
          </>
        )}
      </div>
    </>
  )
}

function ReadingDates({ sat, index }: { sat: boolean; index: number }) {
  const [selected, set] = useState(defaultOpinion(sat, index))
  const options = sat ? sabbath : friday
  const choice = options[selected]
  return (
    <div className="dates">
      <h3>
        <CalendarDays />
        {sat ? 'י״ד באדר בשבת' : 'י״ד באדר ביום שישי'}
      </h3>
      <div className="options">
        {options.map((op, i) => (
          <button key={i} aria-pressed={i === selected} onClick={() => set(i)}>
            {!sat && <small>{op.group}</small>}
            {op.name}
          </button>
        ))}
      </div>
      <div className="calendarGrid">
        {places.map((place, i) => {
          const Icon = [Wheat, House, Castle][i],
            n = choice.days[i]
          return (
            <div key={place} className={n === 14 ? 'today' : ''}>
              <Icon />
              {place}
              <strong>{dates[n]}</strong>
              {schedule(sat, n)}
            </div>
          )
        })}
      </div>
      <p className="rule">{choice.rule}</p>
      <details>
        <summary>השוואת כל הדעות</summary>
        <table>
          <thead>
            <tr>
              <th>השיטה</th>
              {places.map((p) => (
                <th key={p}>{p}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {options.map(({ group, name, days }, i) => (
              <tr key={i} className={i === selected ? 'tint' : ''}>
                <th>
                  {!sat && <small>{group} · </small>}
                  {name}
                </th>
                {days.map((n, j) => (
                  <td key={j}>{schedule(sat, n)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <small className="muted">לפי המקרים שבגמרא, במסגרת לוח השנה של תקופת המשנה.</small>
    </div>
  )
}

function CalendarOrder() {
  const [byDate, set] = useState(false)
  const rows = [
    ['שישי', 13],
    ['שבת', 12],
    ['ראשון', 11],
  ] as const
  return (
    <div className="dates">
      <h3>
        <CalendarDays />
        סדר הקריאה בכפרים
      </h3>
      <div className="options">
        <button aria-pressed={!byDate} onClick={() => set(false)}>
          לפי ימי השבוע
        </button>
        <button aria-pressed={byDate} onClick={() => set(true)}>
          לפי התאריכים
        </button>
      </div>
      <div className="orderGrid">
        <b>י״ד באדר חל ביום</b>
        <span />
        <b>קריאת הכפרים בחמישי</b>
        {(byDate ? [...rows].reverse() : rows).map(([day, n]) => (
          <div key={day}>
            <span>{day}</span>
            <ArrowLeft />
            <strong>{dates[n]} באדר</strong>
          </div>
        ))}
      </div>
      <p className="rule">
        {byDate
          ? 'התאריכים עולים, אך ימי השבוע מופיעים בסדר הפוך.'
          : 'בסדר של המשנה ימי השבוע מתקדמים. תאריכי הקריאה המוקדמת הולכים לאחור.'}
      </p>
    </div>
  )
}

function NightDay({ index }: { index: number }) {
  return (
    <div className="nightDay">
      <h3>מה עושים בכל זמן?</h3>
      <table>
        <thead>
          <tr>
            <th />
            <th>
              <Moon /> בלילה
            </th>
            <th>
              <Sun /> ביום
            </th>
          </tr>
        </thead>
        <tbody>
          <tr className={index === 1 ? 'tint' : ''}>
            <th>{index === 0 ? 'המימרה' : 'בני הישיבה'}</th>
            <td>קריאת המגילה</td>
            <td>{index === 0 ? '״ולשנותה״?' : 'לימוד משניות'}</td>
          </tr>
          {index > 1 && (
            <tr className="tint">
              <th>רבי ירמיה</th>
              <td>קריאת המגילה</td>
              <td>קריאה חוזרת</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

function Diagram({ entry }: { entry: Entry }) {
  const {
    lesson: { visual },
    index,
  } = entry
  if (visual === 'scroll') return <NightDay index={index} />
  if (visual === 'village' && index > 0 && index < 3)
    return (
      <div className="miniDays">
        <h3>
          <CalendarDays />
          אפשר להקדים שוב?
        </h3>
        <div>
          <s>{index === 1 ? 'חמישי · י׳' : 'שני · י״א'}</s>
          <ChevronLeft />
          <b>{index === 1 ? 'שני · י״ד' : 'חמישי · י״ד'}</b>
        </div>
        <p>{index === 1 ? 'י׳ באדר מוקדם מדי לקריאה.' : 'לא מקדימים מיום כניסה אחד לאחר.'}</p>
      </div>
    )
  if (visual === 'village' && index === 4)
    return (
      <div className="comparison">
        <div>
          <b>כדי שיספקו</b>
          <span>מטרה לעתיד</span>עבור הכרכים
        </div>
        <ArrowLeft />
        <div>
          <b>מפני שמספקים</b>
          <span>גמול על העזרה</span>עבור הכפרים
        </div>
      </div>
    )
  const [heading, items] =
    visual === 'esther'
      ? ([
          'מהגזירה לחיוב במצווה',
          ['גזירת המן כללה גם נשים', 'גם הנשים ניצלו מהגזירה', 'גם הן חייבות במקרא מגילה'],
        ] as const)
      : visual === 'study'
        ? ([
            'מהלך הסוגיה',
            [
              'בפורים שחל בשבת דורשים בציבור',
              'הרי בכל חג לומדים את הלכותיו!',
              'הדרשה מותרת גם כשהקריאה נדחית',
            ].slice(0, index + 1),
          ] as const)
        : visual === 'road'
          ? index < 2
            ? ([
                'גזירת רבה',
                ['אדם צריך ללמוד לקרוא', 'הולך עם המגילה אל הבקי', 'חשש לנשיאה ברשות הרבים'],
              ] as const)
            : ([
                'טעמו של רב יוסף',
                ['יום קריאת המגילה', 'העניים מצפים למתנות', 'בשבת אי אפשר לחלק את הכסף'],
              ] as const)
          : ([
              'למי נועדה ההקלה?',
              index === 0
                ? ['בני הכפרים קוראים מוקדם', 'פנויים לספק מזון ביום פורים']
                : ['אינם מתכנסים בשני ובחמישי', 'קוראים במועד הרגיל', 'כיצד זה מועיל לכרכים?'],
            ] as const)
  return (
    <div className="diagram">
      <h3>{heading}</h3>
      {items.map((name, i) => (
        <div key={name}>
          {i > 0 && <ArrowDown />}
          <span className={'phase' + i}>{name}</span>
        </div>
      ))}
    </div>
  )
}

export function Visuals({ entry }: { entry: Entry }) {
  const {
    lesson: { visual },
    index,
  } = entry
  const [zoom, setZoom] = useState(false)
  if (visual === 'walls') return <Walls index={index} />
  if (visual === 'friday' || visual === 'sabbath')
    return <ReadingDates sat={visual === 'sabbath'} index={index} />
  if (visual === 'order') return <CalendarOrder />
  const scene = visual === 'road' && index >= 2 ? 'village' : visual
  return (
    <>
      <div className="picture">
        <Artwork scene={scene} />
        <button
          className="zoom icon"
          title="הגדלת האיור"
          aria-label="הגדלת האיור"
          onClick={() => setZoom(true)}
        >
          <Maximize2 />
        </button>
      </div>
      {zoom && (
        <Modal wide title={scenes[scene]} close={() => setZoom(false)}>
          <div className="largeArt">
            <Artwork scene={scene} />
          </div>
        </Modal>
      )}
      <Diagram entry={entry} />
    </>
  )
}

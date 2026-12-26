import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import {
  BookOpen,
  CircleHelp,
  ChevronDown,
  Coins,
  Footprints,
  Droplets,
  Users,
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  LockKeyhole,
  ArrowRight,
  ScrollText,
  Ban,
  HandHeart,
  Megaphone,
  Utensils,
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
  House,
  Wheat,
  type LucideIcon,
} from 'lucide-react'
import type { Entry } from '../data/megillah/lessons.ts'
import { dates, friday, places, sabbath, schedule } from '../data/megillah/calendar.ts'
import { guideFor } from '../data/megillah/dialogue.ts'
import '../styles/visuals.css'
import { Modal } from '../components/ui.tsx'

import { illustrated, illustrations } from '../data/megillah/art.ts'
import { FiveScene, sceneTitle } from './FiveScene.tsx'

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

// Never advance on mount. Under reduced motion each press advances a single frame.
const motionQuery = '(prefers-reduced-motion: reduce)'
function subscribeMotion(change: () => void) {
  const media = window.matchMedia(motionQuery)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const reducedMotion = () => window.matchMedia(motionQuery).matches

function useSequence(length: number, initial: number, cue = initial) {
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion)
  const [frame, setFrame] = useState(initial)
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused' | 'ended'>('idle')
  const playing = status === 'playing' && !reduced
  function select(index: number) {
    setStatus('idle')
    setFrame(index)
  }
  // Reset manual comparisons when the speaker changes, retaining the same DOM
  // nodes so the reader can follow a place moving to its new date.
  const [previousCue, setPreviousCue] = useState(cue)
  if (previousCue !== cue) {
    setPreviousCue(cue)
    select(initial)
  }
  function start() {
    if (reduced) select((frame + 1) % length)
    else if (playing) setStatus('paused')
    else {
      if (status !== 'paused') setFrame(0)
      setStatus('playing')
    }
  }
  useEffect(() => {
    if (reduced && status === 'playing') setStatus('idle')
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (frame === length - 1) setStatus('ended')
      else setFrame(frame + 1)
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [frame, length, playing, reduced, status])
  return { start, select, frame, length, status, reduced, playing }
}
type Sequence = ReturnType<typeof useSequence>

function Playback({ player }: { player: Sequence }) {
  const { reduced, frame, playing, length, status, start, select } = player
  const label = reduced
    ? 'צעד הבא בהמחשה'
    : playing
      ? 'השהיית ההמחשה'
      : status === 'paused'
        ? 'המשך ההמחשה'
        : status === 'ended'
          ? 'הפעלה מחדש'
          : 'הפעלת ההמחשה'
  const Icon = reduced ? ArrowLeft : playing ? Pause : status === 'ended' ? RotateCcw : Play
  return (
    <div className="visualPlayback">
      <button type="button" onClick={start} aria-label={label}>
        <Icon aria-hidden="true" />
        {reduced
          ? 'צעד הבא'
          : playing
            ? 'השהיה'
            : status === 'paused'
              ? 'המשך'
              : status === 'ended'
                ? 'שוב'
                : 'הפעלה'}
      </button>
      <span className="visualTrack" aria-hidden="true">
        {Array.from({ length }, (_, i) => (
          <i key={i} data-current={i === frame} data-past={i < frame} />
        ))}
      </span>
      <button
        type="button"
        aria-label="חזרה לתחילת ההמחשה"
        title="חזרה לתחילת ההמחשה"
        onClick={() => select(0)}
      >
        <SkipBack aria-hidden="true" />
      </button>
    </div>
  )
}

function Picture({ scene, map = false }: { scene: Scene; map?: boolean }) {
  const [zoom, setZoom] = useState(false)
  const image = map ? <AreaMap /> : <Artwork scene={scene} />
  return (
    <>
      <div className="picture">
        {image}
        <button
          className="zoom icon"
          title="הגדלה"
          aria-label={scene === 'walls' ? 'הגדלת ההמחשה' : 'הגדלת האיור'}
          onClick={() => setZoom(true)}
        >
          <Maximize2 />
        </button>
      </div>
      {zoom && (
        <Modal wide title={map ? 'מפת האזור' : scenes[scene]} close={() => setZoom(false)}>
          <div className="largeArt">{image}</div>
        </Modal>
      )}
    </>
  )
}

function Walls({ index, turnIndex }: { index: number; turnIndex: number }) {
  const [showMap, setMap] = useState(false)
  const player = useSequence(periods.length, index === 0 ? 0 : index === 1 && turnIndex === 0 ? 2 : 3)
  return (
    <>
      <Picture scene="walls" map={showMap} />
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
          <button
            className="textButton"
            onClick={() => {
              player.select(player.frame)
              setMap(!showMap)
            }}
          >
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
                <button key={era} aria-pressed={player.frame === i} onClick={() => player.select(i)}>
                  <span>
                    <Icon />
                  </span>
                  <b>{era}</b>
                  <small>{action}</small>
                </button>
              ))}
            </div>
            <p className="detail" role="status">
              {periods[player.frame][3]}
            </p>
            <Playback player={player} />
          </>
        )}
      </div>
    </>
  )
}

const placeIcons = [Wheat, House, Castle]

function ReadingDates({
  sat,
  opinion,
  turnIndex,
}: {
  sat: boolean
  opinion?: number
  turnIndex: number
}) {
  const options = sat ? sabbath : friday
  const initial = opinion ?? -1
  const player = useSequence(options.length, initial, turnIndex)
  const choice = options[player.frame]
  const comparing = player.frame !== initial
  const days = sat ? [12, 13, 14, 15] : [13, 14, 15]
  const subject = choice && (sat ? choice.name : choice.group + ' · ' + choice.name)
  const description =
    choice &&
    places
      .map((place, i) => place + ' ביום ' + schedule(sat, choice.days[i]) + ' ' + dates[choice.days[i]])
      .join(', ')
  return (
    <div className="dates">
      <h3>
        <CalendarDays />
        {sat ? 'י״ד באדר בשבת' : 'י״ד באדר ביום שישי'}
      </h3>
      <div className="options" role="group" aria-label="בחירת דעה להמחשה">
        {options.map((op, i) => (
          <button key={i} aria-pressed={i === player.frame} onClick={() => player.select(i)}>
            {!sat && <small>{op.group}</small>}
            {op.name}
          </button>
        ))}
      </div>
      <div className="visualCaption">
        <b>{!choice ? 'איזו דעה נבדוק?' : comparing ? 'השוואה' : 'לפי הקטע'}</b>
        {comparing && (
          <button className="visualReturn textButton" onClick={() => player.select(initial)}>
            <ArrowRight />
            חזרה לקטע
          </button>
        )}
      </div>
      <div className="calendarGrid" aria-hidden="true">
        <div className="visualDateHead">
          <span>באדר</span>
          {days.map((n) => (
            <span key={n} data-blocked={schedule(sat, n) === 'שבת'}>
              <b>{dates[n]}</b>
              {schedule(sat, n)}
            </span>
          ))}
        </div>
        {places.map((place, i) => {
          const Icon = placeIcons[i]
          const n = choice?.days[i]
          const width = 100 / days.length
          return (
            <div key={place} className="visualDateRow">
              <span>{place}</span>
              <span className="visualLanes">
                {days.map((date) => (
                  <i key={date} data-blocked={schedule(sat, date) === 'שבת'} />
                ))}
                {n && (
                  <span
                    className="visualMarker"
                    style={{ width: width + '%', right: days.indexOf(n) * width + '%' }}
                  >
                    <Icon />
                    <strong>{dates[n]}</strong>
                  </span>
                )}
              </span>
            </div>
          )
        })}
      </div>
      <div className="visualBlocked">
        <LockKeyhole />
        אין קוראים את המגילה בשבת
      </div>
      <Playback player={player} />
      <div role="status" aria-atomic="true" className="rule">
        {choice ? (
          <>
            <b>{subject}</b>
            <span className="visualSr">{description}. </span>
            {choice.rule}
          </>
        ) : (
          'בחרו דעה כדי לראות מתי קוראים בכפרים, בעיירות ובערים המוקפות חומה.'
        )}
      </div>
      {!sat && (player.frame === 1 || player.frame === 3) && (
        <p className="visualContrast">
          <b>אותו מועד, טעם שונה.</b> רבי שומר על י״ד לעיירות. לפי רבי יוסי המוקפים אינם מקדימים את
          העיירות. בשתי השיטות הם קוראים יחד בשישי.
        </p>
      )}
      <details>
        <summary>השוואת כל הדעות</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">השיטה</th>
              {places.map((p) => (
                <th key={p} scope="col">
                  {p}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {options.map(({ group, name, days }, i) => (
              <tr key={i} className={i === player.frame ? 'tint' : ''}>
                <th scope="row">
                  {!sat && <small>{group} · </small>}
                  {name}
                </th>
                {days.map((n, j) => (
                  <td key={j}>
                    {schedule(sat, n)}
                    <small>{dates[n]}</small>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <small className="muted">לפי המקרים שבגמרא, במסגרת לוח השנה של תקופת המשנה.</small>
      </details>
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
  const player = useSequence(rows.length, 0)
  const order = byDate ? [...rows].reverse() : rows
  const [day, date] = order[player.frame]
  function change(value: boolean) {
    set(value)
    player.select(0)
  }
  return (
    <div className="dates">
      <h3>
        <CalendarDays />
        סדר הקריאה בכפרים
      </h3>
      <div className="options">
        <button aria-pressed={!byDate} onClick={() => change(false)}>
          לפי ימי השבוע
        </button>
        <button aria-pressed={byDate} onClick={() => change(true)}>
          לפי התאריכים
        </button>
      </div>
      <div className="visualOrder">
        <div>
          <b>י״ד באדר חל ביום</b>
          <b>קוראים בחמישי</b>
        </div>
        {order.map(([d, n], i) => (
          <button key={d} onClick={() => player.select(i)} aria-pressed={i === player.frame}>
            <span>{d}</span>
            <ArrowLeft />
            <span>{dates[n]} באדר</span>
          </button>
        ))}
      </div>
      <p role="status" className="rule">
        כשי״ד חל ביום {day}, הכפרים מקדימים{' '}
        {date === 13 ? 'ביום אחד' : date === 12 ? 'ביומיים' : 'בשלושה ימים'} וקוראים בחמישי,{' '}
        {dates[date]} באדר.
      </p>
      <Playback player={player} />
      <p className="visualContrast">
        {byDate
          ? 'התאריכים עולים, אך ימי השבוע מופיעים בסדר הפוך.'
          : 'בסדר של המשנה ימי השבוע מתקדמים. תאריכי הקריאה המוקדמת הולכים לאחור.'}
      </p>
    </div>
  )
}

function NightDay({ index }: { index: number }) {
  const player = useSequence(2, 1)
  const day = player.frame === 1
  return (
    <div className="nightDay">
      <h3>מה עושים בכל זמן?</h3>
      <table>
        <thead>
          <tr>
            <th scope="col">הפירוש</th>
            <th scope="col">
              <button aria-pressed={!day} onClick={() => player.select(0)}>
                <Moon />
                בלילה
              </button>
            </th>
            <th scope="col">
              <button aria-pressed={day} onClick={() => player.select(1)}>
                <Sun />
                ביום
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">
              {index === 0 ? 'המימרה' : 'בני הישיבה'}
              {index > 1 && <small>הבנה שנדחתה</small>}
            </th>
            <td className={!day ? 'tint' : ''}>קריאת המגילה</td>
            <td className={day ? 'tint' : ''}>{index === 0 ? '״ולשנותה״?' : 'לימוד משניות'}</td>
          </tr>
          {index > 1 && (
            <tr>
              <th scope="row">רבי ירמיה</th>
              <td className={!day ? 'tint' : ''}>קריאת המגילה</td>
              <td className={day ? 'tint' : ''}>קריאה חוזרת</td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="rule" role="status">
        {!day
          ? 'בלילה קוראים את מגילת אסתר.'
          : index === 0
            ? 'מה פירוש ״ולשנותה״ ביום?'
            : index === 1
              ? 'בני הישיבה סברו תחילה שביום לומדים משניות.'
              : 'ביום חוזרים וקוראים את אותה המגילה.'}
      </p>
      <Playback player={player} />
    </div>
  )
}

type Frame = [LucideIcon, string, string]
type Story = { title: string; frames: Frame[] }
function storyFor(entry: Entry): Story {
  const {
    lesson: { visual },
    index,
  } = entry
  if (visual === 'esther')
    return {
      title: 'מדוע נשים חייבות בקריאה?',
      frames: [
        [ScrollText, 'הגזירה', 'לפי רש״י, גזירת המן כללה גם את הנשים.'],
        [Users, 'ההצלה', 'גם הנשים ניצלו בנס פורים.'],
        [BookOpen, 'החיוב', 'לכן גם נשים חייבות בקריאת המגילה המפרסמת את הנס.'],
      ],
    }
  if (visual === 'study') {
    const frames: Frame[] = [
      [CalendarDays, 'שבת', 'פורים חל בשבת.'],
      [Megaphone, 'דרשה', 'רבי יהושע בן לוי מלמד שדורשים בציבור בענייני פורים.'],
    ]
    if (index === 1)
      frames.push([CircleHelp, 'קושיה', 'כבר תיקנו ללמוד בכל חג את הלכותיו. מה מיוחד בפורים?'])
    if (index === 2)
      frames.splice(1, 0, [
        Ban,
        'גזירה',
        'החשש מפני נשיאת המגילה ברשות הרבים דוחה את קריאתה בשבת. הדרשה נשארת במקומה.',
      ])
    return { title: 'פורים בשבת', frames }
  }
  if (visual === 'road') {
    if (index === 3)
      return {
        title: 'מה מקדימים עם הקריאה?',
        frames: [
          [BookOpen, 'קריאה', 'בני הכפרים קוראים ביום הכניסה המוקדם.'],
          [Coins, 'מתנות', 'באותו יום גובים כסף ומחלקים מתנות לאביונים.'],
          [Utensils, 'סעודה', 'שמחת פורים והסעודה נשארות במועדן.'],
        ],
      }
    if (index === 2)
      return {
        title: 'טעמו של רב יוסף',
        frames: [
          [ScrollText, 'קריאה', 'העניים יודעים מתי קוראים את המגילה.'],
          [HandHeart, 'ציפייה', 'באותו יום הם מצפים לקבל מתנות לאביונים.'],
          [Coins, 'חלוקה', 'בשבת אי אפשר לחלק את הכסף, ולכן מקדימים את הקריאה.'],
        ],
      }
    return {
      title: 'החשש של רבה',
      frames: [
        [
          BookOpen,
          'לימוד',
          index === 0
            ? 'אדם שחייב לקרוא מגילה אינו בקי בקריאה.'
            : 'גם בשופר ובלולב אדם עלול להזדקק לעזרה בקיום המצווה.',
        ],
        [Footprints, 'בדרך', 'האדם עלול לצאת בשבת עם החפץ בידו בדרך אל הבקי.'],
        [Ban, 'חשש', 'בדרך הוא עלול להעביר את החפץ ארבע אמות ברשות הרבים.'],
      ],
    }
  }
  if (index === 1 || index === 2) {
    const monday = index === 1
    return {
      title: 'האם אפשר להקדים שוב?',
      frames: [
        [
          CalendarDays,
          monday ? 'שני · י״ד' : 'חמישי · י״ד',
          'י״ד באדר הוא בעצמו יום כניסה של בני הכפרים.',
        ],
        [CircleHelp, monday ? 'חמישי · י׳' : 'שני · י״א', 'הצעת הגמרא היא להקדים ליום הכניסה הקודם.'],
        [
          Ban,
          'הצעה נדחית',
          monday
            ? 'י׳ באדר מוקדם מדי. המועד הראשון שקבעו חכמים הוא י״א.'
            : 'י״א הוא תאריך אפשרי, אבל אין מקדימים מיום כניסה אחד לאחר.',
        ],
      ],
    }
  }
  if (index === 3)
    return {
      title: 'כשאין יום כניסה קבוע',
      frames: [
        [Wheat, 'בכפר', 'בני הכפר אינם מתכנסים בשני ובחמישי.'],
        [BookOpen, 'קוראים בי״ד', 'רבי יהודה אומר שבמקרה הזה קוראים בזמן הרגיל.'],
        [CircleHelp, 'ובכרך?', 'אם ההקלה נועדה לבני הכרך, מדוע שיפסידו את האספקה?'],
      ],
    }
  if (index === 4)
    return {
      title: 'שינוי המילה משנה את ההסבר',
      frames: [
        [CircleHelp, 'כדי שיספקו', 'הבנה שנדחתה. מקדימים כדי לפנות את זמנם לספק מזון בפורים.'],
        [Droplets, 'מפני שמספקים', 'ההקלה ניתנת לבני הכפרים בתמורה למים ולמזון שהם כבר מספקים.'],
      ],
    }
  return {
    title: 'למי נועדה ההקלה?',
    frames: [
      [Wheat, 'כפרים', 'בשני ובחמישי נכנסים בני הכפרים לעיירות.'],
      [BookOpen, 'קריאה', 'במקרים מסוימים הם רשאים לקרוא אז את המגילה מראש.'],
      [Droplets, 'אספקה', 'לפי ההבנה הראשונה, כך יוכלו להביא מים ומזון לבני הכרכים בפורים.'],
    ],
  }
}

// A turn may introduce a question before the answer appears in the same passage.
function focusFrame(entry: Entry, turnIndex: number) {
  const {
    index,
    lesson: { visual },
  } = entry
  if (visual === 'esther') return turnIndex === 0 ? 2 : 1
  if (visual === 'study') return index === 0 ? 1 : index === 1 ? 2 : turnIndex === 1 ? 1 : 2
  if (visual === 'village') {
    if (index === 0) return turnIndex + 1
    if (index === 1) return Math.max(0, turnIndex - 1)
    if (index === 3) return turnIndex + 1
  }
  if (visual === 'road' && index === 2) return turnIndex === 0 ? 1 : 2
  return turnIndex
}

function Storyboard({ entry, turnIndex }: { entry: Entry; turnIndex: number }) {
  const { title, frames } = storyFor(entry)
  const player = useSequence(frames.length, focusFrame(entry, turnIndex))
  return (
    <div className="visualStory">
      <h3>{title}</h3>
      <div className="visualFrames">
        {frames.map(([Icon, label], i) => (
          <button key={label} aria-pressed={player.frame === i} onClick={() => player.select(i)}>
            <span>
              <Icon />
            </span>
            {label}
          </button>
        ))}
      </div>
      <p className="rule" role="status">
        {frames[player.frame][2]}
      </p>
      <Playback player={player} />
    </div>
  )
}

type Props = { entry: Entry; turnIndex: number; compact: boolean }
function Illustration({ entry, turnIndex }: Omit<Props, 'compact'>) {
  const {
    lesson: { visual },
    index,
  } = entry
  if (illustrated(visual)) return <FiveScene entry={entry} scene={visual} turnIndex={turnIndex} />
  if (visual === 'walls') return <Walls index={index} turnIndex={turnIndex} />
  if (visual === 'friday' || visual === 'sabbath') {
    const turn = guideFor(entry).turns[turnIndex]
    return <ReadingDates sat={visual === 'sabbath'} opinion={turn?.opinion} turnIndex={turnIndex} />
  }
  if (visual === 'order') return <CalendarOrder />
  return (
    <>
      <Picture scene={visual === 'road' && index >= 2 ? 'village' : visual} />
      {visual === 'scroll' ? (
        <NightDay index={index} />
      ) : (
        <Storyboard entry={entry} turnIndex={turnIndex} />
      )}
    </>
  )
}

function Preview({ entry, turnIndex, expanded }: Omit<Props, 'compact'> & { expanded: boolean }) {
  const { visual } = entry.lesson
  const action = expanded ? 'סגירת ההמחשה' : 'המחשה'
  if (illustrated(visual))
    return (
      <>
        <span aria-hidden="true" className={'visualThumb dafArt ' + illustrations[visual]} />
        <span className="visualPreview">
          <b>{action}</b>
          {sceneTitle(entry, visual)}
        </span>
      </>
    )
  if (visual === 'friday' || visual === 'sabbath') {
    const sat = visual === 'sabbath'
    const op = guideFor(entry).turns[turnIndex]?.opinion
    const choice = op === undefined ? undefined : (sat ? sabbath : friday)[op]
    const title = sat ? 'י״ד בשבת' : 'י״ד בשישי'
    if (choice)
      return (
        <span className="visualPreview">
          <b>
            {action} · {title} · {choice.name}
            {!sat && choice.name === 'תנא קמא' ? ' (' + choice.group + ')' : ''}
          </b>
          <span className="visualQuickDays">
            {places.map((place, i) => {
              const Icon = placeIcons[i],
                day = choice.days[i]
              return (
                <span key={place}>
                  <span className="visualSr">{place} קוראים ביום </span>
                  <Icon aria-hidden="true" />
                  {schedule(sat, day)} <span className="visualSr">{dates[day]} באדר. </span>
                </span>
              )
            })}
          </span>
        </span>
      )
    return (
      <>
        <CalendarDays />
        <span className="visualPreview">
          <b>
            {action} · {title}
          </b>
          מי קורא מתי?
        </span>
      </>
    )
  }
  if (visual === 'order')
    return (
      <>
        <CalendarDays />
        <span className="visualPreview">
          <b>{action}</b>מתי קוראים בכפרים?
        </span>
      </>
    )
  const title =
    visual === 'walls'
      ? 'ציר הזמן ומפת הערים'
      : visual === 'scroll'
        ? 'מה קוראים בלילה וביום?'
        : storyFor(entry).title
  const scene = visual === 'road' && entry.index >= 2 ? 'village' : visual
  return (
    <>
      <span aria-hidden="true" className={'art visualThumb ' + scene} />
      <span className="visualPreview">
        <b>{action}</b>
        {title}
      </span>
    </>
  )
}

export function Visuals({ entry, turnIndex = 0, compact = false }: Props) {
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const calendar = entry.lesson.visual === 'friday' || entry.lesson.visual === 'sabbath'
  return (
    <section className={'readVisual' + (compact ? ' compact' : '')} aria-label="המחשה חזותית">
      {compact && (
        <button
          type="button"
          className="visualToggle"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <Preview entry={entry} turnIndex={turnIndex} expanded={expanded} />
          <ChevronDown />
        </button>
      )}
      <div id={id} hidden={compact && !expanded}>
        {(!compact || expanded) && (
          <Illustration
            key={calendar ? entry.id : entry.id + '/' + turnIndex}
            entry={entry}
            turnIndex={turnIndex}
          />
        )}
      </div>
    </section>
  )
}

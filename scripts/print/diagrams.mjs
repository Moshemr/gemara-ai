// Static print companions. Only the arguments already reached on this page are shown.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ArrowLeft,
  Ban,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Castle,
  Check,
  CircleHelp,
  Coins,
  Crown,
  Droplets,
  Flame,
  Footprints,
  Hammer,
  HandHeart,
  History,
  House,
  MapPin,
  Megaphone,
  Moon,
  Repeat2,
  ScrollText,
  Sprout,
  Sun,
  Users,
  Utensils,
  Volume2,
  Wheat,
  X,
} from 'lucide-react'
import { dates, friday, places, sabbath, schedule } from '../../src/data/megillah/calendar.ts'
import { guideFor } from '../../src/data/megillah/dialogue.ts'
import { five } from './dafFive.mjs'

const esc = (str) => str.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const icon = (Icon) =>
  renderToStaticMarkup(createElement(Icon, { size: 20, strokeWidth: 1.7, 'aria-hidden': true }))

function frame(Icon, title, body, note, compact = false) {
  return `<section dir="rtl" class="pd-diagram${compact ? ' pd-short' : ''}">
    <div class="pd-heading">${icon(Icon)}${esc(title)}</div>
    ${body}
    ${note ? `<div class="pd-note">${esc(note)}</div>` : ''}
  </section>`
}

function sequence(Icon, title, cells, note, joined = false) {
  const columns = cells
    .map(
      ([symbol, label, detail, accent], i) =>
        `<div class="pd-cell${accent ? ' pd-' + accent : ''}">
       ${joined && i ? `<span class="pd-next">${icon(ArrowLeft)}</span>` : ''}
       ${icon(symbol)}<div class="pd-label">${esc(label)}</div><div>${esc(detail)}</div>
     </div>`,
    )
    .join('')
  return frame(Icon, title, `<div class="pd-cells">${columns}</div>`, note)
}

const placeIcons = [Wheat, House, Castle]
const dateOf = (n, sat) => schedule(sat, n) + ' · ' + dates[n]

// Limit the comparison to the two views in focus. The ordinal of a Tanna Kamma
// in the list is significant: the two baraitot give distinct positions.
function comparison(entry) {
  const sat = entry.lesson.visual === 'sabbath'
  const opinions = sat ? sabbath : friday
  const title = sat ? 'י״ד בשבת' : 'י״ד בשישי'
  const active = new Set(
    guideFor(entry)
      .turns.map((t) => t.opinion)
      .filter((n) => n !== undefined),
  )
  const rows = (a, b) =>
    [a, b].map((n) => [opinions[n].name, opinions[n], sat, active.size === 1 && active.has(n)])
  const table = (caption, lines, note) => {
    const headings = places
      .map((name, i) => `<th scope="col">${icon(placeIcons[i])}${esc(name)}</th>`)
      .join('')
    const content = lines
      .map(
        ([label, op, isSat, focus]) =>
          `<tr${focus ? ' class="pd-focus"' : ''}><th scope="row">${esc(label)}</th>${op.days.map((n) => `<td>${dateOf(n, isSat)}</td>`).join('')}</tr>`,
      )
      .join('')
    return frame(
      CalendarDays,
      caption,
      `<table class="pd-table"><thead><tr><th scope="col">השיטה</th>${headings}</tr></thead><tbody>${content}</tbody></table>`,
      note,
    )
  }
  if (entry.id === '4b.7')
    return sequence(
      CalendarDays,
      'י״ד בשישי · סדר הקריאה במשנה',
      [
        [Wheat, dateOf(13, false), 'כפרים'],
        [House, dateOf(14, false), 'עיירות ומוקפים', 'accent'],
        [Ban, dateOf(15, false), 'אין קוראים', 'stop'],
      ],
      'עקבו אחרי העיירות והמוקפים. באילו שיטות יישארו שתי הקבוצות יחד?',
    )
  if (entry.id === '4b.14')
    return table(
      'י״ד בשישי · תנא קמא בכל אחת משתי הברייתות',
      [
        ['תנא קמא · א׳', friday[0], false],
        ['תנא קמא · ב׳', friday[2], false, true],
      ],
      'בשתי הברייתות הכפרים קוראים בחמישי. שימו לב מי מצטרף אליהם בכל אחת.',
    )
  if (entry.id === '4b.17')
    return table(
      'י״ד בשישי · שתי דרכים לאותו לוח',
      [
        ['רבי · א׳', friday[1], false],
        ['רבי יוסי · ב׳', friday[3], false],
      ],
      'רבי שומר על י״ד לעיירות. רבי יוסי שומר שהמוקפים לא יקדימו את העיירות.',
    )
  if (entry.id === '4b.18')
    return table(
      title + ' · מי מקדים עד יום הכניסה?',
      rows(0, 1),
      'בשבת זו י״ד באדר. ט״ו, יום הקריאה של המוקפים, חל למחרת.',
    )
  if (entry.id === '4b.19')
    return table(
      'לשיטת רבי · מה ההבדל בין י״ד בשישי לי״ד בשבת?',
      [
        ['רבי · י״ד בשישי', friday[1], false],
        ['רבי · י״ד בשבת', sabbath[1], true, true],
      ],
      'בשני המקרים הכפרים קוראים בחמישי. בדקו מה התאריך בחודש בכל אחד מהם.',
    )
  if (entry.id === '4b.20') {
    const [village, town, walled] = sabbath[1].days
    return frame(
      CalendarDays,
      'י״ד בשבת · ״כל הנדחה״ לשיטת רבי',
      `<div class="pd-cells">${[village, town, walled]
        .map(
          (n, i) =>
            `<div class="pd-cell${n === 15 ? '' : ' pd-accent'}"><div class="pd-label">${icon(placeIcons[i])}${esc(places[i])}</div>${dateOf(n, true)} · ${n === 15 ? 'במועד הרגיל' : 'קריאה מוקדמת'}</div>`,
        )
        .join('')}</div>`,
      null,
      true,
    )
  }
  const notes = {
    '4b.8': 'עקבו אחרי העיירות. מי קורא איתן בכל אחת מהשיטות?',
    '4b.9': 'בשורה המודגשת, כמה ימים מפרידים בין קריאת העיירות לקריאת המוקפים?',
    '4b.10': 'נסו לשבץ את העיירות בשישי. האם נותר יום למוקפים אחריהן לפני שבת?',
    '4b.11': 'י״ד הוא יום הקריאה הרגיל של העיירות. באיזו שורה נשמר התאריך?',
    '4b.12': 'בלוח של רבי, בדקו איזה כלל מתקיים ואיזה כלל אי אפשר לקיים השנה.',
    '4b.13': 'בשתי השורות העיירות נשארות בשישי. רק מועד המוקפים משתנה.',
    '4b.15': 'למוקפים נותרו שתי אפשרויות לפני שבת. מה יקרה להפרדה אם יקראו בשישי?',
    '4b.16': 'אם שתי הקבוצות קוראות בשישי, האם אחת מהן קודמת לחברתה?',
  }
  const first = entry.index < 6 ? 0 : 2
  return table(title + ' · ' + friday[first].group, rows(first, first + 1), notes[entry.id])
}

export function diagram(entry) {
  if (parseInt(entry.ref) >= 6) {
    const { turns } = guideFor(entry)
    const [term, meaning] = Object.entries(entry.words)[0]
    const cells =
      turns.length > 1 && turns.length <= 3
        ? turns.map(({ speaker, summary }) => [ScrollText, speaker, summary])
        : [
            [BookOpen, term, meaning],
            [ScrollText, turns[0].speaker, entry.title],
          ]
    return sequence(
      BookOpenText,
      'מהלך הלימוד',
      cells,
      turns.length > 1 ? entry.explanation : null,
      true,
    )
  }
  const panel = five[entry.id]
  if (panel) return sequence(BookOpenText, panel.title, panel.cells, null, panel.joined)
  if (entry.id === '4b.1') return ''
  if (entry.lesson.visual === 'friday' || entry.lesson.visual === 'sabbath') return comparison(entry)
  switch (entry.id) {
    case '4a.1':
      return sequence(
        Castle,
        'שלוש ערים ומסורת אחת',
        [
          [MapPin, 'לוד', 'מוקפת חומה'],
          [MapPin, 'אונו', 'מוקפת חומה'],
          [MapPin, 'גיא החרשים', 'מוקפת חומה'],
        ],
        'רבי יהושע בן לוי מוסר את המסורת. יהושע בן נון מציין את התקופה שאליה היא מתייחסת.',
      )
    case '4a.2':
      return sequence(
        History,
        'מי בנה את החומות ומתי?',
        [
          [Castle, 'ימי יהושע', 'המסורת על החומות'],
          [Hammer, 'אלפעל', '״הוא בנה את אונו ואת לוד״'],
          [Crown, 'אסא', '״ויבן ... את ערי הבצורות״'],
        ],
        'שתי עדויות על בנייה מאוחרת. האם המילה ״בנה״ מספיקה כדי לתארך את ראשית העיר?',
        true,
      )
    case '4a.3':
      return sequence(
        History,
        'ציר הזמן לפי רבי אלעזר',
        [
          [Castle, 'ימי יהושע', 'ערים מוקפות'],
          [Flame, 'ימי השופטים', 'הערים חרבו'],
          [Hammer, 'אלפעל', 'בנייה מחדש'],
          [Crown, 'אסא', 'תיקון החומות', 'accent'],
        ],
        'קראו את שני הפעלים לפי סדר האירועים. ״בננהי״ פירושו בנה אותן, ו״שפצינהו״ פירושו שיפץ אותן.',
        true,
      )
    case '4a.4':
      return sequence(
        BookOpenText,
        'איך מילה אחת מסייעת לקרוא את הפסוק?',
        [
          [Hammer, '״נבנה״', 'הפעולה המתוכננת'],
          [Castle, '״את הערים״', 'מה עומדים לבנות?'],
          [MapPin, '״האלה״', 'על מה אסא מצביע?', 'accent'],
        ],
        'נסו לקרוא פעם אחת ״נבנה ערים״ ופעם שנייה ״נבנה את הערים האלה״.',
      )
    case '4a.5-1':
      return sequence(
        ScrollText,
        'מהגזירה אל פרסום הנס',
        [
          [ScrollText, 'גזרת המן', 'גם הנשים בסכנה'],
          [Users, 'הצלת ישראל', 'גם הנשים ניצלו'],
          [BookOpen, 'קריאת המגילה', 'גם הן מפרסמות את הנס', 'accent'],
        ],
        'המילים ״שאף הן״ מקשרות בין מי שניצלו אז לבין מי שחייבות בקריאה לדורות.',
        true,
      )
    case '4a.5-2':
      return sequence(
        Megaphone,
        'כיצד נשמעת הדרשה בציבור לפי רש״י?',
        [
          [BookOpen, 'החכם', 'מלמד את ענייני היום'],
          [Volume2, 'המתורגמן', 'משמיע את דבריו'],
          [Users, 'הציבור', 'שומע ולומד', 'accent'],
        ],
        'שימו לב לפעלים ״שואלין ודורשין״. איזו פעילות מתרחשת בבית המדרש?',
        true,
      )
    case '4a.6':
      return sequence(
        CalendarDays,
        'שלושה שמות של חגים בברייתא',
        [
          [BookOpen, 'פסח', 'הלכות פסח'],
          [Wheat, 'עצרת', 'הלכות שבועות'],
          [Sprout, 'חג', 'הלכות סוכות'],
        ],
        'בכל אחת מהדוגמאות זמן הלימוד מתאים לתוכנו. מה עוד צריך ללמד על פורים?',
      )
    case '4a.7':
      return sequence(
        CalendarDays,
        'פורים בשבת · שתי פעולות שונות',
        [
          [Ban, 'קריאת המגילה', 'הקריאה נדחית מהשבת', 'stop'],
          [Megaphone, 'דרשה בציבור', 'לומדים על פורים בשבת עצמה', 'accent'],
        ],
        'מילת המפתח ״נגזור״ מזמינה לשאול עד היכן מגיע החשש של רבה.',
      )
    case '4a.8':
      return sequence(
        BookOpen,
        'שני זמנים בפסוק מתהילים כ״ב',
        [
          [Sun, '״יומם״', 'ביום · ״ולשנותה״'],
          [Moon, '״ולילה״', 'בלילה · ״לקרות״'],
        ],
        'הפסוק מתחיל ביום. מצאו באיזה זמן פתח רבי יהושע בן לוי את המימרה.',
      )
    case '4a.9-1':
      return sequence(
        CircleHelp,
        'כך הבינו בני הישיבה בתחילה',
        [
          [Moon, 'בלילה', 'קוראים את מגילת אסתר'],
          [Sun, 'ביום', 'לומדים את משניות מסכת מגילה'],
        ],
        'בדקו מה משתנה בין שני הזמנים לפי הצעה זו. האם קוראים שוב את אותו הטקסט?',
        true,
      )
    case '4a.9-2':
      return sequence(
        Repeat2,
        'הדוגמה של רבי ירמיה',
        [
          [BookOpen, '״אעבור פרשתא דא״', 'אקרא את הפרשה הזאת'],
          [Repeat2, '״ואתנייה״', 'אחזור על אותה פרשה', 'accent'],
        ],
        'החליפו בדוגמה את המילה ״פרשה״ במילה ״מגילה״. כעת קראו שוב ״ולשנותה״.',
        true,
      )
    case '4a.10':
      return sequence(
        BookOpenText,
        'שני פסוקים על קריאה ביום ובלילה',
        [
          [BookOpen, 'תהילים כ״ב', '״יומם״ · ״ולילה״'],
          [Volume2, 'תהילים ל׳', '״יזמרך כבוד״ · ״ולא ידום״'],
        ],
        'חפשו בפסוק הראשון מילים המציינות זמן, ובשני את לשון השבח שאינו פוסק.',
      )
    case '4a.11':
      return sequence(
        Wheat,
        'מבית הכפר אל העיירה והכרך',
        [
          [Wheat, 'כפרים', 'מכאן מגיעים בני הכפרים'],
          [House, 'עיירות', 'מתכנסים בשני ובחמישי'],
          [Castle, 'כרכים', 'מקבלים מים ומזון'],
        ],
        'הבחינו בין מקום ההתכנסות ביום הכניסה לבין המקום שאליו מגיעה האספקה.',
      )
    case '4b.2':
      return sequence(
        CalendarDays,
        'כשי״ד חל בחמישי · האם אפשר להקדים לשני?',
        [
          [X, 'שני · י״א', 'ההצעה נדחית', 'stop'],
          [CalendarDays, 'שלישי · י״ב', ''],
          [CalendarDays, 'רביעי · י״ג', ''],
          [Check, 'חמישי · י״ד', 'יום הקריאה', 'accent'],
        ],
        'הפעם שני הימים הם ימי כניסה ושניהם בטווח התאריכים. מה מייחד את יום חמישי?',
      )
    case '4b.3':
      return sequence(
        Wheat,
        'שני כפרים לפי רבי יהודה',
        [
          [Users, 'נוהגים להתכנס', 'אפשר להקדים ליום הכניסה'],
          [House, 'אין התכנסות קבועה', 'קוראים במועד הרגיל'],
        ],
        'דמיינו שני כפרים המספקים מזון לאותו כרך. מה שונה אצל בני הכפרים עצמם?',
      )
    case '4b.4':
      return sequence(
        Droplets,
        'מילה אחת משנה את כיוון הסיבה',
        [
          [CircleHelp, '״כדי שיספקו״', 'הקדמת הקריאה מאפשרת אספקה', 'stop'],
          [Check, '״מפני שמספקים״', 'האספקה מזכה בהקדמת הקריאה', 'accent'],
        ],
        'בהבנה הראשונה מסתכלים קדימה אל מטרת ההקלה. במסקנה מסתכלים על מה שכבר נעשה.',
      )
    case '4b.5':
      return sequence(
        CalendarDays,
        'שתי דרכים לסדר את המשנה',
        [
          [CalendarDays, 'בתחילה · לפי תאריך', 'י״א, י״ב, י״ג, י״ד, ט״ו'],
          [BookOpenText, 'בפירוט · לפי היום שבו חל י״ד', 'שני, שלישי, רביעי, חמישי…'],
        ],
        'פתחו ב״חל להיות בשני בשבת״. המילה ״שני״ מציינת את יום השבוע.',
      )
    case '4b.6':
      return sequence(
        CalendarDays,
        'אותו יום חמישי, שלושה תאריכים אפשריים',
        [
          [CalendarDays, 'י״ד בשישי', 'חמישי · י״ג'],
          [CalendarDays, 'י״ד בשבת', 'חמישי · י״ב'],
          [CalendarDays, 'י״ד בראשון', 'חמישי · י״א'],
        ],
        'בשורה העליונה ימי השבוע מתקדמים. בשורה התחתונה תאריך הקריאה בכפרים הולך אחורה.',
        true,
      )
    case '4b.21':
      return sequence(
        Footprints,
        'הדרך אל הבקי · היכן מתעורר החשש?',
        [
          [ScrollText, 'בבית', 'המגילה ביד הקורא'],
          [Footprints, 'ברשות הרבים', 'נשיאה של ארבע אמות', 'stop'],
          [BookOpen, 'אצל הבקי', 'לימוד הקריאה'],
        ],
        'גם כשהמטרה היא ללמוד מצווה, השאלה של רבה נוגעת למה שעלול לקרות בדרך.',
        true,
      )
    case '4b.22':
      return sequence(
        Footprints,
        'שלוש מצוות ואותה דרך אל הבקי',
        [
          [ScrollText, 'מגילה', 'ללמוד לקרוא'],
          [Volume2, 'שופר', 'ללמוד לתקוע'],
          [Sprout, 'לולב', 'ללמוד ליטול'],
        ],
        'בכל דוגמה חשבו מה עלול האדם לשאת בידו כשהוא יוצא בשבת לבקש הדרכה.',
      )
    case '4b.23':
      return sequence(
        HandHeart,
        'מה מחבר בין הקוראים, הגבאים והעניים?',
        [
          [ScrollText, 'הקוראים', 'קוראים ביום הכניסה'],
          [Coins, 'הגבאים', 'גובים ומחלקים באותו יום'],
          [HandHeart, 'העניים', 'מקבלים ביום הקריאה', 'accent'],
        ],
        'עקבו אחר הביטוי ״בו ביום״. לאיזה יום הוא מפנה בכל אחת משתי הופעותיו?',
        true,
      )
    case '4b.24':
      return sequence(
        CalendarDays,
        'מה מצטרף לקריאה המוקדמת של הכפרים?',
        [
          [BookOpen, 'ביום הכניסה', 'קריאת המגילה'],
          [Coins, 'באותו יום', 'מתנות לאביונים'],
          [Utensils, 'במועד פורים', 'שמחה וסעודה', 'accent'],
        ],
        'המילה ״אבל״ בסוף העמוד מסמנת מעבר מן המצוות שמקדימים אל מה שנשאר במועדו.',
      )
    default:
      throw new Error('Missing print diagram for ' + entry.id)
  }
}

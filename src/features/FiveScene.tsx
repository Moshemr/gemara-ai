import { useState } from 'react'
import {
  CalendarDays,
  BookOpen,
  Utensils,
  ArrowLeft,
  ArrowRight,
  Moon,
  Sun,
  Users,
  PersonStanding,
  ScrollText,
  Scale,
  Eye,
  ShieldCheck,
  Waves,
  Sprout,
  Trees,
  Landmark,
  MessageCircleQuestion,
  MapPin,
  Flame,
  type LucideIcon,
} from 'lucide-react'
import { illustrations, type Illustration } from '../data/megillah/art.ts'
import { guideFor, turnKinds } from '../data/megillah/dialogue.ts'
import type { Entry } from '../data/megillah/lessons.ts'

const descriptions = {
  gates: 'איור סמלי של חומה ושערי אבן',
  basket: 'סל פירות, לחם וכלי משקה למשלוח מנות',
  parchment: 'מגילה פרושה לצד קסת דיו וקולמוס',
  bimah: 'איור של ספר תורה פתוח על בימת הקריאה בבית הכנסת',
  daylight: 'השמש עולה מעל הרי האופק ושמי הלילה, להמחשת זמני המצוות',
  court: 'איור סמלי של חצר מלכות ועמודים, וברקע ארמון',
  assembly: 'בית הכנסת והתכנסות הציבור לתפילה',
  moon: 'הירח מעל העמק ולוח השנה',
  grove: 'עצי צל ונטיעות בגינה',
  lake: 'טבריה על שפת הכנרת, הים סוגר את העיר מצד אחד',
}
type Option = [label: string, icon: LucideIcon, headline: string, caption: string]
type Diagram = [question: string, ...options: Option[]]
const charts: Partial<Record<Illustration, Diagram>> = {
  feast: [
    'בני הכפרים מקדימים לקרוא',
    [
      'י״ב באדר',
      ScrollText,
      'שני · יום הכניסה',
      'בדוגמה שלנו בני הכפר קוראים במגילה ומחלקים מתנות לאביונים כשהם מתכנסים בעיירה.',
    ],
    [
      'י״ד באדר',
      Utensils,
      'רביעי · פורים',
      'כעבור יומיים מגיע זמן השמחה והסעודה. כך נפרדים יום הקריאה ויום המשתה.',
    ],
  ],
  minyan: [
    'כמה קוראים יחד?',
    [
      'בזמנה',
      CalendarDays,
      'רב מתיר גם ביחיד',
      'כולם קוראים היום, ולכן הנס מתפרסם. רב אסי מצריך לחפש עשרה. לפי רש״י, אם לא נמצאו עשרה קוראים ביחיד.',
    ],
    [
      'בהקדמה',
      Users,
      'רב ורב אסי מזכירים עשרה',
      'בני הכפר קוראים קודם ליום הפורים הרגיל. כינוס הציבור מפרסם את הנס גם ביום הזה.',
    ],
  ],
  city: [
    'כמה פנויים לתפילה בקביעות?',
    [
      'תשעה',
      PersonStanding,
      'דין כפר',
      'גם כשהרחובות מלאים, אם רק תשעה אנשים קבועים לתפילה, חסר העשירי שהמשנה דורשת.',
    ],
    [
      'עשרה',
      Users,
      'דין עיר גדולה',
      'עשרת הבטלנין פנויים ממלאכתם כדי שיהיה מניין בבית הכנסת. זה המבחן לעניין קריאת המגילה.',
    ],
  ],
  months: [
    'איך מודדים את הזמן?',
    [
      'שנה',
      CalendarDays,
      'א׳ בניסן עד א׳ בניסן',
      'בדוגמת הנדר של רש״י מונים את חודשי הלוח עד התאריך המקביל. אין צורך להוסיף ימים כדי להשלים שנת חמה.',
    ],
    [
      'חודש',
      Moon,
      'כ״ט או ל׳ ימים',
      'חודש בלוח נמדד בימים שלמים. עם תום היום האחרון בחודש מתחיל חודש חדש, בלי להוסיף חלקי שעות.',
    ],
  ],
  delay: [
    'כשהמועד חל בשבת',
    [
      'מגילה',
      ArrowRight,
      'לפני שבת',
      'את הקריאה מקדימים. המילים ״ולא יעבור״ מגבילות את האפשרות לאחר אותה.',
    ],
    [
      'ט׳ באב',
      ArrowLeft,
      'אחרי שבת',
      'בתשעה באב מתאבלים על החורבן. הגמרא מסבירה שאין מקדימים יום של פורענות.',
    ],
    [
      'חגיגה והקהל',
      Landmark,
      'אחרי שבת',
      'ביום שישי עוד לא הגיע זמן החיוב של שבת. מחכים עד שיהיה אפשר לקיים את המצווה.',
    ],
  ],
  offering: [
    'מה פירוש ״זמן חגיגה״?',
    [
      'רב אושעיא',
      Flame,
      'איזה קרבן דוחים?',
      'בשבת דוחים את קרבן החגיגה. גם ביום טוב, שהוא זמן חגיגה, דוחים לשיטת בית שמאי את עולת הראייה.',
    ],
    [
      'רבא',
      CalendarDays,
      'עד מתי אפשר להשלים?',
      'בסוכות אפשר להשלים עד שמיני עצרת ועד בכלל. משעבר הרגל, עבר גם הזמן להביא את החגיגה.',
    ],
    [
      'רב אשי',
      Sun,
      'אפילו בחג של יום אחד',
      'כששבועות חל בשבת מקריבים לאחר השבת. יש זמן לתשלומין גם אם החג עצמו כבר הסתיים.',
    ],
  ],
  rabbi: [
    'שלושה מעשים של רבי',
    [
      'פורים',
      Sprout,
      'נטיעת אילן',
      'רבי נטע בפורים. בהמשך הגמרא תברר באיזה יום נטע ומה היה מנהג המקום.',
    ],
    [
      'י״ז בתמוז',
      Waves,
      'רחיצה בציפורי',
      'רבי רחץ בפרהסיה ביום השוק. רש״י מייחס את התנגדות החכמים למעשה הבא.',
    ],
    [
      'ט׳ באב',
      CalendarDays,
      'הצום נדחה משבת לראשון',
      'לפי תיקונו של רבי אבא בר זבדא, רבי הציע לוותר רק על הצום שנדחה באותה שנה. חכמים התנגדו.',
    ],
  ],
  planting: [
    'מתי נטע רבי? שתי הצעות',
    [
      'הצעה ראשונה',
      Sprout,
      'קורא בי״ד · נוטע בט״ו',
      'תחילה מניחים שרבי גר בעיר פרוזה. הגמרא מקשה שהרי רבי גר בטבריה.',
    ],
    [
      'הצעה שנייה',
      Landmark,
      'קורא בט״ו · נוטע בי״ד',
      'אם טבריה נחשבת מוקפת לדעת רבי, אפשר להפוך את הימים. בהמשך מוצע הסבר נוסף, אפילו אם נטע ביום קריאתו.',
    ],
  ],
  custom: [
    'מה משתנה לפי המנהג?',
    [
      'הפסוקים',
      ScrollText,
      '״יום טוב״ נזכר בתחילה',
      'רבה בריה דרבא משווה לנוסח הקבלה, המזכיר משתה ושמחה. לדבריו איסור מלאכה לא התקבל על הכלל.',
    ],
    [
      'מנהג המקום',
      Sprout,
      'זריעת פשתן',
      'במקומו של רב נהגו להימנע ממלאכה. הגמרא מציעה שבמקומו של רבי לא נהגו כך.',
    ],
    [
      'סוג הנטיעה',
      Trees,
      'אילן לצל ולשמחה',
      'ועוד אפשרות. גם במקום שנהגו להימנע ממלאכה, הנטיעה של רבי נועדה להנאה ולשמחת היום.',
    ],
  ],
  tiberias: [
    'הכנרת כחומה? שני מבחנים',
    [
      'מבט מבחוץ',
      Eye,
      'העיר גלויה · י״ד',
      'בצד הים אין חומת אבן שמסתירה את העיר. אם הקובע הוא עד כמה העיר גלויה, היא דומה לעיר פרוזה.',
    ],
    [
      'הגנה מאויב',
      ShieldCheck,
      'העיר מוגנת · ט״ו',
      'הכנרת מקשה על כניסת אויב מהצד הזה. אם הקובע הוא ההגנה, טבריה דומה לעיר מוקפת. חזקיה קרא בשני הימים מחמת הספק.',
    ],
  ],
  huzal: [
    'שתי מסורות על הוצל',
    [
      'ספק',
      MessageCircleQuestion,
      'קריאה בי״ד ובט״ו',
      'רב אסי מסתפק אם כבר בימי יהושע הקיפה חומה את הוצל.',
    ],
    [
      'לשון אחרת',
      Landmark,
      'עדות על הוצל שבבנימין',
      'לפי המסורת השנייה רב אסי אומר בפירוש שהוצל של בית בנימין הייתה מוקפת מימי יהושע.',
    ],
  ],
  names: [
    'איך בודקים זיהוי של עיר?',
    [
      'זיכרון',
      MapPin,
      'רבי יוחנן בצעירותו',
      'הדיון בטבריה וברקת מוביל למסורת על זיהוי ערי המקרא. רבי יוחנן חוזר לשאלה שהעלה כשהיה צעיר.',
    ],
    [
      'בירור',
      BookOpen,
      'שאלה לזקנים',
      'רבי יוחנן בדק את דבריו אצל הזקנים. המילים ״ואישתכח כוותי״ פותחות את דף ו׳ ושם יתבררו השמות והזיהויים.',
    ],
  ],
}
const special: Record<string, Diagram> = {
  '5a.3': [
    'ערב שבת הוא ״זמנם״?',
    [
      'שבת',
      CalendarDays,
      'הזמן המקורי',
      'י״ד באדר חל בשבת. אילו קראו בשבת, זה היה זמן הקריאה הרגיל בעיירות.',
    ],
    [
      'שישי',
      ScrollText,
      'מה משתנה בהקדמה?',
      'הגמרא מציעה שאולי רב משווה בין שישי לשבת גם לעניין קריאה ביחיד. השלב הבא בוחן את ההצעה.',
    ],
  ],
  '5a.4': [
    'י״ד בשבת · מתי העיירות קוראות?',
    [
      'רבי',
      Users,
      'חמישי · י״ב באדר',
      'לשיטת רבי, כיוון שהקריאה כבר זזה ממקומה, מקדימים אותה ליום הכניסה.',
    ],
    [
      'רב',
      ScrollText,
      'שישי · י״ג באדר',
      'רב קובע את ערב שבת כיום הקריאה. ההקדמה עדיין מחייבת עשרה לשיטתו.',
    ],
  ],
  '5a.6': charts.delay!,
  '5a.7': [
    'האם הכפר מקדים?',
    [
      'מתכנסים',
      Users,
      'שני וחמישי',
      'כשיש יום כניסה קבוע לעיירה, יש זמן נוח להקדים אליו את הקריאה לפי כללי המשנה.',
    ],
    [
      'אין התכנסות',
      CalendarDays,
      'קוראים בזמנה',
      'לפי רבי יהודה, בכפר שאין בו מנהג כזה קוראים את המגילה בזמן הרגיל.',
    ],
  ],
  '5a.8': charts.city!,
  '5a.9': charts.delay!,
  '5b.15': [
    'מה עשוי להיחשב לחומה?',
    [
      'בתי ערי חומה',
      Landmark,
      'חומה בנויה סביב העיר',
      'לעניין מכירת בית בעיר חומה, הברייתא דורשת חומה סביב. צד הפונה לים אינו משלים אותה.',
    ],
    [
      'מקרא מגילה',
      ScrollText,
      'מה פירוש ״פרזים״?',
      'במגילה השאלה שונה. בשלב הבא הגמרא תבחן מה מבדיל בין פרזים למוקפים.',
    ],
  ],
}
const schools: Diagram = [
  'מה מביאים ביום טוב?',
  [
    'בית שמאי',
    Landmark,
    'שלמים בלבד',
    'מביאים שלמים שיש בהם אכילה לאדם, בלי סמיכה ביום טוב. עולות אינן מובאות ביום טוב לשיטתם.',
  ],
  ['בית הלל', Flame, 'שלמים ועולות', 'מביאים גם עולת ראייה, וסומכים על הקרבנות ביום טוב.'],
]
special['5a.15'] = schools
special['5a.16'] = schools
const dates: Diagram = [
  'מה משותף לי״ד ולט״ו?',
  [
    'הספד ותענית',
    CalendarDays,
    'שני הימים',
    'גם מי שקורא בי״ד וגם מי שקורא בט״ו נמנע מהספד ומתענית בשני הימים.',
  ],
  [
    'מלאכה',
    Sprout,
    'לפי התירוץ כאן, יום אחד',
    'הגמרא מבחינה בין יום הקריאה של המקום לבין יום הקריאה של אחרים. בהמשך ייבחן גם מנהג המקום.',
  ],
]
for (const id of ['5b.6', '5b.7', '5b.8']) special[id] = dates

function diagramFor(entry: Entry, scene: Illustration): Diagram {
  const chart = special[entry.id] ?? charts[scene]
  if (chart) return chart
  const { turns } = guideFor(entry)
  const [term, meaning] = Object.entries(entry.words)[0]
  const moves: Option[] =
    turns.length > 1 && turns.length <= 3
      ? turns.map(({ speaker, kind, summary }, i) => [
          String(i + 1) + ' · ' + turnKinds[kind],
          ScrollText,
          speaker,
          summary,
        ])
      : [
          ['מושג', BookOpen, term, meaning],
          ['למחשבה', MessageCircleQuestion, turns[0].speaker, entry.question],
          ['תשובה', Scale, entry.title, entry.answer],
        ]
  return [entry.lesson.title, ...moves]
}

export function sceneTitle(entry: Entry, scene: Illustration) {
  return diagramFor(entry, scene)[0]
}

const defaults: Record<string, number> = {
  '5a.1': 1,
  '5a.4': 1,
  '5a.5': 1,
  '5a.8': 1,
  '5a.11': 1,
  '5a.12': 1,
  '5a.13': 2,
  '5a.16': 1,
  '5a.17': 1,
  '5a.18': 2,
  '5b.1': 1,
  '5b.2': 2,
  '5b.4': 1,
  '5b.5': 1,
  '5b.8': 1,
  '5b.11': 1,
  '5b.12': 2,
  '5b.13': 2,
}
export function FiveScene({
  entry,
  scene,
  turnIndex,
}: {
  entry: Entry
  scene: Illustration
  turnIndex: number
}) {
  const [question, ...answers] = diagramFor(entry, scene)
  const speaker = guideFor(entry).turns[turnIndex]?.speaker
  const matched =
    !charts[scene] && guideFor(entry).turns.length === answers.length
      ? turnIndex
      : answers.findIndex(([name]) => name === speaker)
  const [index, pick] = useState(matched >= 0 ? matched : (defaults[entry.id] ?? 0))
  const [, , headline, caption] = answers[index]
  const count = entry.id === '5a.5' || entry.id === '5a.8'
  const art = count ? 'assembly' : illustrations[scene]
  return (
    <div className="fiveScene">
      <div className={'dafArt ' + art} role="img" aria-label={descriptions[art]} />
      <h3>{question}</h3>
      <div className="fiveChoices" role="group" aria-label={question}>
        {answers.map(([label, Icon], i) => (
          <button key={label} aria-pressed={i === index} onClick={() => pick(i)}>
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      {count && (
        <div className="fivePeople" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <PersonStanding key={i} className={i === 9 && index === 0 ? 'missing' : ''} />
          ))}
        </div>
      )}
      <div className="fiveAnswer" aria-live="polite" aria-atomic="true">
        <strong>{headline}</strong>
        <p>{caption}</p>
      </div>
    </div>
  )
}

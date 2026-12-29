import marks from './readingMarks.json' with { type: 'json' }
import { guideFor } from './dialogue.ts'
import { plain, type Entry } from './lessons.ts'
import data from './texts.json' with { type: 'json' }
import tosafot from './tosafot.json' with { type: 'json' }

export type SourcePart = {
  text: string
  turn: number
  continuation: boolean
  join?: boolean
  wordStart?: number
}

// Only these sentence openings may divide a single turn. The number is the
// zero-based index in guideFor, not a new location in a lesson or notebook.
const sentences: Record<string, Record<number, string[]>> = {
  '4a.2': { 0: ['והא אלפעל'] },
  '4a.3': { 0: ['חרוב בימי', 'הדור אינפול,'] },
  '4b.9': { 1: ['מה כל שנה'] },
  '4b.21': { 2: ['גזירה שמא'] },
  '5a.3': { 3: ['מה זמנם'] },
  '5a.7': { 1: ['אבל מקום'] },
  '5b.2': { 0: ['אלא תשעה'] },
  '5b.5': { 1: ['מספקא ליה'] },
  '5b.13': { 1: ['איזו היא נטיעה'] },
  '5b.14': { 1: ['והכתיב:'] },
  '5b.16': { 0: ['כי קא מספקא'] },
  '5b.17': { 0: ['מספקא ליה'] },
}

// Match reviewed phrases as whole words. Slice only the original words so
// that cantillation, vowels, punctuation and source references stay intact.
function splitAt(text: string, starts?: string[]) {
  if (!starts) return [text]
  const words = text.split(' ')
  const tokens = words.map(plain)
  const parts: string[] = []
  let from = 0
  for (const start of starts) {
    const phrase = start.split(' ')
    const hits = tokens.flatMap((_, i) => (phrase.every((part, k) => tokens[i + k] === part) ? [i] : []))
    const at = hits[0]
    if (hits.length !== 1 || at <= from) throw new Error('Invalid focus reading boundary: ' + start)
    parts.push(words.slice(from, at).join(' '))
    from = at
  }
  parts.push(words.slice(from).join(' '))
  return parts
}

const marked: Record<string, number[][]> = marks.source
const commentary = new Map<string, number[]>()
for (const [ref, groups] of Object.entries(marks.rashi) as [keyof typeof data.texts, number[][]][])
  groups.forEach((cuts, i) => commentary.set(data.texts[ref].rashi[i], cuts))
for (const [ref, cuts] of Object.entries(marks.additions) as [keyof typeof tosafot, number[]][])
  commentary.set(tosafot[ref], cuts)

function atOffsets(text: string, offsets: number[]) {
  const words = text.split(' ')
  return [...offsets, words.length].map((n, i) => words.slice(offsets[i - 1] ?? 0, n).join(' '))
}

export function markedPhrases(entry: Entry, part: SourcePart) {
  const offsets = marked[entry.id]?.[part.turn]
  if (!offsets) return
  const start = part.wordStart
  if (start === undefined) return
  const end = start + part.text.split(' ').length
  return atOffsets(
    part.text,
    offsets.filter((n) => n > start && n < end).map((n) => n - start),
  )
}

export function sourceParts(entry: Entry): SourcePart[] {
  const { turns } = guideFor(entry)
  return turns.flatMap(({ text }, turn) => {
    const last = turn === turns.length - 1
    const source = [turn === 0 && entry.before, text, last && entry.after].filter(Boolean).join(' ')
    const offsets = marked[entry.id]?.[turn]
    const words = source.split(' ')
    const stops = offsets?.filter((n) => /[.!?]$/.test(words[n - 1]))
    const parts = stops ? atOffsets(source, stops) : splitAt(source, sentences[entry.id]?.[turn])
    return parts.map((text, index) => ({
      text,
      turn,
      continuation: index > 0,
      ...(stops && { wordStart: stops[index - 1] ?? 0 }),
      // Prefer keeping adjacent speakers or arguments in one sentence together.
      ...(!last && index === parts.length - 1 && !/[.!?]$/.test(text) && { join: true }),
    }))
  })
}

// Rashi and Tosafot have long passages without punctuation. Bind each set
// of reviewed openings to the original paragraph, not a punctuation rule.
const { texts } = data
const readings = new Map<string, string[]>([
  [
    texts['4a.1'].rashi[0],
    [
      'כדכתיב ובני',
      'ובספר דברי',
      'וגמרא גמיר',
      "ובמתני' דערכין",
      'שאינן נוהגות',
      'ולפי שחומותיהן',
      "הוזקק ר'",
    ],
  ],
  [texts['4a.2'].rashi[0], ['ואע"ג דהני', 'ומצינו באסא', 'דכתיב (ד"ה', 'והן ערי בנימין']],
  [texts['4a.3'].rashi[0], ['כדכתיב גם']],
  [texts['4a.3'].rashi[1], ['ודומה לו']],
  [texts['4a.7'].rashi[0], ['אף כאן']],
  [texts['4a.8'].rashi[1], ['כדאמרינן במסכת']],
  [texts['4a.10'].rashi[1], ['והאי קרא', 'וקריאת מגילה']],
  [texts['4b.4'].rashi[0], ['הלכך היכא']],
  [
    texts['4b.5'].rashi[0],
    [
      'וכשבא לפרשה',
      'חל להיות ערב',
      'חל להיות אחר',
      'ומשני איידי',
      'כלומר ע"י',
      'לפי שהיה צריך',
      'מתוך כך',
      'וסדר החודש',
    ],
  ],
  [texts['4b.24'].rashi[0], ['כדמפרש תנא']],
  [texts['5a.2'].rashi[0], ['דהכל קורין']],
  [texts['5a.2'].rashi[2], ['אבל אי', 'שאין איסור']],
  [texts['5a.3'].rashi[0], ['מדלא קאמר', 'להכי קשה', 'אלא להכי', 'הואיל ותיקנו', 'הרי הוא לנו']],
  [
    texts['5a.6'].rashi[1],
    ['שהיו משפחות', 'ומביאין קרבן', 'אם חל להיות', 'וכן תשעה', 'והאי דנקט', 'אבל שאר'],
  ],
  [
    texts['5a.6'].rashi[2],
    [
      'וכן הקהל',
      'כדכתיב מקץ',
      'כדאמרינן במסכת',
      'וכל העם',
      'ובשבת אי',
      'ובגמרא ירושלמי',
      'כדתנן בימה',
      'ופרכינן התם',
    ],
  ],
  [texts['5a.8'].rashi[0], ['דאמר מר']],
  [texts['5a.10'].rashi[0], ['ואם נדר', 'אע"פ שעדיין']],
  [texts['5a.11'].rashi[0], ['והיה חדש', 'אין אומרים']],
  [texts['5a.12'].rashi[0], ['וכן עצי']],
  [texts['5a.14'].rashi[0], ['ואפילו הכי', 'והכי משמע', 'ואיזו זו', 'ואמרינן במסכת', 'ואפ"ה בי"ט']],
  [texts['5a.15'].rashi[1], ['דתנן (ביצה', 'ועל אלו']],
  [texts['5a.18'].rashi[0], ['ואפילו עצרת']],
  [
    texts['5a.18'].rashi[1],
    [
      'בית שמאי אומרים',
      'ובית שמאי לטעמייהו',
      'ובית הלל אומרים',
      'ומודין בעצרת שחל להיות בשבת שאין',
      'וממתין ליום',
    ],
  ],
  [texts['5b.8'].rashi[1], ['אפילו תימא', 'ודקא קשיא', 'ההוא קרא', 'אבל בשעת קבלה', 'אבל י"ט']],
  [texts['5b.13'].rashi[1], ['כגון אילן', 'והמלכים אוכלין', 'ובנין בית', 'אלמא איכא']],
  [texts['5b.14'].rashi[0], ['וקיימא לן']],
  [texts['5b.14'].rashi[1], ['ומספקא ליה']],
  [texts['5b.15'].rashi[0], ['אלא מוקפת', 'והיינו שור']],
  [texts['5b.16'].rashi[0], ['ומספקא ליה']],

  [tosafot['4a.1.1'], ['והא משנה', 'ויש לומר']],
  [tosafot['4a.2.1'], ['וי"ל דהתם', 'אבל הכא']],
  [
    tosafot['4a.5.1'],
    ['והכי נמי', 'ומסיק הכל', 'וקשה דהא', 'ואנדרוגינוס מוציא', 'ופשיטא דלא', 'וי"ל דסלקא'],
  ],
  [
    tosafot['4a.5.2'],
    [
      'בפורים על ידי',
      'וקשה דלשון',
      'לכך נראה',
      'וכן בפסח',
      'גבי מצה',
      'תיפוק ליה',
      'וי"ל דמשום',
      'ורבינו יוסף',
      "כדפי' פרק",
    ],
  ],
  [
    tosafot['4a.5.3'],
    [
      'ויש שאין אומרים',
      'לפי שאמרו חכמים',
      'ושטות הוא',
      'אבל נראה',
      'משום דאמרו',
      'ומשום הכי',
      'ובליל י"ד',
      'ואחר כך קורא',
      'השלים עומד',
      'ואין מתחילין',
      'ואם מוצאי',
      'וכשרוצה לקרות',
      'ובשחר מתפלל',
      'ואין אומר כשם',
      'ואחר כך אומר קדיש',
      'ואוחז ס"ת',
      'ואין מחזיר',
      'ומברך עליה',
      'ואחר כך אומר תהלה',
      'ואין אומרים למנצח',
      'וכן אין נופלים',
      'ואומר [(תהילים',
      'וכן בליל ארבעה',
    ],
  ],
  [tosafot['4a.5.4'], ['אבל בחול']],
  [tosafot['4a.6.1'], ['דמשום הכי', 'אפילו בי"ט', 'כדתניא (לקמן']],
  [
    tosafot['4a.8.1'],
    ['אומר ר"י', 'דעיקר פרסומי', 'וקרא נמי', 'כלומר אף', 'והעיקר הוי', 'וגם עיקר', 'והכי נמי'],
  ],
  [tosafot['4b.21.1'], ['ויש לומר', 'אבל זימנין', 'ועי"ל דלהכי', 'לפי [שלפעמים]', 'כגון המפנה']],
  [
    tosafot['4b.21.2'],
    [
      'וגם אין אדם',
      'אך נשאל',
      'ותו שמא',
      'ותירץ דמשום',
      'וגם לא חיישינן',
      'דמשום תקיעה',
      'ורבינו שמואל',
      'אבל במוצאי',
      'בהא ודאי לא',
    ],
  ],
  [tosafot['4b.23.1'], ['דהא גבי', 'מכל מקום', 'ואפ"ה אסור']],
  [
    tosafot['5a.2.1'],
    [
      "דהא ר' יוחנן",
      'ומסיק הא',
      'וכן הלכה',
      'ועוד דרב',
      'ורבינו יוסף',
      'וכן נמצא',
      'וכן נראה לומר',
      'אי איתא',
    ],
  ],
  [
    tosafot['5a.14.1'],
    [
      'הקשה הר"ר',
      'ומסיק דאמר',
      'וקשה אמאי',
      'דאף על גב',
      'ואין לומר',
      'זה אינו',
      'מוכח בהדיא',
      'ואם כן קשה',
      'וי"ל דלהכי',
      'אבל איסורא',
    ],
  ],
  [tosafot['5b.1.1'], ['ואם תאמר', 'כדתניא בר"ה', 'וי"ל דכיון']],
  [tosafot['5b.1.2'], ['והא אמרינן', 'ועוד דהא', 'ויש לומר', 'אי נמי', "כדאמר ר' יוחנן"]],
  [tosafot['5b.3.1'], ['אי איתא', 'אלא ודאי']],
  [tosafot['5b.4.1'], ["כדאמר במס'"]],
  [tosafot['5b.11.1'], ['קשה דהא', 'וי"ל דהתם']],
  [tosafot['5b.12.1'], ['אבל שאר']],
  [tosafot['5b.12.2'], ['אבל אין לפרש']],
])

export function commentaryParts(text: string): string[] {
  const offsets = commentary.get(text)
  return offsets ? atOffsets(text, offsets) : splitAt(text, readings.get(text))
}

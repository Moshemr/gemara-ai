import assert from 'node:assert/strict'
import test from 'node:test'
import { topicFor } from '../src/data/megillah/concepts.ts'
import { guideFor } from '../src/data/megillah/dialogue.ts'
import { plain, steps } from '../src/data/megillah/lessons.ts'
import { lessonSummaries } from '../src/data/megillah/summaries.ts'
import { tosafotFor } from '../src/data/megillah/tosafot.ts'

const step = (id: string) => steps.find((s) => s.id === id)!

test('Review questions identify the measure, attribution and wording actually given in the answer', () => {
  const ark = step('10b.17')
  assert.match(plain(ark.text), /ארון שעשה משה יש לו עשר אמות לכל רוח/)
  assert.match(ark.question, /ארון.*לכל צד/)
  assert.equal(ark.answer, 'עשר אמות.')
  assert.match(plain(step('15a.20').text), /ותאמר אסתר למלך בשם מרדכי/)
  assert.equal(step('15a.20').answer, 'בשם מרדכי.')
  assert.match(step('15b.13').question, /חששה אסתר לפי רבי מאיר/)
  assert.match(step('15b.13').answer, /המן.*מרד במלך/)
  assert.match(step('17b.11').question, /בסוף הפסוק/)
  assert.match(step('17b.11').answer, /כי ירבה לסלוח/)
})

test('The interpretations of Esther distinguish the addressee, appointment and motives', () => {
  const estate = step('10b.28')
  assert.match(estate.explanation, /המלך נתן לאסתר את בית המן.*מינתה את מרדכי/)
  assert.match(topicFor(estate, 'רבי אבא בר כהנא')!.definition, /מינתה את מרדכי על בית המן/)
  assert.match(step('12b.6').explanation, /רבא.*בן שומר הסוסים של אביה/)
  assert.match(lessonSummaries['15a.9'].conclusion, /רבי אבא.*רש״י.*תיאסר על מרדכי/)
  assert.match(step('15b.15').explanation, /רבי יהושע בן קרחה.*שיהרוג את המן ואותה/)
  assert.match(step('15b.15').rashiGuide!, /יחשוד.*שניהם/)
})

test('Counts and conditions retain their starting points and qualifications', () => {
  assert.match(guideFor(step('10b.3')).turns[1].summary, /יהושע.*נכללת בדין.*החומה/)
  assert.match(step('12a.1').rashiGuide!, /שבעים שנה מתחילת מלכות נבוכדנצר.*שישים ותשע מכיבוש יהויקים/)
  assert.doesNotMatch(step('12a.6').answer, /לסירוגין/)
  assert.match(step('14b.7').rashiGuide!, /חזרו למנות.*שמיטות בלבד/)
  assert.match(step('17a.7').rashiGuide!, /למקנהו.*שני קיצים/)
})

test('The guides separate the text from its inference and preserve exceptions in the commentaries', () => {
  assert.match(lessonSummaries['5a.2'].conclusion, /רש״י.*רב אסי.*לחזר אחר עשרה/)
  assert.match(lessonSummaries['5a.2'].open, /לא מצא עשרה.*קורא ביחיד/)
  assert.match(step('7a.8').answer, /שמואל.*ברוח הקודש לקריאה ולא לכתיבה/)
  const prayer = tosafotFor('17b.8').find((t) => t.id === '17b.8.1')!
  assert.match(prayer.text, /אבל בענינו אין חוזר כיון שעבר מקומו/)
  assert.match(prayer.summary, /עננו.*אין חוזרים/)
  assert.match(step('18a.21').explanation, /הגמרא מדייקת.*הברייתא.*ומקשה.*רב ושמואל/)
  assert.match(step('18a.30').title, /קרא.*לפי הסדר.*יצא/)
})

import { brand, dedication, slogan } from '../src/brand.ts'
import { origin as website, studyPath } from '../src/urls.ts'
import { icon, logo, flourish, star, engraving, stars } from './art.mjs'

const art = (svg) =>
  '<img class="' +
  svg.match(/class="(.*?)"/)[1] +
  '" alt="" src="data:image/svg+xml,' +
  encodeURIComponent(
    svg
      .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
      .replaceAll('currentColor', '#f0cb86'),
  ) +
  '">'
export { website }
const invitation = `נלמד גמרא יחד? ב״${brand}״ אפשר לנסות שלב קצר במסכת מגילה, בחינם ובלי הרשמה.\n${website}/`
const whatsapp = 'https://wa.me/?text=' + encodeURIComponent(invitation)
export const app = website + studyPath
export const trialPath = '/s/megillah/step/4a-5-1/'
const trial = website + trialPath
const email = 'support@ai-gemara.org'
const contact = `<a href="mailto:${email}" dir="ltr">${email}</a>`
const he = 'he'
const theme = '#0B1F3A'

const nav = [
  ['how', 'איך זה עובד'],
  ['features', 'יכולות'],
  ['screens', 'הצצה לאפליקציה'],
  ['timeline', 'ציר הזמן'],
  ['story', 'הסיפור שלנו'],
  ['faq', 'שאלות נפוצות'],
]
const features = [
  ['book', 'מקור וביאור', 'קוראים את לשון הגמרא בניקוד מלא, ולצידה ביאור קצר בעברית.'],
  ['layers', 'רש״י ותוספות', 'פותחים את הפירוש ליד הקטע הנלמד. כוכב מסמן תוספות שמומלץ להתחיל בהם.'],
  ['map', 'מפת המסכת', 'עוקבים אחר ההתקדמות ב־31 דפי המסכת. כרגע אפשר ללמוד כאן את דפים ד׳ וה׳.'],
  ['chat', '״לא הבנתי״', 'מסמנים שלב או פירוש שקשה להבין וחוזרים אליו ישירות מרשימת החזרה.'],
  ['pen', 'המחברת שלי', 'כותבים הערות, שומרים סימניות ומייצאים גיבוי כדי להעביר את הלימוד למכשיר אחר.'],
  [
    'pages',
    'סיכומים וחזרה',
    'בסיום כל סוגיה חוזרים לשאלה ולמסקנה. בסוף הדף מחכות נקודות מפתח ושאלות חזרה.',
  ],
  ['print', 'הדפסה לשבת', 'בוחרים דפים, סוגיות או רק קטעים שסימנתם לחזרה, ומדפיסים חוברת PDF לפני שבת.'],
  [
    'group',
    'לימוד בחברותא',
    'מזמינים חברים בקישור או בקוד QR. מנחה אחד מוביל את הלימוד וכולם יכולים לעיין גם בנפרד.',
  ],
  [
    'phone',
    'במסך הבית',
    'מוסיפים את גמרא ברורה למסך הבית. אחרי שהדפים נשמרו במכשיר, אפשר ללמוד גם ללא חיבור.',
  ],
]
const screens = [
  ['study', 'לימוד שלב', 'מקור מנוקד, ביאור, רש״י, תוספות ומילון לצד הקטע הנלמד.'],
  ['map', 'מפת המסכת', 'רואים מה כבר למדתם ובוחרים את הסוגיה הבאה.'],
  ['timeline', 'ציר הזמן', 'פוגשים את החכמים ומגלים באיזו תקופה פעלו.'],
  ['havruta', 'חברותא', 'לפתיחת חדר בחרו ״חברותא״ באפליקציה, הזינו כינוי ולחצו על ״יצירת חדר״.'],
]
const eras = [
  ['כנסת הגדולה', 'תחילת ימי בית שני, עד המאה ה־4 לפנה״ס', 'עזרא הסופר', 'מסירת התורה ותקנות התפילה'],
  ['תנאים', 'המאה ה־1 עד ראשית המאה ה־3 לספירה', 'רבי יהודה הנשיא', 'עריכת המשנה'],
  ['אמוראים', 'המאות ה־3–5 לספירה', 'רבי יוחנן ורב', 'לימוד המשנה בבבל ובארץ ישראל'],
  ['סבוראים', 'סוף המאה ה־5 עד המאה ה־7', 'רב סימונא', 'השלמת עריכת התלמוד הבבלי'],
  ['גאונים', 'סוף המאה ה־7 עד אמצע המאה ה־11', 'רב סעדיה גאון', 'ישיבות בבל ותשובות לקהילות'],
  ['ראשונים', 'המאות ה־11–15', 'רש״י ובעלי התוספות', 'פירוש התלמוד'],
  ['אחרונים', 'מהמאה ה־16 ועד ימינו', 'החפץ חיים', 'פסיקת הלכה וספרות המוסר'],
]
const faq = [
  [
    'אף פעם לא למדתי גמרא. זה בשבילי?',
    'כן. מתחילים בקטע קצר ומנוקד ובביאור בעברית פשוטה. לחיצה על ביטוי מסומן פותחת הסבר, ואפשר לחזור על כל שלב כמה שרוצים.',
  ],
  [
    'צריך להירשם או לשלם?',
    'הלימוד חינם, בלי הרשמה ובלי כרטיס אשראי. ההתקדמות וההערות נשמרות בדפדפן במכשיר שלכם. לפני החלפת מכשיר או ניקוי נתונים כדאי לייצא גיבוי מהמחברת.',
  ],
  [
    'מה לומדים כרגע?',
    'מסכת מגילה, דפים ד׳ וה׳ על שני עמודיהם. יש בהם 21 סוגיות, 74 שלבי לימוד ו־20 קטעי תוספות. שאר הדפים במפה משמשים למעקב אחר לימוד מחוץ לאתר.',
  ],
  [
    'חייבים ללמוד תוספות?',
    'ההעמקה לבחירתכם. אפשר ללמוד את המקור עם הביאור, ולפתוח את רש״י או את התוספות כשרוצים להעמיק.',
  ],
  [
    'אפשר ללמוד בשבת?',
    'אפשר להכין מראש חוברת ללימוד בלי מסך. בוחרים את החומר או את הקטעים שסימנתם לחזרה, מורידים קובץ PDF ומדפיסים לפני שבת.',
  ],
  [
    'אפשר ללמוד עם חברים?',
    'כן. פותחים חדר חברותא, משתפים קישור או קוד QR ומאשרים את המצטרפים. החדר מתאים לעד 12 לומדים כולל המנחה. לשיחה מרחוק משתמשים בשיחת קול נפרדת.',
  ],
  [
    'איך מוסיפים את האפליקציה למסך הבית?',
    'באפליקציית הלימוד בחרו ״עוד״ ואז ״הוספה למסך הבית״.\nבאייפון פתחו אותה ב־Safari ובחרו ״שיתוף״ ואז ״הוסף למסך הבית״.',
  ],
]
export const documents = {
  privacy: [
    'פרטיות',
    `<h2>באתר הזה</h2><p>אין צורך בחשבון ואין באתר השיווקי טופס הרשמה. לא מופעלים בו שירותי מדידה או מעקב פרסומי. תוסף הנגישות Negishot נטען משרתי negishot.co.il, ולכן כתובת ה־IP ופרטי הדפדפן מועברים אליו לצורך הצגת התוסף, וגופני התוסף עשויים להיטען מ־Google Fonts ומ־jsDelivr. שאר הגופנים והתמונות נטענים מהאתר עצמו. האתר מוגש דרך Cloudflare, שמעבדת נתוני תקשורת כגון כתובת IP לצורך מסירת הדפים ואבטחת השירות.</p>
 <h2>באפליקציית הלימוד</h2><p>ההתקדמות האישית, ההערות והסימונים נשמרים בדפדפן בכתובת של <a href="${app}">אפליקציית הלימוד</a>. ניקוי נתוני הדפדפן עלול למחוק אותם. לפני מעבר למכשיר אחר מומלץ לייצא גיבוי דרך המחברת ולשמור אותו במקום פרטי.</p>
 <h2>חברותא</h2><p>הכינוי שתבחרו בחדר יוצג למשתתפים. מצב הלימוד המשותף נשמר זמנית בשרת. נתוני החדר נמחקים בתוך 15 דקות מסיום השיעור ולכל המאוחר לאחר שש שעות. המחברת האישית וטיוטות התשובות נשארות במכשיר.</p>
 <h2>פנייה במייל</h2><p>כששולחים לנו הודעה מתקבלים כתובת השולח ותוכן הפנייה. לשאלות בנושא פרטיות אפשר לכתוב אל ${contact}.</p>`,
  ],
  accessibility: [
    'נגישות',
    `<p>המטרה שלנו היא לאפשר לכל אדם לקרוא, להבין ולהתחיל ללמוד בקצב שלו.</p>
 <h2>שימוש באתר</h2><p>בתחילת העמוד יש קישור לדילוג לתוכן. אפשר להשתמש במקש Tab למעבר בין הקישורים והכפתורים, ב־Enter להפעלה וב־Esc לסגירת תמונה מוגדלת או תפריט. ניתן להגדיל את הטקסט דרך הדפדפן.</p>
 <p>האתר תומך בכיוון כתיבה מימין לשמאל ובאפשרות להפחתת תנועה במכשיר. לתמונות הממשק הוספנו הסבר כתוב.</p>
 <h2>תוסף נגישות</h2><p>באתר מופעל תוסף הנגישות Negishot — נגישות לכולם. לחיצה על כפתור הנגישות פותחת כלים להגדלת טקסט, ניגודיות, הדגשת קישורים, קריאה בקול ועוד.</p>
 <h2>נתקלתם בקושי?</h2><p>משה ישמח לקבל דיווח בכתובת ${contact}. ציינו באיזה עמוד נתקלתם בקושי ובאיזה מכשיר ודפדפן השתמשתם.</p>`,
  ],
  sources: [
    'מקורות וקרדיטים',
    `<h2>המקור התורני</h2><p>נוסח הגמרא המנוקד מתוך <a href="https://www.sefaria.org/Megillah.4a?lang=he">מסכת מגילה בספריא</a>, מהדורת ויליאם דוידסון הדיגיטלית של תלמוד קורן נואֶה עם פירוש הרב עדין אבן־ישראל שטיינזלץ. הניקוד מאת דיקטה. השימוש כפוף לרישיון <a href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC</a> לשימוש לא מסחרי עם ייחוס.</p>
 <p><a href="https://www.sefaria.org/Rashi_on_Megillah.4a?lang=he">רש״י</a> ו<a href="https://www.sefaria.org/Tosafot_on_Megillah.4a?lang=he">תוספות</a> במהדורת וילנא בספריא הם בנחלת הכלל.</p>
 <h2>ביאורים והמחשות</h2><p>הביאורים, שאלות החזרה והאיורים באפליקציה נוצרו בסיוע בינה מלאכותית. הם מיועדים ללימוד ועשויים לכלול טעויות. אין לפסוק הלכה על פיהם.</p>
 <p>ההזמנה לשתף ולהפיץ מתייחסת לתוכן המקורי של המיזם. יש לשמור על רישיונות המקורות. הגופנים Frank Ruhl Libre ו־Heebo מופצים ברישיון <a href="https://openfontlicense.org/open-font-license-official-text/">SIL Open Font License</a>.</p>`,
  ],
  contact: [
    'דיווח על טעות',
    `<p>מצאתם טעות במקור, בביאור או בממשק? כתבו למשה בכתובת ${contact}.</p><p>כדי שנוכל לבדוק את הקטע הנכון, כדאי לציין את המסכת, הדף והשלב, לצרף קישור ולכתוב מה דורש תיקון. אין צורך לשלוח הערות אישיות או קובצי גיבוי.</p>
 <a class="button primary" href="mailto:${email}?subject=${encodeURIComponent('דיווח על טעות בגמרא ברורה')}&amp;body=${encodeURIComponent('דף ושלב\n\nקישור לקטע\n\nמה דורש תיקון?\n')}">כתיבת הודעה ${icon('left')}</a>`,
  ],
}
const trialLink = (label = 'נסה שלב אחד', extra = '') =>
  `<a class="button primary" href="${trial}" data-try ${extra}>${label} ${icon('left')}</a>`
const label = (t) => `<div class="label">${star}${t}</div>`
const frame = (id, alt) =>
  `<span class="device"><img src="/screens/${id}.webp" width="780" height="1704" ${id === 'home' ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'} alt="${alt}"></span>`
const mark = `<span class="identity">${logo}<span>${brand}<small dir="ltr">AI-GEMARA.ORG</small></span></span>`
const memory = `<p class="dedication">${icon('candle')}${dedication}</p>`
const show = (id, name, caption) => `<figure>
<button class="zoom" type="button" aria-label="הגדלת צילום מסך ${name}">${frame(id, name + ' באפליקציית גמרא ברורה')}<span>${icon('expand')}</span></button>
<figcaption><b>${name}</b>${caption}</figcaption></figure>`

const questionData = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map(([name, text]) => ({
    '@type': 'Question',
    name,
    acceptedAnswer: { '@type': 'Answer', text },
  })),
}
export function metadata(id) {
  const title = id ? documents[id][0] + ' | ' + brand : brand + ' | לימוד גמרא למתחילים, צעד אחר צעד'
  const description = id
    ? documents[id][0] + ' באתר ' + brand
    : slogan + ' — מקור מנוקד, ביאור פשוט והעמקה לבחירה. חינם ובלי הרשמה.'
  const url = website + '/' + (id ? id + '/' : '')
  return `<meta name="theme-color" content="${theme}">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="${he}_IL">
<meta property="og:site_name" content="${brand}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${website}/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${brand} ומסך הלימוד במסכת מגילה">
<meta name="twitter:card" content="summary_large_image">
${id ? '' : '<script type="application/ld+json">' + JSON.stringify(questionData) + '</script>'}`
}
export function render(id) {
  const start = id ? '/' : '#top'
  const header = `<a class="skip" href="#main">דילוג לתוכן</a>
 <header class="topbar"><div class="wrap bar">
 ${id ? '' : `<button id="menuToggle" type="button" aria-label="תפריט" aria-expanded="false" aria-controls="links">${icon('menu')}${icon('close')}</button>`}
 <a class="logo" href="${start}" title="עמוד הבית">${mark}</a>
 ${id ? '<a class="back" href="/">חזרה לעמוד הבית ' + icon('left') + '</a>' : `<nav id="links" aria-label="ניווט ראשי">${nav.map(([slug, name]) => `<a href="#${slug}">${name}</a>`).join('')}</nav>${trialLink()}`}
 </div></header>`
  const footer = `<footer><div class="wrap">
 <div class="foothead"><a href="${start}" title="עמוד הבית">${mark}</a>
 <nav aria-label="קישורי מידע">${Object.entries(documents)
   .map(([key, [title]]) => `<a href="/${key}/" data-page="${key}">${title}</a>`)
   .join('')}</nav>
 <a href="${app}" class="studyLink">לאפליקציית הלימוד ${icon('left')}</a></div>
 <div class="footbase">${memory}<small>כל הזכויות לא שמורות — מוזמנים לשתף ולהפיץ בכפוף לרישיונות המקורות.</small>${contact}</div>
 </div></footer>`
  if (id)
    return (
      header +
      `<main class="article" id="main"><h1>${documents[id][0]}</h1>${documents[id][1]}</main>` +
      footer
    )
  return (
    header +
    `<main id="main">
 <section class="hero navy" id="intro" aria-labelledby="title">
 <div class="arch" aria-hidden="true"></div>
 <div class="wrap heroGrid">
 <div class="intro">
 ${label('לימוד גמרא למתחילים')}
 <h1 id="title">${brand.split(' ')[0]} <em>${brand.split(' ')[1]}${flourish}</em></h1>
 <p class="tagline">${slogan}</p>
 <p class="lead">מקור מנוקד, ביאור פשוט בעברית<br>והעמקה ברש״י ובתוספות למי שרוצה.</p>
 <div class="actions">${trialLink('נסה שלב אחד', 'id="firstTrial"')}<a class="button outline" href="#how">איך זה עובד ${icon('down')}</a></div>
 <ul class="trust">${[
   ['gift', 'חינם'],
   ['user', 'בלי הרשמה'],
   ['phone', 'מהטלפון'],
   ['print', 'הדפסה לשבת'],
 ]
   .map(([symbol, title]) => `<li>${icon(symbol)}${title}</li>`)
   .join('')}</ul>
 </div>
 <div class="stage">
 ${art(engraving())}${art(stars())}
 <a class="showHome" href="${app}" aria-label="פתיחת מסך הבית באפליקציה">${frame('home', 'מסך הבית עם התחלת לימוד ומעקב התקדמות במסכת מגילה')}</a>
 <div class="callout source">${icon('book')}<div><b>מקור מנוקד</b><span>שֶׁאַף הֵן הָיוּ בְּאוֹתוֹ הַנֵּס</span></div></div>
 <div class="callout explain">${icon('light')}<div><b>ביאור פשוט</b><span>גם הנשים ניצלו מהגזירה</span></div></div>
 </div></div>
 </section>
 <section class="stats" aria-label="מה לומדים עכשיו"><div class="wrap">
 <div class="tractate">${icon('book')}<div><h2>מסכת מגילה</h2><span>דפים ד׳–ה׳</span></div></div>
 ${[
   ['scroll', '21', 'סוגיות'],
   ['layers', '74', 'שלבי לימוד'],
   ['pen', '20', 'קטעי תוספות'],
 ]
   .map(([shape, num, txt]) => `<div>${icon(shape)}<div><b>${num}</b><span>${txt}</span></div></div>`)
   .join('')}
 </div></section>
 <div class="evidence">${icon('check')}<p>הגמרא והפירושים מובאים ממקורות מוכרים. הביאור נכתב בסיוע בינה מלאכותית ומוצג בנפרד מהמקור. <a href="/sources/" data-page="sources">למקורות</a></p></div>
 <section class="problem wrap">
 <div>${label('לפתוח דף גמרא')}<h2>הארמית לא צריכה <br>להיות חומה.</h2></div>
 <div><p>מילה לא מוכרת, קושיה שקשה לעקוב אחריה, שיעור שכבר המשיך הלאה. לפעמים די בשורה אחת כדי לסגור את הספר.</p>
 <h3>כל דף מחולק לשלבים ברורים.</h3><p>קוראים קטע קצר, פותחים ביאור וחוזרים על מה שצריך. רק כשמוכנים, עוברים לשלב הבא.</p></div></section>
 <section class="how" id="how"><div class="wrap">
 ${label('איך זה עובד')}<h2>שלושה צעדים בתוך הסוגיה</h2>
 <ol>${[
   ['book', 'קוראים את המקור', 'פותחים את מסכת מגילה בדף ד׳ וקוראים קטע קצר ומנוקד.'],
   ['light', 'מבינים את המילים', 'עוברים לביאור בעברית. למילה לא מוכרת יש מילון בלחיצה.'],
   ['layers', 'מעמיקים וממשיכים', 'אפשר לעיין ברש״י ובתוספות או לסמן ״הושלם״ ולהמשיך בקצב שלכם.'],
 ]
   .map(
     ([symbol, t, p], i) =>
       `<li><span>${icon(symbol)}<small>0${i + 1}</small></span><h3>${t}</h3><p>${p}</p></li>`,
   )
   .join('')}</ol>
 ${trialLink()}</div></section>
 <section id="features" class="navy features section"><div class="wrap">
 ${label('יכולות')}<h2>כל מה שעוזר <em>להבין את הדף</em></h2>
 <div class="featureGrid">${features.map(([symbol, t, p]) => `<div>${icon(symbol)}<div><h3>${t}</h3><p>${p}</p></div></div>`).join('')}</div>
 ${trialLink()}</div></section>
 <section id="screens" class="screens section"><div class="wrap">
 ${label('הצצה לאפליקציה')}<h2>כך נראה הלימוד</h2>
 <div class="gallery">${screens.map((s) => show(...s)).join('')}</div>
 <div class="actions">${trialLink()}<a class="studyLink" href="${app}">לחברותא, פתחו את האפליקציה ${icon('left')}</a></div>
 </div></section>
 <section class="timeline navy section" id="timeline"><div class="wrap timeGrid">
 <div class="timeHead">${label('ציר הזמן')}<h2>שבע תקופות,<br><em>שרשרת אחת</em> <br>של תורה.</h2>
 <p>מאז ימי כנסת הגדולה ועד ימינו, כל דור מוסיף לשאול ולפרש. במסכת מגילה נפגוש את האמוראים ונעקוב אחר הדיון שלהם במשנה.</p>
 <small>השנים בקירוב. קיימות שיטות תיארוך שונות.</small></div>
 <ol>${eras.map(([name, years, sage, note], i) => `<li class="${i === 2 ? 'highlight' : ''}"><details ${i === 2 ? 'open' : ''}><summary><span>${name} ${i === 2 ? '<small>התקופה שלך</small>' : ''}</span>${icon('plus')}</summary><div><p>${years}</p><p><b>${sage}</b> — ${note}</p><a href="${app}#timeline/${encodeURIComponent(name)}">לתקופה באפליקציה ${icon('left')}</a></div></details></li>`).join('')}</ol></div></section>
 <section class="story section wrap" id="story">
 <div>${label('הסיפור שלנו')}<h2>הכול התחיל <br>בדף בשבוע.</h2></div>
 <div><blockquote>״התחלתי ללמוד מסכת מגילה, דף בשבוע. רציתי להבין כל שלב, בקצב שלי, בלי להתבייש לשאול. בניתי את הכלי שהיה חסר לי, ועכשיו הוא פתוח לכולם, חינם.״</blockquote><p class="author">משה</p>${memory}</div></section>
 <section class="free" id="free"><div class="wrap">${icon('gift')}<div><h2>חינם ופתוח לכולם</h2><p>בלי הרשמה ובלי כרטיס אשראי. אפשר ללמוד, להדפיס ולשתף.</p></div>${trialLink()}</div></section>
 <section id="faq" class="faq section wrap"><div>${label('שאלות נפוצות')}<h2>לפני שמתחילים</h2><p>יש עוד שאלה? <a href="mailto:${email}">כתבו למשה</a></p></div>
 <div>${faq.map(([q, a]) => `<details><summary>${q}${icon('plus')}</summary><p>${a}</p></details>`).join('')}</div></section>
 <section class="final navy" id="conclusion"><div class="wrap">${logo}<h2>השלב הראשון <em>מחכה לך.</em></h2><p>מתחילים במגילה דף ד׳. צעד אחד, בקצב שלך.</p>
 <div class="actions">${trialLink('נסה שלב אחד עכשיו')}
 <a class="button outline whatsapp" href="${whatsapp}" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}שיתוף בוואטסאפ</a>
 </div></div></section>
 </main>${footer}
 ${trialLink('נסה שלב אחד', 'id="stickyTrial" hidden')}
 <dialog id="viewer" aria-labelledby="dialogTitle"><div class="dialogHead"><h2 id="dialogTitle"></h2><button class="dismiss" type="button" aria-label="סגירה">${icon('close')}</button></div><div id="dialogBody"></div></dialog>`
  )
}

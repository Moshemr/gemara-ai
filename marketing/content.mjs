import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SiteFooter } from '../src/components/SiteFooter.ts'
import { GoogleMark } from '../src/components/GoogleMark.ts'
import { support as email, manager } from '../src/siteInfo.ts'
import { legalDocuments } from './legal.mjs'
import { catalog, guideLinks, pageSchema, publicPages, renderReadingPage } from './reading.mjs'
import { brand, brandParts, dedication, shareIntro, slogan } from '../src/brand.ts'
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
export { website, publicPages }
const invitation = `${shareIntro}: ${website}/`
const whatsapp = 'https://wa.me/?text=' + encodeURIComponent(invitation)
export const app = website + studyPath
export const trialPath = '/s/megillah/step/4a-5-1/'
const trial = website + trialPath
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
  [
    'map',
    'מפת המסכת',
    `עוקבים אחר ההתקדמות ב־31 דפי המסכת. כרגע אפשר ללמוד כאן את דפים ${catalog.range}.`,
  ],
  ['chat', '״לא הבנתי״', 'מסמנים שלב או פירוש שקשה להבין וחוזרים אליו ישירות מרשימת החזרה.'],
  [
    'pen',
    'המחברת שלי',
    'כאורחים, ההערות והסימניות נשמרות בדפדפן הזה. לסנכרון בין מכשירים מתחברים עם Google.',
  ],
  [
    'pages',
    'סיכומים וחזרה',
    'בסיום כל סוגיה חוזרים לשאלה ולמסקנה. בסוף הדף מחכות נקודות מפתח ושאלות חזרה.',
  ],
  ['print', 'הדפסה לשבת', 'בוחרים דפים, סוגיות או רק קטעים שסימנתם לחזרה, ומדפיסים חוברת PDF לפני שבת.'],
  [
    'group',
    'לימוד בחברותא',
    'גם אורחים יכולים לפתוח חדר ולהזמין חברים בקישור או בקוד QR. המנחה מאשר את המצטרפים.',
  ],
  [
    'phone',
    'במסך הבית',
    `מוסיפים את ${brand} למסך הבית. אחרי שהדפים נשמרו במכשיר, אפשר ללמוד גם ללא חיבור.`,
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
    'איך מתחילים ללמוד?',
    'בוחרים ״מתחילים ללמוד״ ופותחים סוגיה במסכת מגילה. אפשר להתחיל כאורחים ולשמור את ההתקדמות בדפדפן הזה. כדי להמשיך במכשיר אחר מתחברים עם Google.',
  ],
  [
    'אף פעם לא למדתי גמרא. זה בשבילי?',
    'כן. מתחילים בקטע קצר ומנוקד ובביאור בעברית פשוטה. לחיצה על ביטוי מסומן פותחת הסבר, ואפשר לחזור על כל שלב כמה שרוצים.',
  ],
  [
    'מה פתוח לאורחים ומתי נרשמים?',
    'הלימוד חינם. כאורחים אפשר ללמוד, להדפיס ולשתף. המחברת וההתקדמות נשמרות בדפדפן הזה בלבד. לחשבון אישי, ליעד שבועי ולסנכרון בין מכשירים נרשמים עם Google. בכניסה תוכלו לבחור אם לצרף לחשבון את הלימוד כאורחים.',
  ],
  [
    'מה לומדים כרגע?',
    `מסכת מגילה, דפים ${catalog.range} על שני עמודיהם. יש בהם ${catalog.lessons} סוגיות, ${catalog.steps} שלבי לימוד ו־${catalog.tosafot} קטעי תוספות. שאר הדפים במפה משמשים למעקב אחר לימוד מחוץ לאתר.`,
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
    'כן, גם כאורחים. בוחרים כינוי ופותחים חדר חברותא או מצטרפים בקישור ובאישור המנחה. בחדר יכולים ללמוד עד 12 משתתפים כולל המנחה. לשיחה משתמשים בשיחת קול נפרדת.',
  ],
  [
    'איך מוסיפים את האפליקציה למסך הבית?',
    'באפליקציית הלימוד בחרו ״עוד״ ואז ״הוספה למסך הבית״.\nבאייפון פתחו אותה ב־Safari ובחרו ״שיתוף״ ואז ״הוסף למסך הבית״.',
  ],
]
export const documents = {
  ...legalDocuments,
  contact: [
    'דיווח על טעות',
    `<p>מצאתם טעות במקור, בביאור או בממשק? כתבו ל${manager} בכתובת ${contact}.</p><p>כדי שנוכל לבדוק את הקטע הנכון, כדאי לציין את המסכת, הדף והשלב, לצרף קישור ולכתוב מה דורש תיקון. אין צורך לשלוח הערות אישיות או קובצי גיבוי.</p>
 <a class="button primary" href="mailto:${email}?subject=${encodeURIComponent('דיווח על טעות ב' + brand)}&amp;body=${encodeURIComponent('דף ושלב\n\nקישור לקטע\n\nמה דורש תיקון?\n')}">כתיבת הודעה ${icon('left')}</a>`,
  ],
}
export const pageIds = [...Object.keys(documents), ...Object.keys(publicPages)]
const trialLink = (label = 'נסה שלב אחד', extra = '') =>
  `<a class="button primary" href="${trial}" data-try ${extra}>${label} ${icon('left')}</a>`
const accountEntry = `<a class="button" id="accountEntry" href="${app}">
  <span data-entry="study">${icon('book')}כניסה ללימוד</span>
  <span data-entry="google" hidden>${renderToStaticMarkup(createElement(GoogleMark))}<span>התחברות עם <bdi>Google</bdi></span></span>
  <span data-entry="personal" hidden>${icon('book')}הלימוד שלי</span>
 </a>`
const label = (t) => `<div class="label">${star}${t}</div>`
const frame = (id, alt) =>
  `<span class="device"><img src="/screens/${id}.webp" width="780" height="1704" ${id === 'home' ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'} alt="${alt}"></span>`
const mark = `<span class="identity">${logo}<span>${brand}<small>${slogan}</small></span></span>`
const memory = `<p class="dedication">${icon('candle')}${dedication}</p>`
const show = (id, name, caption) => `<figure>
<button class="zoom" type="button" aria-label="הגדלת צילום מסך ${name}">${frame(id, name + ' באפליקציית ' + brand)}<span>${icon('expand')}</span></button>
<figcaption><b>${name}</b>${caption}</figcaption></figure>`

const questionData = {
  '@type': 'FAQPage',
  mainEntity: faq.map(([name, text]) => ({
    '@type': 'Question',
    name,
    acceptedAnswer: { '@type': 'Answer', text },
  })),
}
const siteData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', name: brand, url: website + '/', logo: website + '/logo.svg' },
    { '@type': 'WebSite', name: brand, url: website + '/', inLanguage: he },
    questionData,
  ],
}
export function metadata(id) {
  const page = publicPages[id]
  const schema = page ? pageSchema(id) : id ? null : siteData
  const title = id ? (page?.title ?? documents[id][0]) + ' — ' + brand : brand + ' — ' + slogan
  const description = id
    ? (page?.description ?? documents[id][2] ?? documents[id][0] + ' באתר ' + brand)
    : 'לימוד גמרא צעד אחר צעד: מקור מנוקד, ביאור ברור, המחשה ושאלות חזרה. מתחילים במסכת מגילה, בקצב שלך.'
  const url = website + '/' + (id ? id + '/' : '')
  return `<meta name="theme-color" content="${theme}">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${page?.type === 'Article' ? 'article' : 'website'}">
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
<meta name="twitter:description" content="${description}">
${schema ? '<script type="application/ld+json">' + JSON.stringify(schema).replaceAll('<', '\\u003c') + '</script>' : ''}`
}
export function render(id) {
  const start = id ? '/' : '#top'
  const header = `<a class="skip" href="#main">דילוג לתוכן</a>
 <header class="topbar"><div class="wrap bar">
 ${id ? '' : `<button id="menuToggle" type="button" aria-label="תפריט" aria-expanded="false" aria-controls="links">${icon('menu')}${icon('close')}</button>`}
 <a class="logo" href="${start}" aria-label="${brand} — דף הבית">${mark}</a>
 ${id ? '<a class="back" href="/">חזרה לעמוד הבית ' + icon('left') + '</a>' : `<nav id="links" aria-label="ניווט ראשי">${nav.map(([slug, name]) => `<a href="#${slug}">${name}</a>`).join('')}</nav>${accountEntry}`}
 </div>
 ${
   id
     ? ''
     : `<div class="entryInfo" hidden>
  <p>אין לנו גישה לתיבת ה־<bdi>Gmail</bdi> שלך. בהתחברות מאשרים את <a href="/terms/" data-page="terms">תנאי השימוש</a> ואת <a href="/privacy/" data-page="privacy">מדיניות הפרטיות</a>.</p>
 </div>`
 }
 </header>`
  const footer = renderToStaticMarkup(createElement(SiteFooter, { marketing: true }))
  if (publicPages[id]) return header + renderReadingPage(id) + footer
  if (id)
    return (
      header +
      `<main class="article${id === 'contact' ? ' contactArticle' : ''}" id="main">
        <h1>${documents[id][0]}</h1>${documents[id][1]}
        <div class="articleEnd"><a class="button primary" href="${app}">חזרה ללימוד ${icon('left')}</a></div>
      </main>` +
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
 <h1 id="title">${brandParts[0]} <em>${brandParts[1]}${flourish}</em></h1>
 <p class="tagline">${slogan}</p>
 <p class="lead">מקור מנוקד, ביאור ברור, המחשה ושאלות חזרה — עד שהסוגיה יושבת בראש.</p>
 <div class="actions">
  <a class="button primary" href="${app}">מתחילים ללמוד ${icon('left')}</a>
  <a class="button outline" href="#how">איך זה עובד? ${icon('down')}</a>
 </div>
 <p class="entryChoice" hidden>אפשר להתחיל כאורחים. לסנכרון בין מכשירים נרשמים עם <bdi>Google</bdi>.</p>
 <ul class="trust">${[
   ['gift', 'חינם'],
   ['user', 'לימוד כאורח'],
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
 <div class="tractate">${icon('book')}<div><h2><a href="/megillah/">מסכת מגילה</a></h2><span>דפים ${catalog.range}</span></div></div>
 ${[
   ['scroll', catalog.lessons, 'סוגיות'],
   ['layers', catalog.steps, 'שלבי לימוד'],
   ['pen', catalog.tosafot, 'קטעי תוספות'],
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
 <section class="library wrap" aria-labelledby="libraryTitle">
 <div>${label('מדריכים ולימוד')}<h2 id="libraryTitle">מאיפה להתחיל?</h2>
 <a class="libraryLink" href="/megillah/">לכל דפי מסכת מגילה ${icon('left')}</a></div>
 ${guideLinks()}</section>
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
 <section class="story section wrap" id="story" data-title="אודות — ${brand}" data-description="מהי ״${brand}״, למי היא מתאימה ואיך לומדים בה.">
 <div>${label('הסיפור שלנו')}<h2>הכול התחיל <br>בדף בשבוע.</h2></div>
 <div><p>״${brand}״ היא סביבת לימוד אישית לגמרא. כל סוגיה נפרסת לשלבים קצרים, עם המקור המנוקד, ביאור בשפה ברורה, המחשה ויזואלית ושאלת חזרה בסוף כל שלב. אפשר ללמוד לבד, בקצב אישי, או בחברותא עם שותף בזמן אמת. הלימוד מתחיל במסכת מגילה ויתרחב למסכתות נוספות.</p>
 <blockquote>״התחלתי ללמוד מסכת מגילה, דף בשבוע. רציתי להבין כל שלב, בקצב שלי, בלי להתבייש לשאול. בניתי את הכלי שהיה חסר לי, ועכשיו הוא פתוח לכולם, חינם.״</blockquote><p class="author">${manager}</p>${memory}<a class="libraryLink" href="/about/">אודות המיזם ושיטת הלימוד ${icon('left')}</a></div></section>
 <section class="free" id="free"><div class="wrap">${icon('gift')}<div><h2>חינם ופתוח לכולם</h2><p>בלי כרטיס אשראי. אפשר להתחיל ללמוד מיד כאורחים, להדפיס ולשתף.</p><p>לאזור אישי ולסנכרון ההתקדמות, המחברת והעדפות הלימוד בין מכשירים נרשמים עם <bdi>Google</bdi>.</p></div>${trialLink()}</div></section>
 <section id="faq" class="faq section wrap"><div>${label('שאלות נפוצות')}<h2>לפני שמתחילים</h2><p>יש עוד שאלה? <a href="mailto:${email}">כתבו ל${manager}</a></p></div>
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

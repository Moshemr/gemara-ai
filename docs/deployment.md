# פריסת גמרא ברורה

ה־Worker בשם `gemara-ai` מגיש את קובצי הלימוד ומפעיל את חדרי החברותא תחת `/api/rooms`. הפריסה הראשית היא ל־[כתובת הציבורית](https://gemara-ai.moshikorr.workers.dev/). הגרסה הקודמת ב־ChatGPT Sites נשמרת בנפרד כגיבוי. שינוי ב־GitHub אינו מעדכן אותה.

## הגדרת Workers Builds

בלוח הבקרה של Cloudflare בוחרים Workers & Pages, את gemara-ai ואז Settings ו־Builds. אם אין חיבור פעיל בוחרים Connect ומאשרים גישה למאגר ב־GitHub. אין ליצור חיבור כפול.

| הגדרה | ערך |
| --- | --- |
| Repository | Moshemr/gemara-ai |
| Production branch | main |
| Root | / |
| Node | 24 לפי .node-version |
| Build command | `npm run verify` |
| Deploy command | `npm run deploy` |
| API token | Create new token עבור gemara-ai בלבד |
| Non-production builds | כבוי |

Cloudflare מתקין את התלויות לפי קובץ הנעילה. פקודת הבדיקה מריצה מבחני תוכן וגיבוי, בדיקת טיפוסים, בניית קבצים ופריסת ניסיון ללא העלאה. כשל עוצר את הפרסום. GitHub Actions בודק בנפרד את הממשק, העברת המחברת והקובץ העצמאי בבקשות מיזוג ובעדכוני main, בלי סודות פריסה. לפני מיזוג מחכים לתוצאות הבדיקות. אין להוסיף מפתחות, קובצי הגדרות מקומיים או גיבויי לימוד למאגר.

פקודת הבנייה אורזת את האתר ואת ה־Worker יחד ב־`.cloudflare/output`. הפקודה `npm run deploy` מפרסמת את החבילה שנבדקה באמצעות `cf deploy --prebuilt`. פרסום של תיקיית `dist` בלבד ינתק את החדרים. ה־Worker משתמש ב־`ASSETS`, במגבלת קצב `ROOM_CREATES` וב־Durable Object מבוסס SQLite בשם `HavrutaRoom` דרך `ROOMS`. לכל חדר מצב זמני נפרד. עדכוני שלבים, הצבעות, אישור והעברת הנחיה מאומתים בשרת. תוכן המחברת וטיוטות תשובות לא נדרשים בשרת.

## אימות ושחזור

- בדקו ב־Builds שהגרסה הפעילה תואמת למזהה השינוי ב־main. בדקו בחלון פרטי טעינה ללא התחברות ואת המחברת. אפשר להריץ `APP_URL=https://gemara-ai.moshikorr.workers.dev npm run check:ui`.
- אם הפרסום הצליח והתגלתה תקלה, בחרו ב־Deployments את הגרסה התקינה האחרונה ובצעו Rollback. החזירו את השינוי ב־GitHub בבקשת מיזוג חדשה כדי שהפרסום הבא יישאר תקין.
- כשחיבור המאגר אינו זמין אפשר לפרסם ידנית בסביבה מורשית לאחר `npm ci` ו־`npm run verify`, באמצעות `npm run deploy`. בדקו קודם שבחרתם את חשבון Cloudflare המתאים. בדקו גם הצטרפות משני דפדפנים, העברת הנחיה והורדת PDF. אין לשמור אישורי חדר בקוד, בקישורי שיתוף או ביומני ריצה.

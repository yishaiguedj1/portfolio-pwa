<!-- הועבר מ־CLAUDE.md ב־27/10/2026 (פרויקט חיסכון הטוקנים). נטען רק כשעובדים על הנושא. לקח חדש בנושא — כאן, לא ב־CLAUDE.md. -->

# בדיקות — פירוט

## 7. בדיקות

- `node --check app.js` תמיד לפני push. **הדחיפה מותנית בבדיקות** — בשרשור פקודות: `[ "$fails" = 0 ] && git push` (לקח v252: `;` אחרי הבדיקות דחף קוד עם בדיקה אדומה). **גם צינור מסתיר כשל**: `node tests/run.js | tail` = קוד היציאה של `tail` (קרה שוב ב־04/10/2026 בבדיקות השרתון) — להריץ לקובץ, `rc=$?`, ורק `[ $rc = 0 ] && git push`. קוד שנוגע ב־`window`/`document` — עם שמירה (`typeof window !== 'undefined' && window.addEventListener`), הבדיקות רצות ב־vm בלי DOM מלא.
- `node tests/ibkr-app.test.js` — לוגיקת IBKR/קצב/עומק/הודעות (205 אסרטים, כולל שמירה שה־CSV לא חוזר). `node tests/pf-v125.test.js` (41) — גרף/טווחים/NAV יומי. `pf-v126.test.js` (10) — טולטיפ מול מדידה. `pf-v127.test.js` (18) — יום כפול בסנכרון המשך.
- `node tests/pf-v110.test.js` (28), `pf-v111.test.js` (19) — רגרסיות סנכרון; `pf-v112.test.js` (61) — מנוע התשואות על נתוני דוח סינתטיים.
- `node tests/i18n-coverage.test.js` (711) — כל מחרוזת גלויה בעברית **ובאנגלית**.
- `node tests/ui-v193.test.js` (≈45) — ביצועים ומעברים: ציור רק של הטאב הנראה, מפתח ציור לעוגה, אתחול מיידי, רשת, SW, אנימציות.
- `node ibkr-proxy/tests/run.js` (62) — שרתון.
- `node tools/deploy-guard.js <base> <head>` — שומר הפריסה על PR (ב־CI אוטומטי, סעיף 11).
- הכל: הלולאה ב־`.github/workflows/test.yml` (אין `tests/run-all.sh` בריפו). בדיקות תאימות `CACHE_NAME`↔`APP_VERSION` — דרך `tests/_swver.js` (`swVersionOk`). מ־v394 הן תמיד שוות (swgen כותב את שתיהן מאותו מקום); הסובלנות לגרסה אחת אחורה נשארה מהפרוטוקול הדו־שלבי ולא מזיקה. **`tests/swgen.test.js` = השומר**: `sw.js` לא מעודכן לקבצים = אדום. בדיקת גרסה חדשה — רק דרך `swVersionOk`.
- מוסכמה: בבדיקות multi-chunk מעבירים `{ chunkGapMs: 5 }` — זה מחליף את כל הקצב (בלי מגביל, בלי המתנת poll ראשונה). לבדיקת קצב אמיתי: `{ limiter: ibkrMakeLimiter({now, sleep}), sleep }` עם שעון מדומה.
- 13 קבצי בדיקות מורשתיים מוחרגים מ־CI (רשימה ב־`.github/workflows/test.yml`): בודקים פונקציות/אלמנטים שהוסרו בריפקטורים (`buildTradesHistory`, `navToTwr`, `ibkrInceptionDate`, `ibkrNavHistory`, `ibkrPerfSums`, `ibkrChunks`). נשמרים כהיסטוריה; החייאה = כתיבה מחדש.

- **QA תנועה** (28/10/2026): `tools/qa-deep.js` — לא חלק מ־t.sh (דפדפן, דקות). פיקסטורות ציבוריות ב־`tests/fixtures/qa/`. ברענון המדידה מתחדשת דרך `sessionStorage '__qa_mark'`. הבדיקה הסטטית של המטמון/וילון/חיפוש — בסוף `tests/chart.test.js`.

- **הסתרת המודלים ורשימת קבצי האתר** (16/11/2026): `tests/model-hide.test.js` — (1) סריקה של כל קובץ שהאתר מגיש (`tools/sitefiles.js`): אסור שם משפחה, `claude-<משפחה>`, Opus עם גרסה/מאמץ ומזהה מצב פנימי ("Opus" לבד — פורמט הקול, מותר); (2) `lib/modecode.js` מול `lib/studio.js` (MODES/LEGACY/PUBLIC/DEFAULT, הלוך ושוב); (3) הטלפון ומרכז הניהול מול השרתון (`MODES`, `NORM_DEF_API`, `VI_USD_H`, `GOLD_MODES`, `VR_DM`, התוויות, `lm`, `costView`); (4) `pubOut`/`inModes`/`wrapRes` — כולל תוכן משתמש שלא נפגע ("Sonnet 18" בשם קובץ, קודק opus). בדיקה של פונקציה בטלפון או של תשובת ה־handler — **בקודים** (`std`/`perf`/`lab1`–`lab4`), לא במזהים הפנימיים; בדיקות הספרייה של השרתון (`lib/studio.js` ישירות) — במזהים. `tests/site-files.test.js` — כל קובץ שהאפליקציה טוענת ברשימה, והקוד הפנימי בחוץ.
- **שורת `import` בלי הערה בסוף (16/11/2026)**:
  - **הבעיה**: הבדיקות `studio-drive`, ‏`round8`, ‏`round10`, ‏`sug`, ‏`v354` ו־`v355` טוענות את `studio.js` דרך `new Function`. הן מחליפות כל `import` ב־`const {…} = __stubs` לפי הביטוי `^import \{…\} from '…';$`. הערה אחרי ה־`;` שוברת את ההחלפה, והתוצאה היא השגיאה "Cannot use import statement outside a module".
  - **ייבוא חדש ב־`studio.js`** מחייב שני דברים: תחליף ב־`STUBS` של הבדיקות האלה (למשל `normVsp: () => ({})`), ועדכון רשימת הייבוא המותרת ב־`studio-v355`.
  - **קובץ חדש באתר**: הבדיקה `site-files` משווה מול `git ls-files`. לכן לפני commit צריך להריץ `git add -N`.
- **אנדרואיד — לקמפל את ה־flavor ששונה (20/11/2026)**: `tools/android-sdk.sh build` מקמפל את Invest ואת Studio (נוסף אחרי ש־`ArrayDeque.poll` ב־`PhService` עבר מקומית ונכשל ב־CI). מ־12/12/2026 הוא מריץ גם את `testStudioReleaseUnitTest` — `PhCoreTest` בדק `CAP` 8 אחרי ש־`PH_CAP_DR` העלה אותו ל־9, עבר בקומפילציה ונכשל ב־CI, וה־APK לא נבנה. שינוי ב־dm/browser/bubble — להריץ ידנית `:app:compile<Flavor>ReleaseKotlin :app:test<Flavor>ReleaseUnitTest`.

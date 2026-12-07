// Studio DM (23/10/2026, בקשת המשתמש): מנהל הורדות נייטיב לאנדרואיד — הכל בטלפון, בלי השרת שלנו.
// השומר: (0א) אין בקוד של DM פנייה לשרתים שלנו; אין שירות נגישות; כל מחרוזת בעברית ובאנגלית;
// הכללים של המנוע מהמחקר (Range/If-Range, בלי דחיסה, UIDT, onTimeout, IS_PENDING); הבנייה והפרסום ב־android.yml.
// הבדיקה האמיתית של המנוע — JVM מול שרת שמנתק באמצע (android/app/src/testDm, ‏testDmReleaseUnitTest ב־android.yml).
const fs = require('fs');
const path = require('path');
const assert = require('assert');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ls = (d) => fs.existsSync(path.join(ROOT, d)) ? fs.readdirSync(path.join(ROOT, d), { recursive: true }).filter((f) => f.endsWith('.kt')).map((f) => path.join(d, f)) : [];

const gradle = R('android/app/build.gradle.kts');
ok(/app\("dm", "app\.thesnowball\.studiodm", "Studio DM"/.test(gradle), 'flavor dm עם המזהה app.thesnowball.studiodm');
ok(/getByName\("dm"\)\.java\.srcDirs\([^)]*"src\/dmcore\/java"[^)]*"src\/ytdl\/java"/.test(gradle), 'dm = הליבה + מנוע yt-dlp המשותף');
ok(/getByName\("studio"\)\.java\.srcDirs\([^)]*"src\/ytdl\/java"/.test(gradle), 'Studio עדיין עם מנוע yt-dlp (src/ytdl)');
ok(!/material-icons-extended/.test(gradle), 'בלי material-icons-extended (‎+30MB) — DmIcons');

const yml = R('.github/workflows/android.yml');
ok(/testDmReleaseUnitTest/.test(yml), 'בדיקות הליבה רצות ב־CI');
ok(/app-dm-release\.apk the-snowball-studio-dm\.apk/.test(yml) && /the-snowball-studio-dm\.apk[^\n]*--clobber/.test(yml), 'APK רביעי בקישור הקבוע');

const man = R('android/app/src/dm/AndroidManifest.xml');
ok(/android:name="\.MainActivity" tools:node="remove"/.test(man) && /DelegationService" tools:node="remove"/.test(man), 'לא TWA: MainActivity והשירות של TWA יוצאים');
ok(!/BIND_ACCESSIBILITY_SERVICE|accessibilityservice/i.test(man), 'אף פעם לא שירות נגישות (Play Protect)');
ok(/android:foregroundServiceType="dataSync"/.test(man) && /RUN_USER_INITIATED_JOBS/.test(man), 'UIDT + שירות בחזית');

// 0א — ניתוק מהשרת: שום כתובת שלנו בקוד של DM (גם לא במנוע המשותף)
const code = [...ls('android/app/src/dm/java'), ...ls('android/app/src/dmcore/java'), ...ls('android/app/src/ytdl/java')];
ok(code.length >= 8, 'קבצי הקוד נמצאו');
// 24/10/2026: החריג היחיד — DmSync.kt (מאגר הנתונים, בקשת המשתמש): רק יומן ההורדות, רק אחרי כניסה עם Google והסכמה
for (const f of code) {
  const s = R(f);
  if (path.basename(f) === 'DmSync.kt' || path.basename(f) === 'SnbAcc.kt') continue;
  ok(!/thesnowball\.app|vercel\.app|workers\.dev|\/api\/|snbstudio:\/\/|launchUrl/.test(s), 'בלי שרת/אתר שלנו: ' + path.basename(f));
}
// 7/12/2026: החריג השני — SnbAcc.kt (חשבון אחד בכל האפליקציות): רק /api/session (nat/nwho/nout), הכניסה של Google, ו־Studio לחיצת היד
{
  const acc = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/SnbAcc.kt');
  const urls = (acc.match(/https:\/\/[^"\s]+/g) || []).sort();
  ok(JSON.stringify(urls) === JSON.stringify(['https://api.thesnowball.app/api/session', 'https://studio.thesnowball.app/',
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${DmSync.FB_KEY}'].sort()), 'SnbAcc: רק הסשן המשותף, Studio והכניסה של Google');
  ok([...new Set((acc.match(/put\("op", "(\w+)"\)/g) || []).map((x) => x.match(/"(\w+)"\)$/)[1]))].sort().join() === 'nat,nout,nwho', 'SnbAcc: רק nat, nwho ו־nout');
  ok(!/snbstudio:\/\/|vercel\.app|TrustedWebActivity/.test(acc), 'SnbAcc: בלי TWA ובלי גיבוי Vercel');
  // 8/12/2026: הקישור הראשון — לשונית Chrome בלבד (שם העוגייה), עם PKCE ו־st, והתשובה נבדקת מול st השמור
  ok(/\$API\?op=link&a=\$aid&st=\$st&cc=\$\{SnbAccCore\.challenge\(cv\)\}/.test(acc) && /tab\.intent\.setPackage\(CHROME\)/.test(acc) && /CHROME = "com\.android\.chrome"/.test(acc), 'SnbAcc: הקישור הראשון — Chrome בלבד, עם האתגר של PKCE');
  ok(/SnbAccCore\.linkOk\(st, want, at/.test(acc) && /put\("cv", cv\)/.test(acc) && /remove\("lk_st"\)\.remove\("lk_cv"\)/.test(acc), 'SnbAcc: התשובה רק עם st שלנו, הסוד נשלח ל־nat ונמחק אחרי שימוש');
  ok(/AlertDialog/.test(acc) && /snbAccAsk/.test(acc), 'SnbAcc: חשבון אחר — רק אחרי אישור המשתמש (נגד login CSRF)');
}
{
  const sync = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmSync.kt');
  const urls = (sync.match(/https:\/\/[^"\s]+/g) || []).sort();
  ok(JSON.stringify(urls) === JSON.stringify(['https://api.thesnowball.app/api/studio', 'https://ibkr-proxy-wine.vercel.app/api/studio',
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=$FB_KEY', 'https://securetoken.googleapis.com/v1/token?key=$FB_KEY'].sort()),
    'DmSync: רק השרתון (ראשי + גיבוי) והכניסה של Google — שום כתובת אחרת');
  ok((sync.match(/put\("op", "(\w+)"\)/g) || []).map((x) => x.match(/"(\w+)"\)$/)[1]).sort().join() === 'dmForget,dmLog', 'DmSync: רק dmLog ו־dmForget');
  ok(/fun on\(ctx: Context\) = enabled\(ctx\) && signedIn\(ctx\)/.test(sync) && /if \(!on\(app\)\) return/.test(sync) && /if \(!on\(ctx\)\) return/.test(sync), 'DmSync: שולחים רק כשהשליחה דלוקה ומחוברים עם Google');
  // 24/10/2026 (החלטת המשתמש): בתקופת הפיתוח — דלוק כברירת מחדל. לפני משתמשים מבחוץ: false + מסך הסכמה (משימות-פתוחות.md)
  ok(/const val DEFAULT_ON = (true|false)/.test(sync) && /getBoolean\("en", DEFAULT_ON\)/.test(sync), 'DmSync: ברירת המחדל במקום אחד (DEFAULT_ON) ומתג כיבוי בהגדרות');
  const cv = +(sync.match(/const val CV = (\d+)/) || [])[1];
  ok(cv === require(path.join(ROOT, 'ibkr-proxy/lib/dmlog.js')).DMC_V, 'DmSync.CV = DMC_V בשרתון');
  // 24/10/2026: WEB_CLIENT חייב להיות לקוח ה־Web של Firebase (מ־accounts:createAuthUri) — עם מזהה הלקוח מסוג Android Google מחזיר [28444]
  ok(/WEB_CLIENT = "286578855160-a5kii0glss9b883glkr698frmvekpa67\.apps\.googleusercontent\.com"/.test(sync), 'DmSync: WEB_CLIENT = לקוח ה־Web של הפרויקט (לא לקוח ה־Android)');
  ok(/JSONArray\(evs\.map \{ it\.json\(\) \}\)/.test(sync) && !/\.url\b|cookie/i.test(sync.replace(/import java\.net\.URL\n/, '')), 'DmSync: נשלחים רק האירועים של DmLog — בלי כתובת ובלי עוגיות');
  const log = R('android/app/src/dmcore/java/io/github/yishaiguedj1/snowball/dm/DmLog.kt');
  ok(!/put\("url"|put\("ref"|put\("ck"|put\("ua"/.test(log), 'DmLog: אין שדה כתובת, Referer, עוגיות או User-Agent');
}

// המנוע: הכללים מהמחקר
const fetch = R('android/app/src/dmcore/java/io/github/yishaiguedj1/snowball/dm/DmFetch.kt');
ok(/"Range" to "bytes=0-0"/.test(fetch), 'בדיקה ב־GET עם Range: bytes=0-0 (לא HEAD)');
ok(/"If-Range"/.test(fetch) && /st == 200\) \{ restart = true/.test(fetch), 'If-Range: קובץ שהשתנה → מתחילים מחדש, לא מערבבים');
ok(/"Accept-Encoding", "identity"/.test(fetch), 'בלי דחיסה (הטווחים בבתים של הקובץ)');
ok(/DmSegs\.split\(task\.segs, minSeg\)/.test(fetch), 'חיבור שהתפנה חוצה את המקטע הגדול ביותר');
const run = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmRun.kt');
ok(/setUserInitiated\(true\)/.test(run) && /override fun onStopJob[\s\S]{0,200}stopAllSystem\(\)[\s\S]{0,80}return true/.test(run), 'UIDT, וכשהמערכת עוצרת — חוזר לתור');
ok(/override fun onTimeout\(startId: Int, fgsType: Int\)/.test(run), 'onTimeout (אנדרואיד 15)');
ok(!/startForegroundService|startService/.test(run.split('class DmBoot')[1].split('object DmNotif')[0]), 'אחרי אתחול רק התראה (dataSync מ־BOOT אסור באנדרואיד 15)');
const media = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmMedia.kt');
ok(/IS_PENDING, 1/.test(media) && /IS_PENDING, 0/.test(media), 'ישר ל־MediaStore עם IS_PENDING, בלי עותק כפול');
const store = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmStore.kt');
ok(/renameTo\(f\)/.test(store), 'הרשימה נכתבת אטומית');
// 23/10 (אחרי ההתקנה הראשונה): הכתובת המקורית נשמרת (חתומה אחרי הפניה פגה תוך דקות), והלוח לא מציע קישור שכבר ירד
const act = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmActivity.kt');
const eng = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmEngine.kt');
ok(/return Found\.File\(url, /.test(act) && !/t\.url = p\.finalUrl/.test(eng), 'נשמרת הכתובת שהמשתמש נתן, לא זו שאחרי ההפניה');
ok(/!DmStore\.has\(u\)/.test(act) && /fun has\(url: String\)/.test(store), 'הלוח לא מציע קישור שכבר ברשימה');
// שפה: עברית כברירת מחדל (כמו בשאר האפליקציות), גם בהתראות
ok(/getString\("lang", "he"\)/.test(store) && /attachBaseContext[\s\S]{0,80}DmLang\.wrap/.test(act), 'עברית כברירת מחדל, בלי תלות בשפת הטלפון');
ok((run.match(/val ctx = DmLang\.wrap\(ctx0\)/g) || []).length === 4, 'כל ההתראות בשפה שנבחרה');
// שלב 2 (23/10): הדפדפן של DM, עוגיות, רענון קישור, מגבלות
const br = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmBrowser.kt');
const hunt = R('android/app/src/studio/java/io/github/yishaiguedj1/snowball/HuntActivity.kt');
const Q3 = '"'.repeat(3);
const hook = (src) => { const i = src.indexOf('private const val HOOK = ' + Q3); if (i < 0) return ''; const a = i + 25 + 3; return src.slice(a, src.indexOf(Q3, a)); };
ok(hook(br) && hook(br) === hook(hunt), 'אותו סקריפט ציד בשני הדפדפנים (Studio ו־DM)');
ok(fs.existsSync(path.join(ROOT, 'android/app/src/grab/java/io/github/yishaiguedj1/snowball/HuntMedia.kt')) &&
  !fs.existsSync(path.join(ROOT, 'android/app/src/studio/java/io/github/yishaiguedj1/snowball/HuntMedia.kt')), 'HuntMedia משותף (src/grab)');
// 01/11/2026 (בקשת המשתמש: "דפדפן אחד"): ב־DM אין דפדפן — Studio Browser, והגשר (DmBridge) רק בהרשאת חתימה
{
  const bman = R('android/app/src/browser/AndroidManifest.xml');
  const bridge = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmBridge.kt');
  const hp = /<permission android:name="app\.thesnowball\.permission\.DM_HANDOFF" android:protectionLevel="signature" \/>/;
  const ba = /android:name="\.dm\.DmBridge"\s+android:exported="true"\s+android:permission="app\.thesnowball\.permission\.DM_HANDOFF"/;
  ok(!/android:name="\.dm\.DmBrowser"/.test(man), 'ב־Studio DM אין דפדפן משלו');
  ok(hp.test(man) && hp.test(bman) && ba.test(man) && ba.test(bman), 'הגשר מוגן בהרשאת חתימה בשתי האפליקציות');
  ok(/DmBridge\.openInBrowser\(this, start, refresh\)/.test(act) && /needBrowser\.value = true/.test(act), 'הגלישה מ־DM → Studio Browser (לא מותקן — הצעה להתקין)');
  ok(/if \(DmBridge\.remote\(a\)\) return DmBridge\.sendSheet\(/.test(br), 'ב־Studio Browser עם DM מותקן — המסירה עוברת ל־DM');
  ok(/DmBrowser\.stage\(url, ref, ua, refresh, title\)/.test(bridge) && /DmStore\.get\(it\) != null/.test(bridge), 'ב־DM: מהגשר לאותה מסירה עם אסימון; רענון רק של הורדה שקיימת');
  ok(/val inDm = packageName == AppRoute\.DM_PKG/.test(bridge) && /ACTION_OPEN -> if \(!inDm\)/.test(bridge), 'כל צד מקבל רק את הפעולות שלו');
  ok(!/DmLog|Log\.[dewi]\(/.test(bridge), 'הגשר לא כותב ליומן (ב־extras יש עוגיות)');
}
ok(/DmBrowser\.take\(i\.getStringExtra\(DmBrowser\.EXTRA_TOKEN\), u\)/.test(act) && !/getBooleanExtra\("?dm_ck/.test(act), 'עוגיות ו־User-Agent רק ממסירה בתוך התהליך — לא מ־extras');
ok(/token != h\.token \|\| url != h\.url/.test(br) && /handoff = null/.test(br), 'המסירה חד־פעמית, לאותו קישור');
ok(/setDownloadListener/.test(br), 'הורדה שהדף מתחיל — ל־DM');
ok(/instanceFollowRedirects = false/.test(fetch) && /cookies\?\.invoke\(u\.toString\(\)\)/.test(fetch) && /next\.protocol == "http"/.test(fetch), 'הפניות בתוך המנוע: עוגייה לכל קפיצה בנפרד, בלי ירידה ל־http');
ok(fetch.includes("'\\n' !in it && '\\r' !in it"), 'בלי הזרקת כותרות דרך העוגייה');
ok(/DmLimit\.take\(n\.toLong\(\), sleep\)/.test(fetch) && /DmLimit\.bytesPerSec = DmR3\.limitNow\(app, pr\)/.test(eng), 'מגבלת מהירות לכל ההורדות');
ok(/DmLink\.pickStart\(/.test(eng) && /const val PER_HOST = 2/.test(R('android/app/src/dmcore/java/io/github/yishaiguedj1/snowball/dm/DmCore.kt')), 'לכל היותר 2 הורדות במקביל מאותו אתר');
ok(/if \(t\.total > 0 && f\.size != t\.total\) return "refresh_size"/.test(act), 'רענון קישור רק לאותו קובץ (אותו גודל)');
ok(/fun cookiesOf\(t: DmTask\)[^\n]*if \(!t\.ck\) null/.test(eng), 'עוגיות רק להורדה שהתחילה בדפדפן');
ok(!/ck|\.ua/.test(store.split('fun exportJson')[1].split('\n}')[0]), 'הייצוא בלי עוגיות/User-Agent');
// שלב 3 (24/10): הרבה הורדות — רשימה, גיבוי, שלמות, כללים לפי אתר, אריח
const batch = R('android/app/src/dmcore/java/io/github/yishaiguedj1/snowball/dm/DmBatch.kt');
const ui = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmUi.kt');
ok(/DmImport\.parse\(url\)/.test(ui) && /BatchBlock\(a, parsed, ref, onClose\)/.test(ui), 'הדבקה של כמה קישורים / גיבוי — באותו שדה');
ok(/fun fresh\(/.test(batch) && /DmImport\.fresh\(/.test(act), 'שחזור מגיבוי בלי כפולים');
ok(/MessageDigest\.getInstance\(algo\)/.test(batch) && /HashBlock\(a, t\)/.test(ui), 'בדיקת שלמות מול הסיכום של האתר');
ok(/busyHits\.incrementAndGet\(\)/.test(fetch) && /learnHost\(pr, host, conns, f\.throttled\)/.test(eng), 'אתר שמגביל — פחות חיבורים בפעם הבאה');
ok(/android:name="\.dm\.DmTile"[\s\S]{0,300}BIND_QUICK_SETTINGS_TILE/.test(man), 'אריח בהגדרות המהירות, מוגן על ידי המערכת');
ok(/DmTile\.ACTION_CLIP/.test(act) && /clipOnFocus/.test(act), 'האריח קורא את הלוח רק כשהחלון בפוקוס');
ok(/fun pauseAll/.test(eng) && /fun resumeAll/.test(eng) && /fun startFirst/.test(eng), 'עצירה/המשך של הכל ו"להוריד ראשון"');
ok(!/RECEIVE_BOOT|SCHEDULE_EXACT_ALARM|USE_EXACT_ALARM/.test(man.split('DmTile')[1] || ''), 'בלי הרשאות חדשות לשלב 3');
// 24/10: "מהרגע שמתקינים את Studio DM — כל ההורדות של המכשיר אליו" (בקשת המשתמש)
const route = R('android/app/src/grab/java/io/github/yishaiguedj1/snowball/AppRoute.kt');
const grab = R('android/app/src/bubble/java/io/github/yishaiguedj1/snowball/GrabService.kt');
const dla = R('android/app/src/studio/java/io/github/yishaiguedj1/snowball/DlActivity.kt');
ok(/const val DM_PKG = "app\.thesnowball\.studiodm"/.test(route) && /const val STUDIO_PKG = "app\.thesnowball\.studio"/.test(route), 'AppRoute: החבילות שלנו בלבד');
ok(/private fun open\(url: String, toBr: Boolean, isPage: Boolean\) \{\s*hide\(\)[\s\S]{0,700}if \(AppRoute\.toDm\(this, url\)\) return/.test(grab), 'הבועה → Studio DM כשמותקן (ברירת המחדל)');
ok(/getQueryParameter\("o"\) == "1" && DlState\.id != nonce && AppRoute\.toDm\(this, u, ref\)/.test(dla), '"רק להוריד לטלפון" ב־Studio → Studio DM כשמותקן');
for (const [m, pkg] of [['bubble', 'studiodm'], ['studio', 'studiodm'], ['dm', 'studio']])
  ok(new RegExp('<package android:name="app\\.thesnowball\\.' + pkg + '" />').test(R('android/app/src/' + m + '/AndroidManifest.xml')), 'queries ב־' + m + ' → ' + pkg);
ok(/StudioRow\(a, f\.url, ref, cloudOk\(info\)\)/.test(ui) && /a\.toCloud\(url, ref\)/.test(ui), 'DM: "להוריד ולתרגם" ו"ישר לענן של Studio"');
ok(/\^youtube/.test(ui) && /export const cloudBlocked = \(r\) => \/\^youtube\/i/.test(R('studio.js')), '"ישר לענן" לא מוצע ביוטיוב — אותו כלל של Studio');
ok(/snb_to"\) == "cloud"\) "&to=cloud"/.test(R('android/app/src/main/java/io/github/yishaiguedj1/snowball/MainActivity.kt')) &&
  /hashArg\('to', 10\) === 'cloud'/.test(R('studio-app.js')) && /L\.to = ui\.url \|\| !devDl\(\) \? 'cloud' : 'dev';/.test(R('studio.js')), 'to=cloud: מ־DM עד הבחירה בדף הקישור');
ok(/const val EXTRA_TO = "snb_to"/.test(route), 'אותו שם extra בשני הצדדים');
ok(/FLAG_GRANT_READ_URI_PERMISSION/.test(route) && /setPackage\(STUDIO_PKG\)/.test(route), 'הקובץ ל־Studio — רק לחבילה שלנו ורק עם הרשאת קריאה לקובץ הזה');
ok(fs.existsSync(path.join(ROOT, 'android/app/src/testDm/java/io/github/yishaiguedj1/snowball/dm/DmNetTest.kt')), 'בדיקת JVM לעוגיות בהפניה ולמגבלות');
ok(fs.existsSync(path.join(ROOT, 'android/app/src/testDm/java/io/github/yishaiguedj1/snowball/dm/DmFetchTest.kt')), 'בדיקת JVM מול שרת אמיתי קיימת');

// מחרוזות: כל R.string.dm* קיים, ובשתי השפות
const he = R('android/app/src/dm/res/values/dm.xml'), en = R('android/app/src/dm/res/values-en/dm.xml');
const keys = (s) => new Set([...s.matchAll(/<string name="(\w+)"/g)].map((m) => m[1]));
const kh = keys(he), ke = keys(en);
ok(kh.size > 50, 'יש מחרוזות');
for (const k of kh) ok(ke.has(k), 'באנגלית: ' + k);
for (const k of ke) ok(kh.has(k), 'בעברית: ' + k);
const used = new Set(code.flatMap((f) => [...R(f).matchAll(/R\.string\.(dm\w+)/g)].map((m) => m[1])));
for (const k of used) ok(kh.has(k), 'מחרוזת קיימת: ' + k);

// 26/10/2026 (שלב 1 בתוכנית הדפדפן): אתרים שבהם הורדת דרך הדפדפן — לבועה; בדיקת קובץ עם העוגיות של הדף
{
  const bman = R('android/app/src/bubble/AndroidManifest.xml');
  const prov = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmSitesProvider.kt');
  const grab = R('android/app/src/bubble/java/io/github/yishaiguedj1/snowball/GrabService.kt');
  const brw = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmBrowser.kt');
  const perm = /<permission android:name="app\.thesnowball\.permission\.DM_SITES" android:protectionLevel="signature" \/>/;
  ok(perm.test(man) && perm.test(bman), 'הרשאת האתרים — חתימה, מוגדרת בשתי האפליקציות (בלי תלות בסדר ההתקנה)');
  ok(/<provider[\s\S]{0,200}DmSitesProvider[\s\S]{0,200}android:permission="app\.thesnowball\.permission\.DM_SITES"/.test(man), 'הספק מוגן בהרשאה (קריאה וכתיבה)');
  ok(/fun insert[^\n]*= null/.test(prov) && /fun update[^\n]*= 0/.test(prov) && /fun delete[^\n]*= 0/.test(prov), 'הספק — קריאה בלבד');
  ok(/arrayOf\("h"\)/.test(prov) && !/brSites\s*=/.test(prov), 'הספק מגיש רק שמות אתרים');
  ok(/getBooleanExtra\(AppRoute\.EXTRA_BR, false\)\) \{ openBrowser\(u\); return \}/.test(act), 'בקשה לפתוח בדפדפן — רק פתיחת כתובת, בלי מסירה של עוגיות');
  const pre = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmPre.kt');
  ok(/private fun rememberSite\(ref: String\) = DmPre\.rememberSite\(this, ref, sheetCk\)/.test(act) && /fun rememberSite\(ctx: Context, ref: String, ck: Boolean\) \{\s*if \(!ck\) return/.test(pre), 'אתר נשמר רק כשההורדה הגיעה מהדפדפן של DM');
  ok(/if \(hitKnown && AppRoute\.toDmBrowser\(this, url\)\) return/.test(grab), 'הבועה באתר מהרשימה → הדפדפן של DM');
  ok(/instanceFollowRedirects = false/.test(brw) && /ck\(u\.toString\(\)\)/.test(brw) && /u\.protocol == "https" && next\.protocol == "http"/.test(brw), 'בדיקת הקובץ: עוגיות לכל קפיצה לפי הכתובת שלה, בלי ירידה ל־http');
  ok(/'\\n' !in it && '\\r' !in it/.test(brw), 'בלי הזרקת כותרות דרך העוגייה בבדיקה');
  ok(!/setRequestProperty\("Cookie"|getCookie\(/.test(R('android/app/src/studio/java/io/github/yishaiguedj1/snowball/HuntActivity.kt')), 'הדפדפן של Studio — לא שולח עוגיות');
}

// 01/11/2026 (סבב 3): הממשק לאפליקציות אחרות — רק בהרשאה שהמשתמש מאשר; deep link תמיד עם הגיליון; בלי עוגיות מבחוץ;
// בלי הרשאת שעון מדויק ובלי QUERY_ALL_PACKAGES (בודק ה־APK רואה רק אפליקציות עם סמל)
{
  const r3 = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmRound3Android.kt');
  const core3 = R('android/app/src/dmcore/java/io/github/yishaiguedj1/snowball/dm/DmRound3.kt');
  ok(/<permission android:name="app\.thesnowball\.permission\.DM_ADD" android:protectionLevel="dangerous"/.test(man), 'DM_ADD — המשתמש מאשר לכל אפליקציה');
  ok(/android:name="\.dm\.DmApiActivity"\s+android:exported="true"\s+android:permission="app\.thesnowball\.permission\.DM_ADD"/.test(man), 'DmApiActivity מוגן בהרשאה');
  ok(/return parse\(\{ m\[it\] \}, false\)/.test(core3), 'deep link — אף פעם לא בשקט');
  ok(!/Cookie|\.ua = |ck = true/.test(r3.slice(r3.indexOf('fun take('), r3.indexOf('class DmApiActivity'))), 'הוספה מבחוץ — בלי עוגיות ובלי User-Agent');
  ok(!/<uses-permission[^>]*(SCHEDULE_EXACT_ALARM|USE_EXACT_ALARM|QUERY_ALL_PACKAGES|SYSTEM_ALERT_WINDOW)|BIND_ACCESSIBILITY_SERVICE/.test(man), 'בלי הרשאות רגישות');
  ok(/setMinimumLatency/.test(r3) && !/setExact|AlarmManager/.test(r3), 'חלון זמן — משימת מערכת, לא שעון מדויק');
  ok(/ctx\.sendBroadcast\([^\n]*PERM_ADD\)/.test(r3), 'שידור סוף התור — רק לבעלי ההרשאה');
  ok(/cat != DmName\.Cat\.APK/.test(r3), 'פעולה "לפתוח" בסיום — לא מתקינה APK לבד');
}

// סבב 4 (02/11/2026): נגן ברקע, כספת, תור סנכרון, ווידג'ט, QR
{
  const D = 'android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/';
  const r4 = R(D + 'DmRound4Android.kt'), ui4 = R(D + 'DmUiRound4.kt'), pl = R(D + 'DmPlayer.kt'), st = R(D + 'DmStore.kt');
  ok(/onGetSession\([^)]*\)[^\n]*info\.packageName == packageName/.test(pl), 'סשן המדיה — רק לאפליקציה שלנו ולמערכת');
  ok(/exportJson\(\)[^\n]*!it\.priv/.test(st), 'כספת — לא בייצוא');
  ok(/BIOMETRIC_STRONG/.test(ui4) && !/androidx\.biometric/.test(gradle), 'כספת — ביומטריה חזקה של הפלטפורמה');
  ok(/class DmVaultProvider : FileProvider\(\)/.test(r4), 'FileProvider של הכספת — מחלקה משלו (לא התנגשות במיזוג)');
  ok(/setMinimumLatency/.test(r4) && !/setExact|AlarmManager/.test(r4), 'תור סנכרון — משימת מערכת, לא שעון מדויק');
  ok(!/api\.thesnowball\.app|thesnowball\.app\/api/.test(r4 + ui4), 'סבב 4 — בלי השרת שלנו');
  ok(/AndroidKeyStore/.test(r4), 'סיסמאות לאתרים — מוצפנות ב־Keystore');
  ok(/GChip\(cut,/.test(ui4) && ui4.indexOf('GChip(cut,') < ui4.indexOf('if (!open) return'), '"רק קטע" גלוי בגיליון — לא מוסתר תחת "עוד אפשרויות"');
  ok(/R\.string\.brMoreOpts[^\n]*a\.download\(mp\)/.test(R('android/app/src/browser/java/io/github/yishaiguedj1/snowball/br/BrUi.kt')), 'בדפדפן — שורה לגיליון המלא (קטע ועוד)');
}

console.log('studio-dm: ' + n + ' בדיקות עברו');

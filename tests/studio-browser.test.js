// Studio Browser (26/10/2026, בקשת המשתמש: "דפדפן שמחליף את Chrome — המבנה של Chrome אחד לאחד, בגימור של Apple").
// אפליקציה נפרדת על הקוד של Studio DM (src/dm): הצייד וההורדות — אותו קוד, בתוך התהליך. השומר:
// (1) אותו צייד ואותה מסירה של DmBrowser — לא העתק; (2) עוגיות/User-Agent לא עוברים ב־extras; (3) טאב פרטי לא נשמר;
// (4) בלי השרת שלנו בקוד של הדפדפן; (5) כל מחרוזת בעברית ובאנגלית; (6) נבנה ומתפרסם בקישור הקבוע.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const B = 'android/app/src/browser/java/io/github/yishaiguedj1/snowball/br/';

const gradle = R('android/app/build.gradle.kts');
ok(/app\("browser", "app\.thesnowball\.browser", "Studio Browser"/.test(gradle), 'flavor browser עם מזהה משלו');
ok(/getByName\("browser"\)\.java\.srcDirs\([^)]*"src\/dm\/java"\)/.test(gradle), 'הדפדפן על הקוד של DM (ההורדות בתוך האפליקציה)');
ok(/getByName\("browser"\)\.res\.srcDir\("src\/dm\/res"\)/.test(gradle), 'המשאבים של DM (מחרוזות ההורדות)');
const yml = R('.github/workflows/android.yml');
ok(/app-browser-release\.apk the-snowball-browser\.apk/.test(yml) && /the-snowball-browser\.apk( studio-browser-chrome\.zip)? --clobber/.test(yml), 'APK בקישור הקבוע');

const man = R('android/app/src/browser/AndroidManifest.xml');
ok(/android:name="\.MainActivity" tools:node="remove"/.test(man), 'לא TWA');
ok(/\.br\.BrowserActivity"[\s\S]{0,900}android\.intent\.category\.APP_BROWSER/.test(man), 'אפשר להגדיר כדפדפן ברירת המחדל');
ok(/android:name="\.dm\.DmActivity"\s+android:exported="false"/.test(man), 'ההורדות — רק מתוך האפליקציה (המסירה בתוך התהליך)');
ok(/android:name="\.dm\.DmBrowser"\s+android:exported="false"/.test(man), 'הדפדפן הקטן של DM — לא מיוצא');
ok(!/DmSitesProvider/.test(man), 'בלי ספק האתרים של DM (אותה כתובת = התנגשות בהתקנה)');
ok(!/BIND_ACCESSIBILITY_SERVICE|accessibilityservice/i.test(man), 'אף פעם לא שירות נגישות');

const act = R(B + 'BrowserActivity.kt');
const ui = R(B + 'BrUi.kt');
const store = R(B + 'BrStore.kt');
ok(/DmBrowser\.hook/.test(act) && /DmBrowser\.headProbe\(/.test(act) && /DmBrowser\.handOff\(/.test(act), 'אותו צייד, אותה בדיקה ואותה מסירה של DM');
ok(!/HOOK = """/.test(act) && !/requestMethod = "HEAD"/.test(act), 'בלי עותק של הסקריפט או של בדיקת ה־HEAD');
ok(!/putExtra\([^)]*(ck|cookie|Cookie|ua|userAgent)/.test(act), 'עוגיות ו־User-Agent לא עוברים ב־extras');
ok(/filter \{ !it\.private && it\.url\.startsWith\("http"\) \}/.test(act), 'טאב פרטי לא נשמר בטאבים הפתוחים');
ok((act.match(/if \(!t\.private\) BrStore\.(visit|setTitle)/g) || []).length >= 2, 'טאב פרטי לא נכנס להיסטוריה');
ok(/BrStore\.saveStates\(pub\.map/.test(act) && /BrStore\.loadState\(i\)/.test(act), '"חזור"/"קדימה" שורדים סגירה ברקע — המצב של הטאבים (רק לא פרטיים) נשמר ונטען');
ok(/restoreState\(st\) \}\.getOrNull\(\) != null\) navState\(t, w\) else if \(t\.url\.startsWith\("http"\)\) w\.loadUrl/.test(act), 'מצב שלא נפתח — טוענים את הכתובת (לא טאב ריק)');
ok(/BrStore\.clearStates\(\)/.test(act), 'ניקוי נתוני הגלישה מוחק גם את מחסניות "חזור"');
ok(/deleteProfile\(PRIV\)/.test(act) && /WebViewCompat\.setProfile\(w, PRIV\)/.test(act), 'טאב פרטי = פרופיל נפרד שנמחק');
ok(/if \(!BrDev\.popupOk\(rules\[BrStore\.hostOf\(t\.url\)\]\?\.pop \?: 0, isUserGesture\)\) return false/.test(act) && /else -> gesture \}/.test(R(B + 'BrDev.kt')),
  'חלון קופץ בלי נגיעה — חסום (ברירת המחדל; לכל אתר אפשר לשנות)');
ok(/component = null; selector = null/.test(act), 'קישור intent: — בלי רכיב מפורש (לא נפתח רכיב פנימי של אפליקציה אחרת)');
ok(/s\.allowFileAccess = false/.test(act) && /s\.allowContentAccess = false/.test(act), 'בלי גישה לקבצים מהדף');
const pre = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmPre.kt');
const imp = R(B + 'BrImport.kt');
const code = [act, ui, store, imp, R(B + 'BrTab.kt'), R(B + 'BrIcons.kt')];
for (const s of code) ok(!/thesnowball\.app|vercel\.app|workers\.dev|\/api\//.test(s), 'בלי השרת שלנו בקוד של הדפדפן');

const used = new Set([...code.join('\n').matchAll(/R\.string\.(br\w+)/g)].map((m) => m[1]));
const he = R('android/app/src/browser/res/values/br.xml'), en = R('android/app/src/browser/res/values-en/br.xml');
const names = (x) => new Set([...x.matchAll(/<string name="(\w+)"/g)].map((m) => m[1]));
const H = names(he), E = names(en);
for (const k of used) ok(H.has(k) && E.has(k), 'מחרוזת בעברית ובאנגלית: ' + k);
ok([...H].every((k) => E.has(k)), 'כל מחרוזת עברית — גם באנגלית');
ok(fs.existsSync(path.join(ROOT, 'android/app/src/browser/res/mipmap-xxxhdpi/br_launcher.png')), 'אייקון משלו');

// 26/10/2026 (בקשת המשתמש: "לא בועה מרחפת — תמיד צמוד לחלק העליון של הסרטון, ושרשימת האיכויות כבר תופיע כשלוחצים"):
// הבועה של Compose מעל ה־WebView לא הופיעה בטלפון — הכפתור בתוך הדף, והבדיקה של yt-dlp רצה מראש
const vjs = R(B + 'BrVideo.kt');
ok(!fs.existsSync(path.join(ROOT, B + 'BrBubble.kt')) && !/VideoBubble|FullBubble/.test(ui), 'בלי הבועה המרחפת של Compose');
ok(/attachShadow\(\{mode:'closed'\}\)/.test(vjs) && /position:fixed/.test(vjs) && /rx=Math\.min\(box\.left\+box\.width,innerWidth\)-8/.test(vjs), 'הכפתור בתוך הדף: shadow DOM סגור, בפינה הימנית העליונה של הנגן');
// 03/11/2026 (בקשת המשתמש: "רק סימן של הורדה וזהו, נקי"): עיגול קטן עם חץ, בלי טקסט; התווית לקורא המסך
ok(/width:32px;height:32px;border-radius:50%/.test(vjs) && /setAttribute\('aria-label',L\)/.test(vjs) && !/txt\.textContent/.test(vjs), 'כפתור אייקון בלבד');
// 03/11/2026 (דיווח המשתמש: מהחיפוש של גוגל — בלי כפתור הורדה): נגן מוטמע = הסרטון בדף
{ const embedOf = (u) => { u = String(u ?? '').trim(); if (u.length > 2048) return null; let m;
    if ((m = /^https?:\/\/(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/embed\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/i.exec(u))) return 'https://www.youtube.com/watch?v=' + m[1];
    if ((m = /^https?:\/\/player\.vimeo\.com\/video\/(\d{4,})(?:[/?#]|$)/i.exec(u))) return 'https://vimeo.com/' + m[1];
    if ((m = /^https?:\/\/(?:www\.|geo\.)?dailymotion\.com\/(?:embed\/video\/|player\.html\?video=)([A-Za-z0-9]{5,})/i.exec(u))) return 'https://www.dailymotion.com/video/' + m[1];
    return null; };
  ok(embedOf('https://www.youtube.com/embed/dQw4w9WgXcQ?enablejsapi=1&origin=https%3A%2F%2Fwww.google.com') === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    && embedOf('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ') === 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    && embedOf('https://player.vimeo.com/video/76979871?h=1') === 'https://vimeo.com/76979871', 'נגן מוטמע → כתובת הצפייה');
  ok(embedOf('https://www.google.com/search?q=x') === null && embedOf('https://evil.com/?u=https://www.youtube.com/embed/dQw4w9WgXcQ') === null
    && embedOf('https://www.youtube.com/embed/short') === null && embedOf(null) === null, 'רק נגן מוכר, בתחילת הכתובת');
  ok(/YT_EMBED = Regex\("\^https\?:\/\/\(\?:www\\\\\.\|m\\\\\.\)\?youtube\(\?:-nocookie\)\?/.test(vjs) && /fun embedOf\(url: String\?\)/.test(vjs), 'אותם כללים בקוטלין');
  ok(/bf=el\.tagName==='IFRAME'/.test(vjs) && /ch\.postMessage\('!f:'\+bf/.test(vjs) && /d\?\.startsWith\(BrVideo\.FRAME\) == true/.test(act)
    && /if \(!req\.isForMainFrame\) BrVideo\.embedOf\(req\.url\.toString\(\)\)/.test(act), 'הנגן המוטמע — מהסקריפט ומהבקשות של המסגרות');
  ok(/fun vidPage\(\): String\? = if \(pageIsVideo\(\)\) page else embed\.ifEmpty \{/.test(R(B + 'BrTab.kt')) && /t\.vidPage\(\)\?\.let \{ add\(Pick\(R\.string\.brPage/.test(act)
    && /t\.vid = null; t\.embed = ""/.test(act), 'הנגן המוטמע הוא "הסרטון בדף", ומתאפס בדף חדש'); }
// 03/11/2026 (בקשת המשתמש: "תמיד כשמוצג וידאו על המסך — אופציה להוריד, חוץ מפרסומות")
{ const AD = new Function('return ' + (vjs.match(/var AD=(\/[^\n]*\/i);/) || [])[1])(), AH = new Function('return ' + (vjs.match(/var AH=(\/[^\n]*\/i);/) || [])[1])();
  ok(['html5-video-player ad-showing', 'ima-ad-container', 'video-js vjs-ad-playing', 'jwplayer jw-flag-ads', 'preroll-wrap', 'outstream'].every((c) => AD.test(c)), 'מכלי פרסומת מזוהים');
  ok(!['html5-video-player playing-mode', 'download-container head', 'load-player', 'video-player', 'reading-mode'].some((c) => AD.test(c)), 'נגן רגיל לא נחשב פרסומת');
  ok(AH.test('imasdk.googleapis.com') && AH.test('s0.2mdn.net') && !AH.test('rr3---sn.googlevideo.com') && !AH.test('vimeo.com'), 'רשתות פרסום לפי שם השרת');
  ok(/\|\|isAd\(el\)\)continue;/.test(vjs) && /bk=el\.tagName==='VIDEO'\?!el\.mediaKeys:E\.test\(el\.src\|\|''\)/.test(vjs), 'פרסומת לא נחשבת נגן; מוגן (EME) — לא "נגן אמיתי"');
  const tab = R(B + 'BrTab.kt');
  ok(/fun liveOnly\(\) = live && !pageIsVideo\(\) && embed\.isEmpty\(\) && found\.size == 0/.test(tab) && /if \(liveOnly\(\)\) page else null/.test(tab), 'הדף הוא המועמד רק כשלא נמצא שום דבר אחר');
  ok(/d\?\.startsWith\(BrVideo\.LIVE\) == true/.test(act) && /t\.live = false/.test(act) && /t\.liveOnly\(\) && DmPre\.state\(t\.page\) == 3\)\) 0/.test(act), 'נגן על המסך → בדיקה; yt-dlp לא מצא → בלי כפתור'); }
// 03/11/2026 (דיווח המשתמש בסרטון: מהחיפוש של גוגל — לפעמים בלי כפתור על הנגן, והתפריט "טוען ולא נטען")
ok(/function tl\(el\)[\s\S]{0,200}:modal[\s\S]{0,120}:popover-open/.test(vjs) && /\(tl\(bx\)\|\|document\.documentElement\)/.test(vjs)
  && /var o=host\.getBoundingClientRect\(\),ox=o\.left,oy=o\.top;/.test(vjs) && /btn\.style\.top=\(top-oy\)\+'px'/.test(vjs), 'נגן בחלון בשכבה העליונה — הכפתור בתוך החלון, עם תיקון ההיסט');
ok(/val YT_ORIGINS = setOf\("https:\/\/www\.youtube\.com", "https:\/\/www\.youtube-nocookie\.com"\)/.test(vjs) && vjs.includes('if(window.top===window||!/^')
  && /addWebMessageListener\(w, "snbYt", BrVideo\.YT_ORIGINS\) \{ _, msg, _, main, _ -> if \(!main\)/.test(act) && /addDocumentStartJavaScript\(w, BrVideo\.YT_FRAME, BrVideo\.YT_ORIGINS\)/.test(act), 'האיכויות מתוך מסגרת יוטיוב — רק ממקורות יוטיוב, רק במסגרת משנה');
ok(/fun ytFrame\(t: BrTab, raw: String\)[\s\S]{0,300}if \(t\.private \|\| e\.isEmpty\(\)[\s\S]{0,200}YtPage\.toInfo\(org\.json\.JSONObject\.quote\(raw\), e\)/.test(act), 'רק לנגן המוטמע של הטאב, ו־toInfo בודק שזה אותו סרטון');
// 03/11/2026 (דיווח שני): המסגרת אומרת מה היא; בקשת המסגרת דרך ה־Service Worker; נגן שעוד לא ניגן — הפורמטים מאותו שרת
ok(vjs.includes("ch.postMessage('!u:'+String(location.href)") && /if \(raw\.startsWith\(BrVideo\.FRAME_URL\)\) \{ BrVideo\.embedOf/.test(act), 'המסגרת שולחת את הכתובת שלה');
ok(/ServiceWorkerClient\(\) \{[\s\S]{0,500}BrVideo\.embedOf\(req\.url\.toString\(\)\)/.test(act), 'גם בקשות שעוברות דרך ה־Service Worker');
// 04/11/2026: בקשה משלנו ל־/youtubei/v1/player נדחית (חסר אסימון של הנגן) — במקומה, נגיעה בזמן ההמתנה מפעילה את הנגן בלי קול ועוצרת
ok(!vjs.includes("fetch('/youtubei") && vjs.includes("if(open&&M.w)bc(window,0)") && vjs.includes("e.data==='snb-yt-prep'")
  && vjs.includes("m.mute();m.playVideo();") && vjs.includes("m.pauseVideo();m.seekTo(0,true);if(!mu)m.unMute();"), 'נגיעה בכפתור → הנגן מופעל בלי קול עד שיש פורמטים, ונעצר');
ok(/put\("hp", getString\(R\.string\.brPlayHint\)\)/.test(act) && vjs.includes("if(M.hp)menu.appendChild(el('div','h',String(M.hp)))"), 'בזמן ההמתנה — "הפעל את הסרטון"');
ok(/if\(!box\|\|N<=0\)/.test(vjs) && /function up\(n,l,m,k\)\{N=\+n\|\|0/.test(vjs), 'מופיע רק כשיש נגן על המסך וגם הדפדפן מצא מה להוריד');
// 26/10/2026: התפריט שנפתח מהכפתור — האיכויות מהבדיקה ברקע, הבחירה עם המפתח של הטאב, ההורדה בלי לצאת מהדף
ok(/Object\.defineProperty\(window,'__snbUp',\{value:up,writable:false,configurable:false\}\)/.test(vjs), 'הדף לא יכול להחליף את __snbUp (ולגנוב את המפתח)');
ok(/if\(!M\)\{ch\.postMessage\('!dl'\);return;\}/.test(vjs), 'בלי תפריט מוכן — הנגיעה פותחת את מנהל ההורדות כמו קודם');
ok(/ch\.postMessage\('!q:'\+K\+':'\+k\)/.test(vjs) && /textContent/.test(vjs) && !/innerHTML/.test(vjs), 'בחירה עם המפתח; טקסט התפריט רק כטקסט');
ok(/BrVideo\.pickOf\(it, dlKey\)/.test(act) && /fun menuPick[\s\S]{0,400}DmPre\.choice\(info, k\) \?: return/.test(act) && /fun mainCands[^\n]*\{\s*if \(t\.private\) return emptyList\(\)/.test(act), 'רק בחירה שהתפריט הציע, לא בטאב פרטי');
// 26/10/2026: הסרטון הראשי = הדף או הזרם, מה שהצליח (ב־Vimeo הדף נכשל והזרם עבד); הרשימה כמו IDM — איכויות, ושאר הקבצים מקופלים
ok(/listOfNotNull\(ps\.firstOrNull \{ it\.page \}, ps\.firstOrNull \{ !it\.page && !it\.file && it\.url == m \} \?: ps\.firstOrNull \{ !it\.page && !it\.file \}\)/.test(act) && /mainCands\(t\)\.forEach \{ p -> DmPre\.start/.test(act), 'הדף והזרם נבדקים במקביל');
// 11/12/2026 (דיווח המשתמש: פרק ב' מתנגן, ירד פרק א'): הזרם הראשי = האחרון שהנגן ביקש (Found.main); החלפה — התפריט מתרענן, ובחירה מתפריט של סרטון אחר לא יורדת
ok(/val m = t\.found\.main\(\)\?\.url/.test(act) && /if \(t\.found\.main\(\)\?\.url != m0\) t\.mainRev\+\+/.test(act) && /LaunchedEffect\(t\.id, t\.foundN, t\.mainRev,/.test(R('android/app/src/browser/java/io/github/yishaiguedj1/snowball/br/BrUi.kt')), 'הזרם הראשי — האחרון שהנגן ביקש, והתפריט מתעדכן כשהוא מתחלף');
ok(/t\.menuMain = mainOf\(t\)\.p\?\.url \?: ""/.test(act) && /if \(p\.url != t\.menuMain\) \{ pushDl\(t\); return \}/.test(act), 'בחירה מתפריט שנבנה לסרטון אחר — מרעננים ולא מורידים');
ok(/DmPre\.quals\(ctx, m\.info\)/.test(ui) && /brMoreFiles/.test(ui) && /a\.menuPick\(t, q\.k\)/.test(ui), 'רשימת ההורדה: שורה לכל איכות, בחירה מורידה מיד, שאר הקבצים מקופלים');
ok(/if \(ps\.size == 1 && ps\[0\]\.file\) a\.download\(ps\[0\]\)/.test(ui), '⬇ מוריד מיד רק קובץ ישיר יחיד');
ok(/DmPre\.enqueue\(this, p\.url, info, q, audio/.test(act) && /DmPre\.enqueue\(this, v\.url, v\.info/.test(R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmActivity.kt')), 'אותה הוספה מהתפריט ומהגיליון');
ok(/document\.fullscreenElement/.test(vjs), 'במסך מלא — בתוך האלמנט שבמסך מלא');
ok(/ch\.postMessage\('!dl'\)/.test(vjs) && /BrVideo\.TAP -> if \(cur === t && screen == Screen\.PAGE\) bubbleTap\(\)/.test(act), 'נגיעה בכפתור = ⬇ בשורת הכתובת');
ok(/ch\.postMessage\('!\?'\)/.test(vjs) && /BrVideo\.HELLO -> pushDl\(t\)/.test(act) && /val n = if \(!bubble \|\|/.test(act) && /BrVideo\.stateJs\(n, /.test(act), 'מסמך חדש מבקש את המצב; כבוי בהגדרות = בלי כפתור');
ok(/\+\+beat>=3/.test(vjs), 'מיקום הנגן נשלח שוב גם בלי שינוי (דיווח שאבד בטעינת הדף)');
ok(/web && \(t!!\.foundN > 0\) -> IBtn\(BrIcons\.Dl/.test(ui), '⬇ בשורת הכתובת כשיש מה להוריד');
ok(/fun bubbleTap\(\)[\s\S]{0,200}if \(ps\.size == 1 && ps\[0\]\.file\) download\(ps\[0\]\) else if \(ps\.isNotEmpty\(\)\) pick = true/.test(act)
  && /if \(ps\.size == 1 && ps\[0\]\.file\) a\.download\(ps\[0\]\) else a\.pick = true/.test(ui), 'הכפתור = ⬇ בשורת הכתובת (אותה בחירה)');
ok(/var bubble: Boolean get\(\) = sp\.getBoolean\("bub", true\)/.test(store) && /pickBubble/.test(ui) && /prefs\.bubble = b; cur\?\.let \{ pushDl\(it\) \}/.test(act), 'אפשר לכבות בהגדרות; פועל כברירת מחדל');
// האיכויות מוכנות מראש
ok(/LaunchedEffect\(t\.id, t\.foundN, t\.mainRev, a\.bubble, t\.web, t\.url, t\.embed\) \{\s*a\.pushDl\(t\)\s*if \(t\.foundN > 0\) \{\s*delay\(1500\); a\.prefetch\(t\); a\.pushDl\(t\)/.test(ui) && /if \(m != last\) \{ last = m; a\.pushDl\(t\) \}/.test(ui), 'הסרטון שעל המסך נבדק ברקע, והתפריט עובר לדף כשהבדיקה מסתיימת');
ok(/if \(t\.private \|\| cur !== t \|\| t\.foundN == 0\) return/.test(act) && /ps\.firstOrNull \{ !it\.page && !it\.file \}/.test(act), 'רק הטאב שעל המסך, לא פרטי, ורק מה שנבדק ב־yt-dlp');
ok(/DmPre\.await\(url\)\?\.let \{ return Found\.Video/.test(R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmActivity.kt')), 'מנהל ההורדות לוקח את התוצאה המוכנה');
ok(/if \(url in busy \|\| fresh\(done\[url\], now\)\) return/.test(pre) && /while \(url in busy\)/.test(pre) && /JSONObject\(e\.info\.toString\(\)\)/.test(pre), 'בדיקה אחת לכל כתובת, מחכים לבדיקה שרצה, ועותק לכל מי שמבקש');
ok(!/https?:\/\//.test(pre.replace(/^\s*(\/\/|\*).*$/mg, '')), 'הבדיקה מראש לא פונה לשום שרת שלנו');
const vid = R(B + 'BrVideo.kt');
ok(/if\(window\.top!==window/.test(vid) && /\{ _, msg, _, main, _ ->\s*if \(main\) when/.test(act) && /else if \(d\?\.startsWith\(BrVideo\.PICK\) != true\) t\.vid = BrVideo\.parse\(d\)/.test(act), 'המיקום רק מהמסגרת הראשית (גם בסקריפט וגם בדפדפן)');
ok(/addDocumentStartJavaScript\(w, BrVideo\.JS/.test(act) && /t\.vid = null/.test(act), 'הסקריפט בכל דף; דף חדש — בלי מיקום ישן');
ok(/visualViewport/.test(vid) && /iy<40/.test(vid), 'יחסית לאזור הנראה (גם בהגדלה); נגן כמעט מחוץ למסך — לא נחשב');
{ // BrVideo.pickOf — רק עם המפתח הנכון, ובחירה קצרה של אותיות וספרות
  const pickOf = (d, key) => { if (!d.startsWith('!q:') || !key) return null; const r = d.slice(3), i = r.indexOf(':'); if (i <= 0 || r.slice(0, i) !== key) return null; const v = r.slice(i + 1); return v.length >= 1 && v.length <= 8 && /^[\p{L}\p{N}]+$/u.test(v) ? v : null; };
  ok(pickOf('!q:k1:1080', 'k1') === '1080' && pickOf('!q:k1:t720', 'k1') === 't720' && pickOf('!q:k1:a', 'k1') === 'a', 'בחירה תקינה');
  ok(pickOf('!q:xx:1080', 'k1') === null && pickOf('!q::1080', 'k1') === null && pickOf('!q:k1:1080', '') === null && pickOf('!q:k1:a b', 'k1') === null, 'מפתח לא נכון / בחירה מוזרה — כלום');
  ok(/fun pickOf[\s\S]{0,400}r\.substring\(0, i\) != key[\s\S]{0,200}isLetterOrDigit/.test(vid), 'אותה בדיקה בקוטלין');
}
{ // BrVideo.parse — כמו בקוטלין: ארבעה מספרים סבירים, אחרת "אין נגן"
  const parse = (s) => { const p = String(s ?? '').split(','); if (p.length !== 4) return null; const v = p.map(Number);
    if (v.some((x) => !isFinite(x) || x < -10 || x > 10) || v[2] <= 0 || v[3] <= 0) return null; return v; };
  ok(parse('0.0200,0.3850,0.9000,0.2500') && parse('') === null && parse(null) === null && parse('1,2,0,3') === null && parse('a,b,c,d') === null, 'פענוח המיקום');
  ok(/p\.size != 4/.test(vid) && /v\[2\] <= 0f \|\| v\[3\] <= 0f/.test(vid), 'אותם כללי פענוח בקוטלין'); }
// מהבועה ב־Chrome: הדף נפתח כאן, והרשימה נפתחת לבד כשנמצא משהו — בלי הורדה אוטומטית
ok(/getBooleanExtra\(AppRoute\.EXTRA_HUNT, false\)/.test(act), 'snb_hunt — מהבועה ב־Chrome');
const ap = (act.match(/private fun autoPick\(t: BrTab\) \{[\s\S]*?\n    \}/) || [''])[0];
ok(ap && /pick = true/.test(ap) && !/download|handOff|send\(/.test(ap), 'הציד האוטומטי רק פותח את הרשימה — לא מוריד');
ok(/HUNT_MS = 45_000L/.test(act), 'הציד האוטומטי מוגבל בזמן');
const route = R('android/app/src/grab/java/io/github/yishaiguedj1/snowball/AppRoute.kt');
ok(/const val BROWSER_PKG = "app\.thesnowball\.browser"/.test(route) && /fun toBrowser\([\s\S]{0,300}setPackage\(BROWSER_PKG\)/.test(route), 'AppRoute.toBrowser — רק לחבילה שלנו');
const gs = R('android/app/src/bubble/java/io/github/yishaiguedj1/snowball/GrabService.kt');
ok(/if \(isPage && AppRoute\.toBrowser\(this, url\)\) return/.test(gs), 'הבועה ב־Chrome: דף עם נגן → Studio Browser (ציד מלא)');
ok(/if \(toBr && AppRoute\.toBrowser\(this, url\)\) return/.test(gs) && /getLongPressTimeout/.test(gs), 'לחיצה ארוכה על הבועה ב־Chrome → Studio Browser');
ok(/<package android:name="app\.thesnowball\.browser" \/>/.test(R('android/app/src/bubble/AndroidManifest.xml')), 'Studio Bubble רואה את Studio Browser (queries)');
ok(!/app\.thesnowball\.browser/.test(R('android/app/src/bubble/res/xml/grab_service.xml')) && !/"app\.thesnowball\.browser" to/.test(gs), 'בלי שתי בועות: Studio Bubble לא פועלת בתוך Studio Browser');
// הבועה ב־Chrome: צמודה לנגן שנמצא בעץ הנגישות, וזזה איתו בגלילה
ok(/private fun place\(vn: AccessibilityNodeInfo, key: String\)/.test(gs) && /vn\.getBoundsInScreen\(b\)/.test(gs) && /val x = \(b\.right - box\)/.test(gs), 'Chrome: בפינה העליונה הימנית של הנגן');
ok(/!vn\.isVisibleToUser/.test(gs) && /hide\(keepAnchor = true\)/.test(gs), 'Chrome: הנגן יצא מהמסך — הבועה נעלמת, וחוזרת כשהוא חוזר');
ok(/typeViewScrolled/.test(R('android/app/src/bubble/res/xml/grab_service.xml')) && /h\.postDelayed\(follow, 16\)/.test(gs), 'Chrome: עוקבת אחרי הגלילה');
ok(/FALLBACK_TRIES = 2/.test(gs), 'Chrome: נגן שלא נמצא בעץ בדף של סרטון — בצד, כמו קודם');

// 26/10/2026 (בקשת המשתמש: "לא מצליח להתקין APK שהורדתי דרך מנהל ההורדות"): התקנה, תמיד באישור במסך של המערכת
const da = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmActivity.kt');
for (const f of ['dm', 'browser'])
  ok(/android\.permission\.REQUEST_INSTALL_PACKAGES/.test(R('android/app/src/' + f + '/AndroidManifest.xml')), f + ': מבקש את ההרשאה להתקין');
for (const f of ['studio', 'invest', 'lite', 'bubble'])
  if (fs.existsSync(path.join(ROOT, 'android/app/src', f, 'AndroidManifest.xml')))
    ok(!/REQUEST_INSTALL_PACKAGES/.test(R('android/app/src/' + f + '/AndroidManifest.xml')), f + ': בלי הרשאת התקנה (רק מנהל ההורדות)');
// 08/11/2026 (בקשת המשתמש — עדכון עצמי שקט, tests/apk-update.test.js): ב־main ההרשאה רק כדי שהאפליקציה תעדכן את עצמה —
// ההתקנה היחידה שם = PackageInstaller לחבילה של האפליקציה עצמה; APK שהמשתמש הוריד — עדיין רק במנהל ההורדות
{
  const updDir = path.join(ROOT, 'android/app/src/main/java/io/github/yishaiguedj1/snowball/upd');
  const mainKt = fs.readdirSync(updDir).map((x) => R(path.relative(ROOT, path.join(updDir, x)))).join('\n') + R('android/app/src/main/java/io/github/yishaiguedj1/snowball/MainActivity.kt');
  ok(/UPDATE_PACKAGES_WITHOUT_USER_ACTION/.test(R('android/app/src/main/AndroidManifest.xml')) && /setAppPackageName\(c\.packageName\)/.test(mainKt) &&
    !/package-archive|ACTION_INSTALL_PACKAGE/.test(mainKt), 'main: התקנה רק של האפליקציה עצמה (עדכון עצמי)');
}
// 01/11/2026 (סבב 3): APK שירד → קודם בודק ה־APK (חתימה, גרסה, הרשאות), ומשם ההתקנה באישור
ok(/if \(cat == DmName\.Cat\.APK && t\.uri\.startsWith\("content:\/\/"\)\) \{ apkCheck\.value = t; return \}/.test(da), 'APK שירד → בדיקה לפני התקנה');
ok(/onClose\(\); a\.install\(t\)/.test(fs.readFileSync(require('path').join(__dirname, '../android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmUiRound3.kt'), 'utf8')), 'מהבדיקה → התקנה');
ok(/canRequestPackageInstalls\(\)/.test(da) && /ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri\.parse\("package:\$packageName"\)/.test(da), 'בלי אישור — מסך ההגדרה של DM עצמו, וחזרה ממשיכה');
ok(/ACTION_VIEW\)\.setDataAndType\(Uri\.parse\(t\.uri\), DmMedia\.APK\)/.test(da) && !/PackageInstaller|INSTALL_PACKAGES"\)|ACTION_INSTALL_PACKAGE/.test(da), 'מתקין החבילות של המערכת (תמיד באישור) — לא התקנה שקטה');
ok(/if \(DmName\.ext\(name\)\.equals\("apk", true\)\) APK/.test(R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmMedia.kt')), 'קובץ .apk = הסוג של חבילה גם כשהשרת שלח octet-stream');

// 26/10/2026 (בקשת המשתמש: "מנהל הסיסמאות של Google באופן מלא + סנכרון של המידע ב־Chrome"):
// סיסמאות = המילוי האוטומטי של אנדרואיד (Google ממלא ושומר) — הדפדפן לא שומר סיסמאות בעצמו לעולם
ok(/importantForAutofill = if \(t\.private\) View\.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS else View\.IMPORTANT_FOR_AUTOFILL_YES/.test(act), 'סיסמאות: המילוי האוטומטי של המערכת פועל בדף (בטאב פרטי — לא)');
ok(/autofillServiceComponentName/.test(act) && /Settings\.ACTION_CREDENTIAL_PROVIDER/.test(act) && /passwords\.google\.com/.test(act), 'סיסמאות: מי ממלא, הגדרת Google, והמנהל של Google');
ok(!/password|סיסמ/i.test(store) && !/getUsernamePassword|setHttpAuthUsernamePassword|savePassword/.test(act), 'הדפדפן לא שומר סיסמאות בעצמו');
// Chrome: אין ממשק פתוח לסנכרון — ייבוא מ־Google Takeout / מקובץ סימניות, מזוהה לפי התוכן
ok(/takeout\.google\.com\/settings\/takeout\/custom\/chrome/.test(act) && /OpenDocument\(\)/.test(act), 'ייבוא: Takeout של Chrome + בחירת הקובץ');
ok(/NETSCAPE-Bookmark-file/.test(imp) && /"Browser History"/.test(imp) && /ENTRY_MAX/.test(imp) && /TOTAL_MAX/.test(imp), 'ייבוא: לפי התוכן, עם תקרות גודל');
ok(/startsWith\("http:\/\/"\) && !url\.startsWith\("https:\/\/"\)/.test(imp), 'ייבוא: רק http/https (לא javascript:)');
const sync = R(B + 'BrSync.kt');
ok(/fun importAll\(r: BrImport\.Result\)/.test(store) && /BrSync\.planMarks\(marks, r\.marks, gone/.test(store) && /BrSync\.planVisits/.test(store), 'ייבוא: רק מה שחדש, דרך BrSync');
ok(/fun key\(url: String\)/.test(sync) && /utm_/.test(sync) && /removePrefix\("www\."\)/.test(sync), 'זהות סימנייה: מתעלמת מ־www, ‏utm ו־"/" בסוף');
ok(/k in gone -> dead\+\+/.test(sync) && /gone\.json/.test(store) && /private fun forget\(m: BrMark\)/.test(store), 'סימנייה שנמחקה כאן לא חוזרת בייבוא');
ok(/!it\.imp && \(all \|\| it\.x == 0L\)/.test(sync) && /BrStore\.markExported\(list\)/.test(R(B + 'BrowserActivity.kt')), 'ייצוא: רק מה ש־Chrome עוד לא קיבל, ומסומן אחרי שנשמר');
ok(/distinctBy \{ BrSync\.key\(it\.url\) \}/.test(imp), 'בתוך קובץ אחד — בלי כפולים לפי המפתח');
ok(fs.existsSync(path.join(ROOT, 'android/app/src/testBrowser/java/io/github/yishaiguedj1/snowball/br/BrSyncTest.kt')), 'בדיקת JVM לכפילויות');
const chr = R(B + 'BrChrome.kt');
ok(/drive\.appdata/.test(chr) && /appDataFolder/.test(chr) && !/thesnowball\.app|vercel/i.test(chr), 'סנכרון עם Chrome: רק appDataFolder ב־Drive של המשתמש, לא השרת שלנו');
ok(/write\(t, "ops\.json"/.test(chr) && !/write\(t, "state\.json"/.test(chr), 'הטלפון כותב רק ops.json — state.json רק התוסף');
ok(/BrSync\.applyState\(/.test(chr) && /fun applyState\(/.test(sync), 'הסימניות אחרי סנכרון — דרך applyState (נבדק ב־JVM)');
ok(/Screen\.CHROME -> ChromeScreen\(a\)/.test(R(B + 'BrUi.kt')) && /Screen\.IMPORT, Screen\.CHROME[,)]/.test(R(B + 'BrowserActivity.kt')), 'מסך "סנכרון עם Chrome" בהגדרות');
ok(/studio-browser-chrome\.zip/.test(chr), 'הקישור לתוסף');
ok(/testBrowserReleaseUnitTest/.test(R('.github/workflows/android.yml')) && fs.existsSync(path.join(ROOT, 'android/app/src/testBrowser/java/io/github/yishaiguedj1/snowball/br/BrImportTest.kt')), 'בדיקת JVM לייבוא ב־CI');

// 27/10/2026 (בקשת המשתמש: "אחד לאחד לפי ת־עיצוב באנדרואיד" — המבנה; הצבעים והזכוכית של Apple, האדום של כפתור ההורדה)
ok(/private fun TopBar\(/.test(ui) && !/private fun Toolbar\(a: BrowserActivity\)/.test(ui) && /BrIcons\.CNewTab/.test(ui) && /private fun TabsBtn\(/.test(ui),
  'הסרגל של Chrome לאנדרואיד למעלה: דף הבית · הכתובת · כרטיסייה חדשה · כרטיסיות · ⋮ — בלי סרגל תחתון של אייפון');
ok(/private fun MenuSheet\(a: BrowserActivity\)/.test(ui) && /Dialog\(/.test(ui) && /PixelCopy\.request/.test(ui) && /boxBlur\(bmp/.test(ui) && !/setBackgroundBlurRadius/.test(ui) && /private fun RowScope\.MBtn\(/.test(ui) && !/private fun Dest\(/.test(ui),
  'התפריט ⋮ = החלון של Chrome מהפינה (שורת כפתורים ופריטים), זכוכית עם טשטוש');
// 01/11/2026: הזכוכית והאדום מ־DmGlass (מקור אחד עם Studio DM) — StRed = ‎#FF4656
const dmGlass = fs.readFileSync(path.join(__dirname, '..', 'android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmGlass.kt'), 'utf8');
ok(/val StRed = Color\(0xFFFF4656\)/.test(dmGlass) && /private val Red = StRed/.test(ui) && /Color\(0x4A3C3C43\), StRed,/.test(ui) && !/0xFF1A73E8\)\)/.test(ui.replace(/FavPal[^\n]*/, '')),
  'צבע הפעולה = האדום של כפתור ההורדה, לא הכחול של Google');
ok(/private fun Modifier\.glass\(/.test(ui) && /private fun Modifier\.ambient\(/.test(ui), 'זכוכית ורקע רך (iOS 27)');
ok(/val GoogleLogo/.test(R(B + 'BrIcons.kt')) && /val CNewTab = cr\("ic_add_box_rounded_corner"/.test(R(B + 'BrIcons.kt')) && fs.existsSync(path.join(ROOT, 'android/app/src/browser/CHROMIUM_LICENSE.txt')),
  'האייקונים של Chrome עצמו, עם הרישיון של Chromium');
ok(/fun goBack\(\) \{[\s\S]*?t\.web\?\.canGoBack\(\) == true -> t\.web\?\.goBack\(\)\s*t\.ntpBack && !t\.isNtp -> [\s\S]*?t\.fromApp -> \{ close\(t\); moveTaskToBack\(true\) \}[\s\S]*?t\.parent >= 0[\s\S]*?else -> moveTaskToBack\(true\)/.test(act)
  && /nt\.parent = t\.id/.test(act) && /if \(t\.isNtp\) \{ t\.ntpBack = true/.test(act),
  '"חזור" לפי ת־עיצוב: הדף הקודם → הכרטיסייה החדשה → הכרטיסייה שפתחה את הקישור → האפליקציה שפתחה → רקע');
for (const s of ['ENGINE', 'PASSWORDS', 'PRIVACY', 'BARPOS', 'IMPORT'])
  ok(new RegExp('Screen\\.' + s + ' -> ').test(ui) && new RegExp('Screen\\.' + s).test(act), 'עמוד הגדרות: ' + s);
ok(/screen in settingsSubs -> screen = Screen\.SETTINGS/.test(act), '"חזור" מעמוד משנה של ההגדרות חוזר להגדרות');
// הצעות חיפוש: רק כשהמתג פועל, בלי עוגיות, בלי הפניות; הקישור שהעתקת — בלי לקרוא את הלוח עד הנגיעה
ok(/if \(!suggestOn \|\|/.test(act) && /instanceFollowRedirects = false/.test(act) && /setRequestProperty\("Cookie", ""\)/.test(act), 'הצעות חיפוש: רק עם המתג, בלי עוגיות');
ok(/primaryClipDescription/.test(act) && /getConfidenceScore\(TextClassifier\.TYPE_URL\)/.test(act), 'הקישור שהעתקת: לפי הסיווג של המערכת, בלי לקרוא את הלוח');
ok(/fun pasteGo\(\)/.test(act) && !/fun clipHasUrl\(\)[\s\S]{0,400}primaryClip\?\./.test(act), 'הלוח נקרא רק בנגיעה');
// סנכרון עם Chrome: סיסמאות — דרך Google; סימניות — ייבוא וייצוא בקובץ (Chrome Sync סגור)
ok(/fun exportHtml\(list: List<BrMark>, folder: String\)/.test(sync) && /NETSCAPE-Bookmark-file-1/.test(sync) && /replace\("<", "&lt;"\)/.test(sync), 'ייצוא סימניות בפורמט של הדפדפנים, עם בריחה');
ok(/CreateDocument\("text\/html"\)/.test(act), 'הייצוא נשמר במקום שבוחרים');
ok(/private fun PasswordsScreen/.test(ui) && /fillSettings\(\)/.test(ui) && /openPasswords\(\)/.test(ui), 'מנהל הסיסמאות: Google ממלא, והרשימה אצל Google');
ok(/fun clearSite\(t: BrTab\)/.test(act) && /deleteOrigin/.test(act), 'מחיקת הנתונים של אתר אחד (גם בפרופיל הפרטי)');

// 26/10/2026 — שלב 3: פרטיות ווידאו
const sh = R(B + 'BrShield.kt'), med = R(B + 'BrMedia.kt');
const adsList = sh.split('val ADS')[1].split('.split(Regex')[0];
// 01/11/2026: ההחלטה נשמרת ב־blk (גם לרשומת הרשת בכלי המפתחים) — אותו תנאי
ok(/val blk = !req\.isForMainFrame && blockReq\(t, req\.url\.host\)/.test(act) && /if \(blk\) return EMPTY\(\)/.test(act), 'חסימה: אף פעם לא הדף הראשי של טאב');
ok(/site\(h\) == site\(pageHost\)/.test(sh) && !/googletagmanager\.com/.test(adsList) && !/connect\.facebook\.net/.test(adsList), 'חסימה: רק צד שלישי, בלי googletagmanager ו־connect.facebook.net');
ok(!/youtube|googlevideo|ytimg/.test(adsList), 'חסימה: שום שרת של יוטיוב');
ok(/fun shieldOn\(t: BrTab[^)]*\)[^{]*\{\s*if \(!shield\) return false/.test(act) && /!BrShield\.allowed\(rules, h, url\)/.test(act) && /fun setSiteBlock\(t: BrTab, on: Boolean\)/.test(act) && /fun setPageBlock\(t: BrTab, on: Boolean\)/.test(act), 'הגנה לכל אתר — אפשר לכבות באתר שנשבר');
// 05/12/2026: הרשימה הלבנה — אתר או דף; בטאב פרטי רק בזיכרון (לא נשמר ולא מסתנכרן)
ok(/t\.private && BrShield\.allowed\(privAllow, h, url\)/.test(act) && /if \(!t\.private\) \{ setRule\(host, f\); return \}/.test(act) && !/prefs\.\w+ = [^\n]*privAllow/.test(act), 'רשימה לבנה: בטאב פרטי רק בזיכרון');
ok(/!shieldOn\(t, t\.page, pageHost\) \|\| !BrShield\.blocks/.test(act), 'רשימה לבנה: החסימה בודקת את הדף של הטאב');
ok(/onetrust-reject-all-handler/.test(sh) && !/accept-all|AcceptAll|accept_all/i.test(sh.split('COOKIE_JS')[1].split('PLAY_JS')[0]), 'הודעות עוגיות: דחייה, אף פעם לא הסכמה');
ok(/if \(known == -1\) \{ then\(false\); return \}/.test(act) && /val known = if \(private \|\| r == null\) 0/.test(act), 'הרשאות לאתר נזכרות — לא בטאב פרטי');
ok(/fun encode\(rules: Collection<SiteRule>\)/.test(sh) && !/org\.json/.test(sh), 'הגדרות אתרים בלי JSON (נבדק ב־JVM)');
ok(/<service\s+android:name="\.br\.BrMediaService"\s+android:exported="false"\s+android:foregroundServiceType="mediaPlayback"/.test(man) && /FOREGROUND_SERVICE_MEDIA_PLAYBACK/.test(man), 'ניגון ברקע: שירות mediaPlayback לא מיוצא');
ok(/android:supportsPictureInPicture="true"/.test(man) && /setAutoEnterEnabled/.test(act), 'תמונה בתוך תמונה');
ok(/MediaSession\(/.test(med) && /setDeleteIntent/.test(med) && !/https?:\/\//.test(med), 'ההתראה: MediaSession של המערכת, בלי רשת');
ok(/isInPictureInPictureMode -> \{\}/.test(act) && /bgPlay && t != null && t\.playing/.test(act) && /BrMedia\.stop\(this\)/.test(act), 'הדף לא מושהה רק כשמשהו מתנגן ובחרת ניגון ברקע; חזרה — השירות נעצר');
ok(/USE_BIOMETRIC/.test(man) && /BIOMETRIC_WEAK or BiometricManager\.Authenticators\.DEVICE_CREDENTIAL/.test(act) && /isDeviceSecure/.test(act), 'נעילת הטאבים הפרטיים: טביעת אצבע או קוד המסך');
ok(/FLAG_SECURE/.test(act) && /LaunchedEffect\(a\.screen, a\.cur\?\.private, a\.swPrivate, a\.privLocked\) \{ a\.applySecure\(\) \}/.test(ui), 'טאב פרטי — בלי צילומי מסך');
ok(/if \(!t\.private\) BrPics\.saveThumb/.test(act) && /if \(!t\.private\) BrPics\.saveIcon/.test(act) && /BrPics\.clear\(\)/.test(act), 'תמונות וסמלים נשמרים רק לטאבים רגילים, ונמחקים עם הנתונים');
ok(/createWithAdaptiveBitmap\(BrPics\.shortcutIcon/.test(act), 'קיצור דרך במסך הבית: סמל אדפטיבי בגודל אפליקציה');
for (const sc of ['SITES', 'SITE', 'VIDEO']) ok(new RegExp('Screen\\.' + sc + ' -> ').test(ui), 'מסך: ' + sc);
const he3 = R('android/app/src/browser/res/values/br.xml'), en3 = R('android/app/src/browser/res/values-en/br.xml');
for (const k of ['brShield', 'brCookies', 'brLockPriv', 'brSites', 'brSpeed', 'brBgPlay', 'brPip', 'brChMedia', 'brUnlock'])
  ok(he3.includes(`name="${k}"`) && en3.includes(`name="${k}"`), 'מחרוזת בשתי השפות: ' + k);
ok(fs.existsSync(path.join(ROOT, 'android/app/src/testBrowser/java/io/github/yishaiguedj1/snowball/br/BrShieldTest.kt')), 'בדיקת JVM לחסימה ולהגדרות האתרים');

// 26/10/2026: ביוטיוב — הרשימה מהנגן שבדף מיד (YtPage), גם במעבר לסרטון הבא בלי טעינת דף; המנוע מתחמם מההתחלה
{
  const yt = R('android/app/src/ytdl/java/io/github/yishaiguedj1/snowball/YtPage.kt');
  const pre = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmPre.kt');
  const eng = R('android/app/src/ytdl/java/io/github/yishaiguedj1/snowball/DlEngine.kt');
  ok(/a\.ytSeed\(t\)/.test(ui) && /fun prefetch\(t: BrTab\) \{[^}]*ytSeed\(t\)/.test(act) && /YtPage\.toInfo\(raw, page\)/.test(act) && /DmPre\.seed\(page, info\)/.test(act), 'ביוטיוב: הרשימה מהנגן שבדף בלי לחכות ל־yt-dlp');
  ok(/if \(t\.private \|\| cur !== t\) return/.test(act.slice(act.indexOf('fun ytSeed'))), 'לא בטאב פרטי ורק בטאב שעל המסך');
  ok(!/url|signatureCipher/.test(yt.slice(yt.indexOf('const val JS'), yt.indexOf('"""', yt.indexOf('const val JS') + 20))), 'מהנגן רק מספרים וקודים — לא כתובות של קבצים');
  ok(/id != want/.test(yt), 'נגן שעוד מחזיק את הסרטון הקודם — לא נלקח');
  ok(/fun seed\(/.test(pre) && /seededInfo\(url, System\.currentTimeMillis\(\)\)\?\.let \{ return/.test(pre), 'מידע מהנגן לא מחכה לבדיקה המלאה');
  ok(/DlEngine\.prepare\(applicationContext\)/.test(act), 'המנוע מתחמם כשהדפדפן נפתח');
  ok(!/"--print"/.test(eng) && /"--newline"/.test(eng) && /DlProbe\.outFile\(dir\)/.test(eng), 'בלי ‎--print‎ (משתיק את ההתקדמות) — שורה לכל עדכון');
}

// 27/10/2026: סנכרון וגיבוי בחשבון Google בין כל המכשירים (BrCloud) — בלי השרת שלנו, קובץ לכל מכשיר, המשך מאותה נקודה
{
  const cl = R(B + 'BrCloud.kt');
  const core = R(B + 'BrCloudCore.kt');
  const cjs = R(B + 'BrCloudJs.kt');
  const chr = R(B + 'BrChrome.kt');
  const urls = (cl.match(/https:\/\/[a-z0-9.\-]+/g) || []);
  ok(urls.every(u => /^https:\/\/(www|identitytoolkit|securetoken)\.googleapis\.com$/.test(u)), 'הנתונים רק ב־Google Drive (והחשבון ב־Firebase) — לא בשרת שלנו: ' + urls.join(' '));
  ok(/"op", "brKey"/.test(cl) && /for \(u in DmSync\.API\)/.test(cl) && !/"op", "(?!brKey)/.test(cl), 'השרת שלנו נותן רק את המפתח (brKey) — לא רואה את הנתונים');
  ok(/put\(t, "\$\{PREFIX\}\$dev-d", sealFile\(/.test(cl) && /put\(t, "\$\{PREFIX\}\$dev-h", sealFile\(/.test(cl) && /put\(t, "\$\{PREFIX\}\$dev-s", sealFile\(/.test(cl), 'כל קובץ עולה מוצפן (AES-256-GCM, AAD = שם הקובץ)');
  ok(/AndroidKeyStore/.test(cl) && /putString\("kw", wrap\(k\)\)/.test(cl), 'המפתח בטלפון עטוף ב־Android Keystore');
  ok(/openFile\(n, raw\)\?\.let/.test(cl), 'קובץ שלא נפתח — מתעלמים, לא "נמחק"');
  ok(/const val SCOPE = "https:\/\/www\.googleapis\.com\/auth\/drive\.appdata"/.test(cl) && !/auth\/drive"/.test(cl) && !/drive\.file/.test(cl), 'הרשאה drive.appdata בלבד — התיקייה הפרטית של האפליקציה');
  ok(/spaces=appDataFolder/.test(cl) && /parents", JSONArray\(\)\.put\("appDataFolder"\)/.test(cl), 'הקבצים רק ב־appDataFolder');
  ok(/private fun mine\(n: String\) = n\.startsWith\("\$PREFIX\$dev-"\)/.test(cl) && /if \(!mine\(n\)\) downs \+= /.test(cl), 'כל מכשיר כותב רק את הקבצים שלו (ל־Drive v3 אין כתיבה מותנית)');
  ok(/WEB_CLIENT = "286578855160-a5kii0glss9b883glkr698frmvekpa67\.apps\.googleusercontent\.com"/.test(cl) && cl.includes(R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmSync.kt').match(/WEB_CLIENT = "[^"]+"/)[0]), 'אותו לקוח Web של DM (לקוח Android = Developer console is not set up)');
  ok(/getStringExtra\("snb_cloud"\)\?\.let \{ k -> BrCloud\.pendingOpen\.remove\(k\)/.test(act) && /val pendingOpen = HashMap<String, STab>\(\)/.test(cl), 'כרטיסייה מהתראה — רק מה שנשמר בתוך התהליך, לא extras מבחוץ');
  ok(/android:name="\.br\.BrCloudJob"[\s\S]{0,120}BIND_JOB_SERVICE/.test(man) && /class BrCloudJob : JobService/.test(cl), 'סבב ברקע כל 15 דק׳ (JobScheduler)');
  ok(/if \(prov == null && tTabs && ids\["\$\{PREFIX\}\$dev-s"\] != null\) null/.test(cl), 'ברקע לא מעלים "אין כרטיסיות" במקום הרשימה של המכשיר');
  ok(/BrCloud\.chromeOwner\(\)/.test(chr) && /BrCloud\.claimChrome\(\)/.test(chr), 'הגשר ל־Chrome (ops.json אחד) — רק מכשיר אחד בחשבון');
  ok(/fun takeHistDeleted\(\)/.test(store) && /histDel \+= BrSync\.visitKey/.test(store) && /k !in del/.test(cl), 'ביקור שיצא בגלל התקרה ≠ מחיקה — רק מה שמחקת נמחק בכל המכשירים');
  ok(/if \(BrStore\.rev != snapRev\)/.test(cl), 'הסימניות/ההיסטוריה מחושבות מחדש רק כשהשתנו');
  ok(/String\.format\(java\.util\.Locale\.ROOT/.test(core) && !/^import (android|org\.json)/m.test(core), 'הליבה טהורה (נבדקת ב־JVM), והשעון לא תלוי בשפת המכשיר');
  ok(/textContent\|\|''\)\.length<4000/.test(cjs) && /fun withTime\(/.test(cjs) && /createTreeWalker/.test(cjs), 'המקום בדף: המשפט שבראש המסך + החלק היחסי + הזמן בסרטון, בלי לקרוא דף ענק');
  ok(/Screen\.CLOUD -> CloudScreen\(a\)/.test(ui) && /Screen\.RECENT -> RecentScreen\(a\)/.test(ui) && /MItem\(R\.string\.brRecentTabs, BrIcons\.CDevices\)/.test(ui) && /ResumeCard\(a\)/.test(ui) && /SendSheet\(a\)/.test(ui), 'המסכים: סנכרון, כרטיסיות אחרונות, "המשך מ־", שליחה למכשירים');
}

// 27/10/2026: יעילות ואבטחה של הדפדפן (מחקר: מהירות, זיכרון, אבטחה)
{
  const dmb = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmBrowser.kt');
  const tab = R(B + 'BrTab.kt');
  ok(/override fun onRenderProcessGone\(view: WebView, detail: android\.webkit\.RenderProcessGoneDetail\): Boolean \{ renderGone\(\); return true \}/.test(act), 'ה־renderer מת — הדפדפן לא נופל (בלי זה WebView מפיל את כל האפליקציה)');
  ok(/RENDERER_PRIORITY_BOUND, true/.test(act), 'עדיפות ה־renderer יורדת כשלא מוצג');
  ok(/private val liveMax: Int by lazy/.test(act) && /isLowRamDevice \|\| gb <= 4\.5 -> 2/.test(act) && /override fun onTrimMemory/.test(act), 'מספר הטאבים החיים לפי הזיכרון, ושחרור כשהמערכת מבקשת');
  ok(/pauseTimers\(\)/.test(act) && /resumeTimers\(\)/.test(act), 'JavaScript נעצר כשהדפדפן ברקע');
  ok(/private fun kill\(w: WebView\?\)/.test(act) && !/\.web\?\.destroy\(\)/.test(act), 'WebView נהרס בסדר הנכון (מהעץ, עצירה, destroy)');
  ok(/PixelCopy\.request\(window/.test(act), 'תמונת הטאב — העתקה מהמסך, לא ציור מחדש בתהליכון הראשי');
  ok(/t\.blkQ\.getAndIncrement\(\) == 0/.test(act) && /val blkQ = /.test(tab), 'מונה החסימות לא מצייר על כל בקשה');
  ok(/postDelayed\(\{ Thread \{ runCatching \{ DlEngine\.prepare/.test(act), 'מנוע ההורדות מתחמם אחרי שהמסך עלה');
  ok(/i\.flags = 0/.test(act) && /i\.clipData = null/.test(act) && /if \(i\.`package` == packageName\) return/.test(act) && /sch == "content"/.test(act), 'intent: מדף — בלי דגלים/הרשאות, לא אלינו, לא file/content');
  ok(/siteOf\(u\.host\) == refSite/.test(dmb) && /!priv && /.test(dmb) && /localHost\(u\.host\)\) return false/.test(dmb), 'בדיקת הקובץ: עוגיות רק לאותו אתר, לא מטאב פרטי, לא לרשת המקומית');
  ok(/android:dataExtractionRules="@xml\/br_extract"/.test(man) && /EnableSafeBrowsing" android:value="true"/.test(man), 'בלי העברה של הנתונים לטלפון אחר, Safe Browsing במפורש');
  ok(/setAcceptThirdPartyCookies\(w, !t\.private\)/.test(act), 'טאב פרטי: בלי עוגיות צד שלישי');
  ok(/putString\("rt", wrap\(/.test(R(B + 'BrCloud.kt')), 'אסימון החשבון עטוף ב־Keystore');
  ok(/fun engineOld\(\)/.test(act) && /market:\/\/details\?id=\$pkg/.test(act), 'מנוע הדפדפן לא מעודכן — התראה ועדכון מ־Play');
}

// 27/10/2026: כמה משתמשים בדפדפן (כמו פרופילים ב־Chrome) — לכל אחד אחסון, עוגיות וסנכרון משלו
{
  const us = R(B + 'BrUsers.kt'), rs = R(B + 'BrRestart.kt'), cl = R(B + 'BrCloud.kt'), ch = R(B + 'BrChrome.kt'), pics = R(B + 'BrPics.kt');
  const dmb = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmBrowser.kt');
  ok(/dir = BrUsers\.dir\(ctx\)/.test(store) && /BrUsers\.prefs\(ctx, "br"\)/.test(store), 'הסימניות, ההיסטוריה, הכרטיסיות וההגדרות — לכל משתמש');
  ok(/BrUsers\.prefs\(app, "br_cloud"\)/.test(cl) && /File\(BrUsers\.dir\(app\), "cloud"\)/.test(cl) && (cl.match(/BrUsers\.keyAlias\(BrUsers\.cur\(app\)\)/g) || []).length === 2, 'הסנכרון בענן ומפתח העטיפה — לכל משתמש');
  ok(/BrUsers\.prefs\(ctx, "br_chrome"\)/.test(ch) && /BrUsers\.cacheDir\(ctx\)/.test(pics), 'הגשר ל־Chrome והתמונות — לכל משתמש');
  ok(/fun relDir\(id: String\) = if \(id == MAIN\) "br" else "br\/u\/\$id"/.test(us) && /fun keyAlias\(id: String\) = if \(id == MAIN\) "snb_br_sync"/.test(us), 'המשתמש הראשי נשאר במקום הישן — בלי העברה');
  ok(/fun validId\(id: String\)/.test(us) && /it in 'a'\.\.'z' \|\| it in '0'\.\.'9'/.test(us), 'מזהה משתמש = אותיות וספרות (נכנס לנתיב ולשם פרופיל)');
  ok(/else userProfile\(\)\?\.let \{ p -> runCatching \{ WebViewCompat\.setProfile\(w, p\.name\) \} \}/.test(act), 'כל WebView רגיל — בפרופיל של המשתמש (עוגיות נפרדות)');
  ok(/DmCookies\.cm = it\.cookieManager/.test(act) && (dmb.match(/DmCookies\.get\(\)/g) || []).length === 2 && !/CookieManager\.getInstance\(\)\.getCookie/.test(dmb), 'מה שעובר להורדה — העוגיות של המשתמש הפעיל');
  ok(/android:name="\.br\.BrRestart"[\s\S]{0,80}android:process=":br_restart"[\s\S]{0,40}android:exported="false"/.test(man) && /Process\.killProcess\(pid\)/.test(rs), 'מעבר משתמש = התחלה מחדש מתהליך נפרד, לא מיוצא');
  ok(/fun googleWeb\(auto: Boolean\)/.test(act) && /accounts\.google\.com\/AccountChooser\?Email=/.test(act) && /is BrCloud\.SignIn\.Ok -> googleWeb\(true\)/.test(act), 'כניסה לסנכרון = גם לאתרים של Google, אם עוד לא מחובר');
  ok(/BrowserActivity\.Screen\.USERS -> UsersScreen\(a\)/.test(ui) && /a\.switchUser\(u\.id\)/.test(ui) && /a\.addUser\(\)/.test(ui), 'מסך המשתמשים: מעבר, הוספה, הסרה');
  ok(/backdrop\(a\.window\) \{ back = it\.asImageBitmap\(\); ready = true \}/.test(ui) && /Color\(0xF7FFFFFF\)/.test(ui), 'ההצעות בשורת הכתובת — על חומר מטושטש ואטום, לא על הדף');
}

// 01/11/2026: Studio Browser Pro — הגל השני (docs/browser-pro-plan.md): כרטיסיות, שורת הכתובת ונוחות
{
  const pro = R(B + 'BrPro.kt'), cl = R(B + 'BrCloud.kt'), us = R(B + 'BrUsers.kt');
  ok(/var split by mutableStateOf<BrTab\?>\(null\)/.test(act) && /it !== cur && it !== split/.test(act) && /if \(old !== split\) old\.web\?\.onPause\(\)/.test(act),
    'מסך מפוצל: Activity אחת עם שני WebView — החלון השני לא מושהה ולא משתחרר');
  ok(/if \(t === split\) split = null/.test(act) && /if \(split in gone\) split = null/.test(act), 'כרטיסייה שנסגרה / נבחרה — יוצאת מהמסך המפוצל');
  ok(/private fun SplitView\(/.test(ui) && /background\(if \(on\) c\.tint else c\.line\)\.padding/.test(ui), 'המסגרת של החלון הפעיל = רקע עם ריפוד, לא ציור מעל ה־WebView');
  ok(/fun liveCap\(\): Int = BrPro\.liveCap\(liveMax, saver, batterySaving\(\)\)/.test(act) && /trim\(keep: Int = liveCap\(\) - 1\)/.test(act) && /BrPro\.sleepy\(now - it\.used, saver, b, it\.playing\)/.test(act),
    'חיסכון בזיכרון ובסוללה: התקרה והשינה דרך BrPro (נבדק ב־BrProTest), כרטיסייה שמנגנת לא נרדמת');
  ok(/fun previewWeb\(priv: Boolean/.test(act) && /if \(priv && privOk\)[^\n]*WebViewCompat\.setProfile\(w, PRIV\)/.test(act) && /previewKill/.test(ui), 'תצוגה מקדימה: פרטית — בפרופיל הפרטי, וה־WebView נהרס כשנסגרת');
  ok(/override fun dispatchKeyEvent\(e: KeyEvent\)/.test(act) && /BrPro\.shortcut\(e\.keyCode/.test(act), 'מקלדת אמיתית — דרך BrPro.shortcut');
  ok(/BrPro\.pushSession\(sets, pub\.map/.test(act) && /fun loadSets\(\)/.test(store) && /"sets\.json"/.test(store) && !/sets\.json|TabSet/.test(cl),
    'סשנים וקבוצות: רק כרטיסיות רגילות, בתיקייה של המשתמש — לא בענן');
  ok(/it\.private && !it\.pinned && it\.born >= since|!it\.private && !it\.pinned && it\.born >= since/.test(act) && /it\.born = 0L/.test(act), 'מחיקה מהירה: לא נוגעת בפרטיות ובנעוצות; כרטיסייה ששוחזרה לא "נפתחה עכשיו"');
  ok(ui.indexOf('MItem(R.string.brSplit') > ui.indexOf('MItem(R.string.brDev') && ui.indexOf('MItem(R.string.brSplit') < ui.lastIndexOf('MItem(R.string.brSettings'),
    'יכולות הגל בתפריט ⋮ — בקבוצת הכלים, מתחת לפריטים המוכרים');
  ok(/a\.tools\.forEach \{ id -> ToolBtn\(a, id, ntp\) \}/.test(ui) && /val TOOLS_DEFAULT = listOf\("newtab"\)/.test(pro), 'הסרגל שמסדרים — ברירת המחדל = הסרגל של ת־עיצוב (כרטיסייה חדשה)');
  ok(/srl\.isEnabled = \(a\.gest and BrPro\.G_PULL\) != 0/.test(ui) && /\(a\.gest and BrPro\.G_SWIPE\) != 0/.test(ui), 'מחוות שאפשר לכבות');
  ok(/put\("c", it\.c\)/.test(us) && /b === Priv\) b else b\.copy\(bar = lerp/.test(ui), 'צבע לכל משתמש — לא בכרטיסייה פרטית');
  ok(/if \(sc != null\) \{ scoped\(a, sc\.first, sc\.second\); return@LazyColumn \}/.test(ui) && /a\.runAct\(act\)/.test(ui), 'חיפוש ממוקד ופעולות מהשורה');
}

// 01/11/2026: Studio Browser Pro — הגל השלישי (docs/browser-pro-plan.md): כלי מפתחים ושליטה באתר
{
  const dev = R(B + 'BrDev.kt'), wt = R(B + 'BrWatch.kt'), sh = R(B + 'BrShield.kt');
  ok(/WebViewCompat\.addWebMessageListener\(w, BrDev\.CH, setOf\("\*"\)\) \{ _, msg, _, main, _ -> if \(main\)/.test(act), 'ערוץ הכלים — רק מהמסגרת הראשית');
  ok(/if \(pickMode == BrDev\.PICK_INSPECT && cur === t\)/.test(act) && /if \(recTab === t\) BrDev\.stepParse/.test(act), 'הודעה מהדף מתקבלת רק כשהכלי פועל בכרטיסייה הזו');
  ok(/t==='password'\|\|t==='hidden'\|\|a\.indexOf\('cc-'\)===0/.test(dev) && /if\(secret\(e\)\)return/.test(dev), 'הקלטה: סיסמאות, שדות מוסתרים ופרטי כרטיס לא נרשמים');
  ok(/fun startRec\(\) \{\s*val t = cur\?\.takeIf \{ it\.url\.startsWith\("http"\) && !it\.private \}/.test(act), 'הקלטה — לא בכרטיסייה פרטית');
  ok(/if \(!t\.private\) BrDev\.runnable\(uscripts, url\)/.test(act) && /\(!sens \|\| it\.sensitive\)/.test(dev) && /brScriptSensQ/.test(ui),
    'סקריפטים של משתמשים: לא בפרטי, ובדפים רגישים רק באישור מפורש');
  ok(!/uscripts|macros|zaps|brw/.test(R(B + 'BrCloud.kt')), 'סקריפטים, הקלטות, רכיבים מוסתרים ומעקבים — בטלפון בלבד, לא בענן');
  ok(/Cookie\(n, null, true\)/.test(dev) && /HttpOnly/.test(dev), 'עוגיית HttpOnly — השם בלבד, הערך לא נחשף');
  ok(!/Cookie|cmOf|getCookie/.test(wt) && /fun fetch\(url: String\)/.test(wt), 'מעקב אחרי דף — בלי העוגיות של המשתמש');
  ok(/PeriodicWorkRequestBuilder<Job>\(1, TimeUnit\.HOURS\)/.test(wt) && /"browserImplementation"\("androidx\.work:work-runtime-ktx/.test(gradle), 'מעקב — WorkManager');
  ok(/BrDev\.blockRedirect\(rules\[from\]\?\.redir != false/.test(act) && /BrDev\.popupOk\(rules\[/.test(act) && /s\.blockNetworkImage = !img/.test(act), 'מה מותר לכל אתר: הפניות, חלונות קופצים, תמונות');
  ok(/setAlgorithmicDarkeningAllowed\(s, dark\)/.test(act) && /rules\[host\]\?\.dark == true && !night\(\)/.test(act), 'כהה בכוח: אלגוריתמי, ובערכה בהירה — DARK_JS');
  ok(/val img: Boolean = true, val pop: Int = 0, val redir: Boolean = true, val dark: Boolean = false/.test(sh) && /img = p\.getOrNull\(8\) != "0"/.test(sh), 'SiteRule: שדות חדשים עם ברירת מחדל ששורה ישנה לא משנה');
  ok(ui.indexOf('MItem(R.string.brZap') > ui.indexOf('MItem(R.string.brQuick') && ui.indexOf('MItem(R.string.brZap') < ui.lastIndexOf('MItem(R.string.brSettings'),
    'יכולות הגל בתפריט ⋮ — בקבוצת הכלים, מתחת לפריטים המוכרים');
  ok(/pickMode != 0 -> endPick\(false\)/.test(act) && /t\?\.editing == true -> toggleEdit\(t\)/.test(act), '"חזור" יוצא מבחירת רכיב ומעריכת הדף');
}

// 01/11/2026: Studio Browser Pro — הגל הרביעי (docs/browser-pro-plan.md): קריאה, צילום ומדיה
{
  const rd = R(B + 'BrRead.kt'), cap = R(B + 'BrCapture.kt'), cloud = R(B + 'BrCloud.kt'), bridge = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmBridge.kt');
  ok(!/reading\.json|notes\.json|hindex|readList|BrRead/.test(cloud), 'רשימת הקריאה, ההדגשות והאינדקס — בטלפון בלבד, לא בענן');
  ok(/if \(!indexOn \|\| t\.private \|\| !url\.startsWith\("http"\) \|\| BrDev\.sensitive\(url\)\) return/.test(act), 'אינדקס ההיסטוריה: לא בפרטי ולא בדפים רגישים');
  ok(/BrRead\.search\(docsLoad\(\), q, alive\)/.test(act) && /clearDocs\(\)/.test(act.slice(act.indexOf('fun clearData'))), 'מה שנמחק מההיסטוריה לא נמצא בחיפוש, ומחיקת הנתונים מוחקת את האינדקס');
  ok(/if \(!t\.private\) BrRead\.forPage\(marks, url\)/.test(act) && /if \(!t\.private && m\.findItem\(ID_MARK\) == null\)/.test(act), 'הדגשות — לא בכרטיסייה פרטית');
  ok(/fun saveForLater\(\) \{\s*val t = cur\?\.takeIf \{ it\.url\.startsWith\("http"\) && !it\.private \}/.test(act), 'רשימת קריאה — לא מכרטיסייה פרטית');
  ok(/d\.startsWith\("c:"\) -> if \(clipTab === t\) onClip/.test(act) && /CLIP_MAX/.test(act), 'קליפ: חלקים מהדף מתקבלים רק כשהקליפ פעיל בכרטיסייה, עם תקרה');
  ok(/fun esc\(/.test(rd) && /esc\(b\.t\)/.test(rd) && /javaScriptEnabled = false/.test(act) && /blockNetworkLoads = true/.test(act), 'PDF נקי: HTML מוברח, בלי JavaScript ובלי רשת');
  ok(/"browserImplementation"\("com\.google\.zxing:core:/.test(gradle) && !/CAMERA/.test(cap), 'QR — ZXing core, בלי מצלמה');
  ok(/fun sendFiles\(/.test(bridge) && /DmKind\.HTTP/.test(bridge) && /FILES_MAX/.test(bridge) && /if \(cookies\) jar\(/.test(bridge), 'הורדת כל הקבצים: ל־DM כקבצים ישירים, עם תקרה, ובפרטי בלי עוגיות');
  ok(ui.indexOf('MItem(R.string.brReadTools') > ui.indexOf('MItem(R.string.brZap') && ui.indexOf('MItem(R.string.brReadTools') < ui.lastIndexOf('MItem(R.string.brSettings'),
    'הגל הרביעי בתפריט ⋮ — פריט אחד בקבוצת הכלים');
  ok(/!in setOf\("http", "https"\)/.test(act.slice(act.indexOf('fun floatWeb'))) && /isolateJs\(f\.sel\)/.test(act), 'החלון הצף: רק http(s), והרכיב שנבחר בלבד');
  ok(/pickMode = 0; floatPick = false/.test(act) && /screen == Screen\.READER -> \{ screen = readerBack/.test(act), '"חזור" ממצב קריאה ומבחירה לחלון הצף');
}

// 01/11/2026: Studio Browser Pro — הגל החמישי (docs/browser-pro-plan.md): בתוך הטלפון, בלי ענן
{
  const lo = R(B + 'BrLocal.kt'), ai = R(B + 'BrLocalAi.kt'), cloud = R(B + 'BrCloud.kt');
  ok(!/BrLocal|BrMl|BrCaptions/.test(cloud) && !/https?:\/\//.test(ai) && !/https?:\/\//.test(lo), 'התרגום, הכתוביות והסיכום — בטלפון בלבד, בלי ענן ובלי כתובות רשת');
  ok(/"browserImplementation"\("com\.google\.mlkit:translate:/.test(gradle) && /"browserImplementation"\("com\.google\.mlkit:genai-summarization:/.test(gradle), 'ML Kit: תרגום וסיכום — רק בטעם של הדפדפן');
  ok(/createOnDeviceSpeechRecognizer/.test(ai) && !/createSpeechRecognizer\(/.test(ai), 'כתוביות: זיהוי הדיבור במכשיר בלבד');
  ok(/d\.startsWith\("a:"\) -> if \(capTab === t\) caps\?\.feed/.test(act) && /AUDIO_MAX/.test(ai), 'כתוביות: קול מהדף מתקבל רק כשהכתוביות דולקות בכרטיסייה, עם תקרה');
  ok(/if \(!aiOn \|\| sumOk !in 1\.\.3 \|\| t\.private/.test(act) && /if \(!aiOn \|\| t\.private \|\| t\.aiH == null\) return/.test(act), 'ממשקי ה־AI לאתרים: רק כשההגדרה דלוקה, רק כשהמודל שבטלפון קיים, לא בפרטי');
  ok(/allowDl = false/.test(act.slice(act.indexOf('private fun onAi'))) && /n >= 3/.test(act), 'אתר לא מוריד מודלים ולא מעמיס (עד 3 בקשות)');
  ok(/if\(window!==top\|\|window\.__snbAi\)return/.test(lo) && /if\(name in window\)return/.test(lo), 'השכבה: רק במסגרת הראשית, ולא דורסת ממשק קיים');
  ok(/if \(sum\) add\(Triple\(R\.string\.brSum/.test(ui) && /if \(sum && a\.toolsOk\)/.test(ui) && /if \(a\.capOk && a\.toolsOk\)/.test(ui), 'סיכום, ממשקי AI וכתוביות — מוסתרים בטלפון שלא תומך');
  ok(/if \(url != t\.page\) \{ localLeave\(t\)/.test(act) && /stopCaptions\(\); speaker\?\.shutdown\(\)/.test(act), 'מסמך חדש מבטל תרגום וכתוביות; היציאה עוצרת את הכתוביות');
  ok(ui.indexOf('MItem(R.string.brLocal') > ui.indexOf('MItem(R.string.brReadTools') && ui.indexOf('MItem(R.string.brLocal') < ui.lastIndexOf('MItem(R.string.brSettings'),
    'הגל החמישי בתפריט ⋮ — פריט אחד בקבוצת הכלים');
}

// 02/11/2026: Studio Browser Pro — הגל השישי (docs/browser-pro-plan.md): רק אצלנו — Studio, Academy, Invest
{
  const ours = R(B + 'BrOurs.kt'), oa = R(B + 'BrOursAndroid.kt');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), lib = fs.readFileSync(path.join(__dirname, '..', 'library.js'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  ok(!/HttpURLConnection|openConnection/.test(ours), 'BrOurs טהור — בלי רשת (הרשת רק ב־BrOursAndroid)');
  ok(/if \(!t\.private\) autoSubs\(t\)/.test(act), 'כתוביות שמורות לא נטענות בכרטיסייה פרטית');
  ok(/q\.syms\.ifEmpty \{/.test(oa) && (oa.match(/post\("/g) || []).length === 2, 'כרטיס מניה: לכל היותר חיפוש אחד ובקשת מחירים אחת דרך השרתון');
  ok(/kind === 'book' \? \/\^\(application\\\/\(epub\\\+zip\|octet-stream\)\)\?\$\//.test(sw) && /64 \* 1048576/.test(sw), 'sw: ספר ששותף — רק EPUB, עם תקרה');
  ok(/inboxBook\(\);/.test(lib), 'Academy מייבאת ספר מהתיבה');
  ok(/askConfirm\(t\('wlAddAsk'/.test(app) && /linkPending = \(\) => \/\(\?:\^#\|&\)\(\?:[a-z|]*watch\)=/.test(app), 'Invest: ‎#watch= מוסיף למעקב רק אחרי אישור');
  ok(ui.indexOf('MItem(R.string.brOurs') > ui.indexOf('MItem(R.string.brLocal') && ui.indexOf('MItem(R.string.brOurs') < ui.lastIndexOf('MItem(R.string.brSettings'),
    'הגל השישי בתפריט ⋮ — פריט אחד בקבוצת הכלים');
}

// 03/11/2026: סריקת אתר (BrScan) — עדינות מול השרת ואבטחה בסריקה כמחובר
{
  const sc = R(B + 'BrScan.kt'), sa = R(B + 'BrScanAndroid.kt'), br = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmBridge.kt');
  ok(!/HttpURLConnection|openConnection|CookieManager/.test(sc), 'BrScan טהור — בלי רשת ובלי עוגיות (הרשת רק ב־BrScanAndroid)');
  ok(/MIN_GAP_MS = 1500L/.test(sc) && /crawlDelay/.test(sc) && /fun busy\(retryAfterSec/.test(sc) && /if \(hits > 0\) sleep\(pace\.gap\(\)\)/.test(sc), 'סריקה עדינה: מרווח מינימלי, Crawl-delay, Retry-After ומרווח לפני כל בקשה');
  ok(/log-\?out\|sign-\?out/.test(sc) && /\[\?&\]\(action\|do\|cmd\|token\|nonce/.test(sc) && /httpsOnly && !u\.startsWith\("https:\/\/"\)/.test(sc), 'סריקה כמחובר: בלי התנתקות/פעולות, ובלי ירידה ל־http');
  ok(/if \(u\.userInfo != null\) return null/.test(sc) && /host\(u\) != host0/.test(sc), 'רק אותו אתר, בלי סיסמה בכתובת');
  ok(/BrScanAndroid\.fetcher\(ua, !priv\)/.test(act) && /cookies = if \(cookies\)/.test(sa) && !/Log\.|println/.test(sa), 'כרטיסייה פרטית בלי עוגיות; בלי לוג של כתובות');
  ok(/if \(BrDev\.sensitive\(t\.url\)\) \{ say\(R\.string\.brScanSensitive\)/.test(act), 'דף רגיש לא נסרק');
  ok(/X_SCAN\)\?\.let \{ scan\(i, it\); return \}/.test(br) && /DmFolders\.norm\(DmFolders\.SUB/.test(br), 'DM: הרשימה רק דרך הגשר בהרשאת חתימה, ותיקייה מנוקה');
  ok(ui.indexOf('MItem(R.string.brScan') > ui.indexOf('MItem(R.string.brOurs') && ui.indexOf('MItem(R.string.brScan') < ui.lastIndexOf('MItem(R.string.brSettings'),
    'סריקת אתר בתפריט ⋮ — פריט אחד בקבוצת הכלים');
}

// 03/11/2026: ההתחברות של הדפדפן ל־DM (DmSession + BrSessionProvider) — מקור אמת אחד, משיכה לפני כל הורדה
{
  const ses = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmSession.kt'), prov = R(B + 'BrSessionProvider.kt');
  const man = R('android/app/src/browser/AndroidManifest.xml'), eng = R('android/app/src/dm/java/io/github/yishaiguedj1/snowball/dm/DmEngine.kt');
  const pm = man.slice(man.indexOf('.br.BrSessionProvider') - 80, man.indexOf('.br.BrSessionProvider') + 400);
  ok(/android:readPermission="app\.thesnowball\.permission\.DM_HANDOFF"/.test(pm) && /android:writePermission="app\.thesnowball\.permission\.DM_HANDOFF"/.test(pm), 'הספק: קריאה וכתיבה רק בהרשאת חתימה');
  ok(/caller != AppRoute\.DM_PKG \|\| pm\.checkSignatures\(caller, ctx\.packageName\) != PackageManager\.SIGNATURE_MATCH/.test(prov), 'הספק בודק את חבילת הפונה ואת החתימה שלה');
  ok(/if \(!DmSession\.granted\(ctx, u\)\) return null/.test(prov) && /insert\(uri: Uri, values: ContentValues\?\): Uri\? = null/.test(prov), 'הספק עונה רק על אתר שאושר, ואין כתיבה');
  ok(/info\.packageName == AppRoute\.BROWSER_PKG && pm\.checkSignatures/.test(ses) && /TTL_MS = 30L \* 24 \* 3600 \* 1000/.test(ses) && /PULL_GAP_MS = 30_000L/.test(ses), 'DM בודק שהספק הוא הדפדפן שלנו; הרשאה ל־30 יום; משיכה לכל היותר פעם בחצי דקה');
  ok(/it == '\\r' \|\| it == '\\n'/.test(ses) && !/Log\.|println/.test(ses + prov), 'בלי הזרקת כותרות, בלי יומן');
  ok((act.match(/if \(!t\.private\) io\.github\.yishaiguedj1\.snowball\.dm\.DmSession\.grant/g) || []).length >= 3 && /DmSession\.revokeAll\(this\)/.test(act), 'הרשאה רק ממסירה מכרטיסייה רגילה; "מחיקת נתונים" מבטלת');
  ok(/if \(t\.ck\) runCatching \{ DmSession\.pull\(/.test(eng), 'DM מושך את ההתחברות לפני כל התחלה של הורדה מהדפדפן');
}

// 03/11/2026: סריקה של אתרי קורסים ב־React — נתוני JSON, בלי כתובות פעולה
{
  const sc = R(B + 'BrScan.kt');
  ok(/class JsonWalk/.test(sc) && /LINK_KEY = Regex\("\^\(path\|url\|href/.test(sc) && !/unwatch/.test(sc.slice(sc.indexOf('LINK_KEY'), sc.indexOf('NAME_KEY'))), 'JSON: קישור רק ממפתח של דף תוכן');
  ok(/\/\(un\)\?watch\(ed\)\?\/\?\$\|\/setfree/.test(sc) && /shoppingcart/.test(sc) && /\/api\//.test(sc), 'כתובות פעולה (נצפה, תשלום, API) לא נסרקות');
  ok(/cq\.seq \* 1000 \+ i/.test(sc), 'הסדר לפי האתר, לא לפי סדר הסריקה');
}

console.log('studio-browser: ' + n + ' בדיקות עברו');

// 6/12/2026 (בקשת המשתמש — "כשהמסך כבוי ההעלאה מואטת; באפליקציה זה אמור לעבוד בשיא המהירות"): סרטון ששותף ל־Studio
// (מהגלריה, ממנהל קבצים, מ־Studio DM, או בסוף ההורדה בטלפון) עולה מהאפליקציה (UIDT) ולא מהדף, שקופא אחרי דקה ברקע.
// בדיקות מקור לאפליקציה (MainActivity.toPh, ‏PhActivity phshare/phweb, העותק הפרטי) ובדיקות של האתר (parsePhPick, הטופס).
// הרצה: node tests/studio-share-nu.test.js
const fs = require('fs');
const path = require('path');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const A = 'android/app/src/studio/java/io/github/yishaiguedj1/snowball/';

(async () => {
  /* ---------- 1. MainActivity: שיתוף סרטון → PhActivity ---------- */
  const main = rd('android/app/src/main/java/io/github/yishaiguedj1/snowball/MainActivity.kt');
  ok(/if \(restartInOwnTask\(\)\) \{ finish\(\); return \}\n\s*if \(toPh\(intent\)\) \{ finish\(\); noAnim\(\); return \}/.test(main)
    && /setIntent\(intent\)\n\s*if \(toPh\(intent\)\) return\n\s*open\(urlFor\(intent\)/.test(main), 'MainActivity: סרטון ששותף עובר ל־PhActivity — בפתיחה ובמופע פתוח');
  ok(/if \(t\.startsWith\("snbpv:"\) \|\| t\.startsWith\("snbweb:"\)\) return false/.test(main) && /startsWith\("video\/"\)/.test(main)
    && /Uri\.parse\("snbstudio:\/\/phshare"\)\)\.setPackage\(packageName\)/.test(main) && /resolveActivity\(packageManager\) == null\) return false/.test(main)
    && /FLAG_GRANT_READ_URI_PERMISSION\)\.also \{ it\.clipData = ClipData\.newRawUri\("", u\) \}/.test(main),
    'toPh: רק סרטון content://, לא snbpv/snbweb (לדף), עם ההרשאה ל־URI, ורק כשיש phshare (Studio)');

  /* ---------- 2. PhActivity ---------- */
  const ph = rd(A + 'PhActivity.kt');
  ok(/"phshare" -> share\(i\)/.test(ph) && /"phweb" -> toWeb\(d\)/.test(ph), 'PhActivity: phshare ו־phweb');
  ok(/val r = if \(keepable\(u\)\) puOne\(u, t\) else puCopy\(u, t\)/.test(ph) && /else web\(u, t\)/.test(ph) && /else if \(r == "!cancel"\) back\("#phpick=!cancel"\)/.test(ph),
    'share: במקומו כשה־URI נשאר קריא, אחרת עותק; נכשל — לדף כמו קודם; ביטול — ביטול');
  ok(/takePersistableUriPermission\(u, Intent\.FLAG_GRANT_READ_URI_PERMISSION\); return true/.test(ph) && /MediaStore\.MediaColumns\.OWNER_PACKAGE_NAME/.test(ph) && /c\.getString\(0\) == packageName/.test(ph),
    'keepable: מסמך (הרשאה קבועה) או קובץ של Studio עצמו ב־MediaStore (ההורדה בטלפון)');
  ok(/availableBytes < size \+ \(500L shl 20\)\) throw IllegalArgumentException\("space"\)/.test(ph) && /puRec\(pid, Uri\.fromFile\(f\), name, f\.length\(\), t, true\)/.test(ph)
    && /if \(cancelled\) throw IllegalArgumentException\("cancel"\)/.test(ph), 'puCopy: בודק מקום, מעתיק עם ביטול, וממשיך כ־pu מהעותק (cp)');
  ok(/put\("st", "picked"\)\.apply \{ if \(cp\) put\("cp", true\); if \(t\.isNotEmpty\(\)\) put\("t", t\) \}/.test(ph)
    && /\.put\("nu", 1\)\.apply \{ if \(DL_T\.matches\(t\)\) put\("t", t\) \}/.test(ph) && /Regex\("\^snbdl:\[A-Za-z0-9_-\]\{1,64\}\$"\)/.test(ph),
    'puRec: הרשומה (cp, t) והבחירה לדף — t רק של ההורדה בטלפון');
  ok(/putExtra\(Intent\.EXTRA_TEXT, "snbweb:\$t"\)/.test(ph) && /if \(u == null\) \{ PhStore\.drop\(this, pid\); back\("#phpick=!nuweb"\); return \}/.test(ph)
    && /takeIf \{ r\.optBoolean\("pu"\) && !r\.optBoolean\("cp"\) && it\.startsWith\("content:\/\/"\) \}/.test(ph), 'phweb: ה־URI לדף (snbweb:); עותק פרטי — נמחק, והדף מקבל nuweb');
  ok(/share\(i\)/.test(ph) && /private fun share\(i: Intent\?\)/.test(ph), 'share מקבל את ה־Intent');

  /* ---------- 3. העותק: מקור, ניקוי ---------- */
  const pu = rd(A + 'PhPu.kt'), st0 = rd(A + 'PhStore.kt'), wk = rd(A + 'PhWork.kt');
  ok(/u\.scheme == "file" && r\.optBoolean\("cp"\) &&\n\s*\(u\.path \?: ""\)\.startsWith\(PhStore\.work\(ctx, r\.optString\("pid"\)\)\.absolutePath \+ "\/"\)/.test(pu), 'PhPu.src: file:// רק לעותק של אותה עבודה (cp)');
  ok(/fun cpDone\(ctx: Context, pid: String\)/.test(st0) && /r\.optString\("vId"\)\.isEmpty\(\) \|\| !\(r\.optBoolean\("started"\) \|\| r\.optBoolean\("noA"\)\)\) return/.test(st0)
    && /startsWith\(work\(ctx, pid\)\.absolutePath \+ "\/"\)\) f\.delete\(\)/.test(st0), 'cpDone: העותק נמחק רק כשהסרטון בענן והעבודה התחילה, ורק בתיקיית העבודה');
  ok((wk.match(/PhStore\.cpDone\(ctx, pid\)/g) || []).length === 3 && /if \(!r\.optBoolean\("cpGone"\)\) PhPu\.src\(ctx, r\)/.test(wk), 'PhWork: cpDone אחרי הסרטון, אחרי ההתחלה ובלי קול; בלי בדיקת מקור אחרי שהעותק נמחק');
  const man = rd('android/app/src/studio/AndroidManifest.xml');
  ok(/android:host="phweb"/.test(man) && /<intent-filter>\s*<action android:name="android\.intent\.action\.VIEW" \/>\s*<category android:name="android\.intent\.category\.DEFAULT" \/>\s*<data android:scheme="snbstudio" android:host="phshare" \/>\s*<\/intent-filter>/.test(man),
    'המניפסט: phweb (מהדף), phshare בלי BROWSABLE (רק מתוך האפליקציה)');

  /* ---------- 4. האתר ---------- */
  const src = rd('studio.js');
  const st = await import(path.join(root, 'studio.js')).catch((e) => { console.error(e); return null; });
  ok(!!st && !!st.parsePhPick, 'studio.js נטען');
  const pid = 'p0123456789abcdef', enc = (o) => pid + '.' + Buffer.from(JSON.stringify(Object.assign({ pid, name: 'a.mp4', size: 9, nu: 1 }, o))).toString('base64url');
  ok(st.parsePhPick(enc({ sh: 1 })).sh === true && st.parsePhPick(enc({})).sh === false, 'parsePhPick: sh');
  ok(st.parsePhPick(enc({ t: 'snbdl:ab12' })).dl === 'ab12' && st.parsePhPick(enc({ t: 'snbdl:<x>' })).dl === '' && st.parsePhPick(enc({ t: 'hello' })).dl === '', 'parsePhPick: dl — רק snbdl:<n> תקין');
  ok(/if \(r\.sh\) f\.ph\.sh = 1;/.test(src) && /const pend = r\.dl \? dlPend\('snbdl:' \+ r\.dl, true\) : null;/.test(src) && /if \(!f\.ka && !f\.vi\) \{ try \{ sessionStorage\.removeItem\(DLP_KEY\); \}/.test(src)
    && /flashSafe\(T\('studioLinkGotNu'\)\)/.test(src), 'studioPhPick: סימון שיתוף, והטופס של ההורדה בטלפון (נשמר לקריוקי / ניתוח)');
  ok(/if \(P\.nu && P\.sh && devDl\(\) && \(!phOk\(\) \|\| f\.ka \|\| f\.vi\)\) \{ location\.href = phIntent\('phweb', \{ pid: P\.pid \}\); return; \}/.test(src),
    'startPhone: שיתוף שאי אפשר דרך האפליקציה — חזרה לדף (phweb) מתוך הנגיעה');
  ok(/const et = String\(e\.t \|\| ''\)\.replace\(\/\^snbweb:\/, ''\);/.test(src) && /const pend = dlPend\(et\), mine = !!pend;/.test(src) && /if \(pend\) pendApply\(f, pend\);/.test(src)
    && /if \(mine\) \{ flashSafe\(T\('studioLinkGot'\)\); f\.estOk = true; startFromForm\(\); \}/.test(src), 'gotFile: snbweb: מוסר, והטופס של ההורדה ממשיך כמו קודם');
  ok(/case 'nuweb': return T\('studioPhENuweb'\);/.test(src) && /devDl\(\) \? ' ' \+ T\('studioBgSlowApp'\) : isAndroid\(\) \? ' ' \+ T\('studioBgSlowAnd'\)/.test(src), 'הודעות: nuweb, והדרך שממשיכה ברקע באנדרואיד');
  const app = rd('app.js');
  ok(['studioPhENuweb', 'studioLinkGotNu', 'studioBgSlowApp', 'studioBgSlowAnd'].every((k) => (app.match(new RegExp('\\b' + k + ': "', 'g')) || []).length === 2), 'המחרוזות בעברית ובאנגלית');

  console.log('\nכל ' + n + ' הבדיקות עברו ✓');
})().catch((e) => { console.error(e); process.exit(1); });

// 03/11/2026 — סבב קפיצות 10: הבועה בהדר נבנתה מחדש בכל ציור, והסרגל העליון של דפי Studio נעלם לפריימים בציור במקום
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL - ' + m); } else console.log('ok - ' + m); };
const sh = R('shell.js'), st = R('studio.js'), qa = R('tools/qa-sweep.js');

// 1. הבועה בהדר — מתעדכנת במקום
ok(/setStatus\(node\) \{ statusSet\(sub, node\); \}/.test(sh), 'setStatus עובר דרך statusSet');
ok(/sub\.addEventListener\('click', \(e\) => \{\s*const f = sub\._fwd;/.test(sh), 'הנגיעה בבועה עוברת לבועה של הציור האחרון');

// DOM מינימלי לבדיקת התנהגות
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.childNodes = []; this.attrs = new Map(); this.parentNode = null; this.hidden = false; this.clicks = 0; this.text = ''; }
  get firstElementChild() { return this.childNodes[0] || null; }
  get attributes() { return [...this.attrs].map(([name, value]) => ({ name, value })); }
  hasAttribute(k) { return this.attrs.has(k); } getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); } removeAttribute(k) { this.attrs.delete(k); }
  append(...a) { for (const c of a) { if (c.parentNode) c.parentNode.childNodes.splice(c.parentNode.childNodes.indexOf(c), 1); c.parentNode = this; this.childNodes.push(c); } }
  replaceChildren(...a) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; this.append(...a); }
  set textContent(v) { this.replaceChildren(); this.text = v; }
  get innerHTML() { return this.text + this.childNodes.map((c) => c.outerHTML).join(''); }
  get outerHTML() { return '<' + this.tagName + [...this.attrs].map(([k, v]) => ' ' + k + '="' + v + '"').join('') + '>' + this.innerHTML + '</' + this.tagName + '>'; }
}
const a = sh.indexOf('export function statusSet'), b = sh.indexOf('/* מסך הכניסה של Academy');
const c = {}; vm.createContext(c); vm.runInContext(sh.slice(a, b).replace('export function', 'function') + '\nthis.statusSet = statusSet;', c);
const pill = (cls, val) => { const p = new El('button'); p.setAttribute('class', cls); const v = new El('b'); v.text = val; p.append(v); return p; };
{
  const sub = new El('div'); sub.hidden = true;
  const p1 = pill('lib-bkpill off', 'כבוי'); c.statusSet(sub, p1);
  ok(sub.firstElementChild === p1 && !sub.hidden, 'ציור ראשון — הבועה נכנסת');
  const p2 = pill('lib-bkpill off', 'כבוי'); c.statusSet(sub, p2);
  ok(sub.firstElementChild === p1 && sub.childNodes.length === 1 && sub._fwd === p2, 'אותה בועה — הצומת הקיים נשאר, הנגיעה עוברת לחדשה');
  const p3 = pill('lib-bkpill ok done', 'פעיל'); p3.setAttribute('aria-label', 'x'); c.statusSet(sub, p3);
  ok(sub.firstElementChild === p1 && p1.getAttribute('class') === 'lib-bkpill ok done' && p1.getAttribute('aria-label') === 'x' && p1.innerHTML.includes('פעיל'), 'מצב חדש — אותו צומת, מחלקות/תכונות/תוכן מהחדשה');
  const p4 = pill('lib-bkpill ok', 'פעיל'); c.statusSet(sub, p4);
  ok(p1.getAttribute('aria-label') === null && p1.getAttribute('class') === 'lib-bkpill ok', 'תכונה שירדה — יורדת גם מהקיים');
  const sp = new El('span'); c.statusSet(sub, sp);
  ok(sub.firstElementChild === sp && sub._fwd === null, 'תגית אחרת — החלפה');
  c.statusSet(sub, null); ok(sub.hidden && sub.childNodes.length === 0, 'בלי בועה — מוסתר');
}

// 2. Studio: ציור במקום בכל הדפים, חלקים זהים נשארים
ok(/const oldPg = kind === 'none' \? root\.querySelector\(':scope > \.st-page'\) : null;/.test(st), 'render(none): הדף הקיים נשמר בכל הדפים (לא רק בבית)');
ok(/const kids = pageKeep\(oldPg, /.test(st), 'הילדים עוברים דרך pageKeep');
ok(/root\.addEventListener\('click', stKeepTap, true\);/.test(st), 'מאזין הלכידה של הנגיעה בחלק שנשמר');
ok(/const KEEP_NO = 'input,textarea,select,video,audio,canvas,iframe,\[contenteditable\],\[data-live\]';/.test(st), 'לא נשמרים: עדכון חי, שדות, וידאו, קנבס');
ok(/o\._fwd = null;\s*o\.replaceWith\(f\);/.test(st), 'בנגיעה — החלק מתחלף בחדש לפני הלחיצה (הפעולה מהציור האחרון, על מה שעל המסך)');
ok(/רענון שקט במגדל/.test(qa) && /הבועה בהדר נבנתה מחדש/.test(qa), 'qa-sweep: גלאי המגדל והבועה');


// 3. גלילה פנימית בדף היוצא — מוקפאת לצילום/להעתק (scrollFlat, core)
const app = R('app.js'), core = R('core.js'), css = R('studio.css');
ok(/function scrollFlat\(root, from\)/.test(app) && /function scrollFlat\(root, from\)/.test(core), 'scrollFlat קיים (app.js ו־core.js שנוצר)');
ok(/scrollFlat\(c, el\);/.test(app), 'cubeClone: ההעתק — הגלילות הפנימיות במקום של המקור');
ok(/const unflat = scrollFlat\(root\);/.test(app) && /unflat\(\);\n    root\.classList\.remove\('cube-vt', 'cube-vt-pin', 'cube-hdr'\);/.test(app), 'cubeVTPre: מוקפא לפני הצילום, משוחזר ב־clean');
ok(/el\.style\.overflow = 'clip';/.test(app) && /k\.style\.translate = \(-x\) \+ 'px ' \+ \(-y\) \+ 'px'/.test(app), 'חיתוך + הזזה דו־ממדית (בלי שכבה), גם ב־RTL (scrollLeft שלילי)');
ok(/if \(l\._flat\) return; ui\.jobsY = l\.scrollTop;/.test(st), 'כרטיס העבודות לא שומר את ה־0 של ההקפאה');

// 4. כותרת כפולה במגדל — הקטנה רק בגלילה
/* 18/12/2026 (בקשת המשתמש): המגדל, מנהל העבודות וספריית הסרטונים עברו ל־stHead — ההדר המשותף של THE SNOWBALL
   (כמו ב־Invest ובבית), וכותרת העמוד פעם אחת מתחתיו. אין יותר סרגל ניווט עם כותרת + large, ולכן אין כותרת כפולה.
   ה־coll נשאר בנתיב שבלי ההדר המשותף (stHead) ובעמוד התור — ושם הכלל ב־CSS עדיין נבדק למטה */
ok(/function stHead\(p, title, end\)/.test(st) && /coll: true, end \}\), large\(title\)\);/.test(st), 'stHead: ההדר המשותף, ובנתיב החלופי coll בסרגל');
ok(/stHead\(p, T\('studioTwT'\)\);/.test(st) && /stHead\(p, T\('studioActT'\), sb\);/.test(st) && /stHead\(p, T\('studioLibT'\)\);/.test(st), 'המגדל, מנהל העבודות והספרייה — ההדר המשותף');
ok(/@supports \(animation-timeline: scroll\(\)\) \{\s*\.st-nav-t\.coll \{ animation: stNavT/.test(css) && /@keyframes stNavT \{ from \{ color: transparent; \}/.test(css), 'מונע בגלילה, על הצבע (לא opacity — בלי שכבה)');

/* 18/12/2026 (בקשת המשתמש): ההדר לא נכנס לקובייה — שם מעבר משלו מוציא אותו מקבוצת ה־root, כמו ב־Invest
   (שם הקובייה מסובבת רק את .tabpage). cube-hdr נוסף לפני הצילום של היוצא, ויורד ב־clean (נבדק למעלה) */
const base = R('styles.css');
/* 18/12/2026 — "למה הצבע של הרקע של ההדר משתנה בזמן הגלילה של העמודים": הפאות נחתכות באזור ההדר, ומבעד לזכוכית
   השקופה נחשף הרקע של ‎::view-transition. בלי ‎--gl-ambient הגוון קפץ באמצע התנועה (Studio 13, Academy 15 יחידות;
   Invest 1). עם הזוהר — Studio 1, Academy 4. וזכוכית ההדר אחת לשלוש האפליקציות (הייתה רק ב‎-invest-glass). */
ok(/\.cube-vt::view-transition \{ background: var\(--gl-ambient\), var\(--bg\); \}/.test(base),
  'רקע המעבר נושא את הזוהר בגוון האפליקציה — הגוון מאחורי ההדר לא קופץ');
ok(/\.appbar::before \{[\s\S]{0,700}?background: color-mix\(in srgb, var\(--bg\) 72%, transparent\);[\s\S]{0,80}?backdrop-filter: blur\(14px\) saturate\(1\.5\)/.test(base),
  'זכוכית ההדר בבסיס — 72% וטשטוש 14px, זהה לשלוש האפליקציות');
ok(!/\.appbar::before \{[^}]*backdrop-filter/.test(R('invest-glass.css')),
  'invest-glass כבר לא דורס את זכוכית ההדר (מקור אמת אחד)');
ok(/root\.classList\.add\('cube-hdr'\);[\s\S]{0,420}?g\.vt = root\.startViewTransition/.test(app)
  && /--cube-hdr-h[\s\S]{0,420}?g\.vt = root\.startViewTransition/.test(app), 'cube-hdr ו־--cube-hdr-h נוספים לפני הצילום של היוצא');
ok(/\.cube-hdr \.appbar \{ view-transition-name: snb-hdr; \}/.test(base), 'ההדר מקבל שם מעבר משלו');
ok(/\.cube-ghost \.appbar, html\[data-lib-vt\] \.appbar \{ view-transition-name: none; \}/.test(base), 'ההעתק ומעבר עמודי המשנה — בלי השם (שם כפול מבטל מעבר)');
ok(/\.cube-vt::view-transition-group\(snb-hdr\) \{ animation: cube-vt-keep 20s linear; transform: none !important; \}/.test(base), 'קבוצת ההדר — בלי אנימציה ובלי תזוזה');
ok(!/view-transition-name: lib-root;[^\n]*\n/.test(R('library.css').split('html[data-lib-vt] .lib-root')[0]), 'lib-root: השם רק תחת data-lib-vt (אחרת הקובייה הופכת להצלבה)');
ok(/html\[data-lib-vt\] \.lib-root \{ view-transition-name: lib-root; \}/.test(R('library.css')), 'lib-root: השם נשמר למעבר של עמודי המשנה');

/* 18/12/2026: כל פריט שיצא מרשימת החוגה — מוסתר. בלי זה dialPaint לא נוגע בו והוא נשאר במרכז, מעל הפריט הפעיל */
ok(/for \(const b of dialNav\.querySelectorAll\('\.tab'\)\) \{ const on = keys\.includes\(b\.dataset\.tab\); if \(b\.hidden !== !on\) b\.hidden = !on; \}/.test(st), 'החוגה: פריט שאינו ברשימה — מוסתר');


// 5. אנדרואיד — פתיחה מהתפריט: מסך פתיחה אחד בגודל אחד, וה־TWA נכנס בלי אנימציה
const kt = R('android/app/src/main/java/io/github/yishaiguedj1/snowball/MainActivity.kt'), v31 = R('android/app/src/main/res/values-v31/styles.xml'), v0 = R('android/app/src/main/res/values/styles.xml');
ok(/private fun noAnim\(\) \{ overridePendingTransition\(0, 0\) \}/.test(kt) && /\{ launched = true; noAnim\(\);/.test(kt) && /startActivity\(Intent\(intent\)\.setFlags[^\n]*\n\s*noAnim\(\)\n\s*return true/.test(kt), 'ה־TWA וההפעלה מחדש במשימה שלנו — בלי אנימציית מעבר');
ok(/setImageResource\(R\.mipmap\.ic_launcher_foreground\); scaleType = ImageView\.ScaleType\.CENTER/.test(kt) && /ImageView\.ScaleType\.CENTER, null, 200/.test(kt) && !/dp\(180\)/.test(kt), 'הלוגו של המעטפת = הלוגו של מסך הפתיחה שעובר ל־Chrome (CENTER, גודל טבעי)');
ok(/windowSplashScreenAnimatedIcon">@android:color\/transparent/.test(v31) && /windowSplashScreenBackground">@color\/splash_bg/.test(v31), 'אנדרואיד 12+: מסך הפתיחה של המערכת — רק הרקע');
const items = (x) => (x.match(/<style name="SplashTheme"[\s\S]*?<\/style>/) || [''])[0].match(/name="android:[^"]+">[^<]+/g) || [];
ok(items(v0).every((i) => items(v31).includes(i)), 'values-v31 כולל את כל הערכים של SplashTheme הרגיל');

console.log(n - bad + '/' + n + ' passed');
process.exit(bad ? 1 : 0);

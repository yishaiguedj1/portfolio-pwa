// 5/12/2026 (בקשת המשתמש): "המשך צפייה" — "המשך מ־14:28" או "מההתחלה", גם אחרי יציאה מהסרטון/מהאפליקציה וממכשיר אחר.
// 1. normWpo / WPO_MAX_SEC זהים בטלפון ובשרתון. 2. ההחלטות: מתי להציע, מה נשמר בסוף, איזו נקודה חדשה יותר, הגבלת הרשימה.
// 3. החיבורים: הנגן (הכרטיס), דף הצפייה וספריית הסרטונים, השרתון, keepalive. הרצה: node tests/studio-wpos.test.js
// (הפעולה בשרתון עצמה — בלוק 7ב ב־studio-url.test.js)
const fs = require('fs');
const path = require('path');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const st = fs.readFileSync(path.join(root, 'studio.js'), 'utf8');
const pl = fs.readFileSync(path.join(root, 'studioplay.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'studio.css'), 'utf8');
const net = fs.readFileSync(path.join(root, 'studionet.js'), 'utf8');
const api = fs.readFileSync(path.join(root, 'ibkr-proxy/api/studio.js'), 'utf8');
const S = require(path.join(root, 'ibkr-proxy/lib/studio.js'));

/* 1 */
const grab = (src, name) => { const a = src.indexOf('export function ' + name + '('); return src.slice(a, src.indexOf('\n}\n', a) + 2).replace(/^export /, ''); };
const consts = st.match(/export const WPOS_MAX = [^;]*;/)[0].replace('export ', '');
ok(+st.match(/export const WPO_MAX_SEC = ([^;]*);/)[1].split('*').reduce((a, x) => a * +x, 1) === S.WPO_MAX_SEC, 'WPO_MAX_SEC זהה בטלפון ובשרתון');
// eslint-disable-next-line no-new-func
const P = new Function('WPO_MAX_SEC', 'JOB_RE', consts + 'const WPOS_KEY_RE = ' + st.match(/const WPOS_KEY_RE = ([^;]*);/)[1] + ';'
  + ['normWpo', 'normWpos', 'wposPick', 'resumeOffer', 'wposAt'].map((x) => grab(st, x)).join('\n')
  + 'return { normWpo, normWpos, wposPick, resumeOffer, wposAt, WPOS_MAX, WPOS_MIN };')(S.WPO_MAX_SEC, /^j[A-Za-z0-9_-]{20}$/);
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
let same = true;
for (let i = 0; i < 500; i++) {
  const o = rnd() < 0.05 ? pick([null, 1, 'x', [], {}]) : { t: pick([0, 5, 868.7, -1, 'x', 1e9, '12', undefined, 3600]), d: pick([0, 1, 1800, 3600.9, S.WPO_MAX_SEC + 1, 'z', 900]), at: pick([0, 1, Date.now(), -5, 'q', 1.9]) };
  if (JSON.stringify(P.normWpo(o)) !== JSON.stringify(S.normWpo(o))) { same = false; console.error(JSON.stringify(o)); break; }
}
ok(same, 'normWpo זהה בטלפון ובשרתון (500 קלטים אקראיים)');
ok(S.JSON_FIELDS.includes('wpo'), 'wpo = שדה JSON במסמך העבודה');

/* 2 */
const w = (t, d, at = 1) => ({ t, d, at });
ok(P.resumeOffer(w(868, 1800)) === 868, '14:28 מתוך 30 דקות — מציעים להמשיך');
ok(P.resumeOffer(w(10, 1800)) === 0 && P.resumeOffer(w(0, 1800)) === 0, 'כמעט לא התחלת — מההתחלה בלי לשאול');
ok(P.resumeOffer(w(1790, 1800)) === 0 && P.resumeOffer(w(1720, 1800)) === 0, 'סיימת (95% / 20 שנ׳ אחרונות) — מההתחלה בלי לשאול');
ok(P.resumeOffer(null) === 0 && P.resumeOffer(w(5, 3)) === 0, 'בלי נקודה / נקודה לא תקינה — אין הצעה');
ok(P.wposAt(868.4, 1800, 7).t === 868 && P.wposAt(1795, 1800, 7).t === 0 && P.wposAt(5, NaN, 7) === null && P.wposAt(5, Infinity, 7) === null, 'השמירה: השנייה; בסוף — 0; בלי אורך — כלום');
ok(P.wposPick(w(100, 900, 5), w(300, 900, 9)).t === 300 && P.wposPick(w(100, 900, 9), w(300, 900, 5)).t === 100, 'החדשה מבין הטלפון והשרתון (מכשיר אחר) קובעת');
ok(P.wposPick(null, w(300, 900, 9)).t === 300 && P.wposPick(w(1, 9, 2), 'x').t === 1 && P.wposPick(null, null) === null, 'רק צד אחד — הוא');
const many = {}; for (let i = 0; i < P.WPOS_MAX + 30; i++) many['j' + String(i).padStart(20, '0')] = w(20, 900, 1000 + i);
many['bad key!'] = w(20, 900, 9e12); many['L:abcdefgh'] = w(30, 900, 9e12);
const nm = P.normWpos(many), keys = Object.keys(nm);
ok(keys.length === P.WPOS_MAX && nm['L:abcdefgh'] && !nm['bad key!'] && !nm['j' + '0'.padStart(20, '0')], 'הרשימה בטלפון: עד WPOS_MAX האחרונות, מפתחות תקינים בלבד (עבודה / L:פריט בספרייה)');

/* 3 */
ok(/const rsmT = Number\(opts\.resume\) > 0/.test(pl) && /T\('studioPlRsmGo', \{ t: fmtT\(rsmT\) \}\)/.test(pl) && /T\('studioPlRsmStart'\)/.test(pl), 'הנגן: "המשך מ־…" ו"מההתחלה" רק כשהדף ביקש (opts.resume)');
ok(/v\.addEventListener\('play', \(\) => \{\n\s+if \(rsm\) rsmGo\(true, false\);/.test(pl), 'ניגון בלי לבחור (מקש / לחיצה ארוכה) — ממשיכים מהנקודה');
ok((pl.match(/if \(rsm\) rsmGo\(false, false, \w+\)/g) || []).length === 3, 'קפיצה / גרירה / פרק לפני הבחירה — המקום שבחרת, לא ההמשך');
ok(/v\.addEventListener\('loadedmetadata', once\)/.test(pl), 'המשך לפני שהסרטון נטען — הקפיצה אחרי loadedmetadata');
ok(/\.st-pl\.rsm \.st-pl-mid \{ visibility: hidden; \}/.test(css) && /\.st-pl-rb\.go \{/.test(css), 'עיצוב: הכרטיס במקום כפתורי האמצע');
ok((st.match(/resume: resumeOffer\(wposOf\(rec\.id\)\)/g) || []).length === 2 && (st.match(/wposTrack\(rec\.id, me\.ctl\.video\)/g) || []).length === 2, 'דף הצפייה: שני הנגנים (קובץ מהטלפון / מהענן) — מציעים ושומרים');
ok(/resume: rs,\n\s+ladder, alt, pq: store\.settings\.pq, onPq: pqSave, onWhy: [^\n]+ \}\);\n    me\.wp = wposTrack\(wposKeyLib\(it\), me\.ctl\.video\);/.test(st) && /if \(!rs\) \{ try \{ me\.ctl\.play\(\); \}/.test(st), 'ספריית הסרטונים: אותה נקודה כמו העבודה; יש ממה להמשיך — קודם הבחירה, בלי ניגון אוטומטי');
ok(/function lpStop\(\) \{ if \(lp && lp\.wp\) \{ lp\.wp\(\);/.test(st), 'יציאה מנגן הספרייה — הנקודה נשמרת');
ok(/watchers\.add\(w\);[\s\S]{0,40}let done = false;[\s\S]{0,400}flush\(true\);/.test(st.slice(st.indexOf('export function wposTrack'))), 'ירידה לרקע / pagehide (watchFlush) וסגירה — שומרים ושולחים');
ok(/const onPlaying = \(\) => \{ on = true;/.test(st) && /if \(!on\) return null;/.test(st), 'רק אחרי ניגון אמיתי — פתיחה וסגירה לא דורסות');
ok(/wpo: normWpo\(s\.wpo\)/.test(st) && /wpos: normWpos\(src\.wpos\)/.test(st), 'הטלפון שומר את הנקודה מהשרתון ואת הרשימה שלו');
ok(/op === 'wpos' \? \{ keepalive: true \}/.test(net), 'wpos עם keepalive (נשלח גם כשהדף נסגר)');
ok(/if \(op === 'wpos'\) \{[\s\S]{0,400}limited\('wp:' \+ uid, 20\)[\s\S]{0,200}S\.normWpo\(\{ t: body\.t, d: body\.d, at: now \}\)/.test(api), 'השרתון: מגבלת קצב, רק מספרים, at מהשרת');
ok(!/net\.api\('wpos'[^)]*\b(name|title|text|url)\b/.test(st), 'לשרתון רק מספרים — בלי שם או כתובת');

console.log('\nכל ' + n + ' הבדיקות עברו ✓');

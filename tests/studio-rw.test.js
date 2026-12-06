// 6/12/2026 (גל 3 של מנהל העבודות — docs/studio-scheduler-research.md 4.7): השלב הכבד מחכה לתורו במנהל המשאבים של השרת,
// או חולק את השרת. העובד מדווח rw (translator/job.py — rm_vt), השרתון מנרמל (normRw) ושומר ב־prog, והטלפון מציג שורה
// ("ממתינה לתורה ביישור (1 לפניה)" / "יישור · חולקת את השרת עם 2 עבודות") במקום "ממתינה לזיכרון".
// הרצה: node tests/studio-rw.test.js
const fs = require('fs');
const path = require('path');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const S = require(path.join(root, 'ibkr-proxy/lib/studio.js'));

// השרתון — נרמול
ok(JSON.stringify(S.normRw({ w: 'q', k: 'al', q: 2, h: 3 })) === '{"w":"q","k":"al","q":2,"h":3}', 'תור: מקום וכמה בשלב כבד');
ok(JSON.stringify(S.normRw({ w: 's', k: 'asr', n: 2.4 })) === '{"w":"s","k":"asr","n":2}', 'שיתוף: מספר שלם');
ok(S.normRw({ w: 's', k: 'asr', n: 0 }) === null && S.normRw(0) === null && S.normRw({ w: 'q', k: '<b>', q: 1 }) === null && S.normRw('x') === null,
  'לבד / 0 / קוד לא מוכר — אין');
ok(S.normRw({ w: 'q', k: 'rd', q: 1e9, h: -4 }).q === 99 && S.normRw({ w: 'q', k: 'rd', q: 1e9, h: -4 }).h === 0, 'גבולות');

// השרתון — applyReport
const t0 = 1e12;
let job = { id: 'j1', kind: 'tr', state: 'running', prog: { st: 'al', p: 0.1, stg: { al: { s: t0, e: 0, a: 0 } } } };
let r = S.applyReport(job, { st: 'al', p: 0.1, rw: { w: 'q', k: 'al', q: 1, h: 2 } }, t0 + 1000);
ok(r.prog.rw && r.prog.rw.q === 1, 'נשמר ב־prog');
job = Object.assign({}, job, { prog: r.prog });
r = S.applyReport(job, { st: 'al', p: 0.2 }, t0 + 2000);
ok(r.prog.rw && r.prog.rw.q === 1, 'דיווח בלי rw — לא נוגע');
r = S.applyReport(job, { st: 'al', p: 0.3, rw: 0 }, t0 + 3000);
ok(!('rw' in r.prog), 'rw=0 — נמחק');
r = S.applyReport(job, { done: true }, t0 + 4000);
ok(!('rw' in r.prog), 'סיום — נמחק');
r = S.applyReport(job, { fail: true, err: 'worker_oom' }, t0 + 4000);
ok(!('rw' in r.prog), 'כשל — נמחק');

// אותם קודים בשלושת המקומות (טלפון ↔ שרתון ↔ עובד)
const st = fs.readFileSync(path.join(root, 'studio.js'), 'utf8');
const m = st.match(/const RW_K = (\[[^\]]*\]);/);
ok(m && JSON.stringify(eval(m[1])) === JSON.stringify(S.RW_K), 'RW_K זהה בטלפון ובשרתון');
const jp = fs.readFileSync(path.join(root, 'translator/job.py'), 'utf8');
const km = jp.match(/RM_KIND = \{([\s\S]*?)\}/);
const vals = new Set([...km[1].matchAll(/: '([a-z]+)'/g)].map((x) => x[1]).concat(['x']));
ok(km && [...vals].sort().join() === [...S.RW_K].sort().join(), 'RM_KIND בעובד ⊆ RW_K (ו־x לשלב כבד אחר)');

// הטלפון — השורה
const fn = st.match(/function rwLine\(rec\) \{[\s\S]*?\n\}/)[0];
const he = { studioRwQ0: 'ממתינה לתורה ב{s} — הבאה בתור', studioRwQ: 'ממתינה לתורה ב{s} ({n} לפניה)', studioRwS1: '{s} · חולקת את השרת עם עבודה נוספת',
  studioRwS: '{s} · חולקת את השרת עם {n} עבודות', studioRwKal: 'יישור', studioRwKasr: 'תמלול' };
const T = (k, p) => (he[k] || k).replace(/\{(\w+)\}/g, (_, x) => p[x]);
const rwLine = new Function('T', 'RW_K', fn + '; return rwLine;')(T, S.RW_K);
const rec = (rw) => ({ srv: { prog: { rw } } });
ok(rwLine(rec({ w: 'q', k: 'al', q: 1, h: 2 })) === 'ממתינה לתורה ביישור — הבאה בתור', 'ראשונה בתור');
ok(rwLine(rec({ w: 'q', k: 'al', q: 3, h: 2 })) === 'ממתינה לתורה ביישור (2 לפניה)', 'שתיים לפניה');
ok(rwLine(rec({ w: 's', k: 'asr', n: 1 })) === 'תמלול · חולקת את השרת עם עבודה נוספת', 'עם עוד אחת');
ok(rwLine(rec({ w: 's', k: 'asr', n: 3 })) === 'תמלול · חולקת את השרת עם 3 עבודות', 'עם שלוש');
ok(rwLine(rec(null)) === '' && rwLine({}) === '' && rwLine(rec({ w: 'q', k: 'zz', q: 1 })) === '', 'בלי — ריק');
ok(/if \(ph === 'running' && rwLine\(rec\)\) return rwLine\(rec\);\n  if \(ph === 'running'\) return/.test(st), 'בשורת "רצה" — לפני ההודעה של העובד');

// המחרוזות — בעברית ובאנגלית, לכל קוד
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
for (const k of ['studioRwQ0', 'studioRwQ', 'studioRwS1', 'studioRwS'].concat(S.RW_K.map((x) => 'studioRwK' + x))) {
  ok((app.match(new RegExp('\\b' + k + ': "', 'g')) || []).length === 2, 'מחרוזת ' + k + ' בעברית ובאנגלית');
}
console.log(n + ' בדיקות עברו');

/* 20/12/2026: חלוקות דיבידנד ציבוריות מהשרתון (op:'divs' ב־ibkr-proxy/api/history.js) — למניה
   שנוספה ידנית לפי עסקאות. הרצה: node tests/divs-api.test.js
   אין כאן שום מידע של המשתמש: ex-date וסכום למניה, כמו המחירים. */
const assert = require('node:assert/strict');
const path = require('node:path');

let n = 0;
const ok = (c, name) => { n++; assert(c, name); console.log('ok -', name); };
const ROOT = path.join(__dirname, '..');
const history = require(path.join(ROOT, 'ibkr-proxy/api/history.js'));
const parseDivs = history._parseDivs;

const DAY = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);
const TS = (iso, h) => Math.floor(Date.parse(iso + 'T' + (h || '14:30') + ':00Z') / 1000);
const mk = (cur, off, evs) => ({ chart: { result: [{ meta: { currency: cur, gmtoffset: off }, events: { dividends: evs } }] } });

/* ---- הפענוח ---- */
{
  // Yahoo: המפתח במפה אינו תמיד ה־ex-date (נבדק חי 20/12/2026 — ב־KO הם שונים); d.date הוא המקור
  const v = parseDivs(mk('USD', -18000, {
    '1782878400': { amount: 0.235, date: TS('2011-11-29') },
    '1797627602': { amount: 0.53, date: TS('2026-12-01') },
    '1790827200': { amount: 0.255, date: TS('2012-03-13') },
  }));
  ok(v && v.cur === 'USD' && v.d.length === 3, 'שלוש חלוקות, המטבע מה־meta');
  ok(v.d[0][0] === DAY('2011-11-29') && v.d[2][0] === DAY('2026-12-01'), 'ממוין מהישנה לחדשה, לפי d.date ולא לפי המפתח');
  ok(v.d[2][1] === 0.53, 'הסכום למניה כמו שהוא');
}
{
  // שעון קיץ/חורף: ה־ex-date הוא 09:30 בשעון הבורסה, וה־offset של ה־meta הוא של היום — חייב להישאר אותו יום
  const win = parseDivs(mk('USD', -14400, { a: { amount: 1, date: TS('2026-01-15', '14:30') } }));
  const sum = parseDivs(mk('USD', -18000, { a: { amount: 1, date: TS('2026-07-15', '13:30') } }));
  ok(win.d[0][0] === DAY('2026-01-15'), 'חלוקת חורף נקראת ביום הנכון גם עם offset של קיץ');
  ok(sum.d[0][0] === DAY('2026-07-15'), 'חלוקת קיץ נקראת ביום הנכון גם עם offset של חורף');
}
{
  const v = parseDivs(mk('ILA', 7200, { a: { amount: 81.4233, date: TS('2026-12-02', '07:00') } }));
  ok(v.cur === 'ILS' && Math.abs(v.d[0][1] - 0.814233) < 1e-9, 'מניית ת"א: אגורות → שקלים, כמו המחירים');
}
{
  const v = parseDivs(mk('USD', 0, {}));
  ok(v && Array.isArray(v.d) && v.d.length === 0, 'מניה שלא מחלקת — מערך ריק (תשובה תקפה), לא null');
  ok(parseDivs({ chart: { result: [] } }) === null && parseDivs(null) === null, 'תשובה פגומה → null (= לא הצלחנו להביא)');
  const bad = parseDivs(mk('USD', 0, { a: { amount: 0, date: TS('2026-01-01') }, b: { amount: 1, date: 0 }, c: { amount: -2, date: TS('2026-02-01') } }));
  ok(bad.d.length === 0, 'סכום אפס/שלילי או תאריך חסר — נזרק');
}

/* ---- המסלול ---- */
(async () => {
  const mkRes = () => ({ code: 0, headers: {}, body: null, out: null,
    status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; }, setHeader(k, v) { this.headers[k] = v; },
    end(b) { this.out = b; return this; }, set statusCode(c) { this.code = c; }, get statusCode() { return this.code; } });
  const call = (body, ip) => {
    const res = mkRes();
    return history({ method: 'POST', url: '/api/history', headers: { origin: 'http://localhost:8080' }, body, socket: { remoteAddress: ip } }, res).then(() => res);
  };
  let r = await call({ op: 'divs', syms: [] }, '10.1.0.1');
  ok(r.code === 400 && r.body.error === 'bad_params', 'בלי סימבולים → 400');
  r = await call({ op: 'divs', syms: Array.from({ length: 41 }, (_, i) => 'S' + i) }, '10.1.0.2');
  ok(r.code === 400, 'יותר מ־40 סימבולים → 400');
  r = await call({ op: 'divs', syms: ['not a symbol!!'] }, '10.1.0.3');
  ok(r.code === 400, 'סימבול פסול מסונן → 400');

  const res2 = mkRes();
  await history({ method: 'POST', url: '/api/history', headers: { origin: 'https://evil.example' }, body: { op: 'divs', syms: ['KO'] }, socket: { remoteAddress: '10.1.0.4' } }, res2);
  ok(res2.code === 403, 'מקור לא מאושר → 403');

  // מטמון חם: שמים תשובה מוכנה ובודקים שהיא מוגשת בלי רשת
  history._cache.set('ZZTEST|@div', { at: Date.now(), v: { cur: 'USD', d: [[DAY('2026-06-12'), 0.53]] } });
  r = await call({ op: 'divs', syms: ['zztest'] }, '10.1.0.5');
  ok(r.code === 200 && r.body.ok && r.body.data.ZZTEST && r.body.data.ZZTEST.d[0][1] === 0.53, 'סימבול מהמטמון מוגש (וקטן→גדול)');
  ok(Array.isArray(r.body.failed) && !r.body.failed.length, 'failed ריק כשהכול נמצא');
  history._cache.delete('ZZTEST|@div');

  console.log('\n' + n + ' בדיקות עברו');
})().catch((e) => { console.error(e); process.exit(1); });

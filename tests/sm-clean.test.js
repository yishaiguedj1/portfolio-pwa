// tools/sm-clean.js — הניקוי החד־פעמי של זיכרון הסדרה (בדיקת העומק, המלצה 2, 4/12/2026). R2 מדומה, שמות בדויים בלבד.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fakeR2, ENV } = require('./_r2fake');
const S = require('../ibkr-proxy/lib/studio.js');
const { run } = require('../tools/sm-clean.js');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok - ' : 'FAIL - ') + m); if (!c) fails++; };

(async () => {
  const R = fakeR2();
  const env = Object.assign({}, ENV, { R2_JURISDICTION: 'eu' });
  const dirty = { v: 1, s: { 'fake show': { n: 'Fake Show', at: 1, ep: 2, done: [], x: [], gl: [['Pell', 'פל']],
    ch: [['ג׳ון', 'm', '', 2, 2, 0], ["ג'ון סמית", 'f', '', 1, 1, 0], ['נעמה או דנה', 'f', '', 1, 1, 0]] } } };
  const clean = { v: 1, s: { 'other show': { n: 'Other Show', at: 1, ep: 1, done: [], x: [], gl: [['Lumo', 'לומו', 1, 1, 0]], ch: [['רות', 'f', '', 1, 1, 0]] } } };
  R.objs.set('sm/userAAAA0001.json', Buffer.from(JSON.stringify(dirty)));
  R.objs.set('sm/userBBBB0002.json', Buffer.from(JSON.stringify(clean)));
  // 5/12/2026 (ייצור: "דולגו 1 (412, 412, 412)"): JSON — Cloudflare דוחס ומחזיר ETag חלש, אלא אם הקריאה ביקשה identity
  for (const k of ['sm/userAAAA0001.json', 'sm/userBBBB0002.json']) R.meta.set(k, { type: 'application/json', am: {} });
  {
    const R2 = require('../ibkr-proxy/lib/r2.js'), c = R2.config(env);
    let weak = '';   // בלי identity (כמו fetch רגיל) — הדמה מחזיר ETag חלש, כמו Cloudflare
    const gz = { fetch: async (u, o = {}) => { const h = Object.assign({}, o.headers); delete h['accept-encoding']; const x = await R.deps.fetch(u, Object.assign({}, o, { headers: h })); weak = x.headers.get('etag') || ''; return x; }, now: R.deps.now };
    await R2.getCond(c, gz, 'sm/userBBBB0002.json');
    const g = await R2.getCond(c, R.deps, 'sm/userBBBB0002.json');
    const put = await R2.putCond(c, R.deps, 'sm/userBBBB0002.json', g.buf, { type: 'application/json', ifMatch: 'W/"' + g.etag + '"' });
    ok(/^W\//.test(weak) && !/W\//.test(g.etag) && put.status === 200, 'ETag חזק בקריאה (identity) ו־W/ מנורמל ב־If-Match — הכתיבה המותנית עוברת');
  }
  const before = Buffer.from(R.objs.get('sm/userAAAA0001.json'));
  const lines = [];
  const log = (s) => lines.push(s);

  let r = await run({ env, deps: R.deps, log });
  ok(r.files === 2 && r.changed === 1 && r.written === 0, 'ברירת המחדל = הרצת ניסיון: מונה, לא כותב');
  ok(R.objs.get('sm/userAAAA0001.json').equals(before) && ![...R.objs.keys()].some((k) => k.startsWith('smbak/')), 'הרצת ניסיון — שום קובץ לא השתנה, אין גיבוי');
  const txt = lines.join('\n');
  ok(!/[א-ת]{2,}\s?(?:סמית|דנה|נעמה)|ג׳ון|Pell|userAAAA0001/.test(txt) && /user…/.test(txt), 'הפלט — מספרים בלבד: בלי שמות ומזהה מוסווה');
  ok(r.tot.drop === 1 && r.tot.merge === 1 && r.tot.unsure === 1, 'המונים בסה״כ');

  const bdir = fs.mkdtempSync(path.join(os.tmpdir(), 'smc-test-'));
  r = await run({ env, deps: R.deps, log, write: true, backupDir: bdir, stamp: '20261204T120000' });
  ok(r.written === 1 && r.skipped === 0, '--write — כותב רק את מה שמשתנה');
  ok(R.objs.get('smbak/20261204T120000/userAAAA0001.json').equals(before) && !R.objs.has('smbak/20261204T120000/userBBBB0002.json'), 'גיבוי בדלי לפני הכתיבה');
  ok(fs.readFileSync(path.join(bdir, 'userAAAA0001.json')).equals(before) && (fs.statSync(path.join(bdir, 'userAAAA0001.json')).mode & 0o777) === 0o600, 'גיבוי מקומי (600)');
  const now = S.smParse(R.objs.get('sm/userAAAA0001.json').toString()).s['fake show'];
  ok(now.ch.length === 1 && now.ch[0][3] === 3 && now.ch[0][5] === S.SM_UNSURE, 'הקובץ אחרי — מוזג, n מצטבר, מגדר סותר → לא ודאי');
  r = await run({ env, deps: R.deps, log });
  ok(r.changed === 0, 'ריצה שנייה — אין מה לנקות');

  // 4/12/2026 (ייצור: "נכתבו 0, דולגו 1"): R2 דוחה את הכתיבה הראשונה (429) — המתנה וניסיון חוזר, והגיבוי בלי CopyObject
  R.objs.set('sm/userAAAA0001.json', Buffer.from(JSON.stringify(dirty)));
  let n429 = 0, copies = 0;
  const f0 = R.deps.fetch, sleeps = [];
  const dep = (hook) => ({ fetch: async (u, o = {}) => {
    if ((o.headers || {})['x-amz-copy-source']) copies++;
    const x = hook(String(u), o); if (x) return x;
    return f0(u, o);
  }, now: R.deps.now, sleep: async (ms) => { sleeps.push(ms); } });
  const isPut = (u, o) => (o.method || 'GET') === 'PUT' && u.includes('/sm/userAAAA0001.json');
  r = await run({ env, deps: dep((u, o) => (isPut(u, o) && n429++ < 1 ? new Response('', { status: 429 }) : null)), log, write: true, backupDir: bdir, stamp: '20261204T140000' });
  ok(r.written === 1 && r.skipped === 0 && sleeps[0] === 1100 && copies === 0, '429 — המתנה של שנייה וניסיון חוזר; הגיבוי בלי העתקה (CopyObject)');
  ok(R.objs.get('smbak/20261204T140000/userAAAA0001.json').toString() === JSON.stringify(dirty), 'הגיבוי = הבתים שנקראו');

  // If-Match: הקובץ השתנה בין הקריאה לכתיבה → קוראים ומנקים מחדש (כמו smUpdate), ולא דורסים את השינוי
  R.objs.set('sm/userAAAA0001.json', Buffer.from(JSON.stringify(dirty)));
  const bumped = JSON.parse(JSON.stringify(dirty));
  bumped.s['fake show'].ch.push(['רות', 'f', '', 1, 1, 0]);
  let bump = false;
  r = await run({ env, deps: dep((u, o) => { if (!bump && isPut(u, o)) { bump = true; R.objs.set('sm/userAAAA0001.json', Buffer.from(JSON.stringify(bumped))); } return null; }), log, write: true, backupDir: bdir, stamp: '20261204T130000' });
  const after = S.smParse(R.objs.get('sm/userAAAA0001.json').toString()).s['fake show'];
  ok(r.written === 1 && after.ch.some((c) => c[0] === 'רות') && after.ch.length === 2, 'If-Match — שינוי שנכתב בינתיים נשמר, והקובץ נוקה מחדש');

  // דחייה קבועה — 3 ניסיונות, לא נכתב, והקוד מדווח
  R.objs.set('sm/userAAAA0001.json', Buffer.from(JSON.stringify(dirty)));
  r = await run({ env, deps: dep((u, o) => (isPut(u, o) ? new Response('', { status: 412 }) : null)), log, write: true, backupDir: bdir, stamp: '20261204T150000' });
  ok(r.written === 0 && r.skipped === 1 && r.codes.join() === '412,412,412' && R.objs.get('sm/userAAAA0001.json').toString() === JSON.stringify(dirty), 'דחייה קבועה — לא נכתב, והקודים מדווחים');
  fs.rmSync(bdir, { recursive: true, force: true });
  if (fails) process.exit(1);
})().catch((e) => { console.log('FAIL - ' + e.stack); process.exit(1); });

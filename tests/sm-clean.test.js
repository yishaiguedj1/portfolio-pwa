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

  // If-Match: הקובץ השתנה בין הקריאה לכתיבה → לא נדרס
  R.objs.set('sm/userAAAA0001.json', Buffer.from(JSON.stringify(dirty)));
  const f0 = R.deps.fetch;
  let bumped = false;
  const deps = { fetch: async (u, o = {}) => {
    if (!bumped && (o.method || 'GET') === 'PUT' && String(u).includes('sm/userAAAA0001.json') && !(o.headers || {})['x-amz-copy-source']) {
      bumped = true; R.objs.set('sm/userAAAA0001.json', Buffer.from(JSON.stringify(dirty) + ' '));
    }
    return f0(u, o);
  }, now: R.deps.now };
  r = await run({ env, deps, log, write: true, backupDir: bdir, stamp: '20261204T130000' });
  ok(r.written === 0 && r.skipped === 1 && R.objs.get('sm/userAAAA0001.json').toString().endsWith(' '), 'If-Match — קובץ שהשתנה בינתיים לא נדרס');
  fs.rmSync(bdir, { recursive: true, force: true });
  if (fails) process.exit(1);
})().catch((e) => { console.log('FAIL - ' + e.stack); process.exit(1); });

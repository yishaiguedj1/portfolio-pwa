/* משפחת המכשיר — Studio Browser ו־Studio DM בחיבור המשותף (7/12/2026, ibkr-proxy/lib/session.js: hand / nat / nwho / nout).
   בלי רשת: חשבון שירות שנוצר כאן, Firestore מדומה שמכבד updateMask (vs ו־dv.d<מזהה>), אסימון Firebase מדומה. */
'use strict';
const crypto = require('crypto');
const path = require('path');

let n = 0, bad = 0;
const ok = (c, m) => { n++; if (c) console.log('ok - ' + m); else { bad++; console.log('FAIL - ' + m); } };

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA = { type: 'service_account', client_email: 'sa@yishaiguedj1-c786e.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
process.env.GDRIVE_SA_KEY = JSON.stringify(SA);
process.env.FIREBASE_PROJECT_ID = 'yishaiguedj1-c786e';
delete process.env.SNB_SESSION_ENV;
delete process.env.SNB_SESSION_KEY;
process.env.SNB_ACC = 'off';

const S = require(path.join(__dirname, '..', 'ibkr-proxy', 'lib', 'session.js'));
const unb64 = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

let NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const sec = () => Math.floor(NOW / 1000);
const docs = new Map();   // uid → fields
let writes = 0;
const fakeFetch = async (url, init = {}) => {
  if (/documents\/sessDev\//.test(url)) return { status: (init.method || 'GET') === 'PATCH' ? 200 : 404, json: async () => ({}) };   // רשומת המכשיר — tests/session-link.test.js
  const m = /documents\/sessions\/([^?]+)(?:\?updateMask\.fieldPaths=(.+))?$/.exec(url);
  if (!m) return { status: 404, json: async () => ({}) };
  if ((init.method || 'GET') === 'PATCH') {
    writes++;
    const f = JSON.parse(init.body).fields, cur = docs.get(m[1]) || {};
    const pth = decodeURIComponent(m[2] || '');
    if (pth === 'vs') cur.vs = f.vs;
    else if (/^dv\.d[0-9a-f]{32}$/.test(pth)) {
      const k = pth.slice(3);
      cur.dv = cur.dv || { mapValue: { fields: {} } };
      cur.dv.mapValue.fields[k] = f.dv.mapValue.fields[k];
    } else throw new Error('updateMask לא צפוי: ' + pth);
    docs.set(m[1], cur);
    return { status: 200, json: async () => ({}) };
  }
  if (!docs.has(m[1])) return { status: 404, json: async () => ({}) };
  return { status: 200, json: async () => ({ fields: JSON.parse(JSON.stringify(docs.get(m[1]))) }) };
};
const TOK = {
  u1: () => ({ uid: 'u1', authTime: sec() - 10, provider: 'google.com' }),
  u2: () => ({ uid: 'u2', authTime: sec() - 10, provider: 'google.com' }),
};
const H = S.makeHandler({ fetch: fakeFetch, now: () => NOW, token: async () => 'tk',
  verify: async (t) => { if (!TOK[t]) throw new Error('bad_token'); return TOK[t](); }, env: process.env });

let ipN = 0;
const jar = {};   // הדפדפן במכשיר: שתי העוגיות
function take(r) {
  const sc = r.h['set-cookie'];
  for (const c of [].concat(sc || [])) {
    const m = /^([^=]+)=([^;]*);.*Max-Age=(\d+)/.exec(c);
    if (!m) continue;
    if (m[3] === '0' || !m[2]) delete jar[m[1]]; else jar[m[1]] = m[2];
  }
}
async function call(origin, body, opt = {}) {
  const headers = { 'x-forwarded-for': '10.1.0.' + (++ipN % 250) };
  if (origin) headers.origin = origin;
  if (opt.jar !== false && origin) headers.cookie = Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ');
  const res = { code: 0, h: {}, body: null, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, getHeader(k) { return this.h[k.toLowerCase()]; },
    status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; }, end() { return this; } };
  await H({ method: 'POST', headers, body }, res);
  if (origin && opt.jar !== false) take(res);
  return res;
}
const ST = 'https://studio.thesnowball.app', INV = 'https://invest.thesnowball.app';
const tick = (s) => { NOW += s * 1000; S._reset(); };   // מטמון ריק — כמו מופע אחר / אחרי 30 שנ׳

(async () => {
  /* 1. hand — רק עם חיבור */
  let r = await call(ST, { op: 'hand', to: 'browser' });
  ok(r.code === 200 && r.body.s === 0 && !r.body.c, 'hand בלי עוגייה → s:0, בלי קוד');
  r = await call(ST, { op: 'hand', to: 'chrome' });
  ok(r.code === 400, 'hand לאפליקציה לא מוכרת → 400');
  /* הקשחה (12/12/2026): hand רק מהדף של Studio */
  for (const o of [INV, 'https://academy.thesnowball.app', 'https://account.thesnowball.app', 'https://admin.thesnowball.app', 'https://thesnowball.app'])
    ok((await call(o, { op: 'hand', to: 'browser' }, { jar: false })).code === 403, 'hand ממקור שאינו Studio → 403 (' + o.replace('https://', '') + ')');

  r = await call(ST, { op: 'login', idToken: 'u1' });
  ok(r.code === 200 && jar[S.COOKIE] && !jar[S.DEV_COOKIE], 'login רגיל: עוגייה אחת — עוד אין משפחת מכשיר');
  const w0 = writes;
  r = await call(ST, { op: 'logout' });
  ok(writes === w0 && !jar[S.COOKIE], 'התנתקות בלי אפליקציה נייטיב — בלי כתיבה (כמו היום)');
  await call(ST, { op: 'login', idToken: 'u1' });

  r = await call(ST, { op: 'hand', to: 'browser' });
  ok(r.code === 200 && r.body.s === 1 && /^h1\./.test(r.body.c), 'hand עם חיבור → קוד');
  ok(Array.isArray(r.h['set-cookie']) && jar[S.DEV_COOKIE] && JSON.parse(unb64(jar[S.COOKIE].split('.')[1])).d, 'hand: העוגייה מקבלת d, ונוצרת עוגיית מכשיר');
  ok(r.h['set-cookie'].every((c) => /HttpOnly; Secure; SameSite=Strict/.test(c)), 'שתי העוגיות HttpOnly/Secure/Strict');
  const D = JSON.parse(unb64(jar[S.COOKIE].split('.')[1])).d;
  const codeB = r.body.c;

  /* 2. nat */
  r = await call(ST, { op: 'nat', a: 'browser', c: codeB });
  ok(r.code === 400 && r.body.error === 'bad_op', 'nat עם Origin של דפדפן — לא מגיע לפעולות הנייטיב');
  r = await call('', { op: 'nat', a: 'dm', c: codeB });
  ok(r.code === 401, 'קוד של הדפדפן לא תקף ל־DM');
  const forged = codeB.slice(0, -3) + (codeB.slice(-3) === 'AAA' ? 'BBB' : 'AAA');
  r = await call('', { op: 'nat', a: 'browser', c: forged });
  ok(r.code === 401, 'קוד מזויף → 401');
  r = await call('', { op: 'nat', a: 'browser', c: codeB });
  ok(r.code === 200 && r.body.s === 1 && r.body.u === 'u1' && /^n1\./.test(r.body.nt) && r.body.ct, 'nat: אסימון האפליקציה + טוקן מותאם');
  const ctBody = JSON.parse(unb64(r.body.ct.split('.')[1]));
  ok(ctBody.uid === 'u1' && ctBody.claims.app === 'studio', 'הטוקן המותאם: אותו חשבון, הטענה של Studio');
  let NTB = r.body.nt;
  r = await call('', { op: 'nat', a: 'browser', c: codeB });
  ok(r.code === 401, 'קוד חד־פעמי — פעם שנייה נדחה');
  r = await call(ST, { op: 'hand', to: 'dm' });
  const codeD = r.body.c;
  ok(JSON.parse(unb64(jar[S.COOKIE].split('.')[1])).d === D, 'hand שני — אותו d (משפחה אחת)');
  NOW += (S.HAND_TTL + 10) * 1000;
  r = await call('', { op: 'nat', a: 'dm', c: codeD });
  ok(r.code === 401, 'קוד שפג (יותר משתי דקות) → 401');
  r = await call(ST, { op: 'hand', to: 'dm' });
  r = await call('', { op: 'nat', a: 'dm', c: r.body.c });
  let NTD = r.body.nt;
  ok(r.body.s === 1 && NTD, 'DM מחובר');

  /* 3. nwho */
  r = await call('', { op: 'nwho', a: 'browser', nt: NTB });
  ok(r.body.s === 1 && r.body.u === 'u1' && !r.body.nt && !r.body.ct, 'nwho: מחובר, בלי חידוש ובלי טוקן מותאם כשלא ביקשו');
  r = await call('', { op: 'nwho', a: 'dm', nt: NTB });
  ok(r.body.s === 0 && r.body.bad === 1, 'אסימון של הדפדפן לא תקף ב־DM');
  r = await call('', { op: 'nwho', a: 'browser', nt: 'n1.x.y' });
  ok(r.body.s === 0 && r.body.bad === 1, 'אסימון מזויף → bad');

  /* 4. התנתקות ב־Studio (המכשיר) → שתי האפליקציות מתנתקות */
  tick(60);
  r = await call(ST, { op: 'logout' });
  ok(!jar[S.COOKIE] && jar[S.DEV_COOKIE], 'התנתקות: עוגיית החיבור נמחקת, עוגיית המכשיר נשארת');
  tick(5);
  r = await call('', { op: 'nwho', a: 'browser', nt: NTB });
  ok(r.body.s === 0 && !r.body.bad, 'הדפדפן: מנותק (האסימון נשמר)');
  r = await call('', { op: 'nwho', a: 'dm', nt: NTD });
  ok(r.body.s === 0, 'DM: מנותק');

  /* 5. מתחברים שוב באותו חשבון → חוזרות לבד */
  tick(60);
  r = await call(INV, { op: 'login', idToken: 'u1' });
  ok(JSON.parse(unb64(jar[S.COOKIE].split('.')[1])).d === D, 'כניסה חדשה במכשיר — אותה משפחה (מעוגיית המכשיר)');
  tick(5);
  r = await call('', { op: 'nwho', a: 'browser', nt: NTB });
  ok(r.body.s === 1 && r.body.u === 'u1' && r.body.nt && !r.body.sw, 'הדפדפן חזר לבד, עם אסימון חדש');
  NTB = r.body.nt;

  /* 6. מחליפים משתמש באחת האפליקציות → האפליקציות הנייטיב עוברות */
  tick(60);
  r = await call(INV, { op: 'login', idToken: 'u2' });
  tick(5);
  r = await call('', { op: 'nwho', a: 'browser', nt: NTB });
  ok(r.body.s === 1 && r.body.u === 'u2' && r.body.sw === 1 && r.body.nt && JSON.parse(unb64(r.body.ct.split('.')[1])).uid === 'u2', 'החלפת משתמש: הדפדפן עובר ל־u2 עם טוקן מותאם');
  NTB = r.body.nt;
  r = await call('', { op: 'nwho', a: 'dm', nt: NTD });
  ok(r.body.s === 1 && r.body.u === 'u2' && r.body.sw === 1, 'גם DM (שהיה מנותק) עובר ל־u2');
  NTD = r.body.nt;

  /* 7. התנתקות מהאפליקציה הנייטיב → Studio/Invest במכשיר ו־DM מתנתקים */
  tick(60);
  r = await call(ST, { op: 'who' });
  ok(r.body.s === 1 && r.body.u === 'u2', 'Studio: u2');
  tick(5);
  r = await call('', { op: 'nout', a: 'browser', nt: NTB });
  ok(r.code === 200 && r.body.ok, 'nout');
  tick(5);
  r = await call(ST, { op: 'who' });
  ok(r.body.s === 0 && r.body.lo === 1 && !jar[S.COOKIE], 'Studio במכשיר: s:0 עם lo (התנתקות מפורשת) והעוגייה נמחקת');
  r = await call('', { op: 'nwho', a: 'dm', nt: NTD });
  ok(r.body.s === 0, 'DM: מנותק');

  /* 8. מכשיר אחר לא מושפע מהתנתקות של המכשיר */
  const save = Object.assign({}, jar); for (const k of Object.keys(jar)) delete jar[k];
  await call(ST, { op: 'login', idToken: 'u2' });
  const other = Object.assign({}, jar);
  tick(60);
  r = await call(ST, { op: 'who' });
  ok(r.body.s === 1, 'מכשיר אחר (בלי משפחה) — מחובר');
  for (const k of Object.keys(jar)) delete jar[k]; Object.assign(jar, save);

  /* 9. "מכל המכשירים" מהאפליקציה */
  tick(60);
  await call(ST, { op: 'login', idToken: 'u2' });
  tick(5);
  r = await call('', { op: 'nwho', a: 'dm', nt: NTD });
  ok(r.body.s === 1 && r.body.nt, 'DM חזר אחרי כניסה');
  NTD = r.body.nt;
  tick(60);
  r = await call('', { op: 'nout', a: 'dm', nt: NTD, all: true });
  ok(r.body.ok, 'nout all');
  tick(5);
  for (const k of Object.keys(jar)) delete jar[k]; Object.assign(jar, other);
  r = await call(ST, { op: 'who' });
  ok(r.body.s === 0, 'all: גם המכשיר האחר מתנתק');

  /* 10. גודל וצורה */
  r = await call('', { op: 'nwho', a: 'browser', nt: 'x'.repeat(5000) });
  ok(r.code === 413, 'בקשה גדולה → 413');
  r = await call('', { op: 'nwho', a: 'safari', nt: NTB });
  ok(r.code === 400, 'אפליקציה לא מוכרת → 400');
  r = await call('', { op: 'login', idToken: 'u1' });
  ok(r.code === 403, 'בלי Origin — רק פעולות הנייטיב (login נחסם)');

  console.log('# ' + n + ' בדיקות, ' + bad + ' נכשלו');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

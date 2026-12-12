/* הקישור הראשון של אפליקציה נייטיב (8/12/2026, ibkr-proxy/lib/session.js: GET link / linkback, PKCE, אסימון "משפחה"
   ורשומת המכשיר sessDev/{d}). בלי רשת: Firestore מדומה שמכבד updateMask, אסימון Firebase מדומה. */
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
const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let NOW = Date.UTC(2026, 11, 8, 12, 0, 0);
const docs = new Map(), dev = new Map();
const fakeFetch = async (url, init = {}) => {
  const patch = (init.method || 'GET') === 'PATCH';
  let m = /documents\/sessDev\/([0-9a-f]{32})(?:\?(.+))?$/.exec(url);
  if (m) {
    if (patch) {
      const f = JSON.parse(init.body).fields, cur = dev.get(m[1]) || {};
      for (const k of (m[2] || '').split('&').map((x) => x.replace('updateMask.fieldPaths=', ''))) {
        if (!['n', 't', 'o'].includes(k)) throw new Error('updateMask לא צפוי: ' + k);
        cur[k] = f[k];
      }
      dev.set(m[1], cur);
      return { status: 200, json: async () => ({}) };
    }
    if (!dev.has(m[1])) return { status: 404, json: async () => ({}) };
    return { status: 200, json: async () => ({ fields: JSON.parse(JSON.stringify(dev.get(m[1]))) }) };
  }
  m = /documents\/sessions\/([^?]+)(?:\?updateMask\.fieldPaths=(.+))?$/.exec(url);
  if (!m) return { status: 404, json: async () => ({}) };
  if (patch) {
    const f = JSON.parse(init.body).fields, cur = docs.get(m[1]) || {};
    const pth = decodeURIComponent(m[2] || '');
    if (pth === 'vs') cur.vs = f.vs;
    else if (/^dv\.d[0-9a-f]{32}$/.test(pth)) { const k = pth.slice(3); cur.dv = cur.dv || { mapValue: { fields: {} } }; cur.dv.mapValue.fields[k] = f.dv.mapValue.fields[k]; }
    else throw new Error('updateMask לא צפוי: ' + pth);
    docs.set(m[1], cur);
    return { status: 200, json: async () => ({}) };
  }
  if (!docs.has(m[1])) return { status: 404, json: async () => ({}) };
  return { status: 200, json: async () => ({ fields: JSON.parse(JSON.stringify(docs.get(m[1]))) }) };
};
const sec = () => Math.floor(NOW / 1000);
const TOK = { u1: () => ({ uid: 'u1', authTime: sec() - 10, provider: 'google.com' }), u2: () => ({ uid: 'u2', authTime: sec() - 10, provider: 'google.com' }) };
const H = S.makeHandler({ fetch: fakeFetch, now: () => NOW, token: async () => 'tk',
  verify: async (t) => { if (!TOK[t]) throw new Error('bad_token'); return TOK[t](); }, env: process.env });

let ipN = 0;
const jar = {};
function take(r) {
  for (const c of [].concat(r.h['set-cookie'] || [])) {
    const m = /^([^=]+)=([^;]*);.*Max-Age=(\d+)/.exec(c);
    if (!m) continue;
    if (m[3] === '0' || !m[2]) delete jar[m[1]]; else jar[m[1]] = m[2];
  }
}
const mkRes = () => ({ code: 0, h: {}, body: null, sent: null, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, getHeader(k) { return this.h[k.toLowerCase()]; },
  status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; }, send(x) { this.sent = x; return this; }, end() { return this; } });
const cookieHdr = () => Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ');
async function web(body) {   // הדף ב־Chrome (עם העוגיות)
  const res = mkRes();
  await H({ method: 'POST', headers: { origin: 'https://studio.thesnowball.app', cookie: cookieHdr(), 'x-forwarded-for': '10.2.0.' + (++ipN % 250) }, body }, res);
  take(res); return res;
}
async function nat(body) {   // האפליקציה (בלי Origin ובלי עוגיות)
  const res = mkRes();
  await H({ method: 'POST', headers: { 'x-forwarded-for': '10.3.0.' + (++ipN % 250) }, body }, res);
  return res;
}
async function get(query, withJar = true, extra) {   // לשונית Chrome שהאפליקציה פתחה
  const res = mkRes();
  const headers = Object.assign({ host: 'api.thesnowball.app', 'x-forwarded-for': '10.4.0.' + (++ipN % 250) }, extra || {});
  if (withJar) headers.cookie = cookieHdr();
  await H({ method: 'GET', headers, query, url: '/api/session' }, res);
  if (withJar) take(res);
  return res;
}
const pkce = () => { const cv = b64url(crypto.randomBytes(32)); return { cv, cc: b64url(crypto.createHash('sha256').update(cv).digest()) }; };
const codeOf = (loc) => { const m = /^intent:\/\/link\?st=([A-Za-z0-9_-]+)&c=([^#]+)#Intent;/.exec(loc || ''); return m ? { st: m[1], c: m[2] } : null; };
const tick = (s) => { NOW += s * 1000; S._reset(); };

(async () => {
  /* 1. בדיקות קלט */
  const P1 = pkce(), ST1 = b64url(crypto.randomBytes(16));
  let r = await get({ op: 'link', a: 'chrome', st: ST1, cc: P1.cc });
  ok(r.code === 400, 'link: אפליקציה לא מוכרת → 400');
  r = await get({ op: 'link', a: 'browser', st: 'short', cc: P1.cc });
  ok(r.code === 400, 'link: st קצר → 400');
  r = await get({ op: 'link', a: 'browser', st: ST1 });
  ok(r.code === 400, 'link: בלי cc → 400');
  /* הקשחה (12/12/2026): ניווט מאתר אחר לא כותב עוגיות; כתובת הגיבוי לא תלויה בכותרות הבקשה */
  r = await get({ op: 'link', a: 'browser', st: ST1, cc: P1.cc }, false, { 'sec-fetch-site': 'cross-site' });
  ok(r.code === 400 && !r.h['set-cookie'], 'link בניווט מאתר אחר → 400 בלי Set-Cookie');
  r = await get({ op: 'link', a: 'browser', st: ST1, cc: P1.cc }, false, { 'x-forwarded-host': 'example.com', host: 'example.com', 'sec-fetch-site': 'none' });
  ok(r.code === 302 && !/example\.com/.test(r.h.location || '') && /api\.thesnowball\.app%2Fapi%2Fsession/.test(r.h.location || ''), 'link: x-forwarded-host לא משנה את כתובת הגיבוי');
  r = await get({ op: 'link', a: 'browser', st: ST1, cc: P1.cc }, false, { 'sec-fetch-site': 'cross-site', 'sec-fetch-user': '?1' });
  ok(r.code === 302, 'link אחרי לחיצה של המשתמש (sec-fetch-user) — עובר');

  /* 2. בלי חיבור באתר — קוד משפחה, עוגיית מכשיר */
  r = await get({ op: 'link', a: 'browser', st: ST1, cc: P1.cc, l: 'he' });
  const loc = r.h.location || '';
  ok(r.code === 302 && /;package=app\.thesnowball\.browser;/.test(loc) && /scheme=snbsso/.test(loc), 'link → 302 ל־intent עם package של האפליקציה (לא סכימה פתוחה)');
  ok(/S\.browser_fallback_url=https%3A%2F%2Fapi\.thesnowball\.app%2Fapi%2Fsession%3Fop%3Dlinkback/.test(loc), 'כתובת הגיבוי — דף linkback בשרתון');
  ok(!!jar['__Host-snb_d'] && !jar['__Host-snb_s'], 'בלי חיבור: עוגיית מכשיר בלבד');
  ok(r.h['referrer-policy'] === 'no-referrer' && r.h['cache-control'] === 'no-store', 'link: no-referrer ו־no-store');
  let k1 = codeOf(loc);
  ok(k1 && k1.st === ST1, 'st חוזר כמו שהוא');
  r = await nat({ op: 'nat', a: 'browser', c: k1.c });
  ok(r.code === 401, 'nat בלי הסוד (cv) → 401 — קוד שיורט לא שווה כלום');
  r = await nat({ op: 'nat', a: 'browser', c: k1.c, cv: pkce().cv });
  ok(r.code === 401, 'nat עם סוד אחר → 401');
  r = await nat({ op: 'nat', a: 'dm', c: k1.c, cv: P1.cv });
  ok(r.code === 401, 'nat מאפליקציה אחרת → 401');
  r = await nat({ op: 'nat', a: 'browser', c: k1.c, cv: P1.cv });
  ok(r.code === 200 && r.body.s === 0 && /^n1\./.test(r.body.nt || '') && !r.body.ct, 'nat עם הסוד, בלי חיבור → אסימון משפחה בלי חשבון');
  const ntFam = r.body.nt;
  r = await nat({ op: 'nat', a: 'browser', c: k1.c, cv: P1.cv });
  ok(r.code === 401, 'קוד חד־פעמי — פעם שנייה 401');
  r = await nat({ op: 'nwho', a: 'browser', nt: ntFam });
  ok(r.code === 200 && r.body.s === 0 && !r.body.bad, 'nwho של משפחה — עוד אין חיבור במכשיר (האסימון נשמר)');
  r = await nat({ op: 'nout', a: 'browser', nt: ntFam });
  ok(r.code === 200 && r.body.ok, 'nout של משפחה — כלום');

  /* 3. מתחברים באתר → האפליקציה מקבלת את החשבון לבד */
  r = await web({ op: 'login', idToken: 'u1' });
  ok(r.code === 200 && !!jar['__Host-snb_s'], 'כניסה באתר');
  const devDoc = [...dev.values()][0];
  ok(dev.size === 1 && devDoc.n.stringValue === 'u1', 'רשומת המכשיר: u1 התחבר');
  tick(5);
  r = await nat({ op: 'nwho', a: 'browser', nt: ntFam });
  ok(r.code === 200 && r.body.s === 1 && r.body.u === 'u1' && r.body.sw === 1 && /^n1\./.test(r.body.nt) && !!r.body.ct, 'nwho של משפחה → u1 עם אסימון חדש וטוקן מותאם');
  const nt1 = r.body.nt;
  tick(5);
  r = await nat({ op: 'nwho', a: 'browser', nt: nt1 });
  ok(r.code === 200 && r.body.s === 1 && r.body.u === 'u1' && !r.body.sw, 'האסימון החדש — אותו חשבון');

  /* 4. יציאה באתר → גם האפליקציה; אסימון המשפחה הישן לא מחזיר את החשבון */
  r = await web({ op: 'logout' });
  tick(5);
  r = await nat({ op: 'nwho', a: 'browser', nt: nt1 });
  ok(r.code === 200 && r.body.s === 0, 'יציאה באתר → האפליקציה מתנתקת');
  r = await nat({ op: 'nwho', a: 'browser', nt: ntFam });
  ok(r.code === 200 && r.body.s === 0, 'אסימון המשפחה אחרי היציאה → s:0');

  /* 5. כניסה בחשבון אחר → שתי האפליקציות עוברות אליו */
  tick(5);
  r = await web({ op: 'login', idToken: 'u2' });
  tick(5);
  r = await nat({ op: 'nwho', a: 'browser', nt: nt1 });
  ok(r.code === 200 && r.body.s === 1 && r.body.u === 'u2' && r.body.sw === 1, 'כניסה כ־u2 באתר → האפליקציה (אסימון u1) עוברת ל־u2');
  r = await nat({ op: 'nwho', a: 'browser', nt: ntFam });
  ok(r.code === 200 && r.body.s === 1 && r.body.u === 'u2', 'גם אסימון משפחה → u2');

  /* 6. קישור עם חיבור בתוקף — DM מקבל את החשבון מיד */
  const P2 = pkce(), ST2 = b64url(crypto.randomBytes(20));
  r = await get({ op: 'link', a: 'dm', st: ST2, cc: P2.cc, l: 'en' });
  ok(r.code === 302 && /;package=app\.thesnowball\.studiodm;/.test(r.h.location), 'link ל־DM → package של DM');
  const k2 = codeOf(r.h.location);
  r = await nat({ op: 'nat', a: 'dm', c: k2.c, cv: P2.cv });
  ok(r.code === 200 && r.body.s === 1 && r.body.u === 'u2' && !!r.body.ct && /^n1\./.test(r.body.nt), 'DM: חיבור בתוקף → u2 מיד');
  const ntDm = r.body.nt;
  r = await nat({ op: 'nout', a: 'dm', nt: ntDm });
  ok(r.code === 200, 'התנתקות מ־DM');
  tick(5);
  r = await nat({ op: 'nwho', a: 'browser', nt: ntFam });
  ok(r.code === 200 && r.body.s === 0, 'התנתקות מ־DM → גם רשומת המכשיר (אסימון משפחה לא חוזר ל־u2)');
  r = await web({ op: 'who' });
  ok(r.code === 200 && r.body.s === 0, 'התנתקות מ־DM → גם האתר');

  /* 7. linkback — הדף עם הכפתור */
  r = await get({ op: 'linkback', a: 'browser', st: ST1, c: k1.c, l: 'he' });
  ok(r.code === 200 && /text\/html/.test(r.h['content-type'] || ''), 'linkback → HTML');
  ok(/default-src 'none'/.test(r.h['content-security-policy'] || '') && !/<script/i.test(r.sent || ''), 'linkback: CSP סגור ובלי סקריפטים');
  ok(/href="intent:\/\/link\?st=[A-Za-z0-9_-]+&amp;c=h1\.[^"]+;package=app\.thesnowball\.browser;end"/.test(r.sent || '') && /dir="rtl"/.test(r.sent || ''), 'linkback: כפתור ל־intent עם package, בעברית');
  r = await get({ op: 'linkback', a: 'browser', st: ST1, c: '"><script>x</script>' });
  ok(r.code === 400, 'linkback: קוד לא בצורה → 400');
  r = await get({ op: 'linkback', a: 'dm', st: ST1, c: k1.c, l: 'en' });
  ok(r.code === 200 && /dir="ltr"/.test(r.sent || '') && /studiodm/.test(r.sent || ''), 'linkback באנגלית ל־DM');

  /* 8. GET בלי op — עדיין הסטטיסטיקה */
  r = await get({}, false);
  ok(r.code === 200 && r.body && r.body.ok && !r.body.c, 'GET רגיל — הסטטיסטיקה כמו קודם');

  console.log(bad ? `\n${bad} מתוך ${n} נכשלו` : `\nכל ${n} בדיקות הקישור הראשון עברו`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

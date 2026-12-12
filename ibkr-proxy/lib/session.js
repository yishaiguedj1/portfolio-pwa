'use strict';
/* החיבור המשותף — "מחובר פעם אחת, מחובר בכולן" (שלב 2 בתוכנית שלוש האפליקציות, 13/10/2026).

   כמו accounts.google.com: עוגייה אחת על השרתון (api.thesnowball.app / api-staging.thesnowball.app), וכל אפליקציה
   שואלת אותו "מי מחובר?" ומקבלת טוקן מותאם של Firebase לאפליקציה שלה בלבד (טענת app), בלי חלון ובלי לחיצה.

   למה עוגייה חתומה משלנו ולא createSessionCookie של Firebase: אותה אבטחה (HMAC-SHA256, מפתח שנגזר מהמפתח הפרטי
   של חשבון השירות כמו הכספת), בלי תלות בהרשאת IAM נוספת, ונבדקת בלי רשת. ההתנתקות מכל המכשירים — בסימן זמן
   ב־Firestore (sessions/{uid}.vs): עוגייה שהונפקה לפניו לא תקפה.

   הכללים:
   - העוגייה __Host-snb_s: HttpOnly, Secure, SameSite=Strict, Path=/, בלי Domain — JavaScript לא רואה אותה, והיא
     נשלחת רק לשרתון עצמו. שבועיים, מתחדשת בשימוש (החלטה 2 בתוכנית).
   - רק מקורות מרשימה סגורה, ולכל סביבה שלה בלבד: הייצור לא מקבל את הניסוי (אותו "אתר" — thesnowball.app — ולכן
     הדפדפן כן היה שולח את העוגייה).
   - עוגייה נוצרת רק מהתחברות אמיתית עם Google בחמש הדקות האחרונות — לא מטוקן מותאם ולא מאסימון ישן.
   - הפעולות: login · who ("מי מחובר?" → ct = טוקן מותאם) · logout · merge (מיזוג שני חשבונות, lib/acmerge.js) ·
     mailSend / mailCode (מיילים משלנו — כניסה בקוד או בקישור, איפוס, אימות; lib/mailer.js).
   - תקלה באחסון = לא מנפיקים טוקן (נכשל סגור). הטלפון מתנתק רק על תשובה מפורשת "אין חיבור". */
const crypto = require('crypto');
const G = require('./gauth');

const COOKIE = '__Host-snb_s';
const MAX_AGE = 14 * 24 * 3600;          // שבועיים (המקסימום של Firebase; החלטה 2)
const RENEW_AFTER = 24 * 3600;           // מתחדשת בשימוש — לכל היותר פעם ביום
const LOGIN_FRESH = 5 * 60;              // עוגייה רק מהתחברות של עד 5 דקות (ההמלצה של Firebase)
const TOKEN_TTL = 3600;                  // טוקן מותאם — שעה (המקסימום)
const VS_CACHE_MS = 30e3;
const AUD = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';
const APPS = ['invest', 'academy', 'studio', 'account'];
/* מרכז הניהול (17/10/2026): admin[-staging].thesnowball.app — הפעולות שלו ב־/api/studio, ולכן מבחינת
   ההרשאות (appscope, הטענה app בטוקן) הוא Studio. לא אפליקציה חדשה: בלי מסמך משלו ובלי פעולות משלו */
const ALIAS = { admin: 'studio' };
const STUDIO_ORIGIN_RE = /^https:\/\/studio(?:-staging)?\.thesnowball\.app$/;   // hand — רק מ־Studio עצמו (לא ממרכז הניהול)
const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;

const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const unb64url = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const PROJECT = () => process.env.FIREBASE_PROJECT_ID || 'yishaiguedj1-c786e';

/* הסביבה: SNB_SESSION_ENV, אחרת לפי פרויקט ה־Firebase (הייצור = הפרויקט הראשי) */
function sessEnv(env) {
  const e = env || process.env;
  if (e.SNB_SESSION_ENV === 'prod' || e.SNB_SESSION_ENV === 'staging') return e.SNB_SESSION_ENV;
  return (e.FIREBASE_PROJECT_ID || 'yishaiguedj1-c786e') === 'yishaiguedj1-c786e' ? 'prod' : 'staging';
}

/* מקור → אפליקציה. רשימה סגורה; האתר המאוחד של היום (thesnowball.app / staging.thesnowball.app) = 'all'.
   הייצור: <אפליקציה>.thesnowball.app; הניסוי: <אפליקציה>-staging.thesnowball.app — ברמה הראשונה, כמו api-staging
   (התעודה החינמית של Cloudflare לא מכסה a.b.thesnowball.app; שלב 4, 13/10/2026) */
function appForOrigin(origin, envName) {
  const o = String(origin || '');
  const re = envName === 'staging'
    ? '^https://(?:(' + APPS.concat(Object.keys(ALIAS)).join('|') + ')-)?staging\\.thesnowball\\.app$'
    : '^https://(?:(' + APPS.concat(Object.keys(ALIAS)).join('|') + ')\\.)?thesnowball\\.app$';
  const m = new RegExp(re).exec(o);
  if (!m) return '';
  return ALIAS[m[1]] || m[1] || 'all';
}

/* ---------------------------------------------------------------- העוגייה */
function cookieKey(env) {
  const e = env || process.env;
  if (e.SNB_SESSION_KEY) {
    const k = Buffer.from(String(e.SNB_SESSION_KEY), 'base64');
    if (k.length >= 32) return k;
  }
  const sa = G.serviceAccount();
  if (!sa) return null;
  return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(sa.private_key), Buffer.from('snb-session/salt/v1'),
    Buffer.from('snb-session hmac v1|' + PROJECT()), 32));
}

function mac(key, s) { return b64url(crypto.createHmac('sha256', key).update(s).digest()); }

/* תוכן: u = uid, a = זמן ההתחברות עם Google, i = מתי הונפקה (לבדיקת ההתנתקות), x = תפוגה, p = הפרויקט */
function sealCookie(p, key) {
  const body = b64url(JSON.stringify(p));
  return 'v1.' + body + '.' + mac(key, 'v1.' + body);
}

function openCookie(v, key, now) {
  const parts = String(v || '').split('.');
  if (parts.length !== 3 || parts[0] !== 'v1' || v.length > 600 || !key) return null;
  const want = mac(key, 'v1.' + parts[1]);
  const a = Buffer.from(want), b = Buffer.from(parts[2]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let p;
  try { p = JSON.parse(unb64url(parts[1]).toString('utf8')); } catch (e) { return null; }
  if (!p || !UID_RE.test(String(p.u || '')) || !(p.x > now) || !(p.i > 0) || p.i > now + 300) return null;
  if (p.p !== PROJECT()) return null;
  return p;
}

function readCookie(req) {
  const raw = String((req.headers || {}).cookie || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
  }
  return '';
}

function setCookieHeader(value, maxAge) {
  return COOKIE + '=' + value + '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=Strict';
}

/* ---------------------------------------------------------------- משפחת המכשיר: Studio Browser ו־Studio DM (7/12/2026)
   בקשת המשתמש: "שאם מתחברים לחשבון באחד מהם — כולם מחוברים, ואם מתנתקים מאחד או מחליפים משתמש — זה משפיע על כולן".
   האפליקציות הנייטיב לא רואות את העוגייה של Chrome, ולכן:
   - hand (מהדף, עם העוגייה): קוד חד־פעמי של שתי דקות לאפליקציה אחת, ובו מזהה המכשיר d. העוגייה מקבלת d (אם עוד אין),
     ונוצרת עוגיית מכשיר (__Host-snb_d — d והחשבון האחרון) שנשארת גם אחרי התנתקות.
   - nat (מהאפליקציה, בלי Origin): הקוד → אסימון חיבור של האפליקציה (nt, שבועיים, מתחדש) + טוקן מותאם של Firebase.
   - nwho: "מי מחובר?" של האפליקציה — לפי sessions/{uid}: התנתקות מכל המכשירים, התנתקות המכשיר (dv), או מעבר
     לחשבון אחר במכשיר (dv.n) → אסימון חדש לחשבון החדש.
   - nout: התנתקות מהאפליקציה = התנתקות המכשיר (גם Invest/Academy/Studio בו), או all.
   החשבון במכשיר עובר לאפליקציה רק מהעוגייה (hand) או מאותה משפחת מכשיר (nwho). קוד שהגיע מבחוץ — האפליקציה מבקשת אישור
   עם המייל לפני שהיא מתחברת (קוד של חשבון אחר, מדף זדוני, לא מחבר אותה בשקט). */
const DEV_COOKIE = '__Host-snb_d';
const DEV_MAX = 400 * 24 * 3600;           // המקסימום של Chrome
const HAND_TTL = 120;
const NATIVE = ['browser', 'dm'];
const NATIVE_OPS = ['nat', 'nwho', 'nout'];
const handSeen = new Map();
function subKey(key, label) { return Buffer.from(crypto.hkdfSync('sha256', key, Buffer.from('snb-session/sub'), Buffer.from(label), 32)); }
function sealAs(pfx, p, key) { const body = b64url(JSON.stringify(p)); return pfx + '.' + body + '.' + mac(key, pfx + '.' + body); }
function openAs(pfx, v, key) {
  const parts = String(v || '').split('.');
  if (parts.length !== 3 || parts[0] !== pfx || String(v).length > 700 || !key) return null;
  const a = Buffer.from(mac(key, pfx + '.' + parts[1])), b = Buffer.from(parts[2]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(unb64url(parts[1]).toString('utf8')); return p && typeof p === 'object' ? p : null; } catch (e) { return null; }
}
function readNamed(req, name) {
  const raw = String((req.headers || {}).cookie || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}
function devCookieHeader(value, maxAge) { return DEV_COOKIE + '=' + value + '; Path=/; Max-Age=' + maxAge + '; HttpOnly; Secure; SameSite=Strict'; }
function openDev(req, key) {
  const p = openAs('d1', readNamed(req, DEV_COOKIE), subKey(key, 'dev/v1'));
  return p && DEV_RE.test(String(p.d || '')) && (p.u === '' || UID_RE.test(String(p.u || ''))) && p.p === PROJECT() ? p : null;
}
const sealDev = (d, u, key) => sealAs('d1', { d, u, p: PROJECT() }, subKey(key, 'dev/v1'));
/* האסימון של אפליקציה נייטיב: u, d, a (browser/dm), i (הונפק), x (תפוגה), p */
const sealNt = (o, key) => sealAs('n1', Object.assign({}, o, { p: PROJECT() }), subKey(key, 'native/v1'));
function openNt(v, key, now) {
  const p = openAs('n1', v, subKey(key, 'native/v1'));
  if (!p || !(p.u === '' || UID_RE.test(String(p.u || ''))) || !DEV_RE.test(String(p.d || '')) || !NATIVE.includes(p.a) || !(p.x > now) || !(p.i > 0) || p.i > now + 300 || p.p !== PROJECT()) return null;
  return p;
}
const newDev = () => crypto.randomBytes(16).toString('hex');

/* ---------------------------------------------------------------- טוקן מותאם (custom token) */
function customToken(uid, app, now, sa) {
  if (!sa || !sa.client_email || !sa.private_key) throw new Error('no_sa');
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({
    iss: sa.client_email, sub: sa.client_email, aud: AUD, iat: now, exp: now + TOKEN_TTL,
    uid, claims: { app },
  }));
  const sig = b64url(crypto.sign('RSA-SHA256', Buffer.from(head + '.' + body), sa.private_key));
  return head + '.' + body + '.' + sig;
}

/* חשבון השירות של השרתון (GDRIVE_SA_KEY) יכול להיות מפרויקט Google אחר — כך בייצור — ו־Firebase דוחה טוקן מותאם
   שלא נחתם בחשבון של הפרויקט שלו (auth/custom-token-mismatch; נמצא במוני האבחון 14/10/2026). אז החתימה בחשבון ייעודי
   בתוך פרויקט ה־Firebase — snb-session@<פרויקט> (בלי תפקידים) — דרך IAM Credentials ‏signBlob, בהרשאת "Service Account
   Token Creator" שניתנה עליו לחשבון של השרתון. בלי מפתח נוסף בשרת, והחשבון הזה לא יכול לעשות שום דבר חוץ מלחתום. */
const SIGNER = () => process.env.SNB_SESSION_SIGNER || ('snb-session@' + PROJECT() + '.iam.gserviceaccount.com');
async function mintToken(uid, app, now, deps) {
  const sa = deps.sa();
  if (!sa || !sa.client_email || !sa.private_key) throw new Error('no_sa');
  if (!sa.project_id || sa.project_id === PROJECT()) return customToken(uid, app, now, sa);
  const email = SIGNER();
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iss: email, sub: email, aud: AUD, iat: now, exp: now + TOKEN_TTL, uid, claims: { app } }));
  const tk = await deps.iamToken();
  const r = await deps.fetch('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' + encodeURIComponent(email) + ':signBlob', {
    method: 'POST', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload: Buffer.from(head + '.' + body).toString('base64') }),
  });
  if (r.status !== 200) throw new Error('sign_http_' + r.status);
  const j = await r.json();
  if (!j || !j.signedBlob) throw new Error('sign_empty');
  return head + '.' + body + '.' + b64url(Buffer.from(j.signedBlob, 'base64'));
}

/* ---------------------------------------------------------------- ההתנתקות מכל המכשירים — sessions/{uid}.vs
   ומשפחת המכשיר (7/12/2026): dv.d<מזהה> = { o: מתי המכשיר התנתק מהחשבון הזה, n: מי מחובר בו מאז, t: ממתי } —
   אותו מסמך ואותה קריאה (במטמון), כך שאין קריאה נוספת במכסה */
const vsCache = new Map();
const DOC = (uid) => 'https://firestore.googleapis.com/v1/projects/' + PROJECT() + '/databases/(default)/documents/sessions/' + uid;
const DEV_RE = /^[0-9a-f]{32}$/;

async function readSess(uid, deps, ttl) {
  const c = vsCache.get(uid);
  const now = deps.now();
  if (c && now - c.at < (ttl || VS_CACHE_MS)) return c;   // ttl ארוך יותר — לאימות האסימון שלנו (lib/snbat.js)
  const tk = await deps.token();
  const r = await deps.fetch(DOC(uid), { headers: { Authorization: 'Bearer ' + tk } });
  let vs = 0;
  const dv = {};
  if (r.status === 200) {
    const f = (await r.json()).fields || {};
    vs = +((f.vs || {}).integerValue || 0) || 0;
    const m = ((f.dv || {}).mapValue || {}).fields || {};
    for (const [k, v] of Object.entries(m)) {
      const e = ((v || {}).mapValue || {}).fields || {};
      dv[k.slice(1)] = { o: +((e.o || {}).integerValue || 0) || 0, n: String((e.n || {}).stringValue || ''), t: +((e.t || {}).integerValue || 0) || 0 };
    }
  } else if (r.status !== 404) throw new Error('fs_http_' + r.status);
  if (vsCache.size > 2000) vsCache.clear();
  const o = { at: now, vs, dv };
  vsCache.set(uid, o);
  return o;
}
async function readVs(uid, deps, ttl) { return (await readSess(uid, deps, ttl)).vs; }

async function writeVs(uid, vs, deps) {
  const tk = await deps.token();
  const r = await deps.fetch(DOC(uid) + '?updateMask.fieldPaths=vs', {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { vs: { integerValue: String(vs) } } }),
  });
  if (r.status !== 200) throw new Error('fs_http_' + r.status);
  const c = vsCache.get(uid);
  vsCache.set(uid, { at: deps.now(), vs, dv: c ? c.dv : {} });
}

/* רשומת המכשיר בחשבון uid: e = { o, n, t } (n/t רק כשחשבון אחר — או אותו אחד — התחבר במכשיר אחרי ההתנתקות) */
async function writeDv(uid, d, e, deps) {
  if (!UID_RE.test(String(uid || '')) || !DEV_RE.test(String(d || ''))) return;
  const tk = await deps.token();
  const f = { o: { integerValue: String(e.o | 0) } };
  if (e.n) { f.n = { stringValue: String(e.n) }; f.t = { integerValue: String(e.t | 0) }; }
  const r = await deps.fetch(DOC(uid) + '?updateMask.fieldPaths=dv.d' + d, {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { dv: { mapValue: { fields: { ['d' + d]: { mapValue: { fields: f } } } } } } }),
  });
  if (r.status !== 200) throw new Error('fs_http_' + r.status);
  vsCache.delete(uid);
}
/* רשומת המכשיר עצמו — sessDev/{d} = { n: מי התחבר בו אחרון, t: מתי, o: מתי התנתק } (8/12/2026). רק בשביל אפליקציה
   שקושרה למכשיר כשבאתר לא היה חיבור (אסימון "משפחה" בלי חשבון): כך היא יודעת שבאתר התחברו מאז. נכתבת רק כשיש עוגיית
   מכשיר (כניסה / יציאה), ונקראת רק מאסימון כזה (nwho, לכל היותר פעם בחמש דקות). הלקוחות לא ניגשים (firestore.rules) */
const DEVDOC = (d) => 'https://firestore.googleapis.com/v1/projects/' + PROJECT() + '/databases/(default)/documents/sessDev/' + d;
async function readDevDoc(d, deps) {
  const ck = 'D' + d, c = vsCache.get(ck), now = deps.now();
  if (c && now - c.at < VS_CACHE_MS) return c;
  const tk = await deps.token();
  const r = await deps.fetch(DEVDOC(d), { headers: { Authorization: 'Bearer ' + tk } });
  const o = { at: now, n: '', t: 0, o: 0 };
  if (r.status === 200) {
    const f = (await r.json()).fields || {};
    o.n = String((f.n || {}).stringValue || ''); o.t = +((f.t || {}).integerValue || 0) || 0; o.o = +((f.o || {}).integerValue || 0) || 0;
  } else if (r.status !== 404) throw new Error('fs_http_' + r.status);
  if (vsCache.size > 2000) vsCache.clear();
  vsCache.set(ck, o);
  return o;
}
async function writeDevDoc(d, e, deps) {
  if (!DEV_RE.test(String(d || ''))) return;
  const f = {}, m = [];
  if (e.n !== undefined) { f.n = { stringValue: String(e.n) }; f.t = { integerValue: String(e.t | 0) }; m.push('n', 't'); }
  if (e.o !== undefined) { f.o = { integerValue: String(e.o | 0) }; m.push('o'); }
  const tk = await deps.token();
  const r = await deps.fetch(DEVDOC(d) + '?' + m.map((k) => 'updateMask.fieldPaths=' + k).join('&'), {
    method: 'PATCH', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }),
  });
  if (r.status !== 200) throw new Error('fs_http_' + r.status);
  vsCache.delete('D' + d);
}
/* החיבור (בעוגייה או באסימון של אפליקציה נייטיב) בתוקף מול המסמך: לא לפני "התנתק מכל המכשירים" ולא לפני שהמכשיר התנתק */
const live = (sess, i, d) => !(i < sess.vs) && !(d && sess.dv[d] && sess.dv[d].o > i);

/* ---------------------------------------------------------------- קצב (לכל כתובת) */
const hits = new Map();
function limited(ip, now) {
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60e3);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 60;
}

/* ---------------------------------------------------------------- מיילים משלנו (26/10/2026, lib/mailer.js + lib/fbadmin.js)
   mailSend: Firebase מייצר את הקישור (בלי לשלוח), אנחנו שולחים — עם קוד בן 6 ספרות לכניסה. mailCode: הקוד → oobCode,
   והטלפון נכנס איתו (signInWithEmailLink) — אותו חשבון Firebase, אותם מזהים. מסמך לכל מייל ב־authCodes/<hmac של המייל>:
   הקוד רק כ־HMAC, ה־oobCode מוצפן, 10 דקות, 5 ניסיונות, עד 5 שליחות בשעה למייל ו־10 לכתובת. תשובה זהה כשאין משתמש (איפוס). */
const MAIL_CODE_MS = 10 * 60e3, MAIL_TRIES = 5, MAIL_SENDS = 5, MAIL_IP_MAX = 10;
const MAIL_KINDS = ['in', 'reset', 'verify'];
const PATH_RE = /^\/(?:[a-z][a-z-]{0,20}\.html)?$/;
const mailIp = new Map();
function mailIpLimited(ip, now) {
  const arr = (mailIp.get(ip) || []).filter((t) => now - t < 3600e3);
  if (arr.length >= MAIL_IP_MAX) return true;
  arr.push(now); mailIp.set(ip, arr);
  if (mailIp.size > 5000) mailIp.clear();
  return false;
}
const hmacHex = (key, s) => crypto.createHmac('sha256', key).update(s).digest('hex');
function sealOc(key, id, oc) {
  const k = Buffer.from(crypto.hkdfSync('sha256', key, Buffer.from('snb-mail'), Buffer.from('oob|' + id), 32));
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const ct = Buffer.concat([c.update(oc, 'utf8'), c.final(), c.getAuthTag()]);
  return b64url(iv) + '.' + b64url(ct);
}
function openOc(key, id, s) {
  try {
    const [ivs, cts] = String(s || '').split('.');
    const k = Buffer.from(crypto.hkdfSync('sha256', key, Buffer.from('snb-mail'), Buffer.from('oob|' + id), 32));
    const iv = unb64url(ivs), all = unb64url(cts), d = crypto.createDecipheriv('aes-256-gcm', k, iv);
    d.setAuthTag(all.subarray(all.length - 16));
    return Buffer.concat([d.update(all.subarray(0, all.length - 16)), d.final()]).toString('utf8');
  } catch (e) { return ''; }
}
const CODES = (id) => 'https://firestore.googleapis.com/v1/projects/' + PROJECT() + '/databases/(default)/documents/authCodes/' + id;
async function codeGet(deps, id) {
  const tk = await deps.token();
  const r = await deps.fetch(CODES(id), { headers: { Authorization: 'Bearer ' + tk } });
  if (r.status === 404) return null;
  if (r.status !== 200) throw new Error('fs_http_' + r.status);
  const o = {};
  for (const [k, v] of Object.entries((await r.json()).fields || {})) o[k] = 'integerValue' in v ? +v.integerValue : v.stringValue;
  return o;
}
async function codePut(deps, id, o) {
  const tk = await deps.token(), f = {};
  for (const [k, v] of Object.entries(o)) f[k] = typeof v === 'number' ? { integerValue: String(Math.round(v)) } : { stringValue: String(v) };
  const r = await deps.fetch(CODES(id), { method: 'PATCH', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }) });
  if (r.status !== 200) throw new Error('fs_http_' + r.status);
}
const sixDigits = () => String(crypto.randomInt(0, 1e6)).padStart(6, '0');

/* ---------------------------------------------------------------- אבחון (14/10/2026)
   מונים בלבד — בלי uid, מייל או עוגייה: איזה שלב הצליח ואיזה נכשל ובאיזה קוד, ו־20 האירועים האחרונים (זמן, קוד,
   אפליקציה). GET /api/session מחזיר אותם, כדי שאפשר יהיה לדעת מבחוץ למה החיבור המשותף לא עבד בטלפון. */
const stats = { since: Date.now(), n: {}, last: [] };
const CODE_RE = /[^a-z0-9_:/-]/g;
function tally(code, app) {
  const k = String(code).toLowerCase().replace(CODE_RE, '').slice(0, 60) || 'x';
  stats.n[k] = (stats.n[k] || 0) + 1;
  stats.last.push([new Date().toISOString().slice(0, 19), k, app || '']);
  if (stats.last.length > 20) stats.last.shift();
  if (Object.keys(stats.n).length > 100) stats.n = {};
}

/* ---------------------------------------------------------------- הפונקציה */
function cors(res, origin, app) {
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!app) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '600');
}

/* ---------------------------------------------------------------- שלב 2: החשבונות אצלנו (6/11/2026, lib/accounts.js)
   דולק: SNB_ACC=on; כבוי: SNB_ACC=off; אחרת — בניסוי תמיד, בייצור לפי הדגל acc_srv במרכז הניהול (מהמסד, בלי קריאה) */
const ACC_OPS = ['accReg', 'gLogin', 'pwLogin', 'pwSet'];
function accOn(env) {
  if (env.SNB_ACC === 'off') return false;
  if (env.SNB_ACC === 'on' || sessEnv(env) === 'staging') return true;
  try { return require('./ldbsync').flag('acc_srv'); } catch (e) { return false; }
}
let accInst = null;
function accStore(fetchImpl, token) {
  if (accInst) return accInst;
  const V = require('./vault'), FA = require('./fbadmin');
  const d = V.derive('snb-acc-ix/v1');
  if (!d) throw new Error('vault_not_configured');
  accInst = require('./accounts').make({ fetch: fetchImpl, token, seal: V.seal, open: V.open, ixKey: d.key,
    fb: { byEmail: (e) => FA.lookup({ fetch: fetchImpl }, { email: e }), byGoogle: (sub) => FA.lookup({ fetch: fetchImpl }, { gsub: sub }),
      pwAt: (uid) => FA.lookup({ fetch: fetchImpl }, { uid }).then((a) => (a ? a.pu : 0)) } });   // גל 3: סיסמה שהוחלפה ב־Firebase
  return accInst;
}
/* הרישום השקט — לא מפיל את הבקשה. מחזיר false רק בתקלה */
async function observe(deps, u, app) {
  if (!deps.accOn()) return null;
  try { const r = await deps.acc().observe(Object.assign({}, u, { emails: G.emailsOf(u) })); if (r) tally('acc:reg', app); return true; }
  catch (e) { tally('acc:reg:store', app); return false; }
}
/* הקוד מחלון ההסכמה → אסימון זהות של Google. הלקוח של Drive (GDRIVE_CLIENT_ID) — כתובות החזרה שלו כבר רשומות */
const REDIRECT_OK = (r) => { try { return require('./gdrive').REDIRECT_RE.test(r); } catch (e) { return false; } };
const NONCE_RE = /^[A-Za-z0-9_-]{16,128}$/, CV_RE = /^[A-Za-z0-9._~-]{43,128}$/;
async function googleExchange(fetchImpl, code, redirect, cv) {
  const id = String(process.env.GDRIVE_CLIENT_ID || '').trim(), secret = String(process.env.GDRIVE_CLIENT_SECRET || '').trim();
  if (!id || !secret) throw new Error('not_configured');
  const p = { code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code' };
  if (cv) p.code_verifier = cv;
  const r = await fetchImpl('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: Object.entries(p).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&') });
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.status !== 200 || !j.id_token) throw new Error('exchange_' + r.status);
  return { idToken: String(j.id_token), aud: id };   // את אסימון הגישה לא שומרים (openid email profile בלבד)
}
/* גל 3 (7/11/2026, lib/snbat.js): אסימון גישה משלנו מהעוגייה — רק כשדולק, ורק לחשבון שרשום אצלנו (המיילים המאומתים שלו
   נכנסים לאסימון, להרשאות לפי מייל). כל תקלה = בלי אסימון, והטלפון ממשיך עם getIdToken */
async function ownAt(deps, uid, vs, app) {
  if (!deps.accOn()) return {};
  try {
    const rec = await deps.acc().get(uid);
    if (!rec) { tally('at:no_acc', app); return {}; }
    const r = deps.issue({ uid, app, vs, em: rec.em, now: deps.now() });
    return { at: r.at, atx: r.exp };
  } catch (e) { tally('at:off', app); return {}; }
}
const PW_WIN = 15 * 60e3, PW_EMAIL_MAX = 5, PW_IP_MAX = 20;
const pwFails = new Map();
function pwFail(k, now) { const a = (pwFails.get(k) || []).filter((t) => now - t < PW_WIN); a.push(now); pwFails.set(k, a); if (pwFails.size > 20000) pwFails.clear(); }
const pwLocked = (k, now, max) => (pwFails.get(k) || []).filter((t) => now - t < PW_WIN).length >= max;

/* ---------------------------------------------------------------- הפעולות של האפליקציות הנייטיב (ראו "משפחת המכשיר") */
/* החשבון הנוכחי של המכשיר מנקודת המבט של אסימון האפליקציה: עוקבים אחרי מעבר (dv.n) עד ארבע קפיצות */
async function nativeResolve(N, deps) {
  let u = N.u, i = N.i, sw = false;
  for (let hop = 0; hop < 4; hop++) {
    const sess = await readSess(u, deps);
    const e = sess.dv[N.d];
    if (e && e.n && UID_RE.test(e.n) && e.t >= e.o && e.t > i && e.t >= sess.vs) { sw = sw || e.n !== u; u = e.n; i = e.t; continue; }
    if (!live(sess, i, N.d)) return { s: 0 };
    return { s: 1, u, sw, re: i !== N.i };   // re = חזר אחרי התנתקות — אסימון חדש
  }
  return { s: 0 };
}
async function nativeOp(req, res, deps, body, h) {
  let len = 0;
  try { len = JSON.stringify(body).length; } catch (e) { len = 1e9; }
  if (len > 4096) return res.status(413).json({ ok: false, error: 'too_large' });
  const nowMs = deps.now(), now = Math.floor(nowMs / 1000);
  const ip = String(h['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (limited(ip, nowMs)) return res.status(429).json({ ok: false, error: 'rate' });
  const key = cookieKey(deps.env);
  if (!key) return res.status(503).json({ ok: false, error: 'not_configured' });
  const op = String(body.op || ''), a = String(body.a || '');
  if (!NATIVE.includes(a)) return res.status(400).json({ ok: false, error: 'bad_app' });
  const issue = (u, d) => sealNt({ u, d, a, i: now, x: now + MAX_AGE }, key);
  const ct = async (u) => { try { return await mintToken(u, 'studio', now, deps); } catch (e) { tally('nat:ct_off', a); return ''; } };

  /* הקוד מהדף → אסימון האפליקציה + טוקן מותאם (הטענה app של Studio — DM והדפדפן פונים ל־/api/studio) */
  if (op === 'nat') {
    const p = openAs('h1', String(body.c || ''), subKey(key, 'hand/v1'));
    /* קוד מהקישור הראשון (link): קשור לסוד של האפליקציה ששלחה (PKCE, S256) — קוד שיורט לא שווה כלום בלי cv */
    if (p && p.cc !== undefined) {
      const cv = String(body.cv || '');
      const want = /^[A-Za-z0-9_-]{43,128}$/.test(cv) ? b64url(crypto.createHash('sha256').update(cv).digest()) : '';
      const ok = !!want && typeof p.cc === 'string' && p.cc.length === want.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(p.cc));
      if (!ok) { tally('nat:pkce', a); return res.status(401).json({ ok: false, error: 'bad_code' }); }
    }
    if (!p || p.a !== a || p.p !== PROJECT() || !(p.u === '' ? p.cc !== undefined : UID_RE.test(String(p.u || ''))) || !DEV_RE.test(String(p.d || '')) || !(p.x >= now) || p.x > now + HAND_TTL + 5 || typeof p.n !== 'string') {
      tally('nat:bad', a); return res.status(401).json({ ok: false, error: 'bad_code' });
    }
    for (const [k, x] of handSeen) if (x < now) handSeen.delete(k);
    if (handSeen.has(p.n)) { tally('nat:reused', a); return res.status(401).json({ ok: false, error: 'bad_code' }); }
    handSeen.set(p.n, p.x);
    /* באתר לא היה חיבור: האפליקציה מקבלת אסימון "משפחה" בלי חשבון — כשיתחברו במכשיר, nwho יחזיר את החשבון */
    if (p.u === '') { tally('nat:family', a); return res.status(200).json({ ok: true, s: 0, nt: issue('', p.d) }); }
    let sess;
    try { sess = await readSess(p.u, deps, 1); } catch (e) { handSeen.delete(p.n); return res.status(503).json({ ok: false, error: 'store' }); }
    if (!live(sess, p.ci, p.d)) { tally('nat:logged_out', a); return res.status(200).json({ ok: true, s: 0 }); }
    const t = await ct(p.u);
    if (!t) { handSeen.delete(p.n); return res.status(503).json({ ok: false, error: 'not_configured' }); }
    tally('nat:ok', a);
    return res.status(200).json({ ok: true, s: 1, u: p.u, nt: issue(p.u, p.d), ct: t });
  }

  const N = openNt(String(body.nt || ''), key, now);
  if (!N || N.a !== a) { tally(op + ':bad', a); return res.status(200).json({ ok: true, s: 0, bad: 1 }); }   // bad = למחוק את האסימון
  /* אסימון משפחה (בלי חשבון): מי מחובר עכשיו במכשיר — לפי רשומת המכשיר, ובתנאי שהחיבור הזה עדיין בתוקף */
  if (N.u === '') {
    if (op !== 'nwho') return res.status(200).json({ ok: true });
    let e, sess;
    try {
      e = await readDevDoc(N.d, deps);
      if (!(e.n && UID_RE.test(e.n) && e.t > e.o)) { tally('nwho:family_out', a); return res.status(200).json({ ok: true, s: 0 }); }
      sess = await readSess(e.n, deps);
    } catch (x) { tally('nwho:store', a); return res.status(503).json({ ok: false, error: 'store' }); }
    if (!live(sess, e.t, N.d)) { tally('nwho:family_out', a); return res.status(200).json({ ok: true, s: 0 }); }
    const t = await ct(e.n);
    if (!t) return res.status(503).json({ ok: false, error: 'not_configured' });
    tally('nwho:family_in', a);
    return res.status(200).json({ ok: true, s: 1, u: e.n, sw: 1, nt: issue(e.n, N.d), ct: t });
  }
  let r;
  try { r = await nativeResolve(N, deps); } catch (e) { tally(op + ':store', a); return res.status(503).json({ ok: false, error: 'store' }); }

  /* "מי מחובר במכשיר?" — אותו חשבון (חידוש פעם ביום), חשבון אחר (sw + טוקן מותאם), או מנותק (האסימון נשמר: התחברות
     הבאה במכשיר תחזיר את האפליקציה בלי קוד) */
  if (op === 'nwho') {
    if (!r.s) { tally('nwho:out', a); return res.status(200).json({ ok: true, s: 0 }); }
    const out = { ok: true, s: 1, u: r.u };
    if (r.u !== N.u || r.re || now - N.i > RENEW_AFTER) out.nt = issue(r.u, N.d);
    if (r.u !== N.u || body.ct) { out.ct = await ct(r.u); if (!out.ct) return res.status(503).json({ ok: false, error: 'not_configured' }); }
    if (r.u !== N.u) out.sw = 1;
    tally(out.sw ? 'nwho:switch' : 'nwho:ok', a);
    return res.status(200).json(out);
  }
  /* התנתקות מהאפליקציה = התנתקות המכשיר (Invest/Academy/Studio בו והאפליקציה השנייה), או מכל המכשירים */
  if (op === 'nout') {
    if (!r.s) return res.status(200).json({ ok: true });
    try {
      if (body.all) await writeVs(r.u, now + 1, deps);
      await writeDv(r.u, N.d, { o: now + 1 }, deps);
    } catch (e) { tally('nout:store', a); return res.status(503).json({ ok: false, error: 'store' }); }
    try { await writeDevDoc(N.d, { o: now + 1 }, deps); } catch (e) { tally('nout:dev_store', a); }   // משני — dv כבר נכתב
    tally(body.all ? 'nout:all' : 'nout:ok', a);
    return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ ok: false, error: 'bad_op' });
}

/* ---------------------------------------------------------------- הקישור הראשון של אפליקציה נייטיב (8/12/2026)
   בקשת המשתמש: "שזה יעבוד גם בלי האפליקציות — רק Chrome לאפליקציות ה־web, והדפדפן ו־DM מותקנים — ועדיין סנכרון מלא,
   בלי לעבור דרך Studio". אפליקציה לא רואה את העוגיות של Chrome, ולכן בפתיחה הראשונה שלה (או ב"התחברות") היא פותחת לשנייה
   לשונית Chrome על הכתובת הזו: GET עם העוגייה של Chrome (SameSite=Strict נשלחת — הניווט התחיל מחוץ לדף).
   - חיבור בתוקף → קוד חד־פעמי לחשבון; אין → קוד "משפחה" בלי חשבון. בשניהם המכשיר מקבל מזהה (d) ועוגיית מכשיר.
   - הקוד קשור ל־cc = SHA-256 של סוד שרק האפליקציה מחזיקה (PKCE) — nat דורש את הסוד; st חוזר אליה כמו שהוא (state).
   - 302 ל־intent עם package של האפליקציה (לא סכימה פתוחה — אפליקציה זרה לא תקבל). Chrome חוסם → כתובת הגיבוי:
     דף קטן עם כפתור (linkback) — נגיעה אחת. בלי סקריפטים; CSP סגור. */
const LINK_PKG = { browser: 'app.thesnowball.browser', dm: 'app.thesnowball.studiodm' };
const ST_RE = /^[A-Za-z0-9_-]{16,64}$/, CC_RE = /^[A-Za-z0-9_-]{43}$/, HCODE_RE = /^h1\.[A-Za-z0-9_-]{20,600}\.[A-Za-z0-9_-]{20,90}$/;
const linkIntent = (a, st, c, fb) => 'intent://link?st=' + st + '&c=' + c + '#Intent;scheme=snbsso;package=' + LINK_PKG[a] + (fb ? ';S.browser_fallback_url=' + encodeURIComponent(fb) : '') + ';end';
const LINK_TXT = {
  he: { t: 'חוזרים לאפליקציה', b: 'חזרה לאפליקציה' },
  en: { t: 'Back to the app', b: 'Back to the app' },
};
function linkPage(lg, href) {
  const T = LINK_TXT[lg] || LINK_TXT.he, dir = lg === 'en' ? 'ltr' : 'rtl';
  const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<!DOCTYPE html><html lang="' + lg + '" dir="' + dir + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<meta name="color-scheme" content="light dark"><title>THE SNOWBALL</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:17px system-ui,sans-serif}'
    + 'a{display:inline-block;padding:14px 26px;border-radius:999px;background:#E9364C;color:#fff;text-decoration:none;font-weight:600}p{margin:0 0 18px;opacity:.7;text-align:center}</style></head>'
    + '<body><main><p>' + esc(T.t) + '</p><a href="' + esc(href) + '">' + esc(T.b) + '</a></main></body></html>';
}
async function linkGet(req, res, deps, q, h) {
  const a = String(q.a || ''), st = String(q.st || ''), lg = q.l === 'en' ? 'en' : 'he';
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  if (!NATIVE.includes(a) || !ST_RE.test(st)) return res.status(400).json({ ok: false, error: 'bad_req' });
  const nowMs = deps.now(), now = Math.floor(nowMs / 1000);
  const ip = String(h['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (limited(ip, nowMs)) return res.status(429).json({ ok: false, error: 'rate' });
  /* הקשחה (12/12/2026): link כותב עוגיות — רק בפתיחה מהאפליקציה (none) או בלחיצה של המשתמש, לא בניווט מאתר אחר */
  if (q.op === 'link' && String(h['sec-fetch-site'] || '') === 'cross-site' && String(h['sec-fetch-user'] || '') !== '?1') {
    tally('link:xsite', a); return res.status(400).json({ ok: false, error: 'bad_req' });
  }
  if (q.op === 'linkback') {
    const c = String(q.c || '');
    if (!HCODE_RE.test(c)) return res.status(400).json({ ok: false, error: 'bad_req' });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    tally('link:back', a);
    return res.status(200).send(linkPage(lg, linkIntent(a, st, c)));
  }
  const cc = String(q.cc || '');
  if (!CC_RE.test(cc)) return res.status(400).json({ ok: false, error: 'bad_req' });
  const key = cookieKey(deps.env);
  if (!key) return res.status(503).json({ ok: false, error: 'not_configured' });
  const cur = openCookie(readCookie(req), key, now), dev = openDev(req, key);
  let u = '', ci = 0;
  if (cur) {
    try { const sess = await readSess(cur.u, deps); if (live(sess, cur.i, cur.d)) { u = cur.u; ci = cur.i; } } catch (e) { tally('link:store', a); return res.status(503).json({ ok: false, error: 'store' }); }
  }
  const d = (cur && cur.d) || (dev && dev.d) || newDev();
  const cks = [devCookieHeader(sealDev(d, u || (dev && dev.u) || '', key), DEV_MAX)];
  if (u && !cur.d) cks.unshift(setCookieHeader(sealCookie(Object.assign({}, cur, { d }), key), Math.max(60, cur.x - now)));
  res.setHeader('Set-Cookie', cks);
  const c = sealAs('h1', { u, d, a, ci, cc, x: now + HAND_TTL, n: b64url(crypto.randomBytes(12)), p: PROJECT() }, subKey(key, 'hand/v1'));
  const base = sessEnv(deps.env) === 'staging' ? 'https://api-staging.thesnowball.app/api/session' : 'https://api.thesnowball.app/api/session';   // כתובת קבועה לפי סביבה
  const fb = base + '?op=linkback&a=' + a + '&st=' + st + '&l=' + lg + '&c=' + c;
  tally(u ? 'link:ok' : 'link:family', a);
  res.setHeader('Location', linkIntent(a, st, c, fb));
  return res.status(302).send('');
}

function makeHandler(over = {}) {
  return async function handler(req, res) {
    const deps = {
      fetch: over.fetch || fetch,
      now: over.now || Date.now,
      token: over.token || (() => G.datastoreToken(over.fetch)),
      verify: over.verify || ((t) => G.verifyIdToken(t, { fetch: over.fetch, own: false })),   // כאן רק Firebase: הכניסות דורשות התחברות אמיתית
      issue: over.issue || ((o) => require('./snbat').issue(o)),
      sa: over.sa || (() => G.serviceAccount()),
      iamToken: over.iamToken || (() => G.cloudToken(over.fetch)),
      env: over.env || process.env,
      mail: over.mail || ((m, now) => require('./mailer').send({ fetch: over.fetch || fetch, token: over.token || (() => G.datastoreToken(over.fetch)) }, m, now)),
      oob: over.oob || ((kind, email, url) => require('./fbadmin').oobLink({ fetch: over.fetch || fetch }, kind, email, url)),
      render: over.render || ((kind, lang, o) => require('./mailer').render(kind, lang, o)),
      mailRe: require('./mailer').EMAIL_RE,
      accOn: over.accOn || (() => accOn(over.env || process.env)),
      acc: over.acc || (() => accStore(over.fetch || fetch, over.token || (() => G.datastoreToken(over.fetch)))),
      gExchange: over.gExchange || ((code, redirect, cv) => googleExchange(over.fetch || fetch, code, redirect, cv)),
      merge: over.merge || ((from, to, keep) => require('./acmerge').mergeAccounts({ fetch: over.fetch || fetch, token: over.token || (() => G.datastoreToken(over.fetch)) }, from, to, keep)),
    };
    const h = req.headers || {};
    const origin = String(h.origin || '');
    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store');
      const q = req.query || {};
      if (q.op === 'link' || q.op === 'linkback') return linkGet(req, res, deps, q, h);
      // 28/10/2026: fr = קריאות Firestore היום לפי פעולה (lib/fsmeter.js) — לאבחון מכסה בלי גישה ל־Google Cloud; רק שמות פעולות ומספרים
      return res.status(200).json({ ok: true, since: new Date(stats.since).toISOString(), n: stats.n, last: stats.last, fr: require('./fsmeter').view(), ldb: require('./ldbsync').status() });   // ldb — 5/11/2026: המסד שלנו (lib/ldbsync.js)
    }
    /* האפליקציות הנייטיב (Studio Browser, Studio DM) — בלי Origin ובלי עוגייה, רק עם האסימון שלהן */
    if (!origin && req.method === 'POST' && req.body && typeof req.body === 'object' && NATIVE_OPS.includes(String(req.body.op || ''))) {
      cors(res, '', '');
      return nativeOp(req, res, deps, req.body, h);
    }
    const app = appForOrigin(origin, sessEnv(deps.env));
    cors(res, origin, app);
    if (!app) return res.status(403).json({ ok: false, error: 'forbidden_origin' });
    if (req.method === 'OPTIONS') return res.status(204).end();
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    let len = 0;
    try { len = JSON.stringify(body).length; } catch (e) { len = 1e9; }
    if (len > 8192) return res.status(413).json({ ok: false, error: 'too_large' });
    const nowMs = deps.now();
    const now = Math.floor(nowMs / 1000);
    const ip = String(h['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
    if (limited(ip, nowMs)) return res.status(429).json({ ok: false, error: 'rate' });
    const key = cookieKey(deps.env);
    if (!key) return res.status(503).json({ ok: false, error: 'not_configured' });
    const op = String(body.op || '');
    /* עוגיית החיבור (ומשפחת המכשיר, אם יש — עוגיית המכשיר נשארת גם אחרי התנתקות): החשבון החדש מחליף את הקודם גם
       באפליקציות הנייטיב של המכשיר (dv.n בחשבון הקודם) */
    const loginCookies = async (uid, authAt) => {
      const dev = openDev(req, key);
      const c = { u: uid, a: authAt, i: now, x: now + MAX_AGE, p: PROJECT() };
      if (!dev) { res.setHeader('Set-Cookie', setCookieHeader(sealCookie(c, key), MAX_AGE)); return; }
      c.d = dev.d;
      try {
        if (dev.u) await writeDv(dev.u, dev.d, { o: now, n: uid, t: now }, deps);
        await writeDevDoc(dev.d, { n: uid, t: now }, deps);
        tally('dev:switch', app);
      } catch (e) { tally('dev:switch:store', app); }
      res.setHeader('Set-Cookie', [setCookieHeader(sealCookie(c, key), MAX_AGE), devCookieHeader(sealDev(dev.d, uid, key), DEV_MAX)]);
    };

    /* התחברות: אסימון Firebase טרי מהתחברות עם Google → עוגייה */
    if (op === 'login') {
      let u;
      try { u = await deps.verify(String(body.idToken || '')); } catch (e) { tally('login:' + ((e && e.message) || 'bad_token'), app); return res.status(401).json({ ok: false, error: 'bad_token' }); }
      if (!UID_RE.test(u.uid)) { tally('login:uid', app); return res.status(401).json({ ok: false, error: 'bad_token' }); }
      await observe(deps, u, app);
      if (u.provider === 'custom' || !(u.authTime > 0)) { tally('login:not_fresh:' + (u.provider || 'none'), app); return res.status(403).json({ ok: false, error: 'not_fresh' }); }
      if (now - u.authTime > LOGIN_FRESH || u.authTime > now + 300) { tally('login:not_fresh:age', app); return res.status(403).json({ ok: false, error: 'not_fresh' }); }
      tally('login:ok', app);
      await loginCookies(u.uid, u.authTime);
      return res.status(200).json({ ok: true });
    }

    const cur = openCookie(readCookie(req), key, now);
    /* עוגייה + טוקן מותאם (כגיבוי — הגישה הישירה ל־Firestore). אין טוקן (IAM לא זמין) — העוגייה תקפה, והטלפון ישאל who */
    const signIn = async (uid, tag) => {
      await loginCookies(uid, now);
      let ct = '';
      try { ct = await mintToken(uid, app, now, deps); } catch (e) { tally(tag + ':ct_off', app); }
      tally(tag + ':ok', app);
      return res.status(200).json(Object.assign({ ok: true, s: 1, u: uid, app, ct }, await ownAt(deps, uid, now, app)));
    };

    /* ---- שלב 2 (6/11/2026, lib/accounts.js): החשבונות אצלנו. כבוי — off, והטלפון ממשיך עם Firebase ---- */
    /* גל 2 (7/11/2026): הטלפון שואל מראש אם לפתוח את החלון שלנו (אחרי await בלחיצה כבר אי אפשר לפתוח את של Firebase).
       מזהה הלקוח ציבורי (כמו gdConfig) — ורק כשדולק ומוגדר */
    if (op === 'gCfg') {
      const cid = String(process.env.GDRIVE_CLIENT_ID || '').trim(), on = !!(deps.accOn() && cid && String(process.env.GDRIVE_CLIENT_SECRET || '').trim());
      tally(on ? 'acc:gcfg:on' : 'acc:gcfg:off', app);
      return res.status(200).json({ ok: true, on, cid: on ? cid : '' });
    }
    if (ACC_OPS.includes(op) && !deps.accOn()) { tally('acc:off', app); return res.status(200).json({ ok: false, error: 'off' }); }
    /* רישום שקט: טוקן Firebase מאומת → החשבון נרשם אצלנו (אותו uid). הטלפון שולח פעם ביום */
    if (op === 'accReg') {
      let u;
      try { u = await deps.verify(String(body.idToken || '')); } catch (e) { tally('acc:reg:bad_token', app); return res.status(401).json({ ok: false, error: 'bad_token' }); }
      if (!UID_RE.test(u.uid)) return res.status(401).json({ ok: false, error: 'bad_token' });
      const r = await observe(deps, u, app);
      if (r === false) return res.status(503).json({ ok: false, error: 'store' });
      /* גל 3: pw = יש אצלנו סיסמה בתוקף (0 אחרי איפוס ב־Firebase — הטלפון ישלח pwSet בכניסה הבאה בסיסמה) */
      let pw = null;
      try { pw = await deps.acc().pwState(u.uid); } catch (e) { pw = null; }
      return res.status(200).json(pw === null ? { ok: true } : { ok: true, pw });
    }
    /* כניסה עם Google ישירות: הקוד מחלון ההסכמה (oauth.html, הלקוח של Drive — כבר רשום, בלי הגדרה חדשה) → השרת מחליף
       אותו מול Google, מאמת את האסימון (חתימה, aud, nonce) → החשבון שלנו → עוגייה + טוקן מותאם */
    if (op === 'gLogin') {
      const code = String(body.code || ''), redirect = String(body.redirect || ''), cv = String(body.cv || ''), nonce = String(body.nonce || '');
      if (!code || code.length > 2048 || !REDIRECT_OK(redirect) || !NONCE_RE.test(nonce) || (cv && !CV_RE.test(cv))) return res.status(400).json({ ok: false, error: 'bad_params' });
      let g;
      try { g = await deps.gExchange(code, redirect, cv); } catch (e) { tally('acc:g:' + String((e && e.message) || 'x').slice(0, 24), app); return res.status(401).json({ ok: false, error: 'bad_code' }); }
      let p;
      try { p = await require('./accounts').verifyGoogle(g.idToken, { aud: g.aud, nonce, fetch: deps.fetch, now: nowMs, keys: over.gKeys }); }
      catch (e) { tally('acc:g:' + String((e && e.message) || 'x').slice(0, 24), app); return res.status(401).json({ ok: false, error: 'bad_token' }); }
      let r;
      try { r = await deps.acc().loginGoogle(p); }
      catch (e) { const m = String((e && e.message) || ''); tally('acc:g:' + (m === 'unverified' ? 'unverified' : 'store'), app);
        return m === 'unverified' ? res.status(403).json({ ok: false, error: 'unverified' }) : res.status(503).json({ ok: false, error: 'store' }); }
      return signIn(r.uid, r.made ? 'acc:g:new' : 'acc:g');
    }
    /* כניסה עם סיסמה (רק סיסמאות שכבר אצלנו — pwSet). נעילה: 5 כישלונות ב־15 דק׳ למייל, 20 לכתובת. תשובה אחידה */
    if (op === 'pwLogin') {
      const email = String(body.email || '').trim().toLowerCase(), pw = typeof body.password === 'string' ? body.password : '';
      const eid = hmacHex(key, 'pw|' + email).slice(0, 24);
      if (pwLocked('e|' + eid, nowMs, PW_EMAIL_MAX) || pwLocked('i|' + ip, nowMs, PW_IP_MAX)) { tally('acc:pw:locked', app); return res.status(429).json({ ok: false, error: 'rate' }); }
      let uid = '';
      try { uid = await deps.acc().loginPw(email, pw); } catch (e) { tally('acc:pw:store', app); return res.status(503).json({ ok: false, error: 'store' }); }
      if (!uid) { pwFail('e|' + eid, nowMs); pwFail('i|' + ip, nowMs); tally('acc:pw:bad', app); return res.status(200).json({ ok: false, error: 'bad_login' }); }
      pwFails.delete('e|' + eid);
      return signIn(uid, 'acc:pw');
    }
    /* שמירת הסיסמה אצלנו — רק אחרי כניסה טרייה (עד 5 דק׳, לא טוקן מותאם), לחשבון של הטוקן בלבד */
    if (op === 'pwSet') {
      let u;
      try { u = await deps.verify(String(body.idToken || '')); } catch (e) { return res.status(401).json({ ok: false, error: 'bad_token' }); }
      if (!UID_RE.test(u.uid) || u.provider === 'custom' || !(u.authTime > 0) || now - u.authTime > LOGIN_FRESH || u.authTime > now + 300) { tally('acc:pwset:not_fresh', app); return res.status(403).json({ ok: false, error: 'not_fresh' }); }
      const pw = typeof body.password === 'string' ? body.password : '';
      if (!require('./accounts').pwValid(pw)) return res.status(400).json({ ok: false, error: 'bad_password' });
      try { await observe(deps, u, app); await deps.acc().setPw(u.uid, u.verified ? u.email : '', pw); } catch (e) { tally('acc:pwset:store', app); return res.status(503).json({ ok: false, error: 'store' }); }
      tally('acc:pwset:ok', app);
      return res.status(200).json({ ok: true });
    }

    /* "מי מחובר?" → טוקן מותאם לאפליקציה הזו (ct) */
    if (op === 'who') {
      if (!cur) {
        tally(readCookie(req) ? 'who:bad_cookie' : 'who:none', app);
        if (readCookie(req)) res.setHeader('Set-Cookie', setCookieHeader('', 0));
        return res.status(200).json({ ok: true, s: 0 });
      }
      let sess;
      try { sess = await readSess(cur.u, deps); } catch (e) { tally('who:store', app); return res.status(503).json({ ok: false, error: 'store' }); }
      if (!live(sess, cur.i, cur.d)) {
        tally(cur.i < sess.vs ? 'who:logged_out' : 'who:dev_out', app);
        res.setHeader('Set-Cookie', setCookieHeader('', 0));
        return res.status(200).json({ ok: true, s: 0, lo: 1 });   // lo = התנתקות מפורשת (גם מאפליקציה נייטיב במכשיר)
      }
      let tok;
      try { tok = await mintToken(cur.u, app, now, deps); } catch (e) { tally('who:' + ((e && e.message) || 'sign'), app); return res.status(503).json({ ok: false, error: 'not_configured' }); }
      tally('who:ok', app);
      let vsNew = cur.i;
      if (now - cur.i > RENEW_AFTER) {
        res.setHeader('Set-Cookie', setCookieHeader(sealCookie(Object.assign({ u: cur.u, a: cur.a, i: now, x: now + MAX_AGE, p: PROJECT() }, cur.d ? { d: cur.d } : {}), key), MAX_AGE));
        vsNew = now;
      }
      return res.status(200).json(Object.assign({ ok: true, s: 1, u: cur.u, app, ct: tok }, await ownAt(deps, cur.u, vsNew, app)));
    }

    /* גל 3: חידוש האסימון שלנו מהעוגייה — בלי טוקן מותאם ובלי IAM. אין עוגייה / התנתק / כבוי → s:0 או off */
    if (op === 'at') {
      if (!deps.accOn()) { tally('at:flag_off', app); return res.status(200).json({ ok: false, error: 'off' }); }
      if (!cur) { tally('at:none', app); return res.status(200).json({ ok: true, s: 0 }); }
      let sess;
      try { sess = await readSess(cur.u, deps); } catch (e) { tally('at:store', app); return res.status(503).json({ ok: false, error: 'store' }); }
      if (!live(sess, cur.i, cur.d)) { tally('at:logged_out', app); res.setHeader('Set-Cookie', setCookieHeader('', 0)); return res.status(200).json({ ok: true, s: 0 }); }
      const t = await ownAt(deps, cur.u, cur.i, app);
      if (!t.at) return res.status(503).json({ ok: false, error: 'not_configured' });
      tally('at:ok', app);
      return res.status(200).json(Object.assign({ ok: true, s: 1, u: cur.u, app }, t));
    }

    /* התנתקות: מהמכשיר (כל האפליקציות שבו — העוגייה משותפת), או מכל המכשירים (all) */
    if (op === 'logout') {
      tally(body.all ? 'logout:all' : 'logout', app);
      res.setHeader('Set-Cookie', setCookieHeader('', 0));
      if (body.all && cur) {
        try { await writeVs(cur.u, now + 1, deps); } catch (e) { return res.status(503).json({ ok: false, error: 'store' }); }
      }
      /* משפחת המכשיר: גם Studio Browser ו־Studio DM במכשיר הזה מתנתקים (בבדיקה הבאה שלהן) */
      if (cur && cur.d) {
        try { await writeDv(cur.u, cur.d, { o: now + 1 }, deps); await writeDevDoc(cur.d, { o: now + 1 }, deps); tally('dev:out', app); } catch (e) { tally('dev:out:store', app); }
      }
      return res.status(200).json({ ok: true, all: !!(body.all && cur) });
    }

    /* קוד חד־פעמי לאפליקציה נייטיב במכשיר (Studio Browser / Studio DM) — רק עם חיבור בתוקף */
    if (op === 'hand') {
      const to = String(body.to || '');
      if (!NATIVE.includes(to)) return res.status(400).json({ ok: false, error: 'bad_app' });
      if (app !== 'studio' || !STUDIO_ORIGIN_RE.test(origin)) { tally('hand:wrong_app', app); return res.status(403).json({ ok: false, error: 'wrong_app' }); }   // הקשחה (12/12/2026): רק מהדף של Studio
      if (!cur) { tally('hand:none', app); return res.status(200).json({ ok: true, s: 0 }); }
      let sess;
      try { sess = await readSess(cur.u, deps); } catch (e) { tally('hand:store', app); return res.status(503).json({ ok: false, error: 'store' }); }
      if (!live(sess, cur.i, cur.d)) { tally('hand:logged_out', app); res.setHeader('Set-Cookie', setCookieHeader('', 0)); return res.status(200).json({ ok: true, s: 0, lo: 1 }); }
      const d = cur.d || newDev();
      const cks = [devCookieHeader(sealDev(d, cur.u, key), DEV_MAX)];
      if (!cur.d) cks.unshift(setCookieHeader(sealCookie(Object.assign({}, cur, { d }), key), Math.max(60, cur.x - now)));
      res.setHeader('Set-Cookie', cks);
      const c = sealAs('h1', { u: cur.u, d, a: to, ci: cur.i, x: now + HAND_TTL, n: b64url(crypto.randomBytes(12)), p: PROJECT() }, subKey(key, 'hand/v1'));
      tally('hand:ok:' + to, app);
      return res.status(200).json({ ok: true, s: 1, c });
    }

    /* מיזוג חשבונות (26/10/2026, lib/acmerge.js): המשתמש מחובר ב־A (כל סוג טוקן, גם מותאם) והוכיח שהוא מחזיק גם את B —
       טוקן של B מהתחברות אמיתית של עד 5 דקות (כמו login). הנתונים של B עוברים ל־A, והעוגיות של B מתבטלות.
       את B עצמו ב־Firebase הטלפון מוחק (user.delete() — אין לנו הרשאת מנהל על Auth), ואז מקשר את שיטת הכניסה ל־A */
    if (op === 'merge') {
      let a, b;
      try { a = await deps.verify(String(body.idToken || '')); b = await deps.verify(String(body.idTokenB || '')); } catch (e) { tally('merge:bad_token', app); return res.status(401).json({ ok: false, error: 'bad_token' }); }
      if (!UID_RE.test(a.uid) || !UID_RE.test(b.uid) || a.uid === b.uid) { tally('merge:uid', app); return res.status(400).json({ ok: false, error: 'bad_uid' }); }
      if (b.provider === 'custom' || !(b.authTime > 0) || now - b.authTime > LOGIN_FRESH || b.authTime > now + 300) { tally('merge:not_fresh', app); return res.status(403).json({ ok: false, error: 'not_fresh' }); }
      let r;
      try { r = await deps.merge(b.uid, a.uid, String(body.keep || 'both')); } catch (e) { tally('merge:store', app); return res.status(503).json({ ok: false, error: 'store' }); }
      if (r.busy) { tally('merge:busy', app); return res.status(409).json({ ok: false, error: 'busy' }); }
      try { await writeVs(b.uid, now + 1, deps); } catch (e) {}
      tally('merge:ok', app);
      return res.status(200).json({ ok: true, keep: r.keep, inv: r.inv, ac: r.ac, jobs: r.jobs, files: r.files, kept: r.kept, dropped: r.dropped });
    }

    /* שליחת מייל משלנו: כניסה (קוד + קישור), איפוס סיסמה, אימות מייל. נכשל → mail_off והטלפון שולח דרך Firebase */
    if (op === 'mailSend') {
      const kind = String(body.kind || ''), lang = body.lang === 'en' ? 'en' : 'he';
      const path = PATH_RE.test(String(body.path || '/')) ? String(body.path || '/') : '/';
      if (!MAIL_KINDS.includes(kind)) return res.status(400).json({ ok: false, error: 'bad_params' });
      let email = String(body.email || '').trim().toLowerCase();
      if (kind === 'verify') {
        let u;
        try { u = await deps.verify(String(body.idToken || '')); } catch (e) { return res.status(401).json({ ok: false, error: 'bad_token' }); }
        if (u.verified) return res.status(200).json({ ok: true, already: true });
        email = u.email;
      }
      if (!deps.mailRe.test(email)) return res.status(400).json({ ok: false, error: 'bad_email' });
      if (mailIpLimited(ip, nowMs)) { tally('mail:ip', app); return res.status(429).json({ ok: false, error: 'rate' }); }
      const id = hmacHex(key, 'mail|' + email).slice(0, 40);
      let rec = null;
      try { rec = await codeGet(deps, id); } catch (e) { tally('mail:store', app); return res.status(503).json({ ok: false, error: 'mail_off' }); }
      const win = rec && nowMs - (+rec.sw || 0) < 3600e3;
      if (win && (+rec.s || 0) >= MAIL_SENDS) { tally('mail:email_rate', app); return res.status(429).json({ ok: false, error: 'rate' }); }
      let L;
      try { L = await deps.oob(kind, email, origin + path); }
      catch (e) {
        if (String(e && e.message) === 'no_user' && kind === 'reset') { tally('mail:no_user', app); return res.status(200).json({ ok: true, sent: true }); }
        tally('mail:oob:' + String((e && e.message) || 'x').slice(0, 30), app);
        // שלב 2: Firebase לא הנפיק קישור — כניסה בקוד בלבד, והחשבון אצלנו (mailCode). אחרת — הטלפון שולח דרך Firebase
        if (kind !== 'in' || !deps.accOn()) return res.status(503).json({ ok: false, error: 'mail_off' });
        L = { link: '', oobCode: '' };
      }
      const code = kind === 'in' ? sixDigits() : '';
      const m = deps.render(kind, lang, { code, link: L.link });
      const sent = await deps.mail(Object.assign({ to: email }, m), nowMs).catch(() => ({ ok: false }));
      if (!sent.ok) { tally('mail:send:' + (sent.error || 'x'), app); return res.status(503).json({ ok: false, error: 'mail_off' }); }
      const next = { s: win ? (+rec.s || 0) + 1 : 1, sw: win ? +rec.sw : nowMs, at: nowMs };
      if (code) Object.assign(next, { h: hmacHex(key, 'code|' + id + '|' + code), oc: L.oobCode ? sealOc(key, id, L.oobCode) : '', x: nowMs + MAIL_CODE_MS, n: 0 });
      try { await codePut(deps, id, next); } catch (e) {}
      tally('mail:ok:' + kind + ':' + sent.via, app);
      return res.status(200).json({ ok: true, sent: true, code: !!code });
    }
    /* הקוד מהמייל → oobCode לכניסה. 5 ניסיונות, 10 דקות, שימוש אחד */
    if (op === 'mailCode') {
      const email = String(body.email || '').trim().toLowerCase(), code = String(body.code || '').replace(/\D/g, '');
      if (!deps.mailRe.test(email) || code.length !== 6) return res.status(400).json({ ok: false, error: 'bad_params' });
      const id = hmacHex(key, 'mail|' + email).slice(0, 40);
      let rec;
      try { rec = await codeGet(deps, id); } catch (e) { return res.status(503).json({ ok: false, error: 'store' }); }
      if (!rec || !rec.h || !(+rec.x > nowMs)) { tally('mailcode:expired', app); return res.status(200).json({ ok: false, error: 'expired' }); }
      if ((+rec.n || 0) >= MAIL_TRIES) { tally('mailcode:tries', app); return res.status(200).json({ ok: false, error: 'tries' }); }
      const want = Buffer.from(String(rec.h)), got = Buffer.from(hmacHex(key, 'code|' + id + '|' + code));
      if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) {
        try { await codePut(deps, id, Object.assign({}, rec, { n: (+rec.n || 0) + 1 })); } catch (e) {}
        tally('mailcode:bad', app); return res.status(200).json({ ok: false, error: 'bad_code', left: MAIL_TRIES - (+rec.n || 0) - 1 });
      }
      const oc = openOc(key, id, rec.oc);
      try { await codePut(deps, id, { s: +rec.s || 0, sw: +rec.sw || 0, at: nowMs }); } catch (e) {}   // שימוש אחד: הקוד וה־oobCode נמחקים
      /* גל 3: הוספת המייל לחשבון המחובר (add) — לא כניסה. רק עם עוגייה תקפה שלא בוטלה. oc נשאר: הטלפון מקשר גם ב־Firebase */
      if (body.add) {
        let added = '';
        if (deps.accOn() && cur) {
          try {
            const sess = await readSess(cur.u, deps);
            if (live(sess, cur.i, cur.d)) { const r = await deps.acc().addEmail(cur.u, email); added = r.ok ? 'ok' : r.error || 'x'; }
            else added = 'logged_out';
          } catch (e) { added = 'store'; }
          tally('acc:add:' + added, app);
        }
        if (!oc && added !== 'ok') return res.status(200).json({ ok: false, error: added === 'in_use' ? 'in_use' : 'expired' });
        return res.status(200).json(Object.assign({ ok: true, added: added === 'ok' }, oc ? { oc } : {}));
      }
      /* שלב 2: הקוד הוכיח שהמייל שלו — החשבון אצלנו, עוגייה וטוקן מותאם. oc נשאר לגיבוי (הטלפון של היום נכנס איתו) */
      if (deps.accOn()) {
        let r = null;
        try { r = await deps.acc().loginEmail(email); } catch (e) { tally('acc:mail:store', app); }
        if (r && r.uid) {
          await loginCookies(r.uid, now);
          let ct = '';
          try { ct = await mintToken(r.uid, app, now, deps); } catch (e) { tally('acc:mail:ct_off', app); }
          tally(r.made ? 'acc:mail:new' : 'acc:mail:ok', app);
          return res.status(200).json(Object.assign({ ok: true, s: 1, u: r.uid, app, ct }, await ownAt(deps, r.uid, now, app), oc ? { oc } : {}));
        }
      }
      if (!oc) return res.status(200).json({ ok: false, error: 'expired' });
      tally('mailcode:ok', app);
      return res.status(200).json({ ok: true, oc });
    }

    /* הטלפון מדווח שהטוקן המותאם נדחה ב־Firebase (רק הקוד של השגיאה) */
    if (op === 'note') {
      tally('client:' + String(body.c || ''), app);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'bad_op' });
  };
}

module.exports = makeHandler();
Object.assign(module.exports, {
  makeHandler, appForOrigin, sessEnv, readVs, readSess, sealCookie, openCookie, cookieKey, customToken, mintToken, readCookie, setCookieHeader,
  COOKIE, DEV_COOKIE, NATIVE, NATIVE_OPS, HAND_TTL, MAX_AGE, RENEW_AFTER, LOGIN_FRESH, TOKEN_TTL, APPS, AUD,
  accOn, ACC_OPS,
  _reset: () => { vsCache.clear(); hits.clear(); handSeen.clear(); pwFails.clear(); accInst = null; },
});

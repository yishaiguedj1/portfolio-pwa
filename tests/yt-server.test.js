// 25/10/2026 — יוטיוב בשרת דרך חשבון ייעודי (בקשת המשתמש): עוגיות cookies.txt שהמנהל מדביק במרכז הניהול. טהור
// (lib/ytck.js: סינון ליוטיוב/גוגל, חשבון מחובר, גבולות) + השרתון האמיתי עם Firestore מדומה: adminYt (מנהל בלבד, העוגיות
// לא חוזרות), ytCk (טוקן שרת — רק כשהגרסה השתנתה, put רק לאותה גרסה, שתי חסימות = נחסם), status.yc לטלפון,
// ובדיקת המוכנות. + הטלפון (cloudBlocked / ytHost עם ui.yc) והעובד (fetchurl/agent — python). הרצה: node tests/yt-server.test.js
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const { fakeR2, ACC } = require('./_r2fake');

const L = (dom, name, val, ex) => [dom, 'TRUE', '/', 'TRUE', String(ex == null ? 1800000000 : ex), name, val].join('\t');
const GOOD = ['# Netscape HTTP Cookie File', '# comment', L('.youtube.com', 'SAPISID', 'aaaBBB/ccc'), '#HttpOnly_' + L('.youtube.com', '__Secure-3PSID', 'x1y2z3', 1790000000),
  L('.youtube.com', 'PREF', 'f6=40000000'), L('.facebook.com', 'c_user', '12345'), L('accounts.google.com', 'LSID', 'q'), L('.evil-youtube.com', 'SID', 'z'), 'garbage line', ''].join('\r\n');

(async () => {
  const YT = require(path.join(root, 'ibkr-proxy/lib/ytck.js'));
  /* ---------- 1. טהור ---------- */
  const c = YT.normCookies(GOOD);
  ok(!c.error && c.n === 4, 'רק יוטיוב וגוגל נשמרות (פייסבוק, דומיין מתחזה ושורות זבל — בחוץ)');
  ok(/^# Netscape HTTP Cookie File\n/.test(c.text) && !/facebook|evil|garbage|\r/.test(c.text) && /#HttpOnly_\.youtube\.com\t/.test(c.text), 'פורמט Netscape נקי, HttpOnly נשמר');
  ok(c.exp === 1790000000 * 1000, 'התפוגה = הקרובה מבין עוגיות החשבון');
  ok(YT.normCookies([L('.youtube.com', 'PREF', 'x'), L('.youtube.com', 'YSC', 'y')].join('\n')).error === 'not_logged_in', 'בלי עוגיות של חשבון מחובר — נדחה');
  ok(YT.normCookies('').error === 'empty' && YT.normCookies('hello world').error === 'no_cookies', 'ריק / לא cookies.txt — נדחה');
  ok(YT.normCookies('x'.repeat(YT.IN_MAX + 1)).error === 'too_large', 'גדול מדי — נדחה');
  ok(YT.normCookies(L('.youtube.com', 'SAPISID', 'a b')).error === 'no_cookies' && YT.normCookies(L('.youtube.com', 'SA PISID', 'ab')).error === 'no_cookies', 'ערך/שם עם רווח — לא נכנס');
  ok(YT.normRep({ ok: true }).ok === true && YT.normRep({ ok: false, code: 'blocked' }).code === 'blocked' && YT.normRep({ ok: false, code: 'rm -rf' }) === null, 'דיווח מהשרת — רק קודים מוכרים');
  ok(YT.ytView({ ywo: true }).st === 'off' && YT.ytView({ yk: 'x', ys: 'bad', yc: 'login' }).st === 'bad' && !('yk' in YT.ytView({ yk: 'x' })), 'המצב למסך — בלי העוגיות');
  // 10/12/2026: המסלול החינמי (WARP בעובד) — דלוק כברירת מחדל; לענן רק אחרי שהבדיקה של העובד הצליחה
  ok(YT.ytView({}).w === true && YT.ytView({}).st === 'new' && YT.ytView({ ywo: true }).w === false, 'WARP דלוק בלי הגדרה, המנהל יכול לכבות');
  ok(YT.ytView({ ys: 'ok', yr: 'w' }).rt === 'w' && YT.ytView({ yr: 'rm' }).rt === '' && YT.ytView({ yr: 'p2' }).rt === 'p2', 'המסלול שעבד — רק ערכים מוכרים');
  ok(!YT.ytCloud({}) && YT.ytCloud({ ys: 'ok' }) && !YT.ytCloud({ ys: 'ok', ywo: true }) && !YT.ytCloud({ ys: 'bad' }), 'הטלפון: WARP בלבד — לענן רק אחרי "עובד", ולא כשכבוי');
  ok(YT.normRep({ ok: true, rt: 'w' }).rt === 'w' && !('rt' in YT.normRep({ ok: true, rt: 'evil' })) && YT.normRep({ ok: true, rt: 'p0' }).rt === 'p0', 'דיווח: המסלול — רק w/p0–p2/d');
  ok(YT.ytCloud({ yk: 'x' }) && !YT.ytCloud({ yk: 'x', ys: 'bad' }) && !YT.ytCloud({}), 'הטלפון: יש חשבון ולא נחסם');
  // 10/12/2026: היציאה הביתית
  ok(YT.ytCloud({ yx: 'x' }) && !YT.ytCloud({ yx: 'x', ys: 'bad' }), 'הטלפון: כתובת ביתית בלי חשבון — גם לענן');
  const P = (x) => YT.normProxy(x);
  ok(P('http://u:p@1.2.3.4:8080').list[0] === 'http://u:p@1.2.3.4:8080' && P('http://u:p@1.2.3.4:8080').hosts[0] === '1.2.3.4:8080', 'פרוקסי בפורמט URL');
  ok(P('geo.example.net:12321:user_x:pa@ss').list[0] === 'http://user_x:pa%40ss@geo.example.net:12321' && P('5.6.7.8:3128').list[0] === 'http://5.6.7.8:3128', 'host:port:user:pass ו־host:port (כמו בלוח של הספק) → http');
  ok(P('socks5h://u:p@h.example.com:1080').list && P('http://x.example.com:80').list[0] === 'http://x.example.com:80', 'socks5h ו־:80');
  ok(['http://127.0.0.1:80', '10.0.0.1:80:a:b', 'http://[::1]:80', 'http://localhost:8080', 'http://x.example.com', 'ftp://x.example.com:21', 'http://x.example.com:80/p', 'a b', 'http://h.local:1'].every((x) => P(x).error === 'px_fmt'), 'פנימי / בלי פורט / נתיב / סכימה אחרת — נדחה');
  ok(P('').error === 'px_empty' && P('a.example.com:1\nb.example.com:2\nc.example.com:3\nd.example.com:4').error === 'px_many', 'ריק / יותר מ־3 — נדחה');
  ok(YT.normRep({ ok: false, code: 'px' }).code === 'px', 'דיווח: px = הכתובת הביתית לא עונה');
  const pv = YT.ytView({ yx: 'sealed', yxn: 2, yxh: 'a.example.com:1 b.example.com:2' });
  ok(pv.on && !pv.ac && pv.px === 2 && pv.ph.join() === 'a.example.com:1,b.example.com:2' && pv.st === 'new' && !JSON.stringify(pv).includes('sealed'), 'המצב למסך — רק המארחים, בלי הכתובות');
  const SS = require(path.join(root, 'ibkr-proxy/lib/studio.js'));
  ok(['yk', 'yv', 'ya', 'yn', 'ye', 'ys', 'yc', 'yt', 'yo', 'yp', 'yb'].every((k) => !SS.JSON_FIELDS.includes(k)), 'שמות השדות לא ב־JSON_FIELDS (חל על כל האוספים)');

  /* ---------- 2. השרתון ---------- */
  const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const fb = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  Object.assign(process.env, {
    R2L_ACCOUNT_ID: ACC, R2L_ACCESS_KEY_ID: 'AKTEST', R2L_SECRET_ACCESS_KEY: 'sekret/xyz', R2L_BUCKET: 'snb-studio',   // הדלי המדומה היחיד
    GDRIVE_SA_KEY: JSON.stringify({ client_email: 'sa@p.iam.gserviceaccount.com', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
    LIBRARY_READERS: 'owner@example.com', STUDIO_USERS: 'other@example.com', SNB_SITEWATCH: 'off', SNB_ADMINWATCH: 'off', SNB_FUNDWATCH: 'off',
  });
  for (const k of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'IBKR_VAULT_KEY']) delete process.env[k];
  const gauth = require(path.join(root, 'ibkr-proxy/lib/gauth.js'));
  const R2 = require(path.join(root, 'ibkr-proxy/lib/r2.js'));
  const studio = require(path.join(root, 'ibkr-proxy/api/studio.js'));
  gauth._reset(); studio._reset(); R2._reset();
  const keys = { k1: fb.publicKey.export({ type: 'spki', format: 'pem' }) };
  const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const tnow = Math.floor(Date.now() / 1000);
  const tok = (sub, email) => {
    const hd = b64u({ alg: 'RS256', kid: 'k1' }), bd = b64u({ aud: 'yishaiguedj1-c786e', iss: 'https://securetoken.google.com/yishaiguedj1-c786e', sub, iat: tnow - 5, exp: tnow + 3000, email, email_verified: true });
    return hd + '.' + bd + '.' + crypto.sign('RSA-SHA256', Buffer.from(hd + '.' + bd), fb.privateKey).toString('base64url');
  };
  const OWNER = tok('ownerUid0001', 'owner@example.com'), OTHER = tok('otherUid0002', 'other@example.com');
  const R = fakeR2();
  const db = new Map();
  let utSeq = 0;
  const J = (o, st = 200) => ({ status: st, ok: st < 300, json: async () => o, text: async () => JSON.stringify(o), headers: { get: () => null } });
  const fetchAll = async (url, opt = {}) => {
    if (url.includes('.r2.cloudflarestorage.com')) return R.fetch(url, opt);
    if (url.includes('oauth2.googleapis.com/token')) return J({ access_token: 'SA', expires_in: 3600 });
    if (url.endsWith('/documents:runQuery')) {
      const q = JSON.parse(opt.body).structuredQuery, w = q.where, col = q.from[0].collectionId;
      const fl = !w ? [] : w.fieldFilter ? [w.fieldFilter] : w.compositeFilter.filters.map((f) => f.fieldFilter);
      return J([...db.entries()].filter(([k, v]) => k.startsWith(col + '/') && fl.every((f) => v.fields[f.field.fieldPath] && v.fields[f.field.fieldPath].stringValue === f.value.stringValue))
        .map(([k, v]) => ({ document: { name: 'projects/p/databases/(default)/documents/' + k, fields: v.fields, updateTime: v.ut } })).concat([{ readTime: 'x' }]));
    }
    const lm = url.match(/\/documents\/([A-Za-z]+)\?(.*)$/);
    if (lm && (opt.method || 'GET') === 'GET') return J({ documents: [] });
    const m = url.match(/\/documents\/([A-Za-z]+)\/([A-Za-z0-9_-]+)(?:\?(.*))?$/);
    if (!m) return J({}, 404);
    const k = m[1] + '/' + m[2], cur = db.get(k);
    if ((opt.method || 'GET') === 'GET') return cur ? J({ fields: cur.fields, updateTime: cur.ut }) : J({}, 404);
    if (opt.method === 'DELETE') { db.delete(k); return J({}); }
    if (opt.method === 'PATCH') {
      const qp = new URLSearchParams(m[3] || '');
      const mask = qp.getAll('updateMask.fieldPaths'), pre = qp.get('currentDocument.updateTime');
      if (pre && (!cur || cur.ut !== pre)) return J({}, 400);
      const body = JSON.parse(opt.body).fields;
      db.set(k, { fields: mask.length ? Object.assign({}, cur ? cur.fields : {}, ...mask.map((f) => ({ [f]: body[f] }))) : body, ut: 't' + (++utSeq) });
      return J({});
    }
    return J({}, 400);
  };
  let NOW = R.now;
  const deps = () => ({ verify: { keys }, fetch: fetchAll, now: NOW });
  const call = async (body, worker, get) => {
    const res = { code: 0, j: null, setHeader() {}, status(c) { res.code = c; return res; }, json(o) { res.j = o; return res; }, end() { return res; } };
    const req = { method: get ? 'GET' : 'POST', query: {}, body, headers: worker || get ? {} : { origin: 'https://yishaiguedj1.github.io' }, socket: { remoteAddress: '9.9.9.9' } };
    await studio._handler(req, res, deps());
    return res;
  };
  const api = (op, b) => call(Object.assign({}, b, { op, idToken: OWNER })).then((r) => r.j);
  const other = (op, b) => call(Object.assign({}, b, { op, idToken: OTHER })).then((r) => r.j);
  const raw = (op, b, who) => call(Object.assign({}, b, { op, idToken: who || OWNER }));
  const S = require(path.join(root, 'ibkr-proxy/lib/studio.js'));
  const SID = 'ytsrv0000001', STOK = S.newServerToken(SID);
  db.set('studioServers/' + SID, { fields: S.toFields({ th: S.keyHash(STOK), name: 'test', created: NOW, by: 'ownerUid0001' }), ut: 't0' });
  // 10/12/2026: שרת שני — מגבלת הקצב (20 בדקה לשרת, לפי השעון האמיתי) לא נוגעת בבלוק של המסלול החינמי
  const SID2 = 'ytsrv0000002', STOK2 = S.newServerToken(SID2);
  db.set('studioServers/' + SID2, { fields: S.toFields({ th: S.keyHash(STOK2), name: 'test2', created: NOW, by: 'ownerUid0001' }), ut: 't0' });
  const srvAs = (tok) => async (b) => {
    const res = { code: 0, j: null, setHeader() {}, status(x) { res.code = x; return res; }, json(o) { res.j = o; return res; }, end() { return res; } };
    await studio._handler({ method: 'POST', query: {}, body: Object.assign({ op: 'ytCk' }, b), headers: { authorization: 'Bearer ' + tok }, socket: { remoteAddress: '9.9.9.8' } }, res, deps());
    return res;
  };
  let srv = srvAs(STOK);
  /* ---------- 2. השרתון ---------- */
  let r = await srv({ v: 0 });
  ok(r.code === 200 && r.j.v === 0 && !r.j.ck, 'בלי חשבון — השרת מקבל גרסה 0 ובלי עוגיות');
  ok((await raw('adminYt', { set: GOOD }, OTHER)).code === 403, 'לא מנהל — 403');
  ok((await raw('adminYt', { set: L('.youtube.com', 'PREF', 'x') })).j.error === 'not_logged_in', 'עוגיות אורח — 400 not_logged_in');
  let a = await api('adminYt', { set: GOOD });
  ok(a.ok && a.yt.on && a.yt.n === 4 && a.yt.st === 'new' && !JSON.stringify(a).includes('aaaBBB'), 'המנהל שומר — המסך מקבל רק מצב, בלי העוגיות');
  // 25/10/2026: קובץ אמיתי גדול מ־4KB — עד הבדיקה הזו השומר הכללי (4KB) דחה כל קובץ אמיתי ב־too_large
  const BIG = GOOD + Array.from({ length: 160 }, (_, i) => L('.youtube.com', 'C' + i, 'v'.repeat(120))).join('\n') + '\n';
  ok(BIG.length > 20000 && (await raw('adminYt', { set: BIG })).code === 200, 'קובץ עוגיות של ~23KB נשמר (לא נחסם בשומר הגודל)');
  ok((await raw('adminYt', { set: 'x'.repeat(70000) })).code === 413, 'מעל 64KB — 413');
  ok((await raw('status', { pad: 'x'.repeat(5000) })).code === 413, 'שאר הפעולות — עדיין 4KB');
  a = await api('adminYt', { set: GOOD });
  const stored = JSON.stringify(db.get('studioVault/_ytck'));
  ok(!stored.includes('aaaBBB') && !stored.includes('x1y2z3'), 'בכספת — מוצפן (אין ערך גלוי ב־Firestore)');
  const log = [...db.entries()].filter(([k]) => k.startsWith('sysLog/')).map(([, v]) => v.fields.k.stringValue);
  ok(log.includes('yt_set') && ![...db.entries()].filter(([k]) => k.startsWith('sysLog/')).some(([, v]) => JSON.stringify(v).includes('aaaBBB')), 'יומן הפעולות: yt_set, בלי העוגיות');
  r = await srv({ v: 0 });
  const V = r.j.v;
  ok(r.j.v > 0 && r.j.ck === c.text, 'השרת מקבל את העוגיות (מפוענחות) כשהגרסה שונה');
  r = await srv({ v: V });
  ok(r.j.same === true && !r.j.ck, 'אותה גרסה — לא שולחים שוב');
  const st1 = await api('status', {});
  ok(st1.yc === false || st1.yc === true, 'status מחזיר yc');
  // ה־R2 של הסטודיו לא מוגדר בבדיקה → url=false → yc=false; הכלל: yc רק עם הורדה מקישור
  ok(st1.yc === (st1.url === true), 'yc רק כשהורדה מקישור פתוחה');
  r = await srv({ v: V, rep: { ok: false, code: 'blocked' } });
  ok(YT.ytView((await api('adminYt', {})).yt).st !== 'bad' && (await api('adminYt', {})).yt.st === 'new', 'חסימה אחת — עוד לא "נחסם"');
  r = await srv({ v: V, rep: { ok: true } });
  ok((await api('adminYt', {})).yt.st === 'ok', 'הצלחה — "עובד" ומאפסת את הספירה');
  await srv({ v: V, rep: { ok: false, code: 'blocked' } });
  await srv({ v: V, rep: { ok: false, code: 'login' } });
  a = await api('adminYt', {});
  ok(a.yt.st === 'bad' && a.yt.sc === 'login', 'שתי חסימות ברצף — "נחסם", עם הקוד האחרון');
  await srv({ v: V - 1, rep: { ok: true } });
  ok((await api('adminYt', {})).yt.st === 'bad', 'דיווח על גרסה ישנה — לא נספר');
  const PUT = GOOD.replace('aaaBBB/ccc', 'rotated999');
  await srv({ v: V, put: PUT });
  r = await srv({ v: 0 });
  ok(r.j.ck.includes('rotated999') && r.j.v === V, 'העוגיות שהשרת עדכן (put) נשמרות — אותה גרסה');
  NOW += 1000;
  a = await api('adminYt', { set: GOOD });
  r = await srv({ v: V, put: PUT.replace('rotated999', 'stale000') });
  ok(r.j.v > V && r.j.ck && !r.j.ck.includes('stale000') && r.j.ck.includes('aaaBBB'), 'put על גרסה ישנה — לא דורס עוגיות חדשות של המנהל');
  ok((await api('adminYt', {})).yt.st === 'new', 'עוגיות חדשות — המצב מתאפס (לא "נחסם")');
  NOW += 1000;
  a = await api('adminYt', { clear: true });
  r = await srv({ v: r.j.v });
  ok(!a.yt.ac && r.j.v > V && !r.j.ck && !r.j.same && r.j.w === 1, 'הסרה — גרסה חדשה בלי עוגיות (השרת מוחק את הקובץ); WARP נשאר');
  // 10/12/2026: היציאה הביתית — בלי חשבון
  ok((await raw('adminYt', { proxy: 'http://u:pw9@1.2.3.4:8080' }, OTHER)).code === 403, 'כתובת ביתית — לא מנהל: 403');
  ok((await raw('adminYt', { proxy: 'http://127.0.0.1:8080' })).j.error === 'px_fmt', 'כתובת פנימית — 400 px_fmt');
  NOW += 1000;
  a = await api('adminYt', { proxy: 'http://u:pw9secret@1.2.3.4:8080\n5.6.7.8:3128:u2:pw8secret' });
  ok(a.ok && a.yt.on && !a.yt.ac && a.yt.px === 2 && a.yt.ph.join() === '1.2.3.4:8080,5.6.7.8:3128' && a.yt.st === 'new' && !JSON.stringify(a).includes('secret'), 'כתובת ביתית נשמרת — המסך מקבל רק את המארחים');
  ok(!JSON.stringify(db.get('studioVault/_ytck')).includes('secret'), 'בכספת — הכתובות מוצפנות');
  ok([...db.entries()].filter(([k]) => k.startsWith('sysLog/')).some(([, v]) => v.fields.k.stringValue === 'yt_px') && ![...db.entries()].filter(([k]) => k.startsWith('sysLog/')).some(([, v]) => JSON.stringify(v).includes('secret')), 'יומן הפעולות: yt_px, בלי הסיסמה');
  r = await srv({ v: 0 });
  const PV = r.j.v;
  ok(PV > 0 && !r.j.ck && r.j.px.join() === 'http://u:pw9secret@1.2.3.4:8080,http://u2:pw8secret@5.6.7.8:3128' && r.j.st === '', 'השרת מקבל את הכתובות (מפוענחות), בלי עוגיות');
  await srv({ v: PV, rep: { ok: false, code: 'px' } });
  r = await srv({ v: PV, rep: { ok: false, code: 'blocked' } });
  a = await api('adminYt', {});
  ok(a.yt.st === 'bad' && a.yt.sc === 'blocked' && r.j.st === 'bad' && r.j.same, 'כתובת ביתית בלי חשבון — דיווחים נספרים, ו"נחסם" חוזר לשרת (בדיקה כל חצי שעה)');
  r = await srv({ v: PV, rep: { ok: true } });
  ok((await api('adminYt', {})).yt.st === 'ok', 'בדיקת הבריאות הצליחה — חוזר ל"עובד" לבד');
  a = await api('adminYt', { set: GOOD });
  r = await srv({ v: 0 });
  ok(r.j.ck && r.j.px && r.j.px.length === 2 && a.yt.ac && a.yt.px === 2, 'חשבון + כתובת ביתית — שניהם יוצאים לשרת');
  a = await api('adminYt', { proxyClear: true });
  r = await srv({ v: 0 });
  ok(a.yt.on && a.yt.ac && !a.yt.px && r.j.ck && !r.j.px, 'הסרת הכתובות — החשבון נשאר');
  a = await api('adminYt', { clear: true });
  ok(a.yt.on && a.yt.w && !a.yt.ac && !a.yt.px && a.yt.st === 'new', 'בלי שניהם — רק המסלול החינמי');
  // 10/12/2026: המסלול החינמי — דיווחים בלי חשבון ובלי כתובת, המסלול שעבד נשמר, מתג במרכז הניהול
  srv = srvAs(STOK2);
  r = await srv({ v: 0 });
  const WV = r.j.v;
  ok(r.j.w === 1 && !r.j.ck && !r.j.px, 'השרת מקבל w=1 בלי הגדרה');
  await srv({ v: WV, rep: { ok: true, rt: 'w' } });
  a = await api('adminYt', {});
  ok(a.yt.st === 'ok' && a.yt.rt === 'w' && db.get('studioVault/_ytck').fields.yr.stringValue === 'w', 'WARP עבד — "עובד · דרך המסלול החינמי"');
  ok((await raw('adminYt', { warp: false }, OTHER)).code === 403, 'מתג WARP — לא מנהל: 403');
  NOW += 1000;
  a = await api('adminYt', { warp: false });
  r = await srv({ v: WV });
  ok(!a.yt.on && !a.yt.w && a.yt.st === 'off' && r.j.w === 0 && r.j.v > WV, 'כיבוי WARP — כבוי, גרסה חדשה, והשרת מקבל w=0');
  await srv({ v: r.j.v, rep: { ok: true, rt: 'w' } });
  ok((await api('adminYt', {})).yt.st === 'off', 'כבוי — דיווח לא נספר');
  ok([...db.entries()].filter(([k]) => k.startsWith('sysLog/')).some(([, v]) => v.fields.k.stringValue === 'yt_w'), 'יומן הפעולות: yt_w');
  NOW += 1000;
  a = await api('adminYt', { warp: true });
  ok(a.yt.w && a.yt.st === 'new', 'הדלקה — "נבדק בדקות הקרובות"');
  ok((await (async () => { const x = { code: 0, setHeader() {}, status(q) { x.code = q; return x; }, json() { return x; } }; await studio._handler({ method: 'POST', query: {}, body: { op: 'ytCk', v: 0 }, headers: { authorization: 'Bearer ' + SID + '-' + 'x'.repeat(43) }, socket: { remoteAddress: '9.9.9.7' } }, x, deps()); return x.code; })()) === 401, 'טוקן שרת שגוי — 401');

  /* ---------- 3. בדיקת המוכנות ---------- */
  const AO = require(path.join(root, 'ibkr-proxy/lib/adminov.js'));
  const base = { now: NOW, cache: {}, builds: {}, api: {} };
  ok(!AO.readyView(base).checks.some((x) => x.k === 'yt'), 'בלי חשבון — אין בדיקה');
  ok(AO.readyView(Object.assign({ yt: { on: true, st: 'ok' } }, base)).checks.find((x) => x.k === 'yt').ok === true, 'חשבון עובד — עוברת');
  ok(AO.readyView(Object.assign({ yt: { on: true, st: 'bad', sc: 'blocked' } }, base)).checks.find((x) => x.k === 'yt').ok === false, 'נחסם — נכשלת (והבדיקה המתוזמנת שולחת התראה)');
  ok(AO.LOG_KINDS ? AO.LOG_KINDS.includes('yt_set') : !!AO.logEntry('yt_set', '4', 'a@b.co', NOW), 'yt_set ביומן הפעולות');

  /* ---------- 4. הטלפון ---------- */
  const st = fs.readFileSync(path.join(root, 'studio.js'), 'utf8');
  ok(/ui\.yc = j\.yc === true;/.test(st), 'הטלפון קורא yc מ־status');
  ok(/export const cloudBlocked = \(r\) => \/\^youtube\/i\.test\(String\(\(r && r\.s\) \|\| ''\)\) && !ui\.yc;/.test(st), 'עם חשבון בשרת — יוטיוב לא חסום לענן');
  ok(/if \(ui\.url && !ui\.yc && ytHost\(L\.u\)\) \{ L\.st = 'err'; L\.e = 'yt'; \}/.test(st), 'בלי האפליקציה: יוטיוב נעצר רק כשאין חשבון בשרת');
  const adm = fs.readFileSync(path.join(root, 'admin-app.js'), 'utf8');
  ok(/page\('yt'/.test(adm) && /api\('adminYt'/.test(adm) && !/\.ck\b/.test(adm.slice(adm.indexOf("page('yt'"), adm.indexOf("page('infra'"))), 'מרכז הניהול: עמוד יוטיוב, בלי שדה עוגיות שחוזר');
  const tr = adm.match(/const ytTrim = [\s\S]*?\n\}\)\.join\('\\n'\);/);
  ok(!!tr, 'מרכז הניהול מסנן ייצוא מלא לפני השליחה (ytTrim)');
  const ytTrim = tr && new Function(tr[0] + '; return ytTrim;')();
  const ALL = ['# Netscape HTTP Cookie File', L('.facebook.com', 'c_user', '1'), L('.youtube.com', 'SAPISID', 'a'), '#HttpOnly_' + L('accounts.google.com', 'LSID', 'b'), L('.evil-youtube.com', 'X', 'c'), L('bank.co.il', 'S', 'd')].join('\r\n');
  ok(ytTrim && ytTrim(ALL).split('\n').length === 2 && !/facebook|bank|evil/.test(ytTrim(ALL)), 'ytTrim משאיר רק יוטיוב וגוגל');
  ok(/needYt\(\{ set: ck \}\)/.test(adm), 'נשלח הקובץ המסונן');
  const DL = require(path.join(root, 'ibkr-proxy/lib/devlog.js'));
  ok(!/aaaBBB|x1y2z3/.test(DL.redact(GOOD)) && !/q1w2/.test(DL.redact('SID=q1w2; __Secure-3PAPISID=q1w2')), 'עוגיות לא נכנסות ליומן (redact)');
  ok(!/pw7z/.test(DL.redact('python -m yt_dlp --proxy http://u:pw7z@1.2.3.4:8080 -J')) && !/pw7z/.test(DL.redact('ERROR: Unable to connect to proxy socks5h://u:pw7z@h.example.com:1080')), 'הכתובת הביתית (משתמש וסיסמה) לא נכנסת ליומן (redact)');

  /* ---------- 4ב. PO token בתמונת העובד (25/10/2026) ---------- */
  const df = fs.readFileSync(path.join(root, 'infra/worker/Dockerfile'), 'utf8');
  ok(/ARG BGUTIL_COMMIT=[0-9a-f]{40}\n/.test(df) && /test "\$\(git -C \/tmp\/b rev-parse HEAD\)" = "\$BGUTIL_COMMIT"/.test(df) && /deno install --allow-scripts=npm:canvas --frozen/.test(df), 'bgutil — תגית וקומיט נעולים, תלויות לפי deno.lock');
  ok(/COPY --from=bgutil \/opt\/bgutil \/opt\/bgutil/.test(df) && /getpot_bgutil_script/.test(df), 'הסקריפט בתמונה הסופית, והפלאגין נבדק בבנייה');
  for (const f of ['requirements.lock', 'requirements-arm64.lock']) {
    ok(/bgutil-ytdlp-pot-provider==2\.0\.2 \\\n    --hash=sha256:[0-9a-f]{64}/.test(fs.readFileSync(path.join(root, 'infra/worker', f), 'utf8')), 'הפלאגין נעול עם hash — ' + f);
  }
  ok(/pot_args\(url\) \+ ref_args/.test(fs.readFileSync(path.join(root, 'translator/fetchurl.py'), 'utf8')), 'fetchurl מעביר את ה־PO token בבדיקה ובהורדה');

  /* ---------- 5. העובד (python) ---------- */
  const py = spawnSync('python3', ['-m', 'unittest', 'tests.test_ytck', 'tests.test_warp'], { encoding: 'utf8', cwd: path.join(root, 'translator') });
  ok(py.status === 0 && /\nOK\s*$/.test(py.stderr || ''), 'העובד: fetchurl + agent + warp (' + String(py.stderr || '').trim().split('\n').slice(-3).join(' ') + ')');
  console.log('\n' + n + ' בדיקות עברו');
})().catch((e) => { console.error(e); process.exit(1); });

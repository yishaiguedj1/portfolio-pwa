// 1/12/2026 (בקשת המשתמש — "הסרטון חסום במדינה של השרת שלנו"): gr = הסרטון עובר דרך Studio לאנדרואיד. הטלפון מושך את
// הזרמים מהאתר ומעביר כל חלק ישר ל־R2 (בלי קובץ בטלפון), והעובד מחבר קול+וידאו. השרתון האמיתי מול Firestore ו־R2 מדומים,
// ובדיקות מקור לעובד, לאפליקציה ולאתר. הרצה: node tests/studio-gr.test.js
const path = require('path');
const crypto = require('crypto');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const { fakeR2, ENV } = require('./_r2fake');

(async () => {
  const sa = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const fb = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  Object.assign(process.env, ENV, {
    GDRIVE_SA_KEY: JSON.stringify({ client_email: 'sa@p.iam.gserviceaccount.com', private_key: sa.privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
    LIBRARY_READERS: 'owner@example.com', STUDIO_USERS: 'other@example.com',
  });
  delete process.env.IBKR_VAULT_KEY;
  const gauth = require(path.join(root, 'ibkr-proxy/lib/gauth.js'));
  const R2 = require(path.join(root, 'ibkr-proxy/lib/r2.js'));
  const SR = require(path.join(root, 'ibkr-proxy/lib/studior2.js'));
  const S = require(path.join(root, 'ibkr-proxy/lib/studio.js'));
  const studio = require(path.join(root, 'ibkr-proxy/api/studio.js'));
  const store = await import(path.join(root, 'studiostore.js'));
  gauth._reset(); studio._reset(); R2._reset();

  const keys = { k1: fb.publicKey.export({ type: 'spki', format: 'pem' }) };
  const b64u = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const tnow = Math.floor(Date.now() / 1000);
  const tok = (sub, email) => {
    const hd = b64u({ alg: 'RS256', kid: 'k1' }), bd = b64u({ aud: 'yishaiguedj1-c786e', iss: 'https://securetoken.google.com/yishaiguedj1-c786e', sub, iat: tnow - 5, exp: tnow + 3000, email, email_verified: true });
    return hd + '.' + bd + '.' + crypto.sign('RSA-SHA256', Buffer.from(hd + '.' + bd), fb.privateKey).toString('base64url');
  };
  const OWNER = tok('ownerUid0001', 'owner@example.com'), OTHER = tok('otherUid0002', 'other@example.com');

  /* Firestore מדומה (כתיבה חלקית, כתיבה בתנאי, runQuery בשוויונות) + R2 מדומה */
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
    const lm = url.match(/\/documents\/([A-Za-z]+)\?(.*)$/);   // רשימת אוסף (הגיבוי היומי)
    if (lm && (opt.method || 'GET') === 'GET') {
      return J({ documents: [...db.entries()].filter(([k]) => k.startsWith(lm[1] + '/')).map(([k, v]) => ({ name: 'projects/p/databases/(default)/documents/' + k, fields: v.fields, updateTime: v.ut })) });
    }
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
  const deps = () => ({ verify: { keys }, fetch: fetchAll, now: R.now });
  const call = async (body, worker) => {
    const res = { code: 0, j: null, setHeader() {}, status(c) { res.code = c; return res; }, json(o) { res.j = o; return res; }, end() { return res; } };
    const req = { method: 'POST', query: {}, body, headers: worker ? {} : { origin: 'https://yishaiguedj1.github.io' }, socket: { remoteAddress: '9.9.9.9' } };
    await studio._handler(req, res, deps());
    return res;
  };
  const phone = (who) => (op, b) => call(Object.assign({}, b, { op, idToken: who })).then((r) => r.j);
  const api = phone(OWNER);
  const fs = require('fs');
  const F = (id) => db.get('studioJobs/' + id).fields;
  const setF = (id, o) => Object.assign(F(id), o);

  /* ---------- 1. הצורה ---------- */
  const base = { name: '0mz54T1mfKg', size: 1, type: 'video/url', dur: 0, from: 'en', to: ['he'], mode: 'haiku-high', out: ['same'], eng: 'api', cap: 5,
    src: 'url', url: 'https://youtu.be/0mz54T1mfKg', pick: { h: 0 } };
  const sp = S.normSpec(Object.assign({}, base, { gr: 1 }));
  ok(sp && sp.gr === 1 && sp.vc === 1 && sp.src === 'url', 'gr: עבודה מקישור, הסרטון ברקע (vc)');
  ok(!('gr' in S.normSpec(Object.assign({}, base, { src: undefined, url: undefined, pick: undefined, size: 9, gr: 1 }))), 'gr רק מקישור');
  ok(!('gr' in S.normSpec(base)) && !('vc' in S.normSpec(base)), 'בלי gr — כמו קודם');
  ok(S.GR_ERRS.join() === 'url_geo,url_blocked', 'GR_ERRS: חסום במדינה / "לא בוט"');
  ok(S.grOk({ kind: 'tr', spec: base, err: 'url_geo' }, 'failed') && S.grOk({ kind: 'tr', spec: base, err: 'url_blocked' }, 'failed') && !S.grOk({ kind: 'tr', spec: base, err: 'url_gone' }, 'failed')
    && !S.grOk({ kind: 'tr', spec: base, err: 'url_geo' }, 'running') && S.grOk({ kind: 'tr', spec: sp }, 'new') && !S.grOk({ kind: 'tr', spec: Object.assign({}, base, { eng: undefined }), err: 'url_geo' }, 'failed'),
    'grOk: רק נכשלה בחסימה (או כבר gr), במצב השרת');
  ok(S.startDue({ state: 'new', kind: 'tr', created: 0, spec: sp }, 3600e3, 24 * 3600e3) === false && S.startDue({ state: 'new', kind: 'tr', created: 0, spec: base }, 3600e3, 24 * 3600e3) === true,
    'הבדיקה המתוזמנת לא מתחילה עבודת gr (הטלפון מתחיל אחרי הקול)');

  /* ---------- 2. מדף הקישור: נוצרת עם gr, הטלפון מעלה את הקול ומתחיל ---------- */
  let j = await api('create', { spec: Object.assign({}, base, { gr: 1 }) });
  ok(j.ok && j.job.spec.gr === 1 && SR.isFolder(j.job.folder), 'עבודת gr נוצרת עם תיקייה ב־R2');
  const GJ = j.job.id, FOLDER = j.job.folder;
  ok((await api('start', { job: GJ })).error === 'no_files', '"התחל" מהדף — לא לפני שהקול עלה מהטלפון');
  const pk = await api('phKey', { job: GJ });
  ok(pk.ok && S.KEY_RE.test(pk.key), 'מפתח טלפון לעבודת gr');
  const ph = (op, b) => call(Object.assign({ op, job: GJ, key: pk.key }, b), true).then((x) => x.j);
  ok((await ph('phGr', {})).ok, 'phGr — כבר מסומנת: ok');
  j = await ph('phJob', {});
  ok(j.ok && j.job.u === base.url && j.job.pk.h === 0 && j.job.a === false && j.job.v === false, 'phJob: הקישור והבחירה מהעבודה, בלי קול ובלי סרטון');
  ok((await ph('phBurn', { pbn: { s: 'run', p: 0.1 } })).error === 'not_ph' && (await ph('phClaim', {})).error === 'not_ph', 'בלי צריבה ובלי שלבים בטלפון');
  ok((await ph('phStart', {})).error === 'no_files', 'בלי קול — לא מתחילים');
  const audio = crypto.randomBytes(120000);
  const u = await ph('phUp', { size: audio.length, type: 'audio/mp4', name: 'Django.audio.m4a' });
  ok(u.ok && SR.inFolder(u.id, FOLDER), 'הקול עולה לתיקייה של העבודה');
  await R.fetch(u.urls[1], { method: 'PUT', body: audio });
  ok((await ph('phDone', { id: u.id, up: u.up })).ok && (await ph('phFile', { which: 'a', id: u.id })).ok && F(GJ).fa, 'הקול נרשם');
  j = await ph('phStart', { nm: 'Django, Prepare a Coffin\u0007 (1968)', dur: 5521.4 });
  const gj = (await api('job', { job: GJ })).job;
  ok(j.ok && j.state === 'queued' && gj.state === 'queued' && gj.spec.name === 'Django, Prepare a Coffin (1968)' && gj.spec.dur === 5521, 'התחילה, עם השם והאורך מהאתר');
  ok((await ph('phStart', { nm: 'x', dur: 9 })).state === 'queued' && (await api('job', { job: GJ })).job.spec.name !== 'x', 'phStart שני — לא מתחיל שוב ולא משנה שם');

  /* ---------- 3. הסרטון (רק וידאו) עולה ברקע — הגודל נקבע בהעלאה הראשונה ---------- */
  const vbuf = crypto.randomBytes(300000);
  const vu = await ph('phUp', { v: true, size: vbuf.length, type: 'video/mp4', name: 'Django.vo.mp4' });
  ok(vu.ok && (await api('job', { job: GJ })).job.spec.size === vbuf.length, 'הגודל האמיתי של הסרטון — מההעלאה הראשונה');
  await R.fetch(vu.urls[1], { method: 'PUT', body: vbuf });
  ok((await ph('phVp', { p: 0.5, r: 3e6 })).ok, 'דיווח התקדמות');
  ok((await ph('phDone', { v: true, id: vu.id, up: vu.up })).ok && (await ph('phFile', { v: true, which: 'v', id: vu.id })).ok && F(GJ).fv, 'הסרטון נרשם (fv) — העובד מחבר אותו לקול');
  ok((await ph('phVp', { p: 0.9 })).done === true, 'אחרי הרישום — "כבר עלה"');

  /* ---------- 4. מדף העבודה: נכשלה "חסום במדינה" → להמשיך דרך הטלפון ---------- */
  j = await api('create', { spec: Object.assign({}, base, { dur: 600, size: 170e6, pick: { v: '399', a: '251', h: 1080 } }) });
  const FJ = j.job.id;
  ok((await api('phKey', { job: FJ })).error === 'state', 'עבודה מקישור שלא נכשלה בחסימה — בלי מפתח');
  setF(FJ, { state: { stringValue: 'failed' }, err: { stringValue: 'url_gone' }, ended: { integerValue: String(R.now) } });
  ok((await api('phKey', { job: FJ })).error === 'state', 'נכשלה מסיבה אחרת (נמחק) — בלי מפתח');
  setF(FJ, { err: { stringValue: 'url_geo' } });
  const pk2 = await api('phKey', { job: FJ });
  ok(pk2.ok && S.KEY_RE.test(pk2.key), 'נכשלה "חסום במדינה" — מפתח לטלפון');
  const ph2 = (op, b) => call(Object.assign({ op, job: FJ, key: pk2.key }, b), true).then((x) => x.j);
  ok((await ph2('phJob', {})).error === 'not_gr' && (await ph2('phUp', { size: 10 })).error === 'not_gr', 'לפני הסימון (phGr) — שום פעולה אחרת');
  ok((await ph2('phGr', {})).ok && (await api('job', { job: FJ })).job.spec.gr === 1 && (await api('job', { job: FJ })).job.spec.vc === 1, 'phGr: העבודה מסומנת gr (+vc)');
  j = await ph2('phJob', {});
  ok(j.job.u === base.url && j.job.pk.v === '399' && j.job.state === 'failed', 'הטלפון רואה את הבחירה המקורית (399/251)');
  ok((await ph2('phStart', {})).error === 'state', 'בלי קול — "המשך" לא עובר (canResume)');
  const a2 = crypto.randomBytes(90000);
  const u2 = await ph2('phUp', { size: a2.length, type: 'audio/webm', name: 'x.audio.webm' });
  await R.fetch(u2.urls[1], { method: 'PUT', body: a2 });
  await ph2('phDone', { id: u2.id, up: u2.up });
  ok((await ph2('phFile', { which: 'a', id: u2.id })).ok, 'הקול מהטלפון נרשם');
  j = await ph2('phStart', { nm: 'שם אחר', dur: 1 });
  const fj = (await api('job', { job: FJ })).job;
  ok(j.ok && j.state === 'queued' && fj.state === 'queued' && fj.spec.dur === 600 && fj.spec.name === base.name, '"המשך" מהטלפון: חזרה לתור, בלי לשנות שם ואורך שכבר ידועים');
  setF(FJ, { state: { stringValue: 'failed' }, err: { stringValue: 'url_gone' } });
  ok((await ph2('phGr', {})).ok, 'כבר מסומנת — phGr לא נכשל');

  /* ---------- 5. עבודה רגילה — המפתח לא פותח את מסלול gr ---------- */
  const plain = await api('create', { spec: { name: 'a.mp4', size: 10, to: ['he'], eng: 'api', cap: 5, nu: 1 } });
  const pk3 = await api('phKey', { job: plain.job.id });
  ok((await call({ op: 'phGr', job: plain.job.id, key: pk3.key }, true)).j.error === 'bad_op', 'phGr בעבודה שלא מקישור — לא');
  ok((await call({ op: 'phGr', job: FJ, key: pk3.key }, true)).j.error === 'bad_key', 'מפתח של עבודה אחרת — לא');

  /* ---------- 6. בדיקות מקור: האתר, האפליקציה והעובד מדברים באותה שפה ---------- */
  const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const web = rd('studio.js'), app = rd('app.js');
  const AND = 'android/app/src/studio/';
  const KT = AND + 'java/io/github/yishaiguedj1/snowball/';
  const wErr = (web.match(/export const GR_ERRS = (\[[^\]]*\])/) || [])[1];
  ok(wErr && JSON.stringify(JSON.parse(wErr.replace(/'/g, '"'))) === JSON.stringify(S.GR_ERRS), 'GR_ERRS באתר = GR_ERRS בשרתון');
  ok(/android:scheme="snbstudio" android:host="phgr"/.test(rd(AND + 'AndroidManifest.xml')), 'Studio לאנדרואיד מקבל את snbstudio://phgr');
  ok(/phIntent\('phgr', \{ j: rec\.id, k: c\.k, b: proxyBase\(\) \}, 'grold'\)/.test(web), 'האתר פותח את Studio עם העבודה, המפתח והשרתון; אין Studio — ‎#phpick=!grold');
  ok(/"phgr" -> gr\(d\)/.test(rd(KT + 'PhActivity.kt')), 'PhActivity מנתב את phgr');
  const work = rd(KT + 'PhWork.kt');
  ok(/"phGr"/.test(work) && /"phStart"/.test(work) && /PhGr\.Src\(/.test(work), 'PhWork: phGr → העלאה בזרימה (PhGr.Src) → phStart');
  ok(/r\.e === 'grold'/.test(web) && /\|gr_fmt\|gr_size\|gr_403\|grold\)\$/.test(web), 'האתר מכיר את השגיאות מהטלפון (grold → כפתור ההתקנה)');
  ok(/!r\.up\.gr && \(r\.up\.link/.test(web) && /if \(up\.gr\) \{ run\.phase = 'done'; return; \}/.test(web) && /!rec\.up\.gr && !rec\.up\.started/.test(web), 'האתר לא מתחיל עבודת gr בעצמו (הטלפון מתחיל אחרי שהקול עבר)');
  // השמות מהטלפון ↔ GR_RAW_RE בעובד: וידאו בלי קול ‎.gr.<ext>‎, קול ‎.gr.audio.<ext>‎ — העובד מחבר / חותך רק אותם
  const core = rd(KT + 'PhCore.kt');
  ok(/'a' -> "\$base\.gr\.audio\.\$e"/.test(core) && /'v' -> "\$base\.gr\.\$e"/.test(core), 'PhCore.grName — ‎.gr.audio.‎ / ‎.gr.‎');
  ok(rd('translator/job.py').includes("GR_RAW_RE = re.compile(r'\\.gr\\.(audio\\.)?[a-z0-9]{2,5}$', re.I)"), 'העובד מזהה בדיוק את השמות האלה');
  for (const k of (web.match(/T\('studio(?:Gr\w*|ErrGrMux)'/g) || []).map((x) => x.slice(3, -1))) {
    ok(app.split(k + ': "').length === 3, 'מחרוזת ' + k + ' בעברית ובאנגלית');
  }
  // 2.214.1: באפליקציה הבדיקה רצה בטלפון (ישראל) — אחריה גם בדיקה בשרת, וחסימה מכבה את "ישר לענן" ומציגה את הכפתור בדף הקישור
  ok(/L\.v = rec \? rec\.v : ''; linkSrvGeo\(f, L\); \}/.test(web) && /!GR_LINK\.includes\(L\.sg\)\); \}/.test(web) && /data-k|card\.dataset\.k = 'link-sg'/.test(web), 'האפליקציה: בדיקה בשרת אחרי הבדיקה בטלפון, וההתראה בדף הקישור');
  ok(/if \(GR_LINK\.includes\(L\.sg\)\) \{ flashSafe\(linkErrText\(L\.sg\)\)/.test(web), '"ישר לענן" לא מתחיל כשהשרת חסום');
  for (const f of ['res/values/strings.xml', 'res/values-en/strings.xml']) {
    const bad = rd(AND + f).split('\n').filter((l) => /<string name="phGr/.test(l) && /[^\\]'/.test(l.replace(/<[^>]+>/g, ' ')));
    ok(bad.length === 0, AND + f + ' — בלי גרש לא מוגן במחרוזות phGr (aapt נכשל)');
  }
  console.log('\nכל ' + n + ' הבדיקות עברו ✓');
})().catch((e) => { console.error(e); process.exit(1); });

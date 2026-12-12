// 4/12/2026: תור העבודות בשרת — טיוטות (lib/studiodraft.js, api/studio.js, lib/studior2.js). Firestore ו־R2 מדומים:
// טיוטה לא מתחילה לבד בשום מסלול; הקבצים ב־sq/; אותו קובץ פעם אחת; המגבלה; עריכה מכל מכשיר; רק הבעלים; qgo;
// העתקה מ־sq/ ל־st/ (גם בחלקים) והניקוי; מחיקה אחרי יום עם הקבצים; מפתח משותף נשאר כל עוד צריך אותו.
// הרצה: node tests/studio-drafts.test.js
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
      return J([...db.entries()].filter(([k, v]) => k.startsWith(col + '/') && fl.every((f) => v.fields[f.field.fieldPath] && (f.op === 'LESS_THAN_OR_EQUAL' ? v.fields[f.field.fieldPath].integerValue != null && Number(v.fields[f.field.fieldPath].integerValue) <= Number(f.value.integerValue) : v.fields[f.field.fieldPath].stringValue === f.value.stringValue)))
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
  const DR = require(path.join(root, 'ibkr-proxy/lib/studiodraft.js'));
  const MiB = 1024 * 1024;
  const fsDoc = (id) => { const d = db.get('studioJobs/' + id); return d ? S.fromFields(d.fields) : null; };
  const upRec = (id) => { const d = db.get('studioUp/' + id); return d ? S.fromFields(d.fields) : null; };
  const setDoc = (id, o) => { const d = db.get('studioJobs/' + id); Object.assign(d.fields, S.toFields(o)); };
  const upload = async (job, folder, buf, fp, who = api) => {
    const u = await who('r2up', Object.assign({ job, size: buf.length, type: 'video/mp4', name: 'v.mp4' }, fp ? { fp } : {}));
    if (!u.ok || u.dup) return u;
    const ps = u.ps;
    for (let i = 1; i <= Math.ceil(buf.length / ps); i++) await R.fetch(u.urls[i], { method: 'PUT', body: buf.subarray((i - 1) * ps, i * ps) });
    const d = await who('r2done', { job, id: u.id, up: u.up });
    return Object.assign({}, d, { id: u.id });
  };

  /* ---------- 1. טהור ---------- */
  ok(DR.DR_TTL === 86400e3 && DR.SQ_RULE_DAYS === 2 && DR.DR_MAX === 40 && DR.DR_BYTES === 20 * 1024 ** 3, 'יום (כלל המחיקה ב־R2 — יומיים), 40 טיוטות, 20GB (החלטת המשתמש)');
  ok(DR.DUP_WIN > 0 && DR.DUP_WIN + DR.DR_TTL < DR.SQ_RULE_DAYS * 86400e3, 'קובץ משותף רק כשיספיק להעתיק לפני כלל המחיקה של R2');
  ok(DR.SQ_KEEP > 6 * 3600e3, 'העותק ב־sq/ נשאר אחרי ההעתקה יותר מתוקף קישור ההורדה של העובד (6 שעות)');
  const d1 = { id: 'a', state: 'new', dr: 1, dsz: 10, dfp: 'f'.repeat(64), dfz: 8 }, d2 = { id: 'b', state: 'new', dr: 1, dsz: 9, dfp: 'f'.repeat(64), dfz: 8 };
  ok(DR.drUse([d1, d2, { id: 'c', state: 'queued', dr: 0, dsz: 99 }]).bytes === 11 && DR.drUse([d1, d2]).n === 2, 'אותו סרטון בשתי טיוטות נספר פעם אחת; עבודה שהתחילה — לא נספרת');
  ok(DR.drFull(Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, state: 'new', dr: 1 }))) && !DR.drFull(Array.from({ length: 39 }, (_, i) => ({ id: 'x' + i, state: 'new', dr: 1 }))), '40 טיוטות — מלא');
  ok(DR.drPhase({ dr: 1, state: 'new', dre: 5 }, 6) === 'expire' && DR.drPhase({ dr: 0, mv: 1, dre: 5 }, 6) === 'move' && DR.drPhase({ dr: 0, sqo: ['sq/u/x'], dre: 5 }, 6) === 'sweep'
    && DR.drPhase({ dr: 1, state: 'new', dre: 7 }, 6) === 'none' && DR.drPhase({ dr: 1, state: 'cancelled', dre: 5 }, 6) === 'clear', 'מה הבדיקה המתוזמנת עושה (drPhase)');
  ok(DR.drSpec({ src: 'file', size: 5, name: 'a', mode: 'm1' }, { src: 'url', size: 9, name: 'b', mode: 'm2', url: 'https://x' }).size === 5
    && DR.drSpec({ src: 'file', size: 5 }, { url: 'https://x', mode: 'm2' }).url === undefined, 'עריכה לא משנה את המקור (src, size, name, url)');
  ok(DR.normFu({ a: 1 }) === '{"a":1}' && DR.normFu('x'.repeat(20000)) === null && DR.normFu('[1]') === null && DR.normFu('') === '', 'הטופס השמור — JSON של אובייקט, מוגבל');
  ok(S.startDue({ state: 'new', kind: 'tr', dr: 1, created: 0, updated: 0, spec: { src: 'url' } }, 3600e3, 864e5) === false
    && S.startDue({ state: 'new', kind: 'tr', created: 0, updated: 0, spec: { src: 'url' } }, 3600e3, 864e5) === true, 'startDue: טיוטה אף פעם לא מתחילה לבד (עבודה רגילה — כן)');
  const U = 'ownerUid0001', fid = SR.newId(SR.folderFor('j' + 'A'.repeat(20)));
  ok(SR.keyIn(U, fid, { uid: U, k: 'sq/' + U + '/' + fid }) === 'sq/' + U + '/' + fid && SR.keyIn(U, fid, { uid: 'otherUid0002', k: 'sq/otherUid0002/' + fid }) === 'st/' + U + '/' + fid
    && SR.keyIn(U, fid, { uid: U, k: 'st/otherUid0002/' + fid }) === 'st/' + U + '/' + fid && SR.keyIn(U, fid, null) === 'st/' + U + '/' + fid, 'keyIn: הנתיב מהרשומה רק תחת sq/ של אותו משתמש');
  const scope = require(path.join(root, 'ibkr-proxy/lib/appscope.js'));
  ok(['qgo', 'drEdit', 'create', 'r2up'].every((o) => JSON.stringify(scope.scopeFor('studio', o)) === '["studio"]'), 'SCOPE: qgo ו־drEdit — רק מ־Studio');

  /* ---------- 2. יצירה: טיוטה לא מתחילה ---------- */
  const QU = 'q' + 'a'.repeat(12);
  const spec = { name: 'ep1.mp4', size: 3 * MiB + 11, type: 'video/mp4', dur: 600, from: 'en', to: ['he'], mode: 'haiku-high', out: ['same'], eng: 'api', cap: 5, qu: QU, qn: 'סדרה' };
  ok(S.WL_RE.test(QU), 'מזהה התור תקין');
  ok((await api('create', { spec: Object.assign({}, spec, { qu: undefined }), dr: true })).error === 'bad_draft', 'טיוטה רק בתור');
  ok((await api('create', { spec, dr: true, fu: 'x' })).error === 'bad_fu', 'טופס שאינו JSON — נדחה');
  // 12/12/2026 (שלב ג): דרך Studio לאנדרואיד (nu — האפליקציה מעלה) — טיוטה כמו כל עבודה; המסלול הישן (ph, הכל בטלפון) — לא
  ok((await api('create', { spec: Object.assign({}, spec, { ph: 1 }), dr: true })).error === 'bad_draft', 'ph (הכל בטלפון) — לא טיוטה');
  { const jn = await api('create', { spec: Object.assign({}, spec, { nu: 1 }), dr: true, fu: { tr: [1] } });
    ok(jn.ok && jn.job && jn.job.dr && jn.job.state === 'new', 'nu (האפליקציה מעלה) — טיוטה בשרת');
    if (jn.ok && jn.job) await api('remove', { job: jn.job.id }); }
  let j = await api('create', { spec, dr: true, fu: { tr: [1, 2] }, start: true });
  const A = j.job.id, FA = j.job.folder;
  ok(j.ok && !j.start && j.job.state === 'new' && j.job.dr && j.job.dr.dre === R.now + DR.DR_TTL && j.job.dr.fu === '{"tr":[1,2]}', 'טיוטה נוצרת: חדשה, נשמרת יומיים, הטופס נשמר, start מתעלם');
  ok((await api('start', { job: A })).error === 'draft', 'start על טיוטה — נדחה ("draft")');
  ok((await api('cancel', { job: A })).error === 'draft', 'ביטול טיוטה — נדחה (להסיר)');

  /* ---------- 3. העלאה ל־sq/, רישום, קישור צפייה ---------- */
  const vid = crypto.randomBytes(spec.size), FP = crypto.createHash('sha256').update(vid).digest('hex');
  const ua = await upload(A, FA, vid, FP);
  ok(ua.ok && upRec(ua.id).k === 'sq/' + U + '/' + ua.id && R.objs.has('sq/' + U + '/' + ua.id) && !R.objs.has('st/' + U + '/' + ua.id), 'קובץ של טיוטה — ב־sq/ (לא ב־st/)');
  j = await api('file', { job: A, which: 'v', id: ua.id, folder: FA });
  ok(j.ok && j.job.files.v.size === vid.length, 'רישום הסרטון של הטיוטה (הנתיב מהרשומה)');
  let doc = fsDoc(A);
  ok(doc.dsq.length === 1 && doc.dsz === vid.length && doc.dfp === FP && doc.dfi === ua.id, 'הטיוטה זוכרת את המפתח, הגודל והטביעה');
  const vu = await api('r2url', { job: A, id: ua.id });
  ok(vu.ok && vu.url.includes('/sq/' + U + '/'), 'קישור צפייה לטיוטה (מכל מכשיר) — מ־sq/');

  /* ---------- 4. אותו קובץ פעם אחת ---------- */
  j = await api('create', { spec: Object.assign({}, spec, { vi: undefined }), dr: true });
  const B = j.job.id, FB = j.job.folder;
  const nObj = R.objs.size;
  const ub = await api('r2up', { job: B, size: vid.length, type: 'video/mp4', name: 'v.mp4', fp: FP });
  ok(ub.ok && ub.dup === 1 && SR.inFolder(ub.id, FB) && upRec(ub.id).k === upRec(ua.id).k && R.objs.size === nObj, 'אותו סרטון בטיוטה שנייה — בלי העלאה, אותו קובץ ב־sq/');
  ok((await api('file', { job: B, which: 'v', id: ub.id, folder: FB })).ok, 'רישום הסרטון המשותף בטיוטה השנייה');
  ok(DR.drUse([fsDoc(A), fsDoc(B)].map((x, i) => Object.assign(x, { id: i ? B : A }))).bytes === vid.length, 'נספר פעם אחת במגבלה');

  /* ---------- 5. המגבלה ---------- */
  j = await api('create', { spec, dr: true });
  const C = j.job.id;
  const big = await api('r2up', { job: C, size: DR.DR_BYTES - 10, type: 'video/mp4', name: 'big.mp4' });
  ok(big.error === 'draft_full' && big.dl && big.dl.bm === DR.DR_BYTES && big.dl.nm === 40, 'מעל 20GB בטיוטות — draft_full עם המצב');
  const ok20 = await api('r2up', { job: C, size: 1000, type: 'video/mp4', name: 's.mp4' });
  ok(ok20.ok, 'קובץ קטן — עובר');
  const cr = await api('create', { spec });   // עבודה רגילה לא מושפעת
  ok(cr.ok && !cr.job.dr, 'עבודה רגילה — בלי מגבלת טיוטות');

  /* ---------- 6. עריכה, ורק הבעלים ---------- */
  const other = phone(OTHER);
  const anon = await call({ op: 'qgo', qu: QU });
  ok(anon.code >= 400 && anon.code < 500 && !(anon.j && anon.j.ok) && fsDoc(A).dr === 1, 'בלי טוקן — qgo נדחה');
  ok(!((await call({ op: 'drEdit', job: A, fu: {} })).j || {}).ok, 'בלי טוקן — drEdit נדחה');
  ok((await other('drEdit', { job: A, spec: Object.assign({}, spec, { mode: 'sonnet-high' }) })).error === 'no_job', 'משתמש אחר — לא עורך טיוטה שלי');
  ok((await other('r2url', { job: A, id: ua.id })).error === 'no_job', 'משתמש אחר — לא רואה את הקובץ של הטיוטה');
  ok((await other('qgo', { qu: QU })).error === 'no_drafts' && fsDoc(A).dr === 1, 'משתמש אחר — qgo על התור שלי לא מתחיל כלום');
  ok((await other('qgo', { ids: [A, B] })).error === 'no_drafts' && fsDoc(B).dr === 1, 'משתמש אחר — גם לפי מזהים');
  j = await api('drEdit', { job: A, spec: Object.assign({}, spec, { size: 5, name: 'זר.mp4', to: ['he'], cap: 3 }), fu: { cut: [10, 20] } });
  ok(j.ok && j.job.spec.size === spec.size && j.job.spec.name === spec.name && j.job.spec.cap === 3 && j.job.dr.fu === '{"cut":[10,20]}', 'עריכה: ההגדרות והטופס משתנים, המקור לא');
  ok((await api('drEdit', { job: A, spec: Object.assign({}, spec, { qu: 'q' + 'b'.repeat(12) }) })).spec === undefined && fsDoc(A).spec.qu === QU, 'עריכה לא מעבירה לתור אחר');
  ok((await api('drEdit', { job: A, fu: '[1]' })).error === 'bad_fu', 'טופס לא תקין — נדחה');
  ok((await api('drEdit', { job: cr.job.id, fu: {} })).error === 'state', 'עבודה רגילה — לא נערכת כטיוטה');

  /* ---------- 7. phStart לא מתחיל טיוטה ---------- */
  const apiSrc = require('fs').readFileSync(path.join(root, 'ibkr-proxy/api/studio.js'), 'utf8');
  const phs = apiSrc.slice(apiSrc.indexOf("if (op !== 'phStart')"), apiSrc.indexOf('const q = await queueApi(deps, job.uid, job, now);', apiSrc.indexOf("if (op !== 'phStart')")));
  ok(/if \(job\.dr === 1\) return res\.status\(409\)\.json\(\{ ok: false, error: 'draft'/.test(phs), 'phStart (Studio לאנדרואיד) — טיוטה לא מתחילה אחרי ההעלאה');
  const sj = apiSrc.slice(apiSrc.indexOf('async function startJob0('), apiSrc.indexOf('async function startAll('));
  ok(/job\.dr === 1 && !g\.go/.test(sj) && /startAll[\s\S]*S\.startDue\(/.test(apiSrc.slice(apiSrc.indexOf('async function startAll('))), 'startJob0 מסרב לטיוטה בלי go; startAll עובר דרך startDue');

  /* ---------- 8. qgo של הבעלים ---------- */
  SR.MV.one = 1 * MiB; SR.MV.ps = 1 * MiB;   // 3MiB+11 → העתקה בארבעה חלקים
  const g = await api('qgo', { qu: QU });
  ok(g.ok && g.jobs.length === 3 && g.jobs.every((x) => x.error !== 'draft'), 'qgo: כל הטיוטות של התור נשלחות להתחלה (בלי "draft")');
  for (const x of g.jobs) {
    const d = fsDoc(x.id);
    if (x.dr) ok(d.dr === 1, 'סירוב קבוע — נשארת טיוטה (' + x.error + ')');
    else { ok(d.dr === 0 && (DR.keysOf(d.dsq).length ? d.mv === 1 || DR.keysOf(d.sqo).length > 0 : true), 'התחילה / תתחיל לבד — כבר לא טיוטה, והקבצים בהעתקה ל־st/'); }
  }

  /* ---------- 9. העתקה מ־sq/ ל־st/ (כולל בחלקים) והניקוי ---------- */
  ok(g.jobs.filter((x) => x.ok).map((x) => x.id).sort().join() === [A, B].sort().join() && fsDoc(A).state === 'queued', 'שתי הטיוטות שהסרטון שלהן עלה — התחילו (בתור בשרת)');
  ok(g.jobs.find((x) => x.id === C).error === 'no_files' && fsDoc(C).dr === 0 && fsDoc(C).mv === 1, 'טיוטה שהקובץ שלה עוד עולה — כבר לא טיוטה, תתחיל אחרי ההעלאה');
  const dd = () => ({ verify: { keys }, fetch: fetchAll, now: R.now });
  let nGc = await studio._drGc(dd(), R.now);
  const kA = 'st/' + U + '/' + ua.id, kB = 'st/' + U + '/' + ub.id, kSq = 'sq/' + U + '/' + ua.id;
  ok(fsDoc(C).dre === R.now + 15 * 60e3 && fsDoc(C).mv === 1, 'העלאה שעוד פתוחה — ההעתקה מחכה לה (בדיקה בעוד רבע שעה)');
  ok(Buffer.compare(R.objs.get(kA), vid) === 0 && Buffer.compare(R.objs.get(kB), vid) === 0 && (R.copies || 0) >= 8, 'ההעתקה בחלקים: שתי העבודות קיבלו עותק שלם ב־st/');
  ok(upRec(ua.id).k === kA && upRec(ub.id).k === kB && !upRec(ua.id).mcp, 'הרשומות מצביעות עכשיו על st/');
  doc = fsDoc(A);
  ok(doc.mv === 0 && doc.sqo.includes(kSq) && doc.dre === R.now + DR.SQ_KEEP && R.objs.has(kSq), 'העותק ב־sq/ נשאר עוד SQ_KEEP (העובד אולי מוריד ממנו)');
  const g2 = await api('r2url', { job: A, id: ua.id });
  ok(g2.ok && g2.url.includes('/st/'), 'אחרי ההעתקה — קישורים מ־st/');
  R.now += DR.SQ_KEEP + 1000;
  await studio._drGc(dd(), R.now);
  ok(!R.objs.has(kSq) && fsDoc(A).sqo.length === 0 && fsDoc(A).dre == null && R.objs.has(kA) && R.objs.has(kB), 'אחרי SQ_KEEP: העותק ב־sq/ נמחק, ב־st/ נשאר');
  ok(DR.drPhase(fsDoc(A), R.now) === 'none', 'ואין עוד מה לעשות');

  /* ---------- 10. מחיקה אחרי יום; מפתח משותף נשמר כל עוד צריך ---------- */
  j = await api('create', { spec, dr: true }); const D = j.job.id, FD = j.job.folder;
  j = await api('create', { spec, dr: true }); const E = j.job.id, FE = j.job.folder;
  const vid2 = crypto.randomBytes(2 * MiB), FP2 = crypto.createHash('sha256').update(vid2).digest('hex');
  const s2 = Object.assign({}, spec, { size: vid2.length });
  setDoc(D, { spec: s2 }); setDoc(E, { spec: s2 });
  const ud = await upload(D, FD, vid2, FP2);
  const ue = await api('r2up', { job: E, size: vid2.length, type: 'video/mp4', name: 'v.mp4', fp: FP2 });
  const kS = 'sq/' + U + '/' + ud.id;
  ok(ud.ok && ue.dup === 1 && upRec(ue.id).k === kS, 'שתי טיוטות על אותו קובץ ב־sq/');
  ok((await api('remove', { job: D })).ok && !db.has('studioJobs/' + D) && R.objs.has(kS) && !db.has('studioUp/' + ud.id), 'הסרת טיוטה — הרשומות שלה נמחקות, הקובץ המשותף נשאר (טיוטה אחרת צריכה)');
  ok(fsDoc(E).dr === 1, 'הטיוטה השנייה עדיין קיימת');
  R.now += DR.DR_TTL + 1000;
  nGc = await studio._drGc(dd(), R.now);
  ok(!db.has('studioJobs/' + E) && !R.objs.has(kS) && !db.has('studioUp/' + ue.id), 'אחרי יום: הטיוטה נמחקת עם הקובץ (אין יותר מי שצריך אותו)');
  ok(!db.has('studioJobs/' + C) || fsDoc(C).dr !== 1, 'כל טיוטה שלא התחילה — נמחקה אחרי יום');
  ok(db.has('studioJobs/' + A) && R.objs.has(kA), 'עבודה שהתחילה — לא נמחקת עם הטיוטות (3 שבועות כרגיל)');

  /* ---------- 11. העלאה שהסתיימה אחרי ההתחלה ---------- */
  j = await api('create', { spec: s2, dr: true }); const F = j.job.id, FF = j.job.folder;
  const uf = await api('r2up', { job: F, size: vid2.length, type: 'video/mp4', name: 'v.mp4' });
  setDoc(F, { dr: 0, dre: null });   // "להתחיל" בזמן שהקובץ עוד עולה (no_files → כבר לא טיוטה)
  for (let i = 1; i <= Math.ceil(vid2.length / uf.ps); i++) await R.fetch(uf.urls[i], { method: 'PUT', body: vid2.subarray((i - 1) * uf.ps, i * uf.ps) });
  ok((await api('r2done', { job: F, id: uf.id, up: uf.up })).ok && fsDoc(F).mv === 1 && fsDoc(F).dre === R.now, 'ההעלאה הסתיימה אחרי ההתחלה — מסומנת להעתקה ל־st/');
  await studio._drGc(dd(), R.now);
  ok(R.objs.has('st/' + U + '/' + uf.id) && upRec(uf.id).k === 'st/' + U + '/' + uf.id, 'והועתקה');

  /* ---------- 12א. כלל המחיקה ב־R2 — השרתון מגדיר בעצמו ---------- */
  const lcDoc = db.get('sysWatch/r2lc');
  ok(lcDoc && S.fromFields(lcDoc.fields).ok === 1 && S.fromFields(lcDoc.fields).add === 1, 'הבדיקה המתוזמנת הוסיפה את כלל המחיקה לדלי (sysWatch/r2lc)');
  ok(/<Prefix>sq\/<\/Prefix>/.test(R.lc) && /<Expiration><Days>2<\/Days>/.test(R.lc) && /<DaysAfterInitiation>2</.test(R.lc), 'הכלל: sq/, מחיקה אחרי 2 ימים, ביטול העלאות חלקיות אחרי 2 ימים');
  const puts0 = R.lcPuts;
  ok((await R2.lcEnsure(R2.config(), R.deps, { id: 'snb-studio-drafts', prefix: 'sq/', days: 3 })).had && R.lcPuts === puts0, 'כלל שכבר קיים — לא נוגעים');
  R.lc = '<LifecycleConfiguration><Rule><ID>old-rule</ID><Filter><Prefix>tmp/</Prefix></Filter><Status>Enabled</Status><Expiration><Days>1</Days></Expiration></Rule></LifecycleConfiguration>';
  const la = await R2.lcEnsure(R2.config(), R.deps, { id: 'snb-studio-drafts', prefix: 'sq/', days: 3 });
  ok(la.added && /<ID>old-rule<\/ID>/.test(R.lc) && /<Prefix>tmp\/<\/Prefix>/.test(R.lc) && /<ID>snb-studio-drafts<\/ID>/.test(R.lc), 'כללים קיימים בדלי נשמרים — רק מוסיפים');
  R.lc = '<LifecycleConfiguration><Rule><ID>THE SNOWBALL Studio drafts</ID><Filter><Prefix>sq/</Prefix></Filter></Rule></LifecycleConfiguration>';
  ok((await R2.lcEnsure(R2.config(), R.deps, { id: 'snb-studio-drafts', prefix: 'sq/', days: 3 })).had, 'כלל ידני על sq/ (מהממשק של Cloudflare) — נחשב קיים');
  R.lcDeny = true; R.lc = '';
  ok((await R2.lcEnsure(R2.config(), R.deps, { id: 'snb-studio-drafts', prefix: 'sq/', days: 3 })).error === 'no_perm', 'מפתח בלי הרשאה להגדרות הדלי — no_perm (הצעד הידני)');
  R.lcDeny = false;

  /* ---------- 12ב. הבדיקה העצמית מול R2 (SR.selfTest) ---------- */
  const lcF = S.fromFields(db.get('sysWatch/r2lc').fields);
  ok(lcF.cp === 'ok' && lcF.cpAt > 0, 'הבדיקה המתוזמנת הריצה את הבדיקה העצמית — cp: ok ב־sysWatch/r2lc');
  ok(![...R.objs.keys()].some((k) => k.includes(SR.ST_UID)), 'הבדיקה העצמית מחקה את קובצי הבדיקה (sq/ וגם st/)');
  const cp0 = R.copies || 0;
  ok(await SR.selfTest(R2.config(), R.deps) === '' && (R.copies || 0) - cp0 === 2, 'הבדיקה העצמית: העתקה בבקשה אחת ובשני חלקים (UploadPartCopy) — עוברת');
  const f0 = R.fail;
  R.fail = (m, u) => (m === 'PUT' && /partNumber=2/.test(String(u)) ? 403 : 0);
  const stE = await SR.selfTest(R2.config(), R.deps);
  ok(/^mp_|copypart/.test(stE) && /403/.test(stE) && ![...R.objs.keys()].some((k) => k.includes(SR.ST_UID)), 'העתקה בחלקים שנדחתה — קוד שגיאה קצר (' + stE + '), ובכל זאת מנקה');
  R.fail = f0;
  const ws = apiSrc.slice(apiSrc.indexOf('async function lcCheck('), apiSrc.indexOf('async function drGc('));
  ok(/readDoc\(deps, 'sysWatch', 'r2lc'\)/.test(ws) && /lcRead/.test(ws) && /if \(!cpOk\)/.test(ws), 'הבדיקה העצמית רצה עד שעברה פעם אחת (במופע חדש — קריאה אחת של sysWatch/r2lc)');
  ok(/dl: drState\(\)/.test(apiSrc) && /jq -c '\{dg, dl\}'/.test(require('fs').readFileSync(path.join(root, '.github/workflows/studio-watch.yml'), 'utf8')), 'התוצאה בתשובת watch (dl) וביומן ה־Action');

  /* ---------- 12. הקוד ---------- */
  const gc = apiSrc.slice(apiSrc.indexOf('async function drDue('), apiSrc.indexOf('async function drGc('));
  ok(/LESS_THAN_OR_EQUAL/.test(gc) && /limit: DRGC_MAX/.test(gc) && !/state/.test(gc), 'הניקוי — שאילתה אחת מצומצמת (dre <= עכשיו, עד DRGC_MAX), בלי סריקת עבודות');
  ok(/const dg = await drGc\(deps, now\)/.test(apiSrc), 'הניקוי רץ בבדיקה המתוזמנת הקיימת (watch)');
  ok(/limited\('qg\|' \+ uid, 30\)/.test(apiSrc) && /limited\('de\|' \+ uid, 120\)/.test(apiSrc), 'מגביל קצב ל־qgo ול־drEdit');
  console.log('\n' + n + ' בדיקות עברו');
})().catch((e) => { console.error(e); process.exit(1); });

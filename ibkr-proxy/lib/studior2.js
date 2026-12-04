/* ת4 — הקבצים של הסטודיו ב־R2, באותה צורה של Drive כדי שהקוד שמעל לא ישתנה:
   "תיקייה" של עבודה = R2_<מזהה העבודה>, ו"מזהה קובץ" = <התיקייה>_<12 תווים אקראיים> — עובר את FILE_ID_RE כמו מזהה של Drive.
   עבודות משנה (הפקה מחדש, בקשת AI, סט הזהב) יורשות את התיקייה של ההורה, כמו ב־Drive.
   המפתח ב־R2: st/<uid>/<מזהה הקובץ> — הבעלים בנתיב, כך שקובץ של משתמש אחד לא נגיש דרך עבודה של אחר.
   רשומת העלאה (מהלך ה־Multipart, השם והגודל) נשמרת בנפרד לכל קובץ (studioUp/<id>) — בלי לגעת במסמך העבודה,
   שהעובד והטלפון כותבים אליו בו זמנית. הפונקציות כאן מחזירות { res, rec } — מה לשמור מחליט הקורא (api/studio.js).
   התעבורה עצמה לא עוברת דרך השרתון: רק קישורים חתומים לחלק אחד / לקובץ אחד. */
const crypto = require('crypto');
const R2 = require('./r2');

const GIB = 1024 * 1024 * 1024;
const UID_RE = /^[A-Za-z0-9]{6,128}$/;
const FOLDER_RE = /^R2_j[A-Za-z0-9_-]{20}$/;
const ID_RE = /^R2_j[A-Za-z0-9_-]{20}_[A-Za-z0-9]{12}$/;
const MAX = { phone: 20 * GIB, worker: 30 * GIB };
const URLS_PER_CALL = 24;             // קישורים לחלקים בכל בקשה (כ־200MB+ בחלקים של 8MiB)
const PART_TTL = 3600;                // קישור לחלק — שעה
const GET_TTL = 6 * 3600;             // קישור הורדה לעובד — 6 שעות (הורדה עם המשך; פג → מבקשים חדש)
const VIEW_TTL = 3600;                // קישור צפייה / הורדה לטלפון
/* 23/10/2026 (בקשת המשתמש: העלאה שממשיכה גם כשהאפליקציה סגורה): Background Fetch של Chrome. כל חלק = בקשה אחת דרך /up
   באותו מקור (functions/up.js — Workers בחינם מקבלים עד 100MB לבקשה), ולכן חלק של 64MiB לכל היותר. הקישורים לכל החלקים מראש,
   לשלושה ימים (הדפדפן יכול להשהות את ההעלאה בלי רשת). fk = מפתח סיום חד־פעמי: ה־service worker מסיים את ההעלאה ורושם
   את הסרטון בלי התחברות (op:'r2bgDone') — נשמר רק ה־hash שלו ברשומה (bk) */
const BG_PS = 64 * 1024 * 1024;
/* 24/10/2026: ההתראה של Chrome מתקדמת לפי חלקים שהסתיימו (studiobg.js) — כ־BG_STEPS צעדים לכל סרטון (צעד של ~1.5%),
   בין 8MiB ל־64MiB לחלק. סרטון של 130MB = 16 חלקים, 650MB = 63, מ־4GB = 64MiB */
const BG_STEPS = 64;
const bgPartSize = (size) => R2.partSize(size, Math.min(BG_PS, Math.ceil(Math.max(1, size) / BG_STEPS / R2.MIB) * R2.MIB));
const BG_PART_MAX = 95 * 1000 * 1000;
/* 1/11/2026 (בקשת המשתמש: "לחזור למצב שבו פרקים של 4GB עלו חלק ברקע"): העלאה מהטלפון בחלקים גדולים יותר — 16MiB עד
   64MiB, בערך PHONE_STEPS חלקים לסרטון. דף מוסתר באנדרואיד קופא, אבל חלק שכבר בדרך ממשיך לעלות; חלקים גדולים = יותר בייטים
   שעולים בזמן ההקפאה ופחות "זמן מת" בין חלקים (docs/studio-upload-research.md). התקרה = BG_PS, כדי ש־Background Fetch
   (דרך /up, עד 100MB לבקשה) עדיין יוכל להמשיך את אותה העלאה */
const PHONE_PS_MIN = 16 * 1024 * 1024;
const PHONE_STEPS = 48;
const phonePartSize = (size) => R2.partSize(size, Math.min(BG_PS, Math.max(PHONE_PS_MIN, Math.ceil(Math.max(1, size) / PHONE_STEPS / R2.MIB) * R2.MIB)));
const BG_TTL = 3 * 24 * 3600;
const BG_MAX_PARTS = 400;

const isFolder = (f) => FOLDER_RE.test(String(f || ''));
const isId = (id) => ID_RE.test(String(id || ''));
const folderFor = (jobId) => 'R2_' + jobId;
const folderOfId = (id) => (isId(id) ? String(id).slice(0, String(id).lastIndexOf('_')) : '');
const inFolder = (id, folder) => isId(id) && isFolder(folder) && String(id).startsWith(folder + '_');
function newId(folder) {
  const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 12; i++) s += a[crypto.randomInt(a.length)];   // בלי הטיה של מודולו (CodeQL)
  return folder + '_' + s;
}
const keyOf = (uid, id) => (UID_RE.test(String(uid || '')) && isId(id) ? 'st/' + uid + '/' + id : '');
/* 4/12/2026 (טיוטות התור): קובץ של טיוטה נכתב ל־sq/<uid>/<מזהה> — כלל המחיקה של R2 (רשת ביטחון) לפי תחילת הנתיב.
   הנתיב האמיתי נשמר ברשומת ההעלאה (rec.k): קובץ שעוד לא הועתק ל־st/, או אותו סרטון בשתי טיוטות (מפתח משותף ב־sq/ של
   אותו משתמש). כל מקום שניגש לקובץ — דרך keyIn: הנתיב מהרשומה רק כשהיא של אותו משתמש ותחת st/ או sq/ שלו */
const sqKeyOf = (uid, id) => (UID_RE.test(String(uid || '')) && isId(id) ? 'sq/' + uid + '/' + id : '');
function keyIn(uid, id, rec) {
  const k = keyOf(uid, id);
  if (!k) return '';
  const r = rec && typeof rec === 'object' ? rec : null;
  const rk = r && r.uid === uid && typeof r.k === 'string' ? r.k : '';
  return rk && R2.okKey(rk) && (rk === k || (rk.startsWith('sq/' + uid + '/') && ID_RE.test(rk.slice(('sq/' + uid + '/').length)))) ? rk : k;
}

/* רשומת העלאה: k (מפתח), s (גודל), t (סוג), n (שם לתצוגה), up (מזהה ה־Multipart), ps (גודל חלק), ok (הושלם), at, by, uid */
function normRec(x) {
  if (!x || typeof x !== 'object') return null;
  const r = { k: String(x.k || '').slice(0, 300), s: Math.max(0, Math.floor(Number(x.s) || 0)), t: String(x.t || '').slice(0, 80),
    n: String(x.n || '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 200), up: String(x.up || '').slice(0, 400),
    ps: Math.max(0, Math.floor(Number(x.ps) || 0)), ok: x.ok ? 1 : 0, at: Math.max(0, Number(x.at) || 0),
    by: x.by === 'worker' ? 'worker' : 'phone', uid: String(x.uid || '') };
  if (/^[a-f0-9]{64}$/.test(String(x.bk || ''))) r.bk = String(x.bk);   // Background Fetch: hash של מפתח הסיום
  const mcp = x.mcp;   // 4/12/2026: העתקה בחלקים מ־sq/ ל־st/ שבאמצע (up = ההעלאה ב־st/, ps = גודל חלק, e = ה־ETag של מה שהועתק)
  if (mcp && typeof mcp === 'object' && typeof mcp.up === 'string' && mcp.up && Number(mcp.ps) > 0 && Array.isArray(mcp.e)) {
    r.mcp = { up: mcp.up.slice(0, 400), ps: Math.floor(Number(mcp.ps)), e: mcp.e.filter((t) => typeof t === 'string' && t.length < 100).slice(0, 10000) };
  }
  return R2.okKey(r.k) && r.s > 0 && UID_RE.test(r.uid) ? r : null;
}

async function urlsFor(c, deps, rec, parts, max = URLS_PER_CALL, ttl = PART_TTL) {
  const out = {};
  for (const n of parts.slice(0, max)) out[n] = await R2.mpPartUrl(c, deps, rec.k, rec.up, n, ttl);
  return out;
}
function missingOf(rec, parts) {
  const n = R2.partsOf(rec.s, rec.ps);
  const have = new Set();
  for (const p of parts || []) {
    const want = p.n < n ? rec.ps : rec.s - rec.ps * (n - 1);
    if (p.n >= 1 && p.n <= n && p.size === want) have.add(p.n);
  }
  const miss = [];
  for (let i = 1; i <= n; i++) if (!have.has(i)) miss.push(i);
  return { done: [...have].sort((a, b) => a - b), miss };
}
const okType = (t) => (/^[\w.+-]+\/[\w.+-]+$/.test(t || '') ? t : 'application/octet-stream');

/* פתיחה / המשך של העלאה.
   id ריק = קובץ חדש בתיקייה; id קיים = המשך (אותו גודל) או תוכן חדש לאותו קובץ (replace — איכויות הצפייה מחליפות את המקור).
   rec = הרשומה השמורה של ה־id הזה (אם יש). */
async function upStart(c, deps, { uid, folder, id, size, type, name, rec, by, replace, dr }) {
  if (!isFolder(folder) || !UID_RE.test(String(uid || ''))) return { res: { ok: false, error: 'bad_folder' } };
  if (id && !inFolder(id, folder)) return { res: { ok: false, error: 'bad_id' } };
  size = Math.floor(Number(size) || 0);
  if (!(size > 0)) return { res: { ok: false, error: 'bad_size' } };
  if (size > MAX[by === 'worker' ? 'worker' : 'phone']) return { res: { ok: false, error: 'too_big' } };
  let r = normRec(rec);
  if (r && r.uid !== uid) return { res: { ok: false, error: 'forbidden' } };
  if (r && r.ok && r.s === size && !replace) return { res: { ok: true, id, file: { size: r.s }, done: [], urls: {} }, rec: r };
  if (r && r.up && r.s === size) {
    const parts = await R2.mpList(c, deps, r.k, r.up);
    if (parts) {
      const m = missingOf(r, parts);
      return { res: { ok: true, id, up: r.up, ps: r.ps, done: m.done, urls: await urlsFor(c, deps, r, m.miss) }, rec: r };
    }
  }
  if (r && r.up) await R2.mpAbort(c, deps, r.k, r.up).catch(() => null);
  id = id || newId(folder);
  const k = dr && by !== 'worker' ? sqKeyOf(uid, id) : keyOf(uid, id);   // טיוטה — sq/ (העלאה מהטלפון בלבד)
  const t = okType(type);
  r = { k, s: size, t, n: String(name || (r && r.n) || '').slice(0, 200), up: await R2.mpCreate(c, deps, k, t), ps: by === 'worker' ? R2.partSize(size) : phonePartSize(size),
    ok: 0, at: (deps.now || Date.now)(), by: by === 'worker' ? 'worker' : 'phone', uid };
  const m = missingOf(r, []);
  return { res: { ok: true, id, up: r.up, ps: r.ps, done: [], urls: await urlsFor(c, deps, r, m.miss) }, rec: normRec(r) };
}

/* קישורים נוספים + מה כבר הגיע (גם אחרי תקלה / קישור שפג). up לא תואם → r2_gone (מתחילים מחדש) */
async function upParts(c, deps, { id, rec, up, uid }) {
  const r = normRec(rec);
  if (!r || r.uid !== uid) return { res: { ok: false, error: 'r2_gone' } };
  if (r.ok && (!up || up === r.up || !r.up)) return { res: { ok: true, id, file: { size: r.s }, done: [], urls: {} }, rec: r };
  if (!r.up || r.up !== String(up || '')) return { res: { ok: false, error: 'r2_gone' } };
  const parts = await R2.mpList(c, deps, r.k, r.up);
  if (!parts) return { res: { ok: false, error: 'r2_gone' }, rec: Object.assign({}, r, { up: '' }) };
  const m = missingOf(r, parts);
  return { res: { ok: true, id, up: r.up, ps: r.ps, done: m.done, urls: await urlsFor(c, deps, r, m.miss) }, rec: r };
}

/* סגירה: רק כשכל החלקים הגיעו בגודל הנכון; אחר כך HEAD מוודא שהקובץ ב־R2 בגודל שהוצהר */
async function upDone(c, deps, { id, rec, up, uid }) {
  const r = normRec(rec);
  if (!r || r.uid !== uid) return { res: { ok: false, error: 'r2_gone' } };
  if (!r.up || r.up !== String(up || '')) {
    if (r.ok) return { res: { ok: true, id, file: { size: r.s, name: r.n, mimeType: r.t } }, rec: r };
    return { res: { ok: false, error: 'r2_gone' } };
  }
  const parts = await R2.mpList(c, deps, r.k, r.up);
  if (!parts) return { res: { ok: false, error: 'r2_gone' }, rec: Object.assign({}, r, { up: '' }) };
  const chk = R2.partsCheck(parts, r.s, r.ps);
  if (!chk.ok) return { res: { ok: false, error: 'r2_parts', missing: chk.missing.slice(0, 200) } };
  await R2.mpComplete(c, deps, r.k, r.up, parts.filter((p) => p.n <= chk.n));
  const h = await R2.head(c, deps, r.k);
  if (!h || h.size !== r.s) return { res: { ok: false, error: 'r2_size' } };
  const done = Object.assign({}, r, { up: '', ok: 1, at: (deps.now || Date.now)() });
  if (r.bk) done.bk = '';   // מפתח הסיום של Background Fetch — פעם אחת (patchDoc ממזג: ריק, לא מחיקה)
  return { res: { ok: true, id, file: { size: r.s, name: r.n, mimeType: r.t } }, rec: done };
}

const sha = (x) => crypto.createHash('sha256').update(String(x)).digest('hex');
/* Background Fetch: פתיחה / המשך של העלאה עם קישורים לכל החלקים החסרים (3 ימים) + מפתח סיום חדש.
   העלאה קיימת באותו גודל ממשיכה (גם בחלקים של 8MiB מההעלאה הרגילה), כל עוד החלק נכנס בבקשה אחת ויש עד BG_MAX_PARTS חלקים חסרים;
   אחרת — no_bg, והטלפון ממשיך בהעלאה הרגילה */
async function upBg(c, deps, { uid, folder, id, size, type, name, rec, dr }) {
  if (!isFolder(folder) || !UID_RE.test(String(uid || ''))) return { res: { ok: false, error: 'bad_folder' } };
  if (id && !inFolder(id, folder)) return { res: { ok: false, error: 'bad_id' } };
  size = Math.floor(Number(size) || 0);
  if (!(size > 0)) return { res: { ok: false, error: 'bad_size' } };
  if (size > MAX.phone) return { res: { ok: false, error: 'too_big' } };
  let r = normRec(rec);
  if (r && r.uid !== uid) return { res: { ok: false, error: 'forbidden' } };
  if (r && r.ok && r.s === size) return { res: { ok: true, id, file: { size: r.s }, done: [], urls: {} }, rec: r };
  let m = null;
  if (r && r.up && r.s === size && r.ps <= BG_PART_MAX) {
    const parts = await R2.mpList(c, deps, r.k, r.up);
    if (parts) m = missingOf(r, parts);
    // העלאה רגילה בחלקים של 8MiB שעוד בתחילתה — מתחילים מחדש בחלקים גדולים (אחרת מאות בקשות); רובה כבר עלה — no_bg
    if (m && m.miss.length > BG_MAX_PARTS && m.done.length * r.ps < size / 2) m = null;
  }
  if (!m) {
    if (r && r.up) await R2.mpAbort(c, deps, r.k, r.up).catch(() => null);
    id = id || newId(folder);
    const k = dr ? sqKeyOf(uid, id) : keyOf(uid, id);
    r = { k, s: size, t: okType(type), n: String(name || (r && r.n) || '').slice(0, 200), up: await R2.mpCreate(c, deps, k, okType(type)),
      ps: bgPartSize(size), ok: 0, at: (deps.now || Date.now)(), by: 'phone', uid };
    m = missingOf(r, []);
  }
  if (r.ps > BG_PART_MAX || m.miss.length > BG_MAX_PARTS) return { res: { ok: false, error: 'no_bg' }, rec: normRec(r) };
  const fk = crypto.randomBytes(32).toString('base64url');
  const out = Object.assign({}, r, { bk: sha(fk) });
  return { res: { ok: true, id, up: r.up, ps: r.ps, done: m.done, urls: await urlsFor(c, deps, r, m.miss, BG_MAX_PARTS, BG_TTL), fk, exp: (deps.now || Date.now)() + BG_TTL * 1000 },
    rec: normRec(out) };
}

/* Background Fetch הסתיים (ה־service worker, בלי התחברות): המפתח החד־פעמי מול ה־hash ברשומה, ואז סגירה רגילה (upDone).
   ההרשאה = המפתח — רק מי שפתח את ההעלאה בטלפון מחזיק אותו */
async function bgDone(c, deps, { id, rec, up, fk }) {
  const r = normRec(rec);
  if (!r || !r.bk || !/^[A-Za-z0-9_-]{43}$/.test(String(fk || ''))) return { res: { ok: false, error: 'forbidden' } };
  const a = Buffer.from(sha(fk)), b = Buffer.from(r.bk);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { res: { ok: false, error: 'forbidden' } };
  return upDone(c, deps, { id, rec: r, up, uid: r.uid });
}

/* הקובץ קיים ב־R2 ושייך לתיקייה — כמו driveFileInFolder: { id, name, size } או null */
async function fileIn(c, deps, { uid, folder, id, rec }) {
  if (!inFolder(id, folder)) return null;
  const k = keyIn(uid, id, rec);
  if (!k) return null;
  const h = await R2.head(c, deps, k);
  if (!h) return null;
  const r = normRec(rec);
  return { id, name: r && r.uid === uid ? r.n : '', size: h.size, mime: (r && r.t) || h.type || '' };
}

/* קישור הורדה לקובץ קיים. worker → 6 שעות; phone → שעה, ושם להורדה אם ביקשו */
async function getUrl(c, deps, { uid, folder, id, by, name, rec }) {
  if (!inFolder(id, folder)) return { ok: false, error: 'bad_id' };
  const k = keyIn(uid, id, rec);
  const h = k ? await R2.head(c, deps, k) : null;
  if (!h) return { ok: false, error: 'not_found' };
  const q = {};
  if (name) q['response-content-disposition'] = "attachment; filename*=UTF-8''" + encodeURIComponent(String(name).slice(0, 120));
  return { ok: true, url: await R2.presign(c, deps, { method: 'GET', key: k, query: q, expires: by === 'worker' ? GET_TTL : VIEW_TTL }),
    size: h.size, type: h.type || '', exp: (deps.now || Date.now)() + (by === 'worker' ? GET_TTL : VIEW_TTL) * 1000 };
}

async function delFile(c, deps, { uid, folder, id, rec, keep }) {
  if (!inFolder(id, folder)) return false;
  const r = normRec(rec);
  if (r && r.up) await R2.mpAbort(c, deps, r.k, r.up).catch(() => null);
  if (r && r.mcp && r.mcp.up) await R2.mpAbort(c, deps, keyOf(uid, id), r.mcp.up).catch(() => null);
  const k = keyIn(uid, id, rec);
  if (k && !(keep && keep.has(k))) await R2.del(c, deps, k);   // keep — מפתח משותף ב־sq/ שטיוטה אחרת עוד משתמשת בו
  if (k !== keyOf(uid, id)) await R2.del(c, deps, keyOf(uid, id));   // ההעתקה ל־st/ (אם התחילה)
  return true;
}

/* מחיקת כל הקבצים של תיקייה (מחיקת העבודה שהתיקייה שלה) + ביטול העלאות פתוחות */
async function purgeFolder(c, deps, { uid, folder, recs, keep }) {
  if (!isFolder(folder) || !UID_RE.test(String(uid || ''))) return 0;
  const rs = (recs || []).map(normRec).filter((x) => x && x.uid === uid);
  for (const r of rs.filter((x) => x.up)) await R2.mpAbort(c, deps, r.k, r.up).catch(() => null);
  for (const x of recs || []) { const r = normRec(x); if (r && r.uid === uid && r.mcp && isId(x.id)) await R2.mpAbort(c, deps, keyOf(uid, x.id), r.mcp.up).catch(() => null); }   // העתקה ל־st/ שבאמצע
  // 4/12/2026: גם sq/ (טיוטה) — הקבצים בתיקייה, ומפתח משותף שהרשומות שלה מצביעות עליו; keep = מה שטיוטה אחרת עוד צריכה
  const keys = new Set((await R2.list(c, deps, 'st/' + uid + '/' + folder + '_')).map((it) => it.key));
  for (const it of await R2.list(c, deps, 'sq/' + uid + '/' + folder + '_')) keys.add(it.key);
  for (const r of rs) if (r.k.startsWith('sq/' + uid + '/')) keys.add(r.k);
  let n = 0;
  for (const k of keys) if (!(keep && keep.has(k))) { await R2.del(c, deps, k); n++; }
  return n;
}
/* 4/12/2026 (טיוטות התור): העתקת קובץ מ־sq/ ל־st/<uid>/<אותו מזהה> — בתוך R2, בלי תעבורה. עד COPY_ONE בבקשה אחת;
   גדול יותר — בחלקים של MC_PS (UploadPartCopy), עם המשך: המצב ברשומה (mcp), וכל קריאה ממשיכה עד until (שעון אמיתי).
   מחזיר { rec, done } — rec החדש לשמור (k = st/ כשנגמר), done = הועתק ונבדק (HEAD בגודל) */
const COPY_ONE = 256 * 1024 * 1024;
const MC_PS = 512 * 1024 * 1024;
const MV = { one: COPY_ONE, ps: MC_PS };   // בבדיקות — קטן (חלקים אמיתיים של 512MiB לא נכנסים לזיכרון של בדיקה)
async function moveStep(c, deps, { uid, id, rec, until, one, ps }) {
  const r = normRec(rec);
  const dst = keyOf(uid, id);
  if (!r || r.uid !== uid || !dst) return { rec: null, done: false, error: 'bad_rec' };
  if (!r.k.startsWith('sq/' + uid + '/') || r.k === dst) return { rec: r, done: true };
  if (!r.ok || r.up) return { rec: r, done: false, error: 'uploading' };   // ההעלאה עוד פתוחה — ממשיכים אחריה
  const fin = async () => {
    const h = await R2.head(c, deps, dst);
    if (!h || h.size !== r.s) return { rec: Object.assign({}, r, { mcp: null }), done: false, error: 'r2_size' };
    return { rec: Object.assign({}, r, { k: dst, mcp: null }), done: true, src: r.k };
  };
  if (r.s <= (one != null ? one : MV.one)) { await R2.copy(c, deps, r.k, dst, r.t); return fin(); }
  const PS = ps || MV.ps;
  let mcp = r.mcp && r.mcp.ps === PS ? r.mcp : null;
  if (!mcp) mcp = { up: await R2.mpCreate(c, deps, dst, r.t), ps: PS, e: [] };
  const n = R2.partsOf(r.s, PS);
  while (mcp.e.length < n) {
    if (Date.now() >= until) return { rec: Object.assign({}, r, { mcp }), done: false, error: 'more' };
    const i = mcp.e.length + 1, a = (i - 1) * PS, b = Math.min(r.s, i * PS) - 1;
    mcp = Object.assign({}, mcp, { e: mcp.e.concat(await R2.mpCopyPart(c, deps, dst, mcp.up, i, r.k, a, b)) });
  }
  await R2.mpComplete(c, deps, dst, mcp.up, mcp.e.map((etag, i) => ({ n: i + 1, etag })));
  return fin();
}

/* 4/12/2026 (בקשת המשתמש — "איך נוכל לוודא בוודאות שזה עובד?"): בדיקה עצמית מול R2 האמיתי — מה שהבדיקות המדומות לא מוכיחות.
   קובץ בדיקה אקראי ב־sq/ של משתמש בדיקה, ומעתיקים אותו ל־st/ באותו מסלול של עבודה שהתחילה (moveStep): פעם בבקשה אחת (CopyObject)
   ופעם בחלקים (UploadPartCopy, 5MiB — המינימום של R2 — ועוד חלק אחרון). אחרי כל העתקה: הגודל (בתוך moveStep), והבתים בגבול
   החלק ובסוף הקובץ זהים למקור. בסוף מוחקים הכל. '' = עבר; אחרת קוד שגיאה קצר (בלי נתוני משתמש) */
const ST_UID = 'snbselftest';
const ST_FOLDER = 'R2_jsnbselftest000000000';
async function selfTest(c, deps) {
  const PS = 5 * R2.MIB, size = PS + R2.MIB + 7;
  const buf = crypto.randomBytes(size);
  const ids = [newId(ST_FOLDER), newId(ST_FOLDER)];
  const keys = [];
  const same = async (k, a, b) => { const g = await R2.getRange(c, deps, k, a, b); return !!g && g.equals(buf.subarray(a, b + 1)); };
  try {
    for (let i = 0; i < 2; i++) {
      const id = ids[i], src = sqKeyOf(ST_UID, id), dst = keyOf(ST_UID, id);
      keys.push(src, dst);
      await R2.putBuf(c, deps, src, buf);
      const rec = { uid: ST_UID, k: src, s: size, t: 'application/octet-stream', ok: 1, at: Date.now() };
      const m = await moveStep(c, deps, { uid: ST_UID, id, rec, until: Date.now() + 20e3, one: i ? 0 : PS * 4, ps: PS });
      const w = i ? 'mp' : 'one';
      if (!m.done || !m.rec || m.rec.k !== dst) return w + '_' + (m.error || 'move');
      if (!(await same(dst, PS - 8, PS + 7)) || !(await same(dst, size - 16, size - 1))) return w + '_bytes';
    }
    return '';
  } catch (e) {
    return String((e && e.message) || 'err').replace(/[^\w-]/g, '').slice(0, 60);
  } finally {
    for (const k of keys) await R2.del(c, deps, k).catch(() => {});
  }
}

module.exports = { isFolder, isId, folderOfId, inFolder, folderFor, newId, keyOf, sqKeyOf, keyIn, moveStep, selfTest, ST_UID, COPY_ONE, MC_PS, MV, normRec, missingOf, upStart, upParts, upDone, upBg, bgDone, fileIn, getUrl, delFile,
  purgeFolder, URLS_PER_CALL, MAX, BG_PS, BG_STEPS, bgPartSize, BG_PART_MAX, BG_TTL, BG_MAX_PARTS, phonePartSize, PHONE_PS_MIN };

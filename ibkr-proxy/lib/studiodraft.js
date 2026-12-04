'use strict';
/* 4/12/2026 (בקשת המשתמש — "תור העבודות עובר לשרת"): טיוטה = עבודה אמיתית בשרת (studioJobs, state 'new') עם dr: 1.
   "להוסיף לתור" יוצר אותה מיד; השרת לא מתחיל אותה לבד (startDue, create עם start, phStart, start — כולם מסרבים: 'draft');
   רק qgo ("להתחיל") מכל מכשיר של הבעלים. טהור — השרתון (api/studio.js) קורא וכותב.

   השדות במסמך העבודה:
   dr   1 = טיוטה שלא התחילה. אחרי qgo — 0.
   dre  מתי הבדיקה המתוזמנת צריכה לטפל בה (שאילתה אחת: dre <= now — רק מה שהגיע זמנו). בטיוטה = created + DR_TTL
        (המחיקה); אחרי ההתחלה — עכשיו (להעתיק את הקבצים מ־sq/ ל־st/), ואחרי ההעתקה — עוד SQ_KEEP (למחוק את העותק ב־sq/).
        null = אין מה לעשות.
   dsq  מפתחות ב־R2 תחת sq/ שהטיוטה משתמשת בהם (גם מפתח משותף — אותו קובץ בשתי טיוטות). כל עוד טיוטה / העתקה פתוחה
        מחזיקה מפתח — לא מוחקים אותו.
   dsz  כמה בייטים הטיוטה העלתה ל־sq/ (המגבלה למשתמש — DR_BYTES).
   dfp  טביעת הסרטון (sha256 של דגימות, מהטלפון), dfz — הגודל שלו, dfi — מזהה הקובץ (בתיקייה של הטיוטה).
   mv   1 = יש קבצים ב־sq/ שעוד לא הועתקו ל־st/ (עבודה שהתחילה). sqo — המפתחות הישנים ב־sq/ למחיקה אחרי ההעתקה.
   fu   הטופס בטלפון (JSON מוגבל בגודל) — מה שלא ב־spec: הכתוביות שנבחרו, החיתוך. נערך מכל מכשיר (drEdit).

   למה sq/: כלל המחיקה ב־R2 (רשת ביטחון, Cloudflare) הוא לפי תחילת הנתיב. קבצים של טיוטה נכתבים ל־sq/<uid>/…, ועבודה
   שהתחילה מעתיקה אותם ל־st/<uid>/<אותו מזהה> (בתוך R2, בלי תעבורה) — אחרת הכלל היה מוחק אותם לפני 3 השבועות. */

const DAY = 86400e3;
const DR_TTL = DAY;                   // טיוטה שלא התחילה נשמרת יום מההוספה (החלטת המשתמש; 4/12/2026 — קוצר מיומיים)
const DR_MAX = 40;                    // עד 40 טיוטות למשתמש
const DR_BYTES = 20 * 1024 ** 3;      // ועד 20GB של קבצים בטיוטות (רק למשתמש בודד — בלי תקרה כללית)
const SQ_KEEP = 7 * 3600e3;           // העותק ב־sq/ אחרי ההעתקה — עוד 7 שעות (קישור הורדה של העובד = 6 שעות)
/* כלל המחיקה ב־R2 על sq/ — 2 ימים מיצירת הקובץ. קובץ משותף (אותו סרטון בטיוטה חדשה) רק אם עלה ב־DUP_WIN האחרונות:
   טיוטה חדשה חיה עד DR_TTL, ואחר כך ההעתקה — הכל לפני שהכלל מוחק את המקור (2 ימים − יום − 6 שעות מרווח = 18 שעות) */
const SQ_RULE_DAYS = 2;
const DUP_WIN = SQ_RULE_DAYS * DAY - DR_TTL - 6 * 3600e3;
const FU_MAX = 16000;                 // הטופס השמור (תווים)
const FP_RE = /^[a-f0-9]{64}$/;
const UID_RE = /^[A-Za-z0-9]{6,128}$/;
const SQ_MAX = 12;                    // מפתחות בטיוטה אחת (סרטון, קול, כתוביות, עזר — והעלאה מחדש)
/* שדות ה־spec שקשורים למקור — לא משתנים בעריכה (הקובץ כבר עלה / הקישור נבדק). כל השאר (מצב, שפות, תוצרים, עיצוב,
   מונחים, החיתוך, הכתוביות) — נערכים */
const DR_SRC_KEYS = ['src', 'size', 'type', 'name', 'dur', 'url', 'ref', 'ph', 'pw', 'pt', 'nu', 'yd', 'gr', 'vc', 'qu', 'eng', 'ry'];

const isDraft = (j) => !!(j && j.dr === 1 && j.state === 'new');
const sqKey = (uid, id) => (UID_RE.test(String(uid || '')) ? 'sq/' + uid + '/' + id : '');
const isSqOf = (uid, k) => UID_RE.test(String(uid || '')) && typeof k === 'string' && k.startsWith('sq/' + uid + '/') && k.length < 300;
const keysOf = (x) => (Array.isArray(x) ? x.filter((k) => typeof k === 'string' && k.startsWith('sq/')).slice(0, SQ_MAX) : []);

/* כמה טיוטות וכמה בייטים — אותו סרטון בכמה טיוטות (dfp) נספר פעם אחת. except = מזהה שלא לספור (הטיוטה שמעדכנים) */
function drUse(jobs, except) {
  const ds = (Array.isArray(jobs) ? jobs : []).filter((j) => isDraft(j) && j.id !== except);
  let bytes = 0;
  const seen = new Set();
  for (const j of ds) {
    let b = Math.max(0, Number(j.dsz) || 0);
    if (FP_RE.test(String(j.dfp || '')) && Number(j.dfz) > 0) {
      const k = j.dfp + ':' + j.dfz;
      if (seen.has(k)) b = Math.max(0, b - Number(j.dfz));
      seen.add(k);
    }
    bytes += b;
  }
  return { n: ds.length, bytes };
}
/* המפתחות ב־sq/ שעוד בשימוש — טיוטה, או עבודה שהתחילה והעתקה שלה לא נגמרה (mv). except = העבודה שמשחררים */
function sqRefs(jobs, except) {
  const s = new Set();
  for (const j of Array.isArray(jobs) ? jobs : []) {
    if (!j || j.id === except) continue;
    if (isDraft(j) || j.mv === 1) for (const k of keysOf(j.dsq)) s.add(k);
  }
  return s;
}
/* טיוטה אחרת של אותו משתמש עם אותו סרטון (טביעה + גודל), שהקובץ שלה עלה ב־DUP_WIN האחרונות — { job, id } או null.
   rec = רשומת ההעלאה של dfi (הקורא מביא) */
function dupOf(jobs, fp, size, except) {
  if (!FP_RE.test(String(fp || '')) || !(size > 0)) return null;
  return (Array.isArray(jobs) ? jobs : []).find((j) => isDraft(j) && j.id !== except && j.dfp === fp && Number(j.dfz) === size && typeof j.dfi === 'string') || null;
}
const dupFresh = (rec, uid, size, now) => !!(rec && rec.ok && rec.uid === uid && rec.s === size && isSqOf(uid, rec.k) && now - (rec.at || 0) < DUP_WIN);
/* המגבלה: מה שיש + הקובץ החדש. '' = מותר, אחרת 'draft_full' */
function drRoom(jobs, except, add) {
  const u = drUse(jobs, except);
  const cur = (Array.isArray(jobs) ? jobs : []).find((j) => j && j.id === except);
  const mine = cur && isDraft(cur) ? Math.max(0, Number(cur.dsz) || 0) : 0;
  return u.bytes + mine + Math.max(0, Number(add) || 0) > DR_BYTES ? 'draft_full' : '';
}
const drFull = (jobs) => drUse(jobs).n >= DR_MAX;
/* מה הבדיקה המתוזמנת עושה עם עבודה שהגיע ה־dre שלה */
function drPhase(j, now) {
  if (!j || !(Number(j.dre) > 0) || j.dre > now) return 'none';
  if (isDraft(j)) return 'expire';
  if (j.dr === 1) return 'clear';       // "טיוטה" שכבר לא חדשה (בוטלה / נכשלה) — רק מנקים את השדה
  if (j.mv === 1) return 'move';
  if (keysOf(j.sqo).length) return 'sweep';
  return 'clear';
}
/* ה־spec אחרי עריכה: מה שנשלח, ושדות המקור מהקיים */
function drSpec(old, next) {
  if (!old || !next || typeof next !== 'object') return null;
  const o = Object.assign({}, next);
  for (const k of DR_SRC_KEYS) { if (old[k] !== undefined) o[k] = old[k]; else delete o[k]; }
  return o;
}
/* הטופס השמור: JSON של אובייקט, עד FU_MAX, בלי תווי בקרה */
function normFu(x) {
  if (x == null || x === '') return '';
  let s;
  try { s = typeof x === 'string' ? x : JSON.stringify(x); } catch (e) { return null; }
  if (typeof s !== 'string' || s.length > FU_MAX || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)) return null;
  try { const v = JSON.parse(s); if (!v || typeof v !== 'object' || Array.isArray(v)) return null; } catch (e) { return null; }
  return s;
}
/* מה הטלפון רואה */
function drView(j) {
  if (!j || j.dr !== 1) return null;
  return { dre: Number(j.dre) > 0 ? Math.floor(Number(j.dre)) : 0, sz: Math.max(0, Number(j.dsz) || 0), fu: typeof j.fu === 'string' ? j.fu : '' };
}

module.exports = { DR_TTL, DR_MAX, DR_BYTES, SQ_KEEP, SQ_RULE_DAYS, DUP_WIN, FU_MAX, FP_RE, SQ_MAX, DR_SRC_KEYS,
  isDraft, sqKey, isSqOf, keysOf, drUse, sqRefs, dupOf, dupFresh, drRoom, drFull, drPhase, drSpec, normFu, drView };

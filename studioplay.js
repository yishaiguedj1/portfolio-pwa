/* מ1 (10/10/2026): הנגן של סטודיו התרגום — לפי ת־נגן.
   הסרטון המקורי מ־Drive (דרך ה־Service Worker, ./studio-media/<id>) והכתוביות מעליו (עברית / שפת המקור / כבויות),
   נגיעה כפולה בצד = ±10 שנ׳, מהירות, ובפס ההתקדמות — מפת האזהרות (כתוביות שלא עומדות בכללים) כמו "הכי נצפה" ב־YouTube.
   הלוגיקה טהורה (נבדקת ב־node); ה־DOM נבנה רק ב־createPlayer. בלי רשת — studio.js נותן כתובת וכתוביות. */

/* 25/10/2026 (משתמש מאייפון): באייפון אין window.MediaSource — רק ManagedMediaSource (iOS 17.1+). עד היום הנגן בדק רק את
   הראשון, ולכן באייפון תמיד ניגן את הקובץ המקורי בלי בחירת איכות, גם כשהשרת בנה 6 איכויות. hls.js 1.6 בוחר לבד את
   ManagedMediaSource כשאין MediaSource (ומכבה AirPlay לקטעים, כנדרש) */
export function msOf(w) {
  const g = w || (typeof window !== 'undefined' ? window : null);
  return g ? g.MediaSource || g.ManagedMediaSource || null : null;
}
/* כללי הכתוביות — **זהים ל־Q_CPS/Q_LEN/Q_LINES/Q_MIN_DUR ו־_EN_RUN ב־translator/job.py** (מדד האיכות) */
export const Q_CPS = 17, Q_LEN = 42, Q_LINES = 2, Q_MIN_DUR = 0.83;
export const EN_RUN = /[A-Za-z]{2,}(?:[\s,'’-]+[A-Za-z]{2,}){2,}/;
export const ISSUE_KINDS = ['cps', 'len', 'lines', 'dur', 'en'];
const CUES_MAX = 20000, LINE_MAX = 300;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, n) : '');   // מ2: גם סימני כיווניות (RLM של vt ב־SRT) — כמו quality() בעובד

/* cues.final.json של vt (או SRT מפוענח) → [{i, s, e, lines, en, spk, lg, src}] בשניות, ממוין, בלי פגומות.
   10/11/2026 (השפה המדוברת בכל רגע): lg = השפה של הקטע כשהיא לא שפת הסרטון, src = המקור בשפה הזו (vt/lang.py:cue_lang) */
const LG_RE = /^[a-z]{2,3}$/;
export function normCues(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const c of arr.slice(0, CUES_MAX)) {
    if (!c || typeof c !== 'object') continue;
    const s = num(c.start != null ? c.start : c.a != null ? c.a / 1000 : c.s);
    const e = num(c.end != null ? c.end : c.b != null ? c.b / 1000 : c.e);
    let lines = Array.isArray(c.lines) ? c.lines : typeof c.t === 'string' ? c.t.split('\n') : typeof c.he === 'string' ? c.he.split('||') : [];
    lines = lines.map((x) => str(x, LINE_MAX).trim()).filter(Boolean).slice(0, 4);
    if (!(s >= 0) || !(e > s) || !lines.length) continue;
    const lg = LG_RE.test(String(c.lg || '')) ? c.lg : '';
    out.push({ i: Number.isInteger(c.id) ? c.id : out.length + 1, s, e, lines, en: str(c.en, 600), spk: str(c.spk, 20), lg, src: lg ? str(c.src, 600) : '' });
  }
  return out.sort((a, b) => a.s - b.s);
}

/* מה לא עומד בכללים בכתובית אחת (אותן הגדרות של quality() בעובד: תווים בלי ירידת השורה, משך בשניות) */
export function cueIssues(c) {
  const dur = c.e - c.s, chars = c.lines.reduce((a, x) => a + x.length, 0), k = [];
  if (dur <= 0 || chars / dur > Q_CPS) k.push('cps');
  if (c.lines.some((x) => x.length > Q_LEN)) k.push('len');
  if (c.lines.length > Q_LINES) k.push('lines');
  if (dur < Q_MIN_DUR) k.push('dur');
  if (EN_RUN.test(c.lines.join(' '))) k.push('en');
  return k;
}
export function issuesList(cues) {
  const out = [];
  for (const c of cues) { const k = cueIssues(c); if (k.length) out.push({ i: c.i, t: c.s, k }); }
  return out;
}

/* 25/10/2026: סימון כתובית בנגן (המשוב שלך) — הכתובית שעל המסך, ואם אין (רווח קצר אחריה) — זו שהסתיימה עד 2 שנ׳ לפני.
   מחזיר את המיקום ב־cues; -1 = אין מה לסמן */
export function flagCue(cues, t) {
  const i = cueAt(cues, t);
  if (i >= 0) return i;
  for (let k = cues.length - 1; k >= 0; k--) { if (cues[k].e <= t) return t - cues[k].e <= 2 ? k : -1; }
  return -1;
}

/* הכתובית שבזמן t (חיפוש בינארי); -1 = אין */
export function cueAt(cues, t) {
  let lo = 0, hi = cues.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1, c = cues[m];
    if (t < c.s) hi = m - 1; else if (t >= c.e) lo = m + 1; else return m;
  }
  return -1;
}
/* מפת האזהרות בפס: n תאים, בכל אחד כמה כתוביות בעייתיות (0–1 יחסית למקסימום) */
export function heatBins(issues, dur, n = 60) {
  const b = new Array(n).fill(0);
  if (!(dur > 0)) return b;
  for (const x of issues) b[Math.min(n - 1, Math.max(0, Math.floor(x.t / dur * n)))] += 1;
  const mx = Math.max(1, ...b);
  return b.map((v) => Math.round(v / mx * 100) / 100);
}
export function fmtT(sec) {
  const t = Math.max(0, Math.floor(num(sec) || 0)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
}
export const SPEEDS = [1, 1.25, 1.5, 2, 0.5, 0.75];
export const nextSpeed = (v) => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length] || 1;
/* מצבי הכתוביות: עברית → שפת המקור (אם יש) → כבויות */
export function nextCc(cc, hasEn) { return cc === 'he' ? (hasEn ? 'en' : 'off') : cc === 'en' || cc === 'both' ? 'off' : 'he'; }

/* ---- 23/10/2026 (בקשת המשתמש — "כמו בנגנים מתקדמים"): בחירת רצועת קול ורצועת כתוביות מהנגן ----
   ברירת המחדל = "אוטומטי": הקול — ברירת המחדל שסומנה בקובץ (אחרת הראשונה); הכתוביות — התרגום, וכבויות כשהקול כבר בשפת
   התרגום (אין טעם בכתוביות בעברית מעל קול בעברית). בחירה ידנית נשמרת (העדפה בהגדרות — לפי ת־נגן) ו"אוטומטי" מחזיר.
   ההעדפה לקול = קוד שפה (רצועה בלי שפה — רק לניגון הזה), לכתוביות = off/he/en/both */
export const CC_MODES = ['off', 'he', 'en', 'both'];
export function normTrackPref(x) {
  const o = x && typeof x === 'object' ? x : {};
  return { a: /^[a-z]{2,3}$/.test(String(o.a || '')) ? o.a : '', cc: CC_MODES.includes(o.cc) ? o.cc : '' };
}
/* איזו רצועה מתנגנת: השפה שנבחרה ידנית, אחרת ברירת המחדל של הקובץ, אחרת הראשונה */
export function pickAudio(alts, prefA) {
  const list = Array.isArray(alts) ? alts : [];
  if (!list.length) return -1;
  const m = prefA ? list.findIndex((a) => a && a.l === prefA) : -1;
  if (m >= 0) return m;
  return Math.max(0, list.findIndex((a) => a && a.d));
}
/* הכתוביות האוטומטיות: התרגום, וכבויות כשהקול בשפת התרגום / בלי כתוביות / סרטון צרוב */
export function autoCc(audioLang, hasCues, burned, subLang) {
  if (burned || !hasCues) return 'off';
  const to = subLang || 'he';
  return audioLang && (audioLang === to || (to === 'he' && audioLang === 'heb') || (to === 'he' && audioLang === 'iw')) ? 'off' : 'he';
}
/* דף הניתוח (10/11/2026): כתוביות בשפת המקור — כיוון לכל שורה, גם כשהשפות משולבות (עברית + אנגלית, ובהמשך עוד).
   סופרים מילים בכתב מימין לשמאל (עברית, ערבית, פרסית, אורדו, יידיש…) מול השאר. רק אחד מהם — הכיוון שלו. משולבת — הכיוון של
   שפת הסרטון (base), אלא אם לשני יותר מפי 2 מילים ("ואז ממשיכים עם API חדש" בסרטון באנגלית = מימין). בלי base — הרוב
   (תיקו = המילה הראשונה, כמו dir=auto). שורה בלי אותיות — auto */
export const RTL_LANGS = ['he', 'iw', 'heb', 'yi', 'ar', 'ara', 'fa', 'per', 'ur', 'ps', 'sd', 'ug', 'ckb', 'dv', 'syr'];
export function langDir(l) {
  const b = String(l || '').toLowerCase().split(/[-_]/)[0];
  return !b ? '' : RTL_LANGS.includes(b) ? 'rtl' : 'ltr';
}
const RTL_CH = /^[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const langOf = (l) => String(l || '').toLowerCase().split(/[-_]/)[0].replace(/^(iw|heb)$/, 'he');
export function lineDir(s, base) {
  const ws = String(s || '').match(/\p{L}[\p{L}\p{M}]*/gu) || [];
  let r = 0, l = 0;
  for (const w of ws) { if (RTL_CH.test(w)) r++; else l++; }
  if (!r && !l) return 'auto';
  if (!l) return 'rtl';
  if (!r) return 'ltr';
  if (base === 'rtl') return l > 2 * r ? 'ltr' : 'rtl';
  if (base === 'ltr') return r > 2 * l ? 'rtl' : 'ltr';
  return r > l ? 'rtl' : l > r ? 'ltr' : RTL_CH.test(ws[0]) ? 'rtl' : 'ltr';
}
/* הבחירה בפועל: ידנית כשהיא אפשרית (אנגלית / שתיהן — רק כשיש מקור באנגלית), אחרת האוטומטית */
export function resolveCc(prefCc, auto, hasEn, burned) {
  if (burned) return 'off';
  if (!prefCc) return auto;
  if ((prefCc === 'en' || prefCc === 'both') && !hasEn) return prefCc === 'both' ? 'he' : auto;
  return prefCc;
}

/* ---------------- איכויות צפייה לפי ת־נגן (10/10/2026) ----------------
   העובד (translator/ladder.py) אורז את המקור עצמו מחדש — אותו קובץ, אותם זרמים, בלי קידוד — ומוסיף איכויות נמוכות קטנות.
   כל קובץ = MP4 מקוטע עם אינדקס (sidx) בתחילתו. כאן: קוראים את תחילת כל קובץ (בקשת טווח אחת), בונים ממנה רשימות HLS
   עם טווחי בתים, ו־hls.js בוחר איכות (אוטומטי לפי מהירות החיבור, או ידני). אותו דבר יעבוד מ־R2 — רק כתובת אחרת לקובץ.
   ברירת המחדל = המקור (האיכות הכי טובה — בקשת המשתמש); "אוטומטי" — בתפריט ההגדרות, לפי ת־נגן. */
export const HEAD_BYTES = 256 * 1024;
// 5/12/2026: קטע ~2 שנ׳ (היה 6) — דילוג טוען רק את הקטע שבו הנקודה (נמדד: Drive ‏3.1→1.5 שנ׳); הטעינה מראש (rangeCache) מסתירה
// את הזמן לבייט הראשון בניגון רציף. לא מעל 24MB (תקרת הטווח המפורש ב־sw.js — 64MB)
export const SEG_TARGET = 2, SEG_MAX_BYTES = 24 * 1024 * 1024;
export const HEAD_MAX = 32 * 1024 * 1024;     // 5/12/2026: הראש של האיכות שמתחילים בה נקרא תוך כדי הגעה (headLive) — עד סוף הקטע הראשון, לא יותר מזה
export const PRE_PLAY = 6;                     // 5/12/2026: שניות מוכנות לפני הלחיצה על ניגון (אחרי — 30)
export const SEEK_IDLE = 300;                  // 5/12/2026: גרירה על הפס — דילוג לנקודה שלא בזיכרון רק כשהאצבע נחה כך (מ״ש) או עזבה
export const Q_HEIGHTS = [4320, 2160, 1440, 1080, 720, 480, 360, 240, 144];
const C_RE = /^[A-Za-z0-9.-]{3,40}(,[A-Za-z0-9.-]{3,40})?$/;   // 22/10/2026: גם ac-3 / ec-3
const FID = /^[A-Za-z0-9_-]{10,100}$/;
/* מהשרתון (job.hl): הראשונה = המקור, מהגבוהה לנמוכה — כמו normHl בשרתון */
// 17/11/2026: גם קובץ אחד (המקור בלבד) — זהה ל־normHl בשרתון
export function normLadder(list, vid) {
  if (!Array.isArray(list) || list.length < 1 || list.length > 8) return null;
  const out = [];
  for (const x of list) {
    if (!x || !FID.test(String(x.id || '')) || out.some((y) => y.id === x.id) || !C_RE.test(String(x.c || ''))) return null;
    const w = Math.floor(+x.w), hh = Math.floor(+x.h), bw = Math.floor(+x.bw), abw = Math.floor(+x.abw);
    if (!(w >= 16 && w <= 8192 && hh >= 16 && hh <= 8192 && bw >= 1000 && abw >= 1000 && abw <= bw)) return null;
    if (out.length && Math.min(w, hh) >= Math.min(out[out.length - 1].w, out[out.length - 1].h)) return null;
    out.push({ id: x.id, w, h: hh, bw, abw, c: x.c });
  }
  return vid && out[0].id !== vid ? null : out;
}
/* 22/10/2026 (בקשת המשתמש: לא לדרוס קול איכותי): עותק הקול לנגן (Opus) — כשהקול המקורי במקור הוא Dolby/DTS/TrueHD.
   **זהה ל־normHla בשרתון**.
   23/10/2026: כמה רצועות קול — רשימה (עד ALT_MAX) עם שפה (קוד) וברירת מחדל; אובייקט יחיד = רשימה של אחת. תמיד רשימה או null */
export const ALT_MAX = 4;
function normAlt1(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || !FID.test(String(x.id || '')) || x.c !== 'opus') return null;
  const bw = Math.floor(+x.bw), abw = Math.floor(+x.abw), ch = Math.floor(+x.ch);
  if (!(bw >= 8000 && bw <= 2e6 && abw >= 8000 && abw <= bw && ch >= 1 && ch <= 8)) return null;
  const o = { id: x.id, c: 'opus', bw, abw, ch };
  if (/^[a-z]{2,3}$/.test(String(x.l || ''))) o.l = x.l;
  if (x.d === 1) o.d = 1;
  return o;
}
export function normAlt(x) {
  const list = Array.isArray(x) ? x : x ? [x] : [];
  if (!list.length || list.length > ALT_MAX) return null;
  const out = [];
  for (const y of list) { const o = normAlt1(y); if (!o || out.some((z) => z.id === o.id)) return null; out.push(o); }
  return out.filter((o) => o.d).length > 1 ? null : out;
}
/* שם לרצועה בתפריט: שם השפה בשפת הממשק (Intl), אחרת "רצועה N" */
export function altName(a, i, T, ui) {
  if (a && a.l) {
    try { const n = new Intl.DisplayNames([ui || 'he'], { type: 'language' }).of(a.l); if (n && n.toLowerCase() !== a.l) return n; } catch (e) {}
  }
  return T('studioPlTrackN', { n: i + 1 });
}
/* הקודקים של רמה: [וידאו, קול] (הסדר במחרוזת לפי סדר הרצועות בקובץ — לא מניחים) */
const V_PRE = /^(avc[13]|hvc1|hev1|av01|vp09|vp8)\b/;
export function splitCodecs(c) {
  const p = String(c || '').split(',').filter(Boolean);
  return [p.find((x) => V_PRE.test(x)) || '', p.find((x) => !V_PRE.test(x)) || ''];
}
/* הטלפון מנגן את הקול של הרמה בעצמו? (בלי קול — כן) */
export function audioPlayable(c, isType) {
  const a = splitCodecs(c)[1];
  if (!a) return true;
  try { return !!isType('audio/mp4; codecs="' + a + '"'); } catch (e) { return false; }
}
/* ---- הסרת רצועת הקול מ־MP4 מקוטע תוך כדי ניגון (בלי לגעת בקובץ) ----
   כשהטלפון לא מנגן את הקול המקורי: hls.js פותח SourceBuffer אחד לווידאו+קול וקודק קול לא מוכר מפיל את כל הניגון (נבדק
   22/10/2026). לכן: מהאתחול (moov) יוצא trak הקול ו־trex שלו; מכל moof יוצא ה־traf שלו, ו־data_offset של ה־trun שנשארו
   קטן באותו מספר בתים (default_base_moof — ההיסט נמדד מתחילת ה־moof). ה־mdat נשאר כמו שהוא (בתים שלא נקראים). */
const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const w32 = (b, i, v) => { b[i] = (v >>> 24) & 255; b[i + 1] = (v >>> 16) & 255; b[i + 2] = (v >>> 8) & 255; b[i + 3] = v & 255; };
const btyp = (b, i) => String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
function bkids(b, s, e) {
  const o = [];
  for (let i = s; i + 8 <= e;) { const sz = u32(b, i); if (sz < 8 || i + sz > e) break; o.push([btyp(b, i), i, sz]); i += sz; }
  return o;
}
function bfind(b, s, e, path) {
  let hit = null;
  for (const n of path) { hit = bkids(b, s, e).find((k) => k[0] === n); if (!hit) return null; s = hit[1] + 8; e = hit[1] + hit[2]; }
  return hit;
}
function bcut(b, rm) {
  rm.sort((x, y) => x[0] - y[0]);
  const o = new Uint8Array(b.length - rm.reduce((a, r) => a + r[1], 0));
  let p = 0, i = 0;
  for (const [s, l] of rm) { o.set(b.subarray(i, s), p); p += s - i; i = s + l; }
  o.set(b.subarray(i), p);
  return o;
}
/* אתחול → { data, ids } — ids = מזהי רצועות הקול שהוסרו (ריק = לא נגענו). keep — רצועת קול שנשארת (6/12/2026: קובץ עם כמה
   רצועות בלי עותקי קול — הראשונה מתנגנת, כמו <video> עם הקובץ) */
export function stripInitAudio(buf, keep) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const moov = bkids(b, 0, b.length).find((k) => k[0] === 'moov');
  if (!moov) return { data: b, ids: [] };
  const ids = [], rm = [];
  const kids = bkids(b, moov[1] + 8, moov[1] + moov[2]);
  for (const t of kids.filter((k) => k[0] === 'trak')) {
    const hd = bfind(b, t[1] + 8, t[1] + t[2], ['mdia', 'hdlr']), tk = bfind(b, t[1] + 8, t[1] + t[2], ['tkhd']);
    if (!hd || !tk || btyp(b, hd[1] + 12) !== 'soun') continue;
    const id = u32(b, tk[1] + 12 + (b[tk[1] + 8] ? 16 : 8));
    if (keep != null && id === keep) continue;
    ids.push(id);
    rm.push([t[1], t[2]]);
  }
  if (!ids.length || ids.length === kids.filter((k) => k[0] === 'trak').length) return { data: b, ids: [] };   // רק קול — לא נוגעים
  const c = b.slice(), up = [];
  for (const m of kids.filter((k) => k[0] === 'mvex')) {
    for (const x of bkids(c, m[1] + 8, m[1] + m[2])) if (x[0] === 'trex' && ids.includes(u32(c, x[1] + 12))) { rm.push([x[1], x[2]]); up.push([m[1], x[2]]); }
  }
  for (const r of rm) w32(c, moov[1], u32(c, moov[1]) - r[1]);
  for (const [at, n] of up) w32(c, at, u32(c, at) - n);
  return { data: bcut(c, rm), ids };
}
/* קטע (moof+mdat, אחד או כמה) → אותו קטע בלי ה־traf של הרצועות שהוסרו */
export function stripFragAudio(buf, ids) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (!ids || !ids.length) return b;
  const c = b.slice(), rm = [];
  for (const m of bkids(c, 0, c.length).filter((k) => k[0] === 'moof')) {
    const trafs = bkids(c, m[1] + 8, m[1] + m[2]).filter((k) => k[0] === 'traf');
    let gone = 0;
    for (const t of trafs) { const h = bfind(c, t[1] + 8, t[1] + t[2], ['tfhd']); if (h && ids.includes(u32(c, h[1] + 12))) { rm.push([t[1], t[2]]); gone += t[2]; } }
    if (!gone) continue;
    w32(c, m[1], m[2] - gone);
    for (const t of trafs) {
      const h = bfind(c, t[1] + 8, t[1] + t[2], ['tfhd']);
      if (!h || ids.includes(u32(c, h[1] + 12))) continue;
      for (const r of bkids(c, t[1] + 8, t[1] + t[2])) if (r[0] === 'trun' && (u32(c, r[1] + 8) & 1)) w32(c, r[1] + 16, (u32(c, r[1] + 16) - gone) >>> 0);
    }
  }
  return rm.length ? bcut(c, rm) : b;
}
/* ---- פענוח Dolby בדפדפן לסרטון שכבר עובד (22/10/2026, בקשת המשתמש) ----
   סרטון עם קול AC-3/E-AC-3 שהטלפון לא מנגן (MKV/MP4 "WEB-DL") מתנגן בלי קול. לעבודות חדשות העובד בונה עותק Opus
   (ladder.py — `hla`); לעבודות שכבר הסתיימו: הנגן מפענח את הקול כאן — @mediabunny/ac3 (FFmpeg ב־WebAssembly, ב־Worker
   מקובץ קבוע — vendor/mediabunny, tools/mb-ac3-vendor.js) — ומנגן אותו ב־Web Audio, מסונכרן לשעון של הווידאו.
   הסנכרון: עוגן (זמן ב־AudioContext ↔ זמן בסרטון) בכל התחלה, וכל קטע מתוזמן לפיו פחות העיכוב של הפלט (outputLatency —
   כולל אוזניות בלוטות' כשהדפדפן מדווח). סטייה מעל AB_DRIFT — עוגן חדש. עצירה / קפיצה / טעינה — הכל נעצר ומתחיל מחדש. */
export const AB_AHEAD = 2;          // שניות קול מתוזמנות מראש
export const AB_DRIFT = 0.12;       // סטייה בין הקול לווידאו שמצדיקה עוגן חדש
export const AB_CODECS = { ac3: 'ac-3', eac3: 'ec-3' };
/* האם צריך לפענח בעצמנו: קודק Dolby שהדפדפן לא מכיר */
export function needAudioBridge(codec, isType) {
  const c = AB_CODECS[codec];
  if (!c) return false;
  try { return !isType('audio/mp4; codecs="' + c + '"'); } catch (e) { return true; }
}
/* טהורה: מתי (בשעון ה־AudioContext) ומאיזה היסט בקטע מתחילים, לפי העוגן */
export function abWhen(anchor, ts, rate, now) {
  const when = anchor.c + (ts - anchor.v) / rate - anchor.lat;
  if (when >= now) return { when, off: 0 };
  return { when: now, off: (now - when) * rate };
}
/* v = אלמנט הווידאו, open() = Promise ל־{ buffers(start) } (איטרטור של {buffer, timestamp}), mkCtx = () => AudioContext */
export function createAudioBridge(v, open, mkCtx, opt = {}) {
  const sleep = opt.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  let ctx = null, gain = null, gen = 0, nodes = new Set(), anchor = null, sink = null, dead = false, timer = 0;
  const stop = () => {
    gen++; anchor = null;
    for (const n of nodes) { try { n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }
    nodes.clear();
  };
  // opt.vol — כשהקול של הווידאו מושתק בכוונה (רצועה אחרת מקובץ מקומי), לא לפי v.muted
  const vol = () => { if (gain) gain.gain.value = opt.vol ? opt.vol() : v.muted ? 0 : (v.volume == null ? 1 : v.volume); };
  async function run() {
    stop();
    if (dead || v.paused || v.ended || v.seeking) return;
    const g = gen;
    if (!ctx) { ctx = mkCtx(); gain = ctx.createGain(); gain.connect(ctx.destination); vol(); }
    try { if (ctx.state === 'suspended') await ctx.resume(); } catch (e) {}
    if (!sink) sink = await open();
    if (g !== gen) return;
    const rate = v.playbackRate || 1, t0 = v.currentTime;
    anchor = { c: ctx.currentTime, v: t0, lat: Math.max(0, Number(ctx.outputLatency) || Number(ctx.baseLatency) || 0), rate };
    try {
      for await (const { buffer, timestamp } of sink.buffers(Math.max(0, t0 - 0.05))) {
        if (g !== gen) return;
        const end = timestamp + buffer.duration;
        if (end <= t0) continue;
        const w = abWhen(anchor, timestamp, rate, ctx.currentTime);
        if (w.off >= buffer.duration) continue;
        const n = ctx.createBufferSource();
        n.buffer = buffer; n.playbackRate.value = rate; n.connect(gain);
        n.onended = () => { nodes.delete(n); try { n.disconnect(); } catch (e) {} };
        n.start(w.when, w.off);
        nodes.add(n);
        while (g === gen && abWhen(anchor, end, rate, 0).when - ctx.currentTime > AB_AHEAD) await sleep(200);
      }
    } catch (e) { if (opt.onError) opt.onError(e); }
  }
  function check() {   // סטייה בין הקול לווידאו — עוגן חדש
    if (!anchor || v.paused || v.seeking || !ctx) return;
    const want = anchor.v + (ctx.currentTime - anchor.c) * anchor.rate;
    if (Math.abs(v.currentTime - want) > AB_DRIFT) run();
  }
  const on = { playing: run, seeked: run, ratechange: run, pause: stop, waiting: stop, seeking: stop, emptied: stop, ended: stop, volumechange: vol };
  for (const k of Object.keys(on)) v.addEventListener(k, on[k]);
  timer = setInterval(check, 1000);
  if (!v.paused) run();
  return {
    destroy() {
      dead = true; stop(); clearInterval(timer);
      for (const k of Object.keys(on)) v.removeEventListener(k, on[k]);
      try { if (ctx) ctx.close(); } catch (e) {}
    },
    state: () => ({ on: !!anchor, nodes: nodes.size, ctx: !!ctx }),
  };
}

/* ברירת המחדל: Mediabunny + @mediabunny/ac3 מ־vendor (נטענים רק כשיש קול כזה) */
let abReg = null;
export async function decodeDolby(url) {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  const MB = await import('./vendor/mediabunny/mediabunny.min.mjs');
  const input = new MB.Input({ source: new MB.UrlSource(url), formats: MB.ALL_FORMATS });
  const tr = await input.getPrimaryAudioTrack();
  const isType = (t) => { const M = msOf(); return !!(M && M.isTypeSupported(t)); };
  if (!tr || !needAudioBridge(tr.codec, isType)) return null;
  if (!abReg) abReg = import('./vendor/mediabunny/mediabunny-ac3.min.mjs').then((m) => m.registerAc3Decoder());
  await abReg;
  if (!(await tr.canDecode())) return null;
  return { open: async () => new MB.AudioBufferSink(tr), ctx: () => new AudioContext({ latencyHint: 'playback' }) };
}

/* ---- 25/10/2026 (בקשת המשתמש): הסרטון שנצרב בטלפון — קובץ מקומי (Movies/Studio) עם כל רצועות הקול של המקור ----
   הדפדפן מנגן רק את הרצועה הראשונה בקובץ. רצועה אחרת — פענוח שלה (Mediabunny מתוך הקובץ, בלי רשת), באותו גשר של Dolby,
   והקול של הווידאו מושתק. השפה = קוד ISO מהקובץ ('und' = בלי) */
export function trackLang(code) { const c = String(code || '').toLowerCase(); return /^[a-z]{2,3}$/.test(c) && c !== 'und' ? c : ''; }
export async function localTracks(file) {
  if (typeof window === 'undefined' || !file) return [];
  const MB = await import('./vendor/mediabunny/mediabunny.min.mjs');
  const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS });
  const trs = await input.getAudioTracks();
  return trs.map((t, i) => ({ i, l: trackLang(t.languageCode), d: !!(t.disposition && t.disposition.default), c: t.codec || '' }));
}
export async function localDecode(file, idx) {
  if (typeof window === 'undefined' || !window.AudioContext || !file) return null;
  const MB = await import('./vendor/mediabunny/mediabunny.min.mjs');
  const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS });
  const tr = (await input.getAudioTracks())[idx];
  if (!tr) return null;
  if (AB_CODECS[tr.codec]) { if (!abReg) abReg = import('./vendor/mediabunny/mediabunny-ac3.min.mjs').then((m) => m.registerAc3Decoder()); await abReg; }
  if (!(await tr.canDecode())) return null;
  return { open: async () => new MB.AudioBufferSink(tr), ctx: () => new AudioContext({ latencyHint: 'playback' }) };
}
/* איזו רצועה צריכה את הגשר: כל רצועה חוץ מהראשונה (שהדפדפן מנגן), וגם הראשונה כשהדפדפן לא מכיר את הקודק שלה */
export function fileNeedsBridge(tracks, i, isType) { return i > 0 || !!(tracks[i] && needAudioBridge(tracks[i].c, isType)); }

/* "1080p" — לפי הצלע הקצרה (אנכי 1080×1920 הוא 1080p, לפי ת־נגן) */
export const qShort = (l) => Math.min(l.w || l.width || 0, l.h || l.height || 0);
export const qLabel = (l) => qShort(l) + 'p';
export const qHd = (l) => qShort(l) >= 720;
/* העדפה שנשמרת: 'src' (המקור — ברירת המחדל), 'auto', או גובה */
export function normPq(v) { return v === 'auto' || v === 'src' ? v : Q_HEIGHTS.includes(v) ? v : 'src'; }
/* האיכות שנבחרת בפועל מתוך מה שהנגן יכול לנגן (hls.js מסנן קודקים שהטלפון לא מכיר): -1 = אוטומטי */
export function pickLevel(levels, pq) {
  if (!levels.length || pq === 'auto') return -1;
  let best = 0;
  levels.forEach((l, i) => { if (qShort(l) > qShort(levels[best]) || (qShort(l) === qShort(levels[best]) && (l.bitrate || 0) > (levels[best].bitrate || 0))) best = i; });
  if (pq === 'src') return best;
  let pick = -1;   // הגבוהה שלא מעל מה שנבחר; אין כזו — הנמוכה ביותר
  levels.forEach((l, i) => { if (qShort(l) <= pq && (pick < 0 || qShort(l) > qShort(levels[pick]))) pick = i; });
  if (pick >= 0) return pick;
  levels.forEach((l, i) => { if (pick < 0 || qShort(l) < qShort(levels[pick])) pick = i; });
  return pick;
}
/* תחילת קובץ MP4 מקוטע: סוף האתחול (ftyp+moov) והקטעים מה־sidx הראשון (= translator/ladder.py sidx_index).
   need = כמה בתים צריך כשהאינדקס לא נכנס בקריאה הראשונה */
export function parseMp4Head(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  /* 6/12/2026: null = בטוח לא קובץ ארוז (לא MP4, או mdat לפני האינדקס) — הנגן עובר לקובץ מיד; { need } = עוד לא הגיע מספיק.
     קודם "חסר" ו"לא ארוז" החזירו שניהם null, והזרם של הראש המשיך עד 1MB לפני שוויתר (פריט ספרייה ישן שלא נארז) */
  if (b.length >= 8 && String.fromCharCode(b[4], b[5], b[6], b[7]) !== 'ftyp') return null;
  let i = 0, moovEnd = 0, sidx = null, part = false;
  while (i + 8 <= b.length) {
    let sz = dv.getUint32(i), hd = 8;
    const t = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    if (sz === 1) { if (i + 16 > b.length) { part = true; break; } sz = dv.getUint32(i + 8) * 4294967296 + dv.getUint32(i + 12); hd = 16; }
    if (sz < hd) return null;
    if (t === 'moov') moovEnd = i + sz;
    if (t === 'sidx') { sidx = { o: i, sz, c: i + hd }; break; }
    if (t === 'moof') break;
    if (t === 'mdat') return null;   // 5/12/2026: קובץ רגיל (לא מקוטע) — לא מבקשים עוד ועוד בתים
    i += sz;
  }
  if (!sidx) return part || i + 8 > b.length ? { need: Math.max(b.length * 2, 64) } : null;
  if (!moovEnd) return null;
  if (sidx.o + sidx.sz > b.length) return { need: sidx.o + sidx.sz };
  let p = sidx.c;
  const ver = b[p]; p += 4;
  const ts = dv.getUint32(p + 4); p += 8;
  let fo;
  if (ver === 0) { fo = dv.getUint32(p + 4); p += 8; } else { fo = dv.getUint32(p + 8) * 4294967296 + dv.getUint32(p + 12); p += 16; }
  const n = dv.getUint16(p + 2); p += 4;
  let off = sidx.o + sidx.sz + fo;
  const segs = [];
  for (let k = 0; k < n; k++) {
    const size = dv.getUint32(p) & 0x7fffffff, d = dv.getUint32(p + 4) / (ts || 1);
    p += 12;
    segs.push({ o: off, s: size, d });
    off += size;
  }
  return { init: moovEnd, segs };
}
/* קטעים סמוכים יחד עד ~SEG_TARGET שניות (פחות בקשות; מקור עם מפתח כל חצי שנייה לא הופך לאלפי בקשות) */
export function groupSegs(segs, target = SEG_TARGET, maxBytes = SEG_MAX_BYTES) {
  const out = [];
  let cur = null;
  for (const x of segs) {
    if (cur && cur.d < target && cur.s + x.s <= maxBytes) { cur.s += x.s; cur.d += x.d; continue; }
    cur = { o: x.o, s: x.s, d: x.d };
    out.push(cur);
  }
  return out;
}
export function mediaPlaylist(url, init, segs) {
  const td = Math.max(1, Math.ceil(Math.max(0, ...segs.map((x) => x.d))));
  const L = ['#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-TARGETDURATION:' + td, '#EXT-X-PLAYLIST-TYPE:VOD', '#EXT-X-MEDIA-SEQUENCE:0',
    '#EXT-X-MAP:URI="' + url + '",BYTERANGE="' + init + '@0"'];
  for (const x of segs) L.push('#EXTINF:' + x.d.toFixed(3) + ',', '#EXT-X-BYTERANGE:' + x.s + '@' + x.o, url);
  L.push('#EXT-X-ENDLIST');
  return L.join('\n') + '\n';
}
export function masterPlaylist(levels, alts) {
  const L = ['#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-INDEPENDENT-SEGMENTS'];
  // 22/10/2026: עותק הקול לנגן — רצועת קול חלופית לכל הרמות; בקודקים של הרמה רק הווידאו + opus (הקול שבקטעים מוסר בטלפון).
  // 23/10/2026: כמה רצועות — EXT-X-MEDIA לכל אחת באותה קבוצה, DEFAULT לברירת המחדל של המקור (אחרת הראשונה)
  const list = !alts ? [] : Array.isArray(alts) ? alts : [alts];
  const di = Math.max(0, list.findIndex((a) => a.d));
  list.forEach((a, i) => L.push('#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",NAME="' + (list.length === 1 ? 'main' : 'a' + i) + '"'
    + (a.l ? ',LANGUAGE="' + a.l + '"' : '') + ',DEFAULT=' + (i === di ? 'YES' : 'NO') + ',AUTOSELECT=YES' + (a.ch ? ',CHANNELS="' + a.ch + '"' : '') + ',URI="' + a.uri + '"'));
  const alt = list[di] || null;
  for (const l of levels) {
    const c = alt ? [splitCodecs(l.c)[0], 'opus'].filter(Boolean).join(',') : l.c;
    // 5/12/2026: מהספרייה אין תמיד מידות/קודק (רק הקובץ) — בלי השדה; hls.js לוקח אותם מהאתחול
    L.push('#EXT-X-STREAM-INF:BANDWIDTH=' + Math.max(1000, (l.bw || 0) + (alt ? alt.bw || 0 : 0)) + (l.abw ? ',AVERAGE-BANDWIDTH=' + (l.abw + (alt ? alt.abw || 0 : 0)) : '')
      + (l.w && l.h ? ',RESOLUTION=' + l.w + 'x' + l.h : '') + (splitCodecs(l.c)[0] ? ',CODECS="' + c + '"' : '') + (alt ? ',AUDIO="a"' : ''), l.uri);
  }
  return L.join('\n') + '\n';
}

/* ---- 5/12/2026 (בקשת המשתמש: ניגון חלק ומהיר לפי ת־נגן, והקול והווידאו תמיד תואמים באופן מושלם) ----
   נמדד במעבדה (Chromium + ה־SW האמיתי, Drive מדומה: 600ms לבייט הראשון, 32Mbps; docs/studio-player-research.md):
   הנגן המובנה מבקש בכל דילוג כמה טווחים בזה אחר זה (קטע היעד, סוף הקובץ, הקטע שלפניו) — דילוג ~3 שנ׳ ב־GOP של 2 שנ׳ ועד
   ~10 שנ׳ ב־GOP של 10 (הקול של כל קטע יושב אחרי כל הווידאו שלו). כאן: MSE (hls.js) לכל קובץ ארוז, עם טוען משלנו —
   בקשה אחת לכל קטע, הפתיחה בבקשה אחת (הראש + הקטע הראשון), הקטעים הבאים נטענים מראש, בלי בקשה כפולה לאותו טווח. */
export const RC_MAX = 96 * 1024 * 1024;                              // בתים בזיכרון מעבר ל־MSE (הראש והקטעים שנטענו מראש)
export const PRE_SEC = 8, PRE_BYTES = 24 * 1024 * 1024, PRE_MAX = 3;  // מראש: עד 8 שנ׳ / 24MB / 3 קטעים אחרי מה שהנגן ביקש
/* get(url, a, b, signal, onHead(total)) → Promise<ArrayBuffer> (טווח כולל a..b; onHead — כשהכותרות הגיעו, עם גודל הקובץ אם ידוע).
   read מרכיב מהזיכרון, מבקשות שכבר בדרך ומהרשת רק לחלק החסר; תשובה קצרה (סוף הקובץ / תקרה) — ממשיכים מאיפה שנעצרה */
export function rangeCache(get, max = RC_MAX, onSize = null) {
  const byUrl = new Map(), sizes = new Map();
  /* 6/12/2026: גודל שהשרת החזיר (Content-Range) — ואם הוא שונה ממה שהיה ידוע (הראש ממטמון המכשיר, והקובץ הוחלף באותו מזהה) — onSize */
  const setSz = (u, n) => { if (!(n > 0)) return; const o = sizes.get(u); sizes.set(u, n); if (o > 0 && o !== n && onSize) { try { onSize(u, o, n); } catch (e) {} } };
  let bytes = 0, tick = 0;
  const list = (u) => { let l = byUrl.get(u); if (!l) byUrl.set(u, (l = [])); return l; };
  const drop = (u, c) => { const l = list(u), i = l.indexOf(c); if (i < 0) return; l.splice(i, 1); if (c.buf) bytes -= c.buf.byteLength; };
  const kill = (u, c) => { drop(u, c); if (!c.buf && c.ac) { try { c.ac.abort(); } catch (e) {} } };
  function trim() {
    if (bytes <= max) return;
    const all = [];
    for (const [u, l] of byUrl) for (const c of l) if (c.buf) all.push([u, c]);
    all.sort((x, y) => x[1].used - y[1].used);
    for (const [u, c] of all) { if (bytes <= max) break; drop(u, c); }
  }
  function start(u, a, b, pre) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const c = { a, b, buf: null, ac, pre, used: ++tick, head: false, w: [] };
    const onHead = (total) => { setSz(u, total); if (!c.head) { c.head = true; c.w.splice(0).forEach((f) => f()); } };
    c.p = Promise.resolve().then(() => get(u, a, b, ac ? ac.signal : undefined, onHead)).then((buf) => {
      if (!buf || !(buf.byteLength > 0)) throw new Error('empty');
      if (buf.byteLength > b - a + 1) buf = buf.slice(0, b - a + 1);
      onHead(0);
      c.buf = buf; c.b = a + buf.byteLength - 1; bytes += buf.byteLength; trim();
      return c;
    }, (e) => { drop(u, c); throw e; });
    c.p.catch(() => {});
    list(u).push(c);
    return c;
  }
  async function read(u, a, b, pre = false, onFirst) {
    const sz = sizes.get(u);
    if (sz > 0) b = Math.min(b, sz - 1);
    if (a > b) return new ArrayBuffer(0);
    const parts = [];
    for (let x = a; x <= b;) {
      let c = list(u).find((k) => k.a <= x && x <= k.b);
      if (!c) c = start(u, x, Math.min(b, list(u).reduce((m, k) => (k.a > x && k.a < m ? k.a : m), b + 1) - 1), pre);
      else if (!pre) c.pre = false;   // מה שנטען מראש ועכשיו נדרש — לא יבוטל בדילוג
      c.used = ++tick;
      const e = Math.min(b, c.b);
      parts.push([c, x, e]);
      x = e + 1;
    }
    if (onFirst) { let once = false; const f = () => { if (!once) { once = true; onFirst(); } }; parts.forEach(([c]) => { if (c.head) f(); else c.w.push(f); }); }
    await Promise.all(parts.map((q) => q[0].p));
    const out = [];
    let x = a, n = 0;
    for (const [c, s, e] of parts) {
      if (c.b < s) break;
      const l = Math.min(e, c.b) - s + 1;
      out.push(new Uint8Array(c.buf, s - c.a, l)); n += l; x = s + l;
      if (c.b < e) break;
    }
    if (x <= b && !(sizes.get(u) > 0 && x >= sizes.get(u))) {
      if (x === a) throw new Error('short');
      const more = new Uint8Array(await read(u, x, b, pre));
      out.push(more); n += more.length;
    }
    if (out.length === 1) { const q = out[0]; return q.buffer.slice(q.byteOffset, q.byteOffset + q.length); }
    const r = new Uint8Array(n);
    let o = 0;
    for (const q of out) { r.set(q, o); o += q.length; }
    return r.buffer;
  }
  const over = (k, a, b) => k.a <= b && a <= k.b;
  return {
    read,
    has: (u, a, b) => list(u).some((k) => k.a <= a && b <= k.b),
    any: (u, a, b) => list(u).some((k) => over(k, a, b)),
    pre(u, a, b) { if (!list(u).some((k) => k.a <= a && b <= k.b)) read(u, a, b, true).catch(() => {}); },
    /* דילוג: טעינות מראש שעוד בדרך, שלא נדרשו ושלא בטווח from..to — מבוטלות (רוחב הפס לקטע שצריך עכשיו) */
    cancel(u, from, to) { for (const c of list(u).slice()) if (c.pre && !c.buf && (c.b < from || c.a > to)) kill(u, c); },
    /* הנגן ויתר על הטווח (דילוג): מה שעוד בדרך — כמו טעינה מראש (ייקח אם יחזרו אליו, יבוטל בדילוג הבא) */
    release(u, a, b) { for (const c of list(u)) if (!c.buf && over(c, a, b)) c.pre = true; },
    /* פג הזמן: מה שעוד בדרך בטווח — מבוטל, כדי שהניסיון החוזר יצא בבקשה חדשה */
    abort(u, a, b) { for (const c of list(u).slice()) if (!c.buf && over(c, a, b)) kill(u, c); },
    /* הקטע כבר אצל הנגן (MSE) — לא מחזיקים עותק (רק מה שכולו בתוך הטווח; הראש עם האתחול נשאר) */
    forget(u, a, b) { for (const c of list(u).slice()) if (c.buf && a <= c.a && c.b <= b) drop(u, c); },
    /* בתים שכבר הגיעו בדרך אחרת (הראש — נקרא תוך כדי הגעה) */
    put(u, a, buf) {
      if (!buf || !(buf.byteLength > 0)) return;
      const c = { a, b: a + buf.byteLength - 1, buf, ac: null, pre: false, used: ++tick, head: true, w: [] };
      c.p = Promise.resolve(c);
      list(u).push(c); bytes += buf.byteLength; trim();
    },
    setSize: setSz,
    busy: (u) => list(u).filter((k) => !k.buf).length,
    size: (u) => sizes.get(u) || 0,
    bytes: () => bytes,
    clear() { for (const [u, l] of byUrl) for (const c of l.slice()) kill(u, c); byUrl.clear(); bytes = 0; },
  };
}
/* ---- מטמון הראש במכשיר (6/12/2026, שלב 2) ----
   האתחול והאינדקס (sidx) של כל קובץ ארוז ב־IndexedDB, לפי הכתובת הקבועה (בלי query — בלי קישורים חתומים), עם הגודל של הקובץ.
   פתיחה חוזרת והמשך צפייה: בלי לחכות לראשים של כל האיכויות ועותקי הקול — רק הקטע (בהמשך צפייה: בקשה אחת במקום שתיים).
   רק מבנה הקובץ (בלי תוכן, בלי פרטים אישיים), עד HC_N קבצים ו־HC_BYTES לקובץ. נבדק בכל ניגון: התשובה הראשונה מהשרת מחזירה
   את הגודל (Content-Range) — גודל אחר (הקובץ הוחלף באותו מזהה, למשל בשדרוג הספרייה) → הרשומה נמחקת והנגן עובר לקובץ מאותה נקודה */
export const HC_N = 300, HC_BYTES = 1 << 20, HC_WAIT = 250;
export const hcKey = (u) => (/^https?:/.test(String(u || '')) ? String(u).split(/[?#]/)[0] : '');
let hcP = null;
function hcDb() {
  if (!hcP) {
    hcP = new Promise((ok, no) => {
      if (typeof indexedDB === 'undefined') { no(new Error('idb')); return; }
      const r = indexedDB.open('snb-plhead', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('h')) r.result.createObjectStore('h'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    });
    hcP.catch(() => { hcP = null; });
  }
  return hcP;
}
/* keys → Map(key → { s, b }); לא יותר מ־HC_WAIT מ״ש (IndexedDB תקוע / חסום — מתחילים בלי) */
export async function hcGet(keys) {
  const out = new Map(), ks = [...new Set(keys.filter(Boolean))];
  if (!ks.length) return out;
  try {
    const db = await Promise.race([hcDb(), new Promise((r, no) => setTimeout(() => no(new Error('slow')), HC_WAIT))]);
    await Promise.race([new Promise((ok) => {
      const st = db.transaction('h', 'readonly').objectStore('h');
      let left = ks.length;
      const one = () => { if (!--left) ok(); };
      for (const k of ks) {
        const q = st.get(k);
        q.onsuccess = () => { const v = q.result; if (v && v.s > 0 && v.b && v.b.byteLength > 0) out.set(k, { s: v.s, b: new Uint8Array(v.b) }); one(); };
        q.onerror = one;
      }
    }), new Promise((ok) => setTimeout(ok, HC_WAIT))]);
  } catch (e) {}
  return out;
}
export function hcPut(k, s, b) {
  if (!k || !(s > 0) || !b || !(b.byteLength > 0) || b.byteLength > HC_BYTES) return;
  const buf = b.slice().buffer;
  hcDb().then((db) => {
    const st = db.transaction('h', 'readwrite').objectStore('h');
    st.put({ s, b: buf, t: Date.now() }, k);
    const c = st.count();
    c.onsuccess = () => {
      if (c.result <= HC_N) return;
      const all = [], cur = st.openCursor();   // הישנים יוצאים (עד HC_N - 50 נשארים)
      cur.onsuccess = () => {
        const x = cur.result;
        if (x) { all.push([x.key, (x.value && x.value.t) || 0]); x.continue(); return; }
        all.sort((p, q) => p[1] - q[1]).slice(0, all.length - (HC_N - 50)).forEach(([key]) => st.delete(key));
      };
    };
  }).catch(() => {});
}
export function hcDel(k) { if (k) hcDb().then((db) => db.transaction('h', 'readwrite').objectStore('h').delete(k)).catch(() => {}); }
/* fetchFn(url, init) → Response. טווח a..b; 206 — הגוף; 200 (שרת בלי טווחים) — רק מ־0, ונעצרים אחרי b+1 בתים */
export function rangeGet(fetchFn) {
  return async (u, a, b, signal, onHead) => {
    const r = await fetchFn(u, { headers: { Range: 'bytes=' + a + '-' + b }, signal });
    if (!(r.status === 206 || (r.status === 200 && a === 0))) {
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
      const e = new Error('http ' + r.status); e.status = r.status; throw e;
    }
    const cr = /\/(\d+)\s*$/.exec((r.headers && r.headers.get && r.headers.get('content-range')) || '');
    if (onHead) onHead(cr ? Number(cr[1]) : 0);
    if (r.status === 206 || !r.body || !r.body.getReader) return r.arrayBuffer();
    const n = b - a + 1, rd = r.body.getReader(), out = new Uint8Array(n);
    let o = 0;
    while (o < n) { const { done, value } = await rd.read(); if (done) break; const l = Math.min(value.length, n - o); out.set(value.subarray(0, l), o); o += l; }
    try { rd.cancel(); } catch (e) {}
    return out.buffer.slice(0, o);
  };
}
/* כמה קטעים לטעון מראש אחרי קטע i (segs = [{o, s, d}]): עד PRE_SEC שניות, PRE_BYTES בתים ו־PRE_MAX קטעים */
export function preAhead(segs, i) {
  const out = [];
  let d = 0, s = 0;
  for (let j = i + 1; j < segs.length && out.length < PRE_MAX && d < PRE_SEC && s + segs[j].s <= PRE_BYTES; j++) { out.push(j); d += segs[j].d; s += segs[j].s; }
  return out;
}
const s32 = (b, i) => u32(b, i) | 0;
const u64 = (b, i) => u32(b, i) * 4294967296 + u32(b, i + 4);
const w64 = (b, i, v) => { w32(b, i, Math.floor(v / 4294967296)); w32(b, i + 4, v % 4294967296); };
const hex2 = (x) => (x < 16 ? '0' : '') + x.toString(16);
/* האתחול (ftyp+moov) → רצועות: מזהה, סוג (vide/soun), קודק (fourcc), שם ה־hdlr, ערוצים; לווידאו — מידות ו־avc1.PPCCLL.
   בשביל הספרייה: מהקובץ עצמו, בלי המידע שהעובד שמר בעבודה */
export function mp4Info(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const moov = bkids(b, 0, b.length).find((k) => k[0] === 'moov'), tracks = [];
  if (!moov) return { tracks };
  for (const t of bkids(b, moov[1] + 8, moov[1] + moov[2]).filter((k) => k[0] === 'trak')) {
    const s = t[1] + 8, e = t[1] + t[2];
    const tk = bfind(b, s, e, ['tkhd']), hd = bfind(b, s, e, ['mdia', 'hdlr']), sd = bfind(b, s, e, ['mdia', 'minf', 'stbl', 'stsd']);
    if (!tk || !hd) continue;
    const v1 = b[tk[1] + 8] === 1, x = { id: u32(b, tk[1] + 12 + (v1 ? 16 : 8)), kind: btyp(b, hd[1] + 12), c: '', name: '' };
    let nm = '';
    for (let i = hd[1] + 32; i < hd[1] + hd[2] && b[i] && nm.length < 64; i++) nm += String.fromCharCode(b[i]);
    x.name = nm;
    const en = sd && sd[2] >= 24 ? [sd[1] + 16, u32(b, sd[1] + 16)] : null;   // הרשומה הראשונה ב־stsd
    if (en && en[1] >= 8 && en[0] + en[1] <= e) {
      x.c = btyp(b, en[0]);
      if (x.kind === 'vide') {
        const wo = tk[1] + 8 + (v1 ? 88 : 76);
        x.w = u32(b, wo) >>> 16; x.h = u32(b, wo + 4) >>> 16;
        const ac = x.c === 'avc1' || x.c === 'avc3' ? bfind(b, en[0] + 86, en[0] + en[1], ['avcC']) : null;
        if (ac) x.codec = x.c + '.' + hex2(b[ac[1] + 9]) + hex2(b[ac[1] + 10]) + hex2(b[ac[1] + 11]);
        const hc = x.c === 'hvc1' || x.c === 'hev1' ? bfind(b, en[0] + 86, en[0] + en[1], ['hvcC']) : null;
        if (hc && hc[2] >= 21) {   // ISO/IEC 14496-15, נספח E: hvc1.[מרחב]פרופיל.תאימות(הפוך).[L|H]רמה.אילוצים
          const q = hc[1] + 8, ps = b[q + 1] >> 6;
          let cf = u32(b, q + 2), rv = 0;
          for (let k = 0; k < 32; k++) { rv = (rv << 1) | (cf & 1); cf >>>= 1; }
          const cons = [];
          for (let k = 0; k < 6; k++) cons.push(b[q + 6 + k]);
          while (cons.length && !cons[cons.length - 1]) cons.pop();
          x.codec = x.c + '.' + (ps ? 'ABC'[ps - 1] : '') + (b[q + 1] & 31) + '.' + (rv >>> 0).toString(16) + '.' + (b[q + 1] & 32 ? 'H' : 'L') + b[q + 12]
            + cons.map((v) => '.' + v.toString(16)).join('');
        }
        const a1 = x.c === 'av01' ? bfind(b, en[0] + 86, en[0] + en[1], ['av1C']) : null;
        if (a1 && a1[2] >= 12) {   // AV1 ISOBMFF: av01.פרופיל.רמה+שכבה.עומק
          const q = a1[1] + 8, hb = b[q + 2] & 64, tw = b[q + 2] & 32;
          x.codec = 'av01.' + (b[q + 1] >> 5) + '.' + String(b[q + 1] & 31).padStart(2, '0') + (b[q + 2] & 128 ? 'H' : 'M') + '.' + (hb ? (tw ? '12' : '10') : '08');
        }
      } else if (x.kind === 'soun' && en[1] >= 36) x.ch = (b[en[0] + 24] << 8) | b[en[0] + 25];
    }
    tracks.push(x);
  }
  return { tracks };
}
/* fourcc של קול → המחרוזת לבדיקת MSE ('' = לא מוכר) */
export const A_FOURCC = { mp4a: 'mp4a.40.2', 'ec-3': 'ec-3', 'ac-3': 'ac-3', Opus: 'opus', fLaC: 'flac', '.mp3': 'mp3' };
/* ---- 5/12/2026 (בקשת המשתמש — "הקול והווידאו תמיד תואמים"): זמני ההצגה ב־MSE ----
   Chrome ב־MSE מכבד רק את הכניסה הראשונה ב־edit list (media_time שלה; כניסה ריקה — מתעלם מהכל). ffmpeg כותב "ריקה + מדיה"
   (delay_moov — Dolby/DTS): נמדד — הווידאו הוצג 78ms אחרי הקול, וקול שמתחיל אחרי התמונה מושמע מוקדם בכל ההשהיה. כאן — כמו
   הנגן המובנה (ffmpeg): הכניסה הראשונה = media_time פחות ההשהיה; וכשההשהיה גדולה ממנו — הקטעים של הרצועה זזים (tfdt, shiftFrag).
   → { data, shift: {מזהה: יחידות}, delay: {מזהה: שניות — ההזזה של ה־edit list}, ts: {מזהה: יחידות לשנייה} } */
export function initTiming(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const out = { data: b, shift: {}, delay: {}, ts: {} };
  const moov = bkids(b, 0, b.length).find((k) => k[0] === 'moov');
  const mv = moov && bfind(b, moov[1] + 8, moov[1] + moov[2], ['mvhd']);
  if (!mv) return out;
  const mts = u32(b, mv[1] + 8 + (b[mv[1] + 8] === 1 ? 20 : 12));
  let c = null;
  for (const t of bkids(b, moov[1] + 8, moov[1] + moov[2]).filter((k) => k[0] === 'trak')) {
    const s = t[1] + 8, e = t[1] + t[2];
    const tk = bfind(b, s, e, ['tkhd']), md = bfind(b, s, e, ['mdia', 'mdhd']), el = bfind(b, s, e, ['edts', 'elst']);
    if (!tk || !md) continue;
    const tid = u32(b, tk[1] + 12 + (b[tk[1] + 8] === 1 ? 16 : 8)), ts = u32(b, md[1] + 8 + (b[md[1] + 8] === 1 ? 20 : 12));
    out.ts[tid] = ts;
    if (!el || !(mts > 0)) continue;
    const v1 = b[el[1] + 8] === 1, es = v1 ? 20 : 12, n = u32(b, el[1] + 12);
    if (!(ts > 0) || n < 1 || el[1] + 16 + n * es > el[1] + el[2]) continue;
    let empty = 0, mi = -1;
    const at = (k) => el[1] + 16 + k * es;
    const mt = (k) => (v1 ? s32(b, at(k) + 8) * 4294967296 + u32(b, at(k) + 12) : s32(b, at(k) + 4));
    for (let k = 0; k < n && mi < 0; k++) { if (mt(k) < 0) empty += v1 ? u64(b, at(k)) : u32(b, at(k)); else mi = k; }
    const m = mi < 0 ? 0 : mt(mi), dm = Math.round(empty * ts / mts);
    out.delay[tid] = (dm - m) / ts;
    if (!empty || mi < 0) continue;   // בלי כניסה ריקה Chrome כבר מכבד את media_time
    c = c || b.slice();
    const p = at(0), q = at(mi);
    if (v1) w64(c, p, u64(b, q)); else w32(c, p, u32(b, q));
    const nm = Math.max(0, m - dm);
    if (v1) { w32(c, p + 8, 0); w32(c, p + 12, nm); } else w32(c, p + 4, nm);
    for (let k = 0; k < 4; k++) c[p + es - 4 + k] = b[q + es - 4 + k];   // media_rate
    if (dm > m) out.shift[tid] = dm - m;
  }
  if (c) out.data = c;
  return out;
}
/* קטע (moof+mdat) → אותו קטע, tfdt של כל רצועה ב־shift זז קדימה ביחידות שלה (בלי לשנות גדלים) */
export function shiftFrag(buf, shift) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (!shift || !Object.keys(shift).length) return b;
  let c = null;
  for (const m of bkids(b, 0, b.length).filter((k) => k[0] === 'moof')) {
    for (const t of bkids(b, m[1] + 8, m[1] + m[2]).filter((k) => k[0] === 'traf')) {
      const h = bfind(b, t[1] + 8, t[1] + t[2], ['tfhd']), d = bfind(b, t[1] + 8, t[1] + t[2], ['tfdt']);
      const add = h && d ? shift[u32(b, h[1] + 12)] : 0;
      if (!(add > 0)) continue;
      c = c || b.slice();
      if (c[d[1] + 8] === 1) w64(c, d[1] + 12, u64(c, d[1] + 12) + add);
      else if (u32(c, d[1] + 12) + add <= 0xffffffff) w32(c, d[1] + 12, u32(c, d[1] + 12) + add);
    }
  }
  return c || b;
}
/* ה־moof הראשון → { מזהה רצועה: tfdt } (תחילת הרצועה בקובץ, ביחידות שלה) */
export function fragTfdt(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf), out = {};
  const m = bkids(b, 0, b.length).find((k) => k[0] === 'moof');
  if (!m) return out;
  for (const t of bkids(b, m[1] + 8, m[1] + m[2]).filter((k) => k[0] === 'traf')) {
    const h = bfind(b, t[1] + 8, t[1] + t[2], ['tfhd']), d = bfind(b, t[1] + 8, t[1] + t[2], ['tfdt']);
    if (h && d) out[u32(b, h[1] + 12)] = b[d[1] + 8] === 1 ? u64(b, d[1] + 12) : u32(b, d[1] + 12);
  }
  return out;
}
/* תחילת ההצגה של כל רצועה בשניות: tfdt של הקטע הראשון + ההזזה של ה־edit list.
   5/12/2026: ffmpeg שומר השהיה של רצועת קול (במקור: מתחילה אחרי הווידאו) גם כ"דגימה ראשונה מתוחה" — tfdt 0 והדגימה
   הראשונה ארוכה פי כמה מהשנייה (נמדד: 17392 במקום 1024 = 0.34 שנ׳). התוכן האמיתי מתחיל בדגימה השנייה, ולכן ההתחלה
   האפקטיבית = הזמן שלה פחות משך דגימה רגילה (ffprobe על המקור: 0.258 אחרי הווידאו — בדיוק ההפרש) */
export function trackStarts(init, frag) {
  const ti = initTiming(init), f = fragTfdt(frag), out = {};
  let mf = null;
  try {
    const b = frag instanceof Uint8Array ? frag : new Uint8Array(frag), m = bkids(b, 0, b.length).find((k) => k[0] === 'moof');
    if (m) mf = parseMoof(b, m[1], trexOf(init));
  } catch (e) { mf = null; }
  for (const id of Object.keys(ti.ts)) {
    if (f[id] == null || !(ti.ts[id] > 0)) continue;
    let s = f[id] / ti.ts[id] + (ti.delay[id] || 0);
    const tr = mf && mf.tracks.find((t) => String(t.id) === String(id)), sm = tr && tr.smp;
    if (sm && sm.length > 1 && sm[1][2] > 0 && sm[0][2] > 1.5 * sm[1][2]) s += (sm[0][2] - sm[1][2]) / ti.ts[id];
    out[id] = s;
  }
  return out;
}
/* ---- 5/12/2026: פיצול קטע תוך כדי הגעה ----
   MSE צריך moof+mdat שלמים, ובקטע של ffmpeg כל הווידאו קודם וכל הקול בסוף — כך שהניגון חיכה לקטע כולו (מפתח כל 10 שנ׳ = 10MB
   לפני התמונה הראשונה). כאן: מה־moof (הבתים הראשונים) יודעים איפה כל דגימה; הקול של הקטע — בבקשה מקבילה קטנה; ומהווידאו שכבר
   הגיע בונים moof+mdat קטנים (~CHUNK_SEC) עם הקול של אותו זמן. hls.js (progressive) מוסיף אותם ל־MSE אחד אחרי השני */
export const CHUNK_SEC = 0.25;
/* ברירות המחדל של כל רצועה (mvex/trex) — קטע שלא כותב משך/גודל/דגלים לכל דגימה */
export function trexOf(init) {
  const b = init instanceof Uint8Array ? init : new Uint8Array(init), out = {};
  const moov = bkids(b, 0, b.length).find((k) => k[0] === 'moov'), mv = moov && bfind(b, moov[1] + 8, moov[1] + moov[2], ['mvex']);
  if (!mv) return out;
  for (const x of bkids(b, mv[1] + 8, mv[1] + mv[2])) if (x[0] === 'trex' && x[2] >= 32) out[u32(b, x[1] + 12)] = { d: u32(b, x[1] + 20), s: u32(b, x[1] + 24), f: u32(b, x[1] + 28) };
  return out;
}
/* moof במקום p (b — הבתים של הקטע; a0 — ההיסט שלהם בקובץ) → { size, tracks: [{ id, dts, smp: [[היסט, גודל, משך, דגלים, cts]] }] } */
export function parseMoof(b, p, trex, a0 = 0) {
  const sz = u32(b, p);
  if (btyp(b, p) !== 'moof' || sz < 16 || p + sz > b.length) return null;
  const tracks = [];
  let prev = p;
  for (const t of bkids(b, p + 8, p + sz)) {
    if (t[0] !== 'traf') continue;
    const s = t[1] + 8, e = t[1] + t[2], h = bfind(b, s, e, ['tfhd']);
    if (!h) return null;
    const hf = u32(b, h[1] + 8) & 0xffffff, id = u32(b, h[1] + 12), td = (trex && trex[id]) || { d: 0, s: 0, f: 0 };
    let q = h[1] + 16, base = null, dd = td.d, ds = td.s, df = td.f;
    if (hf & 1) { base = u64(b, q) - a0; q += 8; }
    if (hf & 2) q += 4;
    if (hf & 8) { dd = u32(b, q); q += 4; }
    if (hf & 0x10) { ds = u32(b, q); q += 4; }
    if (hf & 0x20) { df = u32(b, q); q += 4; }
    if (base == null) base = hf & 0x20000 || !tracks.length ? p : prev;
    const fd = bfind(b, s, e, ['tfdt']);
    const smp = [], dts = fd ? (b[fd[1] + 8] === 1 ? u64(b, fd[1] + 12) : u32(b, fd[1] + 12)) : 0;
    let off = base;
    for (const r of bkids(b, s, e)) {
      if (r[0] !== 'trun') continue;
      const v = b[r[1] + 8], rf = u32(b, r[1] + 8) & 0xffffff, n = u32(b, r[1] + 12);
      let x = r[1] + 16, ff = null;
      if (rf & 1) { off = base + s32(b, x); x += 4; }
      if (rf & 4) { ff = u32(b, x); x += 4; }
      const per = (rf & 0x100 ? 4 : 0) + (rf & 0x200 ? 4 : 0) + (rf & 0x400 ? 4 : 0) + (rf & 0x800 ? 4 : 0);
      if (x + per * n > r[1] + r[2]) return null;
      for (let k = 0; k < n; k++) {
        let d = dd, z = ds, fl = df, c = 0;
        if (rf & 0x100) { d = u32(b, x); x += 4; }
        if (rf & 0x200) { z = u32(b, x); x += 4; }
        if (rf & 0x400) { fl = u32(b, x); x += 4; }
        if (rf & 0x800) { c = v ? s32(b, x) : u32(b, x); x += 4; }
        if (k === 0 && ff != null) fl = ff;
        smp.push([off, z, d, fl, c]); off += z;
      }
    }
    prev = off;
    tracks.push({ id, dts, smp });
  }
  return { size: sz, tracks };
}
const bhdr = (o, p, n, t) => { w32(o, p, n); for (let k = 0; k < 4; k++) o[p + 4 + k] = t.charCodeAt(k); };
/* moof+mdat חדש: parts = [{ id, dts, smp: [[_, גודל, משך, דגלים, cts]], data: [Uint8Array לכל דגימה] }] — הכל מפורש בכל דגימה */
export function buildFrag(seq, parts) {
  const tl = parts.map((T) => 8 + 16 + 20 + 20 + 16 * T.smp.length);
  const moof = 8 + 16 + tl.reduce((x, y) => x + y, 0);
  let data = 0;
  for (const T of parts) for (const x of T.smp) data += x[1];
  const o = new Uint8Array(moof + 8 + data);
  let p = 0, doff = moof + 8;
  bhdr(o, p, moof, 'moof'); p += 8;
  bhdr(o, p, 16, 'mfhd'); w32(o, p + 12, seq >>> 0); p += 16;
  parts.forEach((T, i) => {
    bhdr(o, p, tl[i], 'traf'); p += 8;
    bhdr(o, p, 16, 'tfhd'); w32(o, p + 8, 0x020000); w32(o, p + 12, T.id); p += 16;
    bhdr(o, p, 20, 'tfdt'); w32(o, p + 8, 0x01000000); w64(o, p + 12, T.dts); p += 20;
    bhdr(o, p, 20 + 16 * T.smp.length, 'trun'); w32(o, p + 8, 0x01000f01); w32(o, p + 12, T.smp.length); w32(o, p + 16, doff); p += 20;
    for (const x of T.smp) { w32(o, p, x[2]); w32(o, p + 4, x[1]); w32(o, p + 8, x[3]); w32(o, p + 12, x[4] >>> 0); p += 16; doff += x[1]; }
  });
  bhdr(o, p, 8 + data, 'mdat'); p += 8;
  for (const T of parts) for (const u of T.data) { o.set(u, p); p += u.length; }
  return o;
}
/* הקטע (o.size בתים, o.a — ההיסט בקובץ) מגיע בהדרגה: feed(buf, n) → moof+mdat קטנים מוכנים. o.lead — הרצועה שמובילה (וידאו);
   האחרות (קול) נכנסות לכל חלק לפי הזמן. o.drop — רצועות שהוסרו, o.shift — הזזת tfdt, o.ts — יחידות לשנייה, o.trex.
   sideNeed() — אחרי שה־moof של הזוג האחרון הגיע: איפה הקול שלו (לבקשה מקבילה) ואיפה נגמר הווידאו; addSide — הבתים שהגיעו */
export function fragSplitter(o) {
  const ts = o.ts || {}, drop = o.drop || [], shift = o.shift || {}, chunk = o.chunk || CHUNK_SEC, pairs = [], side = [];
  let pos = 0, seq = o.seq || 1;
  const avail = (buf, n, off, len) => {
    if (off + len <= n) return buf.subarray(off, off + len);
    for (const [st, u] of side) if (st <= off && off + len <= st + u.length) return u.subarray(off - st, off - st + len);
    return null;
  };
  function parse(buf, n) {
    while (pos < o.size && pos + 8 <= n) {
      const sz = u32(buf, pos);
      if (sz < 8) throw new Error('box');
      if (btyp(buf, pos) !== 'moof') { pos += sz; continue; }
      if (pos + sz + 8 > n) break;   // ה־moof וכותרת ה־mdat
      const m = parseMoof(buf.subarray(0, pos + sz), pos, o.trex, o.a || 0);
      if (!m || btyp(buf, pos + sz) !== 'mdat') throw new Error('moof');
      const keep = m.tracks.filter((T) => !drop.includes(T.id) && T.smp.length);
      for (const T of keep) {
        const q = ts[T.id] || 1;
        let x = T.dts;
        T.i = 0; T.c = []; T.t = [];
        for (const sm of T.smp) { if (sm[0] < pos || sm[0] + sm[1] > o.size) throw new Error('range'); T.c.push(x); T.t.push(x / q); x += sm[2]; }
      }
      const lead = keep.find((T) => T.id === o.lead) || keep[0] || null;
      const next = pos + sz + u32(buf, pos + sz);
      pairs.push({ lead, sides: keep.filter((T) => T !== lead), next, done: !lead });
      pos = next;
    }
  }
  function feed(buf, n) {
    parse(buf, n);
    const out = [];
    for (const P of pairs) {
      if (P.done) continue;
      const L = P.lead;
      let j = L.i;
      while (j < L.smp.length && avail(buf, n, L.smp[j][0], L.smp[j][1])) j++;
      const all = j === L.smp.length, tEnd = all ? Infinity : L.t[j];
      if (!all && (j === L.i || L.t[j] - L.t[L.i] < chunk)) break;
      const ks = [];
      for (const S of P.sides) {
        let k = S.i;
        while (k < S.smp.length && S.t[k] < tEnd && avail(buf, n, S.smp[k][0], S.smp[k][1])) k++;
        if (k < S.smp.length && S.t[k] < tEnd) return out;   // הקול של הזמן הזה עוד לא כאן
        ks.push(k);
      }
      const parts = [];
      const take = (T, y) => {
        if (y > T.i) parts.push({ id: T.id, dts: T.c[T.i] + (shift[T.id] || 0), smp: T.smp.slice(T.i, y), data: T.smp.slice(T.i, y).map((sm) => avail(buf, n, sm[0], sm[1])) });
        T.i = y;
      };
      take(L, j);
      P.sides.forEach((S, q) => take(S, ks[q]));
      if (parts.length) out.push(buildFrag(seq++, parts));
      if (!all || P.sides.some((S) => S.i < S.smp.length)) break;
      P.done = true;
    }
    return out;
  }
  return {
    feed,
    done: () => pos >= o.size && pairs.every((P) => P.done),
    sideNeed() {
      const P = pairs[pairs.length - 1];
      if (!P || P.next !== o.size || !P.sides.length) return null;
      let s0 = Infinity, s1 = 0, le = 0;
      for (const S of P.sides) for (const sm of S.smp) { s0 = Math.min(s0, sm[0]); s1 = Math.max(s1, sm[0] + sm[1]); }
      for (const sm of P.lead.smp) le = Math.max(le, sm[0] + sm[1]);
      return s0 >= le ? { s0, s1, lead: le } : null;
    },
    addSide(at, u) { side.push([at, u]); },
  };
}
/* עותק הקול לנגן שהעובד בנה מהקובץ הארוז, על אותו ציר (5/12/2026 — ladder.py ALT_SYNC); ישן — נבנה מהמקור ואיבד את ההשהיה */
export const ALT_SYNC = 'snb-sync1';
export const PTS_TOL = 86400;   // שניות — הדגל של התיקון ב־hls.js (ראו vendor/hls/VERSION)

/* פרקים (מ"רעיונות" / מהעורך): [{t, title}] — ממוינים, בלי זמן כפול, בתוך אורך הסרטון, עד 30; טקסט נקי בלבד */
export const CHAP_MAX = 30;
export function normChapters(a, dur) {
  const out = [], d = Number(dur) > 0 ? Number(dur) : Infinity;
  for (const x of Array.isArray(a) ? a : []) {
    if (!x || typeof x !== 'object') continue;
    const t = Math.round(Number(x.t) * 10) / 10, title = String(x.title == null ? '' : x.title).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!(t >= 0) || t >= d || !title || out.some((y) => Math.abs(y.t - t) < 1)) continue;
    out.push({ t, title });
  }
  return out.sort((x, y) => x.t - y.t).slice(0, CHAP_MAX);
}
/* הפרק שבו t נמצא (‎-1 = לפני הפרק הראשון) */
export function chapterAt(chs, t) {
  let i = -1;
  for (let k = 0; k < chs.length; k++) { if (chs[k].t <= t + 0.05) i = k; else break; }
  return i;
}

/* ---------------- הנגן (DOM) ---------------- */
const SVG = 'http://www.w3.org/2000/svg';
const PATHS = {
  aud: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
  play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  back: 'M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z', fwd: 'M12 5V1l5 5-5 5V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z',
  cc: 'M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1zm7 0h-1.5v-.5h-2v3h2V13H18v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1z',
  full: 'M7 14H5v5h5v-2H7zm-2-4h2V7h3V5H5zm12 7h-3v2h5v-5h-2zM14 5v2h3v3h2V5z',
  gear: 'M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.7 7.7 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.7 7.7 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.7 7.7 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.7 7.7 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
  tune: 'M3 17v2h6v-2zm0-12v2h10V5zm10 16v-2h8v-2h-8v-2h-2v6zM7 9v2H3v2h4v2h2V9zm14 4v-2H11v2zm-6-4h2V7h4V5h-4V3h-2z',
  speed: 'M20.4 8.6 19 10a8 8 0 0 1-.9 8H5.9A8 8 0 0 1 16.1 6l1.4-1.4A10 10 0 0 0 4.2 19l.3.5h15l.3-.5a10 10 0 0 0 .6-10.4zM10.6 15.4a2 2 0 0 0 2.8 0l5.7-8.5-8.5 5.7a2 2 0 0 0 0 2.8z',
  check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z', chev: 'M10 6 8.6 7.4 13.2 12l-4.6 4.6L10 18l6-6z', prev: 'M14 6l1.4 1.4L10.8 12l4.6 4.6L14 18l-6-6z',
  chap: 'M3 13h2v-2H3zm0 4h2v-2H3zm0-8h2V7H3zm4 4h14v-2H7zm0 4h14v-2H7zM7 7v2h14V7z',
  flag: 'M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z',
};
function icon(k) {
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', PATHS[k]); p.setAttribute('fill', 'currentColor'); s.append(p);
  return s;
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function ib(cls, k, label, fn) {
  const b = el('button', 'st-pl-b ' + cls); b.type = 'button'; b.setAttribute('aria-label', label); b.append(icon(k));
  b.addEventListener('click', (e) => { e.stopPropagation(); fn(e); });
  return b;
}

/* סבב 5: עיצוב הכתוביות (מעל הסגנון שנבחר — מודגש / קלאסי). **זהה ל־normSty בשרתון ול־norm_sty ב־rerender.py**.
   k = גודל באחוזים (70–150, צעד 10), c = צבע (w לבן, y צהוב, c תכלת), bx = רקע כהה מאחורי הטקסט, y = הרמה מהתחתית (0–40% מהגובה).
   רק מה ששונה מברירת המחדל נשמר; הכל ברירת מחדל — null */
export const STY_COLORS = { w: '#FFFFFF', y: '#FFE14D', c: '#7FE7FF' };
export const STY_K = [70, 150], STY_Y = 40;
export function normSty(o) {
  if (!o || typeof o !== 'object') return null;
  const out = {};
  const k = Math.round(Number(o.k) / 10) * 10;
  if (Number.isFinite(k) && k >= STY_K[0] && k <= STY_K[1] && k !== 100) out.k = k;
  if (typeof o.c === 'string' && o.c in STY_COLORS && o.c !== 'w') out.c = o.c;
  if (o.bx === true || o.bx === 1) out.bx = 1;
  const y = Math.round(Number(o.y));
  if (Number.isFinite(y) && y > 0 && y <= STY_Y) out.y = y;
  return Object.keys(out).length ? out : null;
}

/* opts: { src, fallback, cues, issues, chapters, T, burned, orig } — orig = הניתוח: התמליל בשפת המקור; fallback = כתובת לסרטון הצרוב אם המקור לא מתנגן (אז בלי כתוביות מעליו).
   מחזיר { el, video, seek, play, pause, setCues, setChapters, destroy }. el יציב — studio.js משאיר אותו בין ציורים (וידאו שמוצא מהמסמך נעצר) */
// לפי ת־נגן: הקשה כפולה = 5 שנ׳, כל הקשה נוספת ברצף (עד TAP_RUN אחרי הקודמת) = עוד 5; לחיצה ארוכה = ×2
export const TAP_STEP = 5, TAP_RUN = 700, HOLD_MS = 450, FAST_RATE = 2;
export function createPlayer(opts) {
  const T = opts.T || ((k) => k);
  let cues = opts.cues || [], issues = opts.issues || [], chs = normChapters(opts.chapters), chNow = -2;
  let pref = normTrackPref(opts.pref);
  // דף הניתוח: התמליל בשפת המקור — דולקות מההתחלה, דולק/כבוי בלבד, וההעדפה של נגן התרגום (pt) לא נוגעת ולא נשמרת
  const orig = !!opts.orig && !opts.burned, oBase = orig ? langDir(opts.subLang) : '';
  let ccTouched = false;
  const hasEn = () => cues.some((c) => c.en || c.src);
  const mixed = () => cues.some((c) => c.lg);   // 10/11/2026: יש קטעים בשפה אחרת — "המקור", לא "אנגלית"
  // 10/11/2026: שורת המקור = המקור בשפה המדוברת באותו רגע (src), אחרת האנגלית; כיוון לפי השפה. קטע שכבר בשפת הכתוביות — בלי כפילות
  const srcOf = (c) => c.src || c.en;
  const srcDir = (c) => (c.src ? langDir(c.lg) || lineDir(c.src) : 'ltr');
  const curLang = () => { const i = audNow(), L = audList(); return i >= 0 && L[i] ? L[i].l || '' : ''; };
  const ccAuto = () => (orig ? (cues.length ? 'he' : 'off') : autoCc(curLang(), cues.length > 0, !!opts.burned, opts.subLang));
  const savePref = (p) => { pref = normTrackPref(Object.assign({}, pref, p)); if (opts.onPref) opts.onPref(pref); };
  let cc = orig ? ccAuto() : resolveCc(pref.cc, autoCc('', (opts.cues || []).length > 0, !!opts.burned, opts.subLang), (opts.cues || []).some((c) => c.en), !!opts.burned), hideT = 0, lastTap = 0, tapT = 0, dragging = false, destroyed = false, seekP = -1, seekT = 0, revealAt = 0;
  const wrap = el('div', 'st-pl' + (opts.burned ? ' burned' : '')); wrap.dir = 'ltr';
  const v = el('video', 'st-pl-v'); v.playsInline = true; v.preload = 'metadata'; v.setAttribute('playsinline', '');
  // 21/10/2026 (בקשת המשתמש — לפי ת־נגן): תמונה לפני הניגון. קפיצה לנקודה (seek) מורידה אותה ומציגה את הפריים של הנקודה
  const setPoster = (u) => { if (typeof u === 'string' && /^(data:image\/(jpeg|png|webp);base64,|blob:)/.test(u)) v.poster = u; };
  setPoster(opts.poster);
  const sub = el('div', 'st-pl-sub'); sub.dir = 'rtl'; sub.setAttribute('aria-live', 'off');
  const ui = el('div', 'st-pl-ui');
  const top = el('div', 'st-pl-top'), mid = el('div', 'st-pl-mid'), bot = el('div', 'st-pl-bot');
  // 25/10/2026: בסרטון צרוב — רק המקור באנגלית מעל (העברית כבר בתמונה), בלי לשמור העדפה
  const ccB = ib('cc', 'cc', T('studioPlCc'), () => { if (opts.burned) cc = cc === 'en' ? 'off' : 'en'; else if (orig) { cc = cc === 'off' ? 'he' : 'off'; ccTouched = true; } else { cc = nextCc(cc, hasEn()); savePref({ cc }); } paintCc(); paintSub(); });
  const ccL = el('span', 'st-pl-ccl'); ccB.append(ccL);
  // ההגדרות — לפי ת־נגן: גלגל שיניים → איכות / מהירות (בתוך הנגן, גם במסך מלא)
  const gearB = ib('gear', 'gear', T('studioPlSettings'), () => openMenu(''));
  const hdB = el('span', 'st-pl-hd', 'HD'); hdB.hidden = true; gearB.append(hdB);
  const menu = el('div', 'st-pl-menu'); menu.hidden = true; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', T('studioPlSettings'));
  menu.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === menu) closeMenu(); });
  // 19/12/2026 (בקשת המשתמש — לפי ת־נגן): הגדלה = מסך מלא אופקי תמיד; הקטנה = חזרה לעמוד האנכי הרגיל (oriLock/oriBack)
  const fsB = ib('fs', 'full', T('studioPlFull'), () => {
    try {
      if (document.fullscreenElement) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); return; }
      if (!wrap.requestFullscreen) return;
      oriWas = winTall();   // העמוד היה אנכי לפני ההגדלה — אליו חוזרים ביציאה
      const p = wrap.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  });
  // 25/10/2026: סימון כתובית (המשוב שלך) — רק כשהדף ביקש (opts.onFlag); נשמר רק מזהה הכתובית, בלי טקסט
  let flags = new Set(Array.isArray(opts.flags) ? opts.flags : []), ftT = 0;
  const flagMax = opts.flagMax || 60;
  const flagB = opts.onFlag ? ib('fl', 'flag', T('studioPlFlag'), () => flagNow()) : null;
  const fToast = el('div', 'st-pl-ftoast'); fToast.hidden = true; fToast.dir = 'rtl';
  const fMarks = el('div', 'st-pl-flags');
  // 1/11/2026 (בקשת המשתמש — הסידור לפי ת־נגן): למעלה בצד הסוף סימון/כתוביות/הגדרות; מסך מלא — למטה בצד הסוף, ליד שורת הזמן
  top.append(...[flagB, ccB, gearB].filter(Boolean));
  const backB = ib('sm', 'back', T('studioPlBack'), () => jump(-10));
  const playB = ib('bg', 'play', T('studioPlPlay'), () => toggle());
  const fwdB = ib('sm', 'fwd', T('studioPlFwd'), () => jump(10));
  mid.append(backB, playB, fwdB);
  const time = el('div', 'st-pl-time'), cur = el('span'), tot = el('span');
  // הפרק הנוכחי באמצע שורת הזמן (לפי ת־נגן) — נגיעה = רשימת הפרקים
  const chapB = el('button', 'st-pl-chb'); chapB.type = 'button'; chapB.hidden = true;
  const chapL = el('span', 'st-pl-chl'); chapL.dir = 'auto'; chapB.append(chapL, icon('chev'));
  chapB.addEventListener('click', (e) => { e.stopPropagation(); openMenu('c'); });
  const tsep = el('span', 'st-pl-tsep', ' / '), tbox = el('div', 'st-pl-tbox');
  tbox.append(cur, tsep, tot, chapB);
  time.append(tbox, fsB);
  const bar = el('div', 'st-pl-bar'), track = el('div', 'st-pl-track'), buf = el('i', 'buf'), played = el('i', 'pl'), knob = el('span', 'st-pl-knob');
  const heat = el('div', 'st-pl-heat'), marks = el('div', 'st-pl-chs');
  track.append(buf, played); bar.append(heat, track, marks, fMarks, knob);
  bar.setAttribute('role', 'slider'); bar.setAttribute('aria-label', T('studioPlSeek')); bar.tabIndex = 0;
  bot.append(time, bar);
  ui.append(top, mid, bot);
  const rl = el('div', 'st-pl-rip l'), rr = el('div', 'st-pl-rip r');
  const err = el('div', 'st-pl-err'); err.hidden = true;
  // לחיצה ארוכה = ניגון מהיר כל עוד האצבע על המסך (לפי ת־נגן); התווית בראש התמונה
  const fastL = el('div', 'st-pl-fast'); fastL.hidden = true; fastL.dir = 'auto'; fastL.textContent = T('studioPlFast', { x: FAST_RATE });
  /* 5/12/2026 (בקשת המשתמש): "המשך צפייה" — opts.resume = השנייה שבה עצרת בפעם הקודמת (הדף כבר בדק שיש ממה להמשיך —
     resumeOffer). לפני הניגון, במקום כפתורי האמצע: "המשך מ־14:28" או "מההתחלה". ניגון בדרך אחרת (מקש, לחיצה ארוכה) = המשך */
  let rsm = null;
  const rsmT = Number(opts.resume) > 0 ? Number(opts.resume) : 0;
  function rsmGo(cont, go, to) {
    if (!rsm) return;
    rsm.remove(); rsm = null; wrap.classList.remove('rsm');
    const t = cont ? rsmT : Math.max(0, Number(to) || 0);
    want = t;
    // 5/12/2026: ב־hls הטעינה כבר התחילה מנקודת ההמשך (startPosition) — בחירה אחרת (מההתחלה / קפיצה) = טוענים משם
    if (hls && !cont) { hls.config.startPosition = t; if (mode === 'hls') { try { hls.startLoad(t); } catch (e) {} } }
    if (cont || t > 0 || hls) {
      const at = () => { v.currentTime = t; paintBar(); paintSub(); paintChap(); };
      if (v.readyState >= 1) at();
      else { const once = () => { v.removeEventListener('loadedmetadata', once); at(); }; v.addEventListener('loadedmetadata', once); }
    }
    if (go) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
  }
  if (rsmT) {
    rsm = el('div', 'st-pl-rsm');
    rsm.dir = (typeof document !== 'undefined' && document.documentElement.dir) || 'rtl';
    const rb = (cls, k, txt, cont) => {
      const b = el('button', 'st-pl-rb ' + cls); b.type = 'button'; b.append(icon(k), el('span', null, txt));
      b.addEventListener('click', (e) => { e.stopPropagation(); rsmGo(cont, true); });
      return b;
    };
    rsm.append(rb('go', 'play', T('studioPlRsmGo', { t: fmtT(rsmT) }), true), rb('st', 'back', T('studioPlRsmStart'), false));
    wrap.classList.add('rsm');
  }
  wrap.append(v, sub, rl, rr, ui, fToast, fastL, err);
  if (rsm) wrap.append(rsm);

  /* ---- איכות: hls.js על הקבצים שהעובד ארז (opts.ladder), ברירת מחדל = המקור ---- */
  let pq = normPq(opts.pq), hls = null, levels = [], autoNow = -1, mode = 'file', altsNow = [], fbOn = !opts.src;   // fbOn — כבר מנגנים את החלופי
  /* 5/12/2026 (בקשת המשתמש — חלק ומהיר לפי ת־נגן): כל קובץ ארוז — גם איכות אחת בלי עותק קול (עד היום: הנגן המובנה) —
     ב־MSE עם הטוען שלנו: הפתיחה בבקשה אחת, הקטעים הבאים מראש, דילוג = בקשה אחת (docs/studio-player-research.md).
     opts.noHls — הקובץ כמו שהוא */
  const ladder = !opts.noHls && Array.isArray(opts.ladder) && opts.ladder.length && opts.ladder.every((l) => l && l.url) ? opts.ladder : null;
  let rc = null, wentPlay = false, want = -1;   // rc — מטמון הטווחים של הנגן הזה; want — נקודת ההתחלה שנבחרה לפני ש־hls.js קם
  /* לפני הלחיצה על ניגון: עד PRE_PLAY שניות מוכנות (מתחיל מיד, בלי למשוך את הסרטון לפני שרוצים); אחרי — 30 שנ׳ קדימה, עד 2 דק׳ */
  const bufCfg = () => (wentPlay || opts.preload === 'auto' ? { maxBufferLength: 30, maxMaxBufferLength: 120 } : { maxBufferLength: PRE_PLAY, maxMaxBufferLength: PRE_PLAY });
  function qNow() {
    if (mode !== 'hls' || !levels.length) return '';
    if (pq === 'auto') return T('studioPlAutoNow', { q: autoNow >= 0 && levels[autoNow] ? qLabel(levels[autoNow]) : '' }).replace(/\s*\(\)$/, '');
    const i = hls ? hls.currentLevel : -1;
    return i >= 0 && levels[i] ? qLabel(levels[i]) : '';
  }
  function paintHd() {
    const i = mode === 'hls' && hls ? (pq === 'auto' ? autoNow : hls.currentLevel) : -1;
    hdB.hidden = !(i >= 0 && levels[i] && qHd(levels[i]));
  }
  function setPq(next) {
    pq = normPq(next);
    if (hls && levels.length) hls.currentLevel = pickLevel(levels, pq);   // ידני — מיד (לפי ת־נגן); אוטומטי — לפי החיבור
    if (opts.onPq) opts.onPq(pq);
    paintHd();
  }
  function toFile(t) {   // בלי hls (אין MSE / אין hls.js / תקלה) — הקובץ כמו קודם, מאותו מקום
    if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
    if (rc) { rc.clear(); rc = null; }
    stopLives();
    mode = 'file'; levels = []; altsNow = [];
    fbOn = !opts.src; v.src = opts.src || opts.fallback || '';
    if (t) { const go = () => { v.currentTime = t; v.removeEventListener('loadedmetadata', go); }; v.addEventListener('loadedmetadata', go); }
    paintHd();
  }
  /* 12/11/2026 (דף השיתוף): הכתובות של הקבצים מתחלפות — קישור חתום ל־R2 פג אחרי 15 דקות. opts.mapUrl(כתובת קבועה) → הכתובת
     התקפה עכשיו, ברגע הבקשה (גם בניסיון חוזר). בלי mapUrl — הכתובת כמו שהיא. המטמון לפי הכתובת הקבועה */
  const mapU = (u) => (typeof opts.mapUrl === 'function' && opts.mapUrl(u)) || u;
  /* תחילת הקובץ: האתחול והאינדקס (sidx). n0 — כמה לבקש בבת אחת (באיכות שמתחילים בה — גם הקטע הראשון) */
  async function head(url, n0) {
    let n = n0;
    for (let k = 0; k < 3; k++) {
      const buf = await rc.read(url, 0, n - 1);
      const x = parseMp4Head(buf);
      if (!x || (x.need && x.need <= buf.byteLength)) throw new Error('head');
      if (!x.need) { x.buf = new Uint8Array(buf); return x; }
      n = Math.min(x.need + n0, 32 * 1024 * 1024);
    }
    throw new Error('head');
  }
  /* 5/12/2026: קריאה שזורמת — הבתים נכנסים ל־L.buf כשהם מגיעים, והמנויים (L.subs) מקבלים קריאה. הקטע שבדרך — hls.js מצטרף
     אליה (liveOf) במקום בקשה חדשה. L.lim — כמה לקרוא (אפשר לקצר תוך כדי); L.stop — מפסיקים. net — הערכת החיבור (לפיצול) */
  const lives = new Map(), net = { ttfb: 400, bw: 1500 };   // ttfb במ״ש, bw בבתים למ״ש
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function liveFetch(u, a, b) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const L = { a, buf: new Uint8Array(Math.min(b - a + 1, 4 << 20)), n: 0, lim: b - a + 1, done: false, err: null, subs: new Set(), onEnd: null,
      stop() { try { if (ac) ac.abort(); } catch (e) {} } };
    const ping = () => L.subs.forEach((f) => { try { f(); } catch (e) {} });
    let set = lives.get(u);
    if (!set) lives.set(u, (set = new Set()));
    set.add(L);
    const t0 = now();
    (async () => {
      const r = await fetch(mapU(u), { headers: { Range: 'bytes=' + a + '-' + b }, signal: ac ? ac.signal : undefined });
      if (!(r.status === 206 || (r.status === 200 && a === 0)) || !r.body || !r.body.getReader) {
        try { if (r.body) r.body.cancel(); } catch (e) {}
        const e = new Error('http ' + r.status); e.status = r.status; throw e;
      }
      const t1 = now();
      net.ttfb = net.ttfb * 0.6 + (t1 - t0) * 0.4;
      const cr = /\/(\d+)\s*$/.exec((r.headers && r.headers.get('content-range')) || '');
      if (cr && rc) rc.setSize(u, Number(cr[1]));
      const rd = r.body.getReader();
      try {
        while (L.n < L.lim) {
          const { done, value } = await rd.read();
          if (done) break;
          const k = Math.min(value.length, L.lim - L.n);
          if (L.n + k > L.buf.length) { const g = new Uint8Array(Math.min(L.lim, Math.max(L.buf.length * 2, L.n + k))); g.set(L.buf.subarray(0, L.n)); L.buf = g; }
          L.buf.set(value.subarray(0, k), L.n); L.n += k;
          ping();
        }
      } finally { try { rd.cancel(); } catch (e) {} }
      const t2 = now();
      if (L.n >= 256 * 1024 && t2 > t1) net.bw = net.bw * 0.6 + (L.n / (t2 - t1)) * 0.4;
    })().catch((e) => { L.err = e; }).then(() => {
      L.done = true;
      set.delete(L);
      if (!set.size && lives.get(u) === set) lives.delete(u);
      if (L.onEnd) { try { L.onEnd(); } catch (e) {} }
      // זרם שאף טוען לא הצטרף אליו (טעינה מראש / נקודת הפתיחה שהנגן עוד לא ביקש / שבוטל בדילוג) — הבתים לזיכרון, לא לפח
      else if (!L.used && L.n > 0 && rc) { try { rc.put(u, a, L.buf.slice(0, L.n).buffer); } catch (e) {} }
      ping();
    });
    return L;
  }
  const liveOf = (u, a, b) => { const set = lives.get(u); if (set) for (const L of set) if (!L.done && L.a <= a && b < L.a + L.lim) return L; return null; };
  const stopLives = () => { for (const set of lives.values()) for (const L of set) L.stop(); lives.clear(); };
  /* הראש של האיכות שמתחילים בה — זרם אחד: האתחול והאינדקס, ואז (upto 'seg') ממשיכים באותה בקשה לתוך הקטע הראשון, ש־hls.js
     מקבל ממנה בחלקים; בהמשך צפייה ('idx') — נעצרים אחרי האינדקס. בלי המתנה שנייה לשרת */
  async function headLive(url, upto) {
    const L = liveFetch(url, 0, HEAD_MAX - 1);
    L.onEnd = () => { if (rc && L.n) rc.put(url, 0, L.buf.slice(0, L.n).buffer); };
    const x = await new Promise((res, rej) => {
      const f = () => {
        const q = L.n >= 16 ? parseMp4Head(L.buf.subarray(0, L.n)) : null;
        if (q && !q.need) { L.subs.delete(f); res(q); return; }
        if ((!q && L.n >= 16) || L.done || destroyed) { L.subs.delete(f); L.stop(); rej(L.err || new Error('head')); }
      };
      L.subs.add(f); f();
    });
    const s0 = groupSegs(x.segs)[0];
    L.lim = Math.max(L.n, upto === 'seg' && s0 ? s0.o + s0.s : 0);
    if (L.n >= L.lim) L.stop();
    x.buf = L.buf.slice(0, L.n);
    return x;
  }
  async function startHls() {
    let rc0 = null;
    try {
      const M = msOf();
      if (!M) throw new Error('mse');   // 25/10/2026: באייפון אין MediaSource — יש ManagedMediaSource (iOS 17.1+), ו־hls.js יודע לעבוד איתו
      const isType = (t) => { try { return !!M.isTypeSupported(t); } catch (e) { return false; } };
      /* מטמון הראש: קובץ שהגודל שלו השתנה (הוחלף באותו מזהה) — הרשומה נמחקת, ואם הראש שלו בא מהמטמון — לקובץ מאותה נקודה */
      const fromHc = new Set();
      rc0 = rangeCache(rangeGet((u, init) => fetch(mapU(u), init)), RC_MAX, (u) => {
        hcDel(hcKey(u));
        if (fromHc.has(u) && !destroyed && rc === rc0) { if (typeof opts.onWhy === 'function') { try { opts.onWhy('stale'); } catch (x) {} } toFile(v.currentTime || 0); }
      });
      rc = rc0;
      const abs = (u) => { try { return new URL(u, location.href).href; } catch (e) { return u; } };
      const L = ladder.map((l) => Object.assign({}, l, { url: abs(l.url) }));
      // 23/10/2026: כמה רצועות קול — תמיד דרך העותקים (MSE מנגן רק רצועה אחת מהקובץ), כדי שאפשר יהיה לבחור
      const alts0 = (opts.alt ? (Array.isArray(opts.alt) ? opts.alt : [opts.alt]) : []).filter((a) => a && a.url).map((a) => Object.assign({}, a, { url: abs(a.url) }));
      const si = Math.max(0, pickLevel(L, pq)), ai = Math.max(0, pickAudio(alts0, pref.a)), rs = rsm ? rsmT : want > 0 ? want : 0;
      // 22/10/2026: הקול המקורי שהטלפון לא מנגן (Dolby/DTS…) + עותק Opus → hls.js המלא (רצועות קול חלופיות); אחרת המקוצר.
      // 5/12/2026: נטען במקביל לראשי הקבצים (כשהקודק עוד לא ידוע — לפי הניחוש; בטעות — טוענים את המלא אחר כך)
      const full = './vendor/hls/hls.min.js';
      const altLikely = alts0.length > 1 || (alts0.length > 0 && !(L[0].c && audioPlayable(L[0].c, isType)));
      const hlsP = !window.Hls || (altLikely && !window.HlsAlt) ? import(altLikely ? full : (opts.hlsUrl || './vendor/hls/hls.light.min.js')).then(() => { if (altLikely) window.HlsAlt = true; }) : Promise.resolve();
      hlsP.catch(() => {});
      // 6/12/2026: הראשים שכבר במכשיר (hcGet — עד HC_WAIT מ״ש): בלי בקשה, והקטע של נקודת ההתחלה יוצא מיד
      const hc = await hcGet(L.map((l) => hcKey(l.url)).concat(alts0.map((a) => hcKey(a.url))));
      const cached = (url) => {
        const e = hc.get(hcKey(url)), x = e && parseMp4Head(e.b);
        if (!x || x.need || !x.segs.length || destroyed) return null;
        x.buf = e.b; rc.setSize(url, e.s); rc.put(url, 0, e.b.slice().buffer); fromHc.add(url);
        return x;
      };
      const early = (url, x) => {   // = warm (למטה), לפני ש־hls.js נטען
        const g = groupSegs(x.segs);
        let t = 0, j = 0;
        while (j < g.length - 1 && rs >= t + g[j].d) { t += g[j].d; j++; }
        const q = g[j];
        if (q && !liveOf(url, q.o, q.o + q.s - 1)) liveFetch(url, q.o, q.o + q.s - 1);
        return x;
      };
      // ההתחלה בבקשה אחת: הראש של האיכות שמתחילים בה כולל את הקטע הראשון (בהמשך צפייה — רק הראש; הקטע של הנקודה מיד אחריו, warm)
      const [heads, ahs] = await Promise.all([
        Promise.all(L.map((l, i) => { const c = cached(l.url); return c ? (i === si ? early(l.url, c) : c) : (i === si ? headLive(l.url, rs ? 'idx' : 'seg').catch(() => head(l.url, HEAD_BYTES)) : head(l.url, HEAD_BYTES)).catch(() => null); })),
        Promise.all(alts0.map((a, i) => { const c = cached(a.url); return c ? (i === ai ? early(a.url, c) : c) : head(a.url, i === ai && !rs ? 2 * HEAD_BYTES : HEAD_BYTES).catch(() => null); })),
      ]);
      // ראש שהגיע מהרשת — למכשיר (רק עד סוף האינדקס, עם הגודל שהשרת החזיר)
      const keep = (url, h) => { if (h && !fromHc.has(url) && h.segs.length && rc.size(url) > 0) hcPut(hcKey(url), rc.size(url), h.buf.subarray(0, Math.min(h.buf.length, h.segs[0].o))); };
      L.forEach((l, i) => keep(l.url, heads[i]));
      alts0.forEach((a, i) => keep(a.url, ahs[i]));
      if (rc !== rc0) return;   // כבר עבר לקובץ (ראש ממטמון המכשיר שלא תאם את הגודל)
      if (!heads[si] || destroyed) throw new Error('top');
      const initOf = (h) => h.buf.subarray(0, h.init);
      const tracks = (h) => mp4Info(initOf(h)).tracks;
      const tr0 = tracks(heads[si]), vt = tr0.find((t) => t.kind === 'vide') || {}, ats = tr0.filter((t) => t.kind === 'soun');
      // הקודקים — מהעבודה (l.c), ובספרייה (רק הקובץ) — מהאתחול עצמו
      const aC = splitCodecs(L[si].c)[1] || (ats[0] ? A_FOURCC[ats[0].c] || '' : '');
      const playable = !ats.length || (!!aC && isType('audio/mp4; codecs="' + aC + '"'));
      const alts = alts0.length && (alts0.length > 1 || !playable) && isType('audio/mp4; codecs="opus"') && ahs.every(Boolean) ? alts0 : null;
      if (!alts && !playable) throw new Error('codec');   // אין קול שהטלפון מנגן — הקובץ, עם הפענוח בדפדפן (audioFix)
      /* 6/12/2026: כמה רצועות קול בלי עותקים (פריט ספרייה ישן, או עותק שלא נטען) — MSE מנגן רצועה אחת: הראשונה, כמו <video>
         עם הקובץ; השאר יוצאות מהאתחול ומהקטעים. קודם — כל הרצועות נכנסו ל־SourceBuffer אחד */
      const keepA = !alts && ats.length > 1 ? ats[0].id : null;
      altsNow = alts && alts.length > 1 ? alts : [];
      await hlsP.catch(() => {});
      if (alts && !window.HlsAlt) { await import(full); window.HlsAlt = true; }
      if (!window.Hls) await import(opts.hlsUrl || './vendor/hls/hls.light.min.js');
      const Hls = window.Hls;
      if (!Hls || !Hls.isSupported()) throw new Error('hls');
      if (destroyed || rc !== rc0) return;
      /* כל קובץ: הקטעים (מקובצים ל־~SEG_TARGET), האתחול המוכן ל־MSE (בלי הקול שהוסר, edit list מנורמל — initTiming) וההזזה */
      const files = new Map();
      const rate = (segs) => {
        let s = 0, d = 0, pk = 0;
        for (const x of segs) { s += x.s; d += x.d; if (x.d >= 1) pk = Math.max(pk, x.s * 8 / x.d); }
        const av = d > 0 ? Math.round(s * 8 / d) : 0;
        return [Math.round(pk) || av, av];
      };
      const addFile = (url, h, strip) => {
        const segs = groupSegs(h.segs);
        let d = h.buf.slice(0, h.init), ids = [];
        if (strip) { const x = stripInitAudio(d, strip === true ? null : strip.keep); d = x.data; ids = x.ids; }
        const ti = initTiming(d), i0 = h.buf.subarray(0, h.init);
        const f = { u: url, segs, at: new Map(segs.map((x, j) => [x.o, j])), d: ti.data, shift: ti.shift, ids, ready: null,
          trex: trexOf(i0), ts: initTiming(i0).ts, vid: (mp4Info(i0).tracks.find((t) => t.kind === 'vide') || {}).id, split: true };
        files.set(url, f);
        return f;
      };
      const texts = new Map(), base = new URL('./studio-pl/', location.href).href, lv = [];
      L.forEach((l, i) => {
        const h = heads[i];
        if (!h) return;
        const f = addFile(l.url, h, alts ? true : keepA != null ? { keep: keepA } : false), uri = base + i + '.m3u8', t = i === si ? tr0 : tracks(h), v0 = t.find((x) => x.kind === 'vide') || {};
        const a0 = t.find((x) => x.kind === 'soun'), [bw, abw] = rate(f.segs);
        const c = l.c || (v0.codec ? [v0.codec, a0 && !alts ? A_FOURCC[a0.c] || '' : ''].filter(Boolean).join(',') : '');
        texts.set(uri, mediaPlaylist(l.url, h.init, f.segs));
        lv.push(Object.assign({}, l, { uri, w: l.w || v0.w || 0, h: l.h || v0.h || 0, bw: l.bw || bw, abw: l.abw || abw, c }));
      });
      const al = (alts || []).map((a, i) => {
        const f = addFile(a.url, ahs[i], false), [bw, abw] = rate(f.segs), uri = base + 'a' + i + '.m3u8';
        texts.set(uri, mediaPlaylist(a.url, ahs[i].init, f.segs));
        return Object.assign({}, a, { uri, bw: a.bw || bw, abw: a.abw || abw });
      });
      texts.set(base + 'm.m3u8', masterPlaylist(lv, alts ? al : null));
      /* 5/12/2026 (סנכרון): עותק קול ישן נבנה מהמקור ואיבד את ההשהיה של הקול (נמדד: עד 0.33 שנ׳ מוקדם). התחלת הרצועה
         המקבילה בקובץ הראשי (tfdt + edit list) מול התחלת העותק — וההפרש = הזזה של הקטעים שלו. במקביל לעלייה של hls.js */
      if (alts && heads[0]) {
        const old = alts.map((a, i) => (tracks(ahs[i]).find((t) => t.kind === 'soun') || {}).name !== ALT_SYNC);
        if (old.some(Boolean)) {
          const first = async (h, url) => { const x = h.segs[0]; return new Uint8Array(await rc.read(url, x.o, x.o + Math.min(x.s, 65536) - 1)); };
          const mAud = tracks(heads[0]).filter((t) => t.kind === 'soun');
          const ready = (async () => {
            const ms = trackStarts(initOf(heads[0]), await first(heads[0], L[0].url));
            await Promise.all(alts.map(async (a, i) => {
              const at = tracks(ahs[i]).find((t) => t.kind === 'soun');
              if (!old[i] || !at || !mAud[i] || ms[mAud[i].id] == null) return;
              const ini = initOf(ahs[i]), as = trackStarts(ini, await first(ahs[i], a.url))[at.id], ts = initTiming(ini).ts[at.id];
              const dt = ms[mAud[i].id] - as;
              if (as != null && ts > 0 && dt > 0.02 && dt < 10) { const f = files.get(a.url); f.shift = Object.assign({}, f.shift, { [at.id]: Math.round(dt * ts) }); }
            }));
          })().catch(() => {});
          alts.forEach((a) => { files.get(a.url).ready = ready; });
        }
      }
      const newStats = () => ({ aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0, bwEstimate: 0, loading: { start: 0, first: 0, end: 0 }, parsing: { start: 0, end: 0 }, buffering: { start: 0, first: 0, end: 0 } });
      const toAB = (u8) => (u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength ? u8.buffer : u8.slice().buffer);
      /* אחרי שקטע הגיע לנגן — הבאים אחריו מראש (רק אחרי שלחצו ניגון; עד PRE_MAX בקשות בדרך לכל קובץ) */
      /* 5/12/2026 (נמדד: טלפון איטי, מפתח כל 10 שנ׳ — עצירה של 4 שנ׳): הטעינה מראש בזרם (liveFetch, pre) ולא בקריאה שלמה —
         כש־hls.js מבקש קטע שעוד יורד, הוא מצטרף לזרם ומקבל חתיכות תוך כדי (קודם: חיכה לכל הקטע, עד 10MB) */
      const preBusy = (u) => { let k = rc.busy(u); const set = lives.get(u); if (set) for (const L of set) if (!L.done && L.pre && !L.used) k++; return k; };
      const stopPre = (u, from, to) => { const set = lives.get(u); if (set) for (const L of [...set]) if (L.pre && !L.used && (L.a + L.lim - 1 < from || L.a > to)) L.stop(); };
      const ahead = (f, a) => {
        if (!wentPlay || destroyed || !rc) return;
        const j = f.at.get(a);
        if (j == null) return;
        for (const k of preAhead(f.segs, j)) {
          const x = f.segs[k], b = x.o + x.s - 1;
          if (rc.any(f.u, x.o, b) || liveOf(f.u, x.o, b)) continue;
          if (preBusy(f.u) >= PRE_MAX) break;
          liveFetch(f.u, x.o, b).pre = true;
        }
      };
      class FL {   // הקטעים: מהזיכרון / מבקשה שכבר בדרך / בקשה אחת לטווח — בלי הקול שהוסר, בזמנים מתוקנים
        constructor() { this.stats = newStats(); this.context = null; this.cb = null; this.k = null; this.tm = []; this.live = null; }
        load(ctx, cfg, cb) {
          this.context = ctx; this.cb = cb;
          const st = this.stats, frag = ctx.frag, key = String(ctx.url).split('#')[0], f = files.get(key) || files.get(abs(key));
          const a = ctx.rangeStart || 0, b = (ctx.rangeEnd || 0) - 1;
          st.loading.start = now();
          if (!f || !(b >= a) || !rc) { setTimeout(() => this.fail({ code: 0, text: 'range' }), 0); return; }
          if (frag && frag.sn === 'initSegment') {   // האתחול כבר בזיכרון (מהראש), מוכן
            st.loading.first = st.loading.end = now(); st.loaded = st.total = f.d.length;
            setTimeout(() => this.done(f.d.slice().buffer), 0);
            return;
          }
          this.k = [f.u, a, b];
          rc.cancel(f.u, a, b + PRE_BYTES); stopPre(f.u, a, b + PRE_BYTES);   // דילוג: מה שנטען מראש רחוק מכאן — מתבטל (מה שכבר הגיע — בזיכרון)
          const lp = (cfg && cfg.loadPolicy) || {}, t1 = lp.maxTimeToFirstByteMs || 0, t2 = (cfg && cfg.timeout) || lp.maxLoadTimeMs || 0;
          if (t1 > 0) this.tm.push(setTimeout(() => { if (!st.loading.first) this.late(); }, t1));
          if (t2 > 0) this.tm.push(setTimeout(() => this.late(), t2));
          // בחלקים, תוך כדי הגעה: מזרם שכבר בדרך (הראש / נקודת הפתיחה) או מזרם חדש — כשאין בזיכרון ואין בקשה שבדרך לטווח
          const L0 = cb.onProgress && f.split ? liveOf(f.u, a, b) : null;
          if (L0 || (cb.onProgress && f.split && !rc.any(f.u, a, b))) { this.prog(f, a, b, L0 || liveFetch(f.u, a, b), ctx, cb, st); return; }
          rc.read(f.u, a, b, false, () => { if (!st.loading.first) st.loading.first = now(); }).then((buf) => {
            if (this.cb !== cb) return null;
            let d = new Uint8Array(buf);
            if (f.ids.length) d = stripFragAudio(d, f.ids);
            return Promise.resolve(f.ready).then(() => {
              if (this.cb !== cb) return;
              d = shiftFrag(d, f.shift);
              st.loading.end = now(); st.loaded = st.total = buf.byteLength;
              if (!st.loading.first) st.loading.first = st.loading.end;
              if (rc) rc.forget(f.u, a, b);   // כבר אצל הנגן (MSE)
              ahead(f, a);
              this.done(toAB(d));
            });
          }).catch((e) => { if (this.cb === cb) this.fail({ code: (e && e.status) || 0, text: String((e && e.message) || e) }); });
        }
        prog(f, a, b, L, ctx, cb, st) {
          const size = b - a + 1;
          const sp = fragSplitter({ trex: f.trex, ts: f.ts, drop: f.ids, shift: f.shift, lead: f.vid, a, size });
          let asked = false, stopAt = -1, sideErr = null, fin = false;
          this.live = L; L.used = true;
          const end = () => { fin = true; L.subs.delete(tick); };
          const tick = () => {
            if (fin) return;
            if (this.cb !== cb) { end(); return; }
            const off = a - L.a, n = Math.max(0, Math.min(size, L.n - off)), buf = L.buf.subarray(off);
            if (n > 0 && !st.loading.first) st.loading.first = now();
            let out;
            try { out = sp.feed(buf, n); } catch (e) { end(); f.split = false; L.stop(); this.fail({ code: 0, text: 'split' }); return; }   // הניסיון הבא — קטע שלם
            for (const c of out) { st.loaded += c.length; st.chunkCount++; cb.onProgress(st, ctx, c.buffer, null); if (this.cb !== cb) { end(); return; } }
            if (!asked) {
              const sn = sp.sideNeed();
              // הקול בסוף הקטע ורחוק מכאן (יותר ממה שעובר בזמן של בקשה) — בבקשה מקבילה; הזרם נעצר בסוף הווידאו
              if (sn || sp.done()) asked = true;
              if (sn && (sn.s0 - n) > Math.max(256 * 1024, net.bw * net.ttfb * 1.25)) {
                stopAt = sn.lead;
                rc.read(f.u, a + sn.s0, a + sn.s1 - 1).then((u8) => { sp.addSide(sn.s0, new Uint8Array(u8)); tick(); }, (e) => { sideErr = e || new Error('side'); tick(); });
              }
            }
            if (stopAt >= 0 && n >= stopAt && !L.done) L.stop();
            if (sp.done()) {
              end();
              st.loading.end = now(); st.total = st.loaded;
              if (!st.loading.first) st.loading.first = st.loading.end;
              ahead(f, a);
              this.done(new ArrayBuffer(0));
              return;
            }
            if (sideErr || (L.done && n < (stopAt >= 0 ? stopAt : size))) { end(); this.fail({ code: (L.err && L.err.status) || (sideErr && sideErr.status) || 0, text: 'stream' }); }
          };
          L.subs.add(tick);
          tick();
        }
        clr() { this.tm.forEach(clearTimeout); this.tm = []; }
        take() { const cb = this.cb; this.clr(); this.cb = null; return cb; }
        done(data) {
          const cb = this.take();
          if (!cb) return;
          // progressive: hls.js לוקח את הנתונים רק מ־onProgress (קטע שלם מהזיכרון — חלק אחד)
          if (cb.onProgress && data.byteLength) { this.stats.chunkCount++; cb.onProgress(this.stats, this.context, data, null); }
          cb.onSuccess({ url: this.context.url, data }, this.stats, this.context, null);
        }
        fail(er) { const cb = this.take(); if (cb) cb.onError(er, this.context, null, this.stats); }
        late() { const cb = this.take(); if (!cb) return; if (this.live) this.live.stop(); if (this.k && rc) rc.abort(...this.k); cb.onTimeout(this.stats, this.context, null); }   // הניסיון הבא — בבקשה חדשה
        abort() { const cb = this.take(); if (!cb) return; this.stats.aborted = true; if (this.live) this.live.stop(); if (this.k && rc) rc.release(...this.k); if (cb.onAbort) cb.onAbort(this.stats, this.context, null); }
        destroy() { if (this.take()) { if (this.live) this.live.stop(); if (this.k && rc) rc.release(...this.k); } }
      }
      const Base = Hls.DefaultConfig.loader;
      class PL extends Base {   // הרשימות נבנו כאן — בלי רשת
        load(ctx, cfg, cb) {
          const t = texts.get(ctx.url);
          if (t == null) { super.load(ctx, cfg, cb); return; }
          const st = this.stats, n = now();
          st.loading.start = st.loading.first = st.loading.end = n; st.loaded = st.total = t.length;
          setTimeout(() => cb.onSuccess({ url: ctx.url, data: t }, st, ctx, null), 0);
        }
      }
      // הקטע הראשון (או של נקודת ההמשך) — מבקשים עכשיו, לפני ש־hls.js מגיע אליו (בתוך הראש — רק מה שחסר)
      const segAt = (segs, t) => { let x = 0; for (let j = 0; j < segs.length; j++) { if (t < x + segs[j].d) return j; x += segs[j].d; } return segs.length - 1; };
      const warm = (url) => {
        const f = files.get(url);
        if (!f || !f.segs.length) return;
        const x = f.segs[segAt(f.segs, rs)];
        if (!liveOf(url, x.o, x.o + x.s - 1) && !rc.has(url, x.o, x.o + x.s - 1)) liveFetch(url, x.o, x.o + x.s - 1);
      };
      warm(L[si].url);
      if (alts) warm(alts[ai].url);
      /* התיקון שלנו ב־hls.js (tools/hls-patch.js): ציר הזמן לא מתאפס — חתיכות מאמצע קטע ועותק קול ביחידות זמן אחרות נשארים
         בזמנים של הקובץ (הרשימות מה־sidx = זמני הקובץ). יום שלם — כל סטייה אפשרית בקובץ אחד */
      if (typeof self !== 'undefined') self.SNB_PTS_TOL = PTS_TOL;
      hls = new Hls(Object.assign({ pLoader: PL, fLoader: FL, progressive: true, enableWorker: false, capLevelToPlayerSize: false, startLevel: -1, abrEwmaDefaultEstimate: 4e6,
        startPosition: rs > 0 ? rs : -1, backBufferLength: 30, fragLoadPolicy: { default: { maxTimeToFirstByteMs: 15000, maxLoadTimeMs: 120000,
          timeoutRetry: { maxNumRetry: 2, retryDelayMs: 0, maxRetryDelayMs: 0 }, errorRetry: { maxNumRetry: 3, retryDelayMs: 1000, maxRetryDelayMs: 8000,
          // 12/11/2026: קישור חתום שפג = 403 בלי CORS (סטטוס 0) — hls.js לא מנסה שוב כאלה. 5/12/2026: גם ניתוק רגעי (סטטוס 0) —
          // ניסיון חוזר (בקשה חדשה; עם mapUrl — עם קישור חדש) לפני שמוותרים ועוברים לקובץ
          shouldRetry: (c, n, isTo, resp, def) => def || n < c.maxNumRetry } } } }, bufCfg()));
      let healed = false;
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        levels = hls.levels.slice();
        mode = 'hls';
        const i = pickLevel(levels, pq);
        if (i >= 0) { hls.startLevel = i; hls.currentLevel = i; }
        if (altsNow.length > 1) setAudio(pickAudio(altsNow, pref.a));   // 23/10/2026: הקול שנבחר (שפה) / ברירת המחדל של הקובץ
        paintHd();
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (e, d) => { autoNow = d.level; paintHd(); if (!menu.hidden) openMenu(menu.dataset.p || ''); });
      hls.on(Hls.Events.ERROR, (e, d) => {
        if (!d || !d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !healed) { healed = true; hls.recoverMediaError(); return; }
        if (typeof opts.onWhy === 'function') { try { opts.onWhy('hls:' + String(d.details || '')); } catch (x) {} }
        toFile(v.currentTime || 0);
      });
      hls.attachMedia(v);
      hls.loadSource(base + 'm.m3u8');
    } catch (e) {
      if (destroyed || (rc0 && rc !== rc0)) return;   // כבר עבר לקובץ (ראש ממטמון המכשיר שלא תאם)
      /* 6/12/2026: למה לא בנגן המהיר — 'top' (הקובץ לא ארוז), 'codec' (קול שהטלפון לא מנגן בלי עותק) וכו׳. הספרייה זוכרת
         ולא מנסה שוב, ופריט שצריך עבודה בשרת (עותק קול / אריזה) — מסומן לשדרוג */
      if (typeof opts.onWhy === 'function') { try { opts.onWhy(String((e && e.message) || 'err')); } catch (x) {} }
      toFile(rsm ? 0 : want > 0 ? want : 0);
    }
  }

  /* ---- התפריט ---- */
  const speedName = (r) => (r === 1 ? T('studioPlNormal') : r + '×');
  function mRow(k, label, val, fn, opt) {
    const b = el('button', 'st-pl-mr' + (opt && opt.on ? ' on' : '')); b.type = 'button';
    if (k) b.append(icon(k)); else { const c = el('span', 'st-pl-mc'); if (opt && opt.on) c.append(icon('check')); b.append(c); }
    const t = el('span', 'st-pl-ml', label);
    if (opt && opt.tm) { t.dir = 'auto'; b.append(el('span', 'st-pl-mt', opt.tm)); }
    if (opt && opt.hd) t.append(el('sup', 'st-pl-mhd', 'HD'));
    b.append(t);
    if (val != null) { b.append(el('span', 'st-pl-mv', val)); b.append(icon('chev')); }
    if (opt && opt.on) b.setAttribute('aria-checked', 'true');
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    return b;
  }
  function openMenu(page) {
    const box = el('div', 'st-pl-mbox');
    menu.dataset.p = page;
    menu.dir = (typeof document !== 'undefined' && document.documentElement.dir) || 'rtl';
    if (!page) {
      if (mode === 'hls' && levels.length > 1) box.append(mRow('tune', T('studioPlQuality'), qNow(), () => openMenu('q')));
      // הסדר לפי ת־נגן: איכות, כתוביות, מהירות, קול
      if (cues.length && !ccB.disabled) box.append(mRow('cc', T('studioPlCc'), ccName(cc), () => openMenu('t')));
      box.append(mRow('speed', T('studioPlSpeed'), speedName(v.playbackRate), () => openMenu('s')));
      const ai = audNow();
      if (ai >= 0) box.append(mRow('aud', T('studioPlAudio'), altName(audList()[ai], ai, T, uiLang()), () => openMenu('a')));
      if (chs.length) box.append(mRow('chap', T('studioPlChaps'), String(chs.length), () => openMenu('c')));
    } else {
      box.append(mRow('prev', page === 'q' ? T('studioPlQuality') : page === 'c' ? T('studioPlChaps') : page === 'a' ? T('studioPlAudio') : page === 't' ? T('studioPlCc') : T('studioPlSpeed'), null, () => openMenu('')));
      box.lastChild.classList.add('st-pl-mhead');
      if (page === 'q') {
        const order = levels.map((l, i) => i).sort((a, b) => qShort(levels[b]) - qShort(levels[a]) || (levels[b].bitrate || 0) - (levels[a].bitrate || 0));
        const top = order[0];
        box.append(mRow('', pq === 'auto' ? qNow() : T('studioPlAuto'), null, () => { setPq('auto'); closeMenu(); }, { on: pq === 'auto' }));
        for (const i of order) {
          const l = levels[i], sel = pq !== 'auto' && hls && hls.currentLevel === i;
          box.append(mRow('', i === top ? T('studioPlSrcQ', { q: qLabel(l) }) : qLabel(l), null,
            () => { setPq(i === top ? 'src' : qShort(l)); closeMenu(); }, { on: sel, hd: qHd(l) }));
        }
      } else if (page === 'a') {
        const L = audList(), ai = audNow(), auto = pickAudio(L, '');
        box.append(mRow('', T('studioPlAutoNow', { q: altName(L[auto], auto, T, uiLang()) }), null, () => { savePref({ a: '' }); setAudio(auto); closeMenu(); }, { on: !pref.a && !audManual }));
        L.forEach((a, i) => box.append(mRow('', altName(a, i, T, uiLang()), null, () => {
          audManual = true; if (a.l) savePref({ a: a.l }); setAudio(i); closeMenu();
        }, { on: (!!pref.a || audManual) && i === ai })));
      } else if (page === 't' && opts.burned) {   // צרוב: כבויות / המקור באנגלית מעל
        for (const m of ['off', 'en']) box.append(mRow('', ccName(m), null, () => { setCc(m); closeMenu(); }, { on: cc === m }));
      } else if (page === 't' && orig) {   // הניתוח: שפת המקור / כבויות
        for (const m of ['he', 'off']) box.append(mRow('', ccName(m), null, () => { ccTouched = true; setCc(m); closeMenu(); }, { on: cc === m }));
      } else if (page === 't') {
        const en = hasEn();
        box.append(mRow('', T('studioPlAutoNow', { q: ccName(ccAuto()) }), null, () => { savePref({ cc: '' }); setCc(ccAuto()); closeMenu(); }, { on: !pref.cc }));
        for (const m of CC_MODES) {
          if ((m === 'en' || m === 'both') && !en) continue;
          box.append(mRow('', ccName(m), null, () => { savePref({ cc: m }); setCc(m); closeMenu(); }, { on: !!pref.cc && cc === m }));
        }
      } else if (page === 'c') {
        const ci = chapterAt(chs, v.currentTime || 0);
        chs.forEach((c, i) => box.append(mRow('', c.title, null, () => { seekTo(c.t); closeMenu(); }, { on: i === ci, tm: fmtT(c.t) })));
      } else {
        for (const r of [0.5, 0.75, 1, 1.25, 1.5, 2]) {
          box.append(mRow('', speedName(r), null, () => { v.playbackRate = r; closeMenu(); }, { on: v.playbackRate === r }));
        }
      }
    }
    menu.replaceChildren(box);
    // מחוץ למסך מלא — גיליון בתחתית המסך (הנגן נמוך מדי לרשימה של 9 איכויות); במסך מלא — בתוך הנגן
    const host = typeof document !== 'undefined' && document.fullscreenElement === wrap ? wrap : document.body;
    if (menu.parentNode !== host) host.append(menu);
    menu.classList.toggle('in', host === wrap);
    menu.hidden = false;
    wrap.classList.add('menu');
    clearTimeout(hideT);
  }
  let audManual = false;
  function srcTag() {   // הניתוח: התווית = שפת המקור (עב / EN / קוד השפה)
    const b = String(opts.subLang || '').toLowerCase().split(/[-_]/)[0];
    return b === 'he' || b === 'iw' || b === 'heb' ? T('studioPlCcHe') : b === 'en' || b === 'eng' ? T('studioPlCcEn') : b.slice(0, 3).toUpperCase();
  }
  function ccName(m) { return m === 'off' ? T('studioPlCcOff') : m === 'en' ? T(mixed() ? 'studioPlCcSrcMixL' : 'studioPlCcEnL') : m === 'both' ? T(mixed() ? 'studioPlCcBothMixL' : 'studioPlCcBothL') : orig ? T('studioPlCcSrcL') : T('studioPlCcHeL'); }
  function setCc(m) { cc = m; paintCc(); paintSub(); }
  function setAudio(i) {
    if (fileAud()) { setFileAudio(i); return; }
    if (!hls || i < 0) return;
    if (hls.audioTrack !== i) hls.audioTrack = i;
    if (!pref.cc) setCc(ccAuto());               // הכתוביות האוטומטיות תלויות בשפת הקול
  }
  // 23/10/2026: כמה רצועות קול — הרצועה שמתנגנת עכשיו (hls.audioTracks באותו סדר של העותקים), ‎-1 = אין בחירה
  function audNow() {
    if (fileAud()) return fNow;
    if (mode !== 'hls' || !hls || altsNow.length < 2 || !hls.audioTracks || hls.audioTracks.length !== altsNow.length) return -1;
    return Math.max(0, Math.min(altsNow.length - 1, hls.audioTrack | 0));
  }
  // 25/10/2026: קובץ מקומי עם כמה רצועות קול (localFile)
  let ftr = [], fNow = 0, fBridge = null, fSeq = 0;
  const fileAud = () => mode === 'file' && ftr.length > 1;
  const audList = () => (fileAud() ? ftr : altsNow);
  const isTypeA = (t) => { try { const M = msOf(); return !!(M && M.isTypeSupported(t)); } catch (e) { return false; } };
  async function setFileAudio(i, force) {
    if (i < 0 || i >= ftr.length || (i === fNow && !force)) return;
    const seq = ++fSeq;
    fNow = i;
    if (fBridge) { fBridge.destroy(); fBridge = null; }
    if (!fileNeedsBridge(ftr, i, isTypeA)) { v.muted = false; wrap.classList.remove('ab'); }
    else {
      try {
        const D = await (opts.decodeTrack || localDecode)(opts.localFile, ftr[i].i);
        if (destroyed || seq !== fSeq) return;
        if (!D) throw new Error('decode');
        v.muted = true;
        fBridge = createAudioBridge(v, D.open, D.ctx, { vol: () => (v.volume == null ? 1 : v.volume), onError: () => {} });
        wrap.classList.add('ab');
      } catch (e) { if (seq === fSeq) { fNow = 0; v.muted = false; } }
    }
    if (!pref.cc && !opts.burned) setCc(ccAuto());
  }
  async function fileTracks() {
    if (!opts.localFile) return;
    try {
      const list = await (opts.listTracks || localTracks)(opts.localFile);
      if (destroyed || !list || !list.length) return;
      if (list.length < 2 && !fileNeedsBridge(list, 0, isTypeA)) return;
      ftr = list.length > 1 ? list : [];
      if (!ftr.length) { ftr = list; await setFileAudio(0, true); ftr = []; return; }   // רצועה אחת שהדפדפן לא מכיר
      const want = pickAudio(ftr, pref.a);
      await setFileAudio(want, true);
    } catch (e) {}
  }
  function uiLang() { return (typeof document !== 'undefined' && document.documentElement.lang) || 'he'; }
  function closeMenu() { menu.hidden = true; wrap.classList.remove('menu'); poke(); }
  // 19/12/2026 (בקשת המשתמש — לפי ת־נגן): מסך מלא = אופקי. הנעילה חייבת לקרות כשכבר במסך מלא, לכן היא על האירוע עצמו
  // (גם כשיוצאים ב"חזור" של המערכת). סרטון לאורך נשאר לאורך. בדפדפן שלא תומך — ה־lock נכשל בשקט והכול כמו קודם.
  let oriWas = false, oriHeld = false, oriT = 0;
  const scrOri = () => { try { return (typeof screen !== 'undefined' && screen.orientation) || null; } catch (e) { return null; } };
  const winTall = () => typeof window !== 'undefined' && window.innerHeight >= window.innerWidth;
  function oriLock() {
    const o = scrOri(); if (!o || !o.lock) return;
    const tall = v.videoWidth > 0 && v.videoHeight > v.videoWidth;
    oriHeld = true;
    try { const p = o.lock(tall ? 'portrait' : 'landscape'); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  function oriBack() {
    const o = scrOri(); clearTimeout(oriT);
    if (!o || !oriHeld) return;
    oriHeld = false;
    const free = () => { try { if (o.unlock) o.unlock(); } catch (e) {} };
    if (!oriWas || !o.lock) { free(); return; }   // העמוד לא היה אנכי לפני ההגדלה (טאבלט/מחשב) — לא כופים
    try { const p = o.lock('portrait'); if (p && p.catch) p.catch(() => {}); } catch (e) { free(); return; }
    oriT = setTimeout(free, 900);   // רגע אחרי החזרה — שוב חופשי לסיבוב ידני
  }
  wrap.addEventListener('fullscreenchange', () => {
    if (!menu.hidden) closeMenu();
    if (typeof document !== 'undefined' && document.fullscreenElement === wrap) oriLock(); else oriBack();
  });

  function paintCc() {
    ccB.classList.toggle('on', cc !== 'off');
    ccL.textContent = cc === 'en' ? (mixed() ? T('studioSrcTag') : T('studioPlCcEn')) : cc === 'he' ? (orig ? srcTag() : T('studioPlCcHe')) : cc === 'both' ? T('studioPlCcBoth') : '';
    ccB.setAttribute('aria-pressed', cc !== 'off' ? 'true' : 'false');
  }
  let shown = -2;
  function paintSub() {
    const i = cc === 'off' ? -1 : cueAt(cues, tNow());
    const key = i + cc;
    if (key === shown) return;
    shown = key;
    sub.replaceChildren();
    if (i < 0) return;
    const c = cues[i];
    const lines = cc === 'en' ? (srcOf(c) ? [srcOf(c)] : []) : c.lines;
    sub.dir = cc === 'en' ? srcDir(c) : 'rtl';
    const enCls = cc === 'en' && opts.burned ? 'st-pl-sub2' : null;   // 26/10/2026: מעל עברית צרובה = שתי השפות — האנגלית בצהוב
    for (const x of lines) { const d = el('div', enCls); if (orig) d.dir = lineDir(x, oBase); d.append(el('span', null, x)); sub.append(d); }   // הניתוח: כל שורה בכיוון שלה   // span — הרקע של "עם רקע" לפי אורך השורה
    if (cc === 'both' && srcOf(c) && !(c.lg && c.lg === langOf(opts.subLang || 'he'))) { const d = el('div', 'st-pl-sub2'); d.dir = srcDir(c); d.append(el('span', null, srcOf(c))); sub.append(d); }   // 23/10/2026: שתי השפות — המקור מתחת
  }
  function paintBar() {
    const d = v.duration || 0, t = tNow(), f = d > 0 ? Math.min(1, t / d) : 0;
    played.style.width = (f * 100) + '%';
    knob.style.left = (f * 100) + '%';
    let b = 0;
    try { for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t) b = Math.max(b, v.buffered.end(i)); } catch (e) {}
    buf.style.width = (d > 0 ? Math.min(1, b / d) * 100 : 0) + '%';
    cur.textContent = fmtT(t); tot.textContent = d > 0 ? fmtT(d) : '';
    bar.setAttribute('aria-valuenow', String(Math.round(t))); bar.setAttribute('aria-valuemax', String(Math.round(d)));
  }
  function paintHeat() {
    heat.replaceChildren();
    const d = v.duration || 0;
    if (!(d > 0) || !issues.length) return;
    const bins = heatBins(issues, d, 60);
    bins.forEach((h, i) => { if (h > 0) { const s = el('i'); s.style.left = (i / 60 * 100) + '%'; s.style.height = Math.max(20, h * 100) + '%'; heat.append(s); } });
  }
  function paintChap() {
    const i = chs.length ? chapterAt(chs, tNow()) : -1;
    if (i === chNow) return;
    chNow = i;
    chapB.hidden = i < 0;
    chapL.textContent = i >= 0 ? chs[i].title : '';
    chapB.setAttribute('aria-label', i >= 0 ? T('studioPlChapNow', { t: chs[i].title }) : '');
  }
  function paintMarks() {   // מפרידים על הפס בתחילת כל פרק (חוץ מהראשון)
    marks.replaceChildren();
    const d = v.duration || 0;
    if (!(d > 0) || !Number.isFinite(d)) return;   // סרטון בלי אורך ידוע (עדיין) — בלי מפרידים; durationchange יצייר
    for (const c of chs) if (c.t > 0.5 && c.t < d - 0.5) { const m = el('i'); m.style.left = (c.t / d * 100) + '%'; marks.append(m); }
  }
  function paintFlags() {   // סימן צהוב בפס לכל כתובית שסימנת
    fMarks.replaceChildren();
    const d = v.duration || 0;
    if (!(d > 0) || !Number.isFinite(d) || !flags.size) return;
    for (const c of cues) if (flags.has(c.i)) { const m = el('i'); m.style.left = (Math.min(1, c.s / d) * 100) + '%'; fMarks.append(m); }
  }
  function paintFlagB() {
    if (!flagB) return;
    const i = flagCue(cues, v.currentTime || 0), on = i >= 0 && flags.has(cues[i].i);
    flagB.classList.toggle('on', on); flagB.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function fSay(msg, undo) {
    clearTimeout(ftT);
    fToast.replaceChildren(el('span', null, msg));
    if (undo) { const u = el('button', 'st-pl-fundo', T('studioPlFlagUndo')); u.type = 'button'; u.addEventListener('click', (e) => { e.stopPropagation(); undo(); }); fToast.append(u); }
    fToast.hidden = false;
    ftT = setTimeout(() => { fToast.hidden = true; }, 4000);
  }
  function setFlag(id, on) {
    if (on) flags.add(id); else flags.delete(id);
    paintFlags(); paintFlagB();
    if (opts.onFlag) opts.onFlag([...flags]);
  }
  function flagNow() {
    if (!cues.length) return;
    const i = flagCue(cues, v.currentTime || 0);
    if (i < 0) { fSay(T('studioPlFlagNone')); return; }
    const c = cues[i], on = !flags.has(c.i);
    if (on && flags.size >= flagMax) { fSay(T('studioPlFlagMax', { n: flagMax })); return; }
    setFlag(c.i, on);
    fSay(T(on ? 'studioPlFlagged' : 'studioPlUnflagged', { t: fmtT(c.s) }), () => { setFlag(c.i, !on); fToast.hidden = true; });
    poke();
  }
  /* 5/12/2026: גרירה על הפס — עד היום כל תזוזה של האצבע הייתה דילוג (בקשה חדשה לרשת, והקודמת מבוטלת באמצע). עכשיו: נקודה
     שכבר בזיכרון — מיד; אחרת — כשהאצבע נחה SEEK_IDLE או עזבה. בינתיים הפס, הזמן והכתוביות מראים את היעד (tNow) */
  function tNow() { return seekP >= 0 ? seekP : v.currentTime || 0; }
  function inBuf(t) {
    try { for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= t + 0.1 && t < v.buffered.end(i) - 0.3) return true; } catch (e) {}
    return false;
  }
  function goTo(t, now) {
    clearTimeout(seekT);
    if (now || inBuf(t)) { seekP = -1; v.currentTime = t; return; }
    seekP = t;
    seekT = setTimeout(() => { if (seekP >= 0) { const x = seekP; seekP = -1; v.currentTime = x; } }, SEEK_IDLE);
  }
  function seekTo(t) { const x = Math.max(0, t || 0); if (rsm) rsmGo(false, false, x); else goTo(x, true); paintBar(); paintSub(); paintChap(); poke(); }
  function paintPlay() {
    playB.replaceChildren(icon(v.paused ? 'play' : 'pause'));
    playB.setAttribute('aria-label', v.paused ? T('studioPlPlay') : T('studioPlPause'));
    bar.classList.toggle('cmt-on', !v.paused && !v.ended);   // ת־פס: מנגן — ראש לבן וזוהר; בהשהיה — מילוי אחיד
  }
  function poke() {
    if (holding) return;   // בלחיצה ארוכה הפקדים מוסתרים (לפי ת־נגן) — גם כשהניגון מתחיל
    if (wrap.classList.contains('hide')) revealAt = Date.now();   // 19/12/2026: הרגע שבו הפקדים חזרו — ראו את המגן ב־capture
    wrap.classList.remove('hide');
    clearTimeout(hideT);
    if (!v.paused) hideT = setTimeout(() => { if (!dragging && menu.hidden) wrap.classList.add('hide'); }, 2800);
  }
  function toggle() { if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); poke(); }
  // 1/11/2026 (בקשת המשתמש — לפי ת־נגן): דילוג בהקשה כפולה = 5 שנ׳, וכל הקשה נוספת ברצף באותו צד מוסיפה עוד 5 (התווית מציגה את הסכום)
  let runSide = 0, runSum = 0, runT = 0, ripT = 0;
  function jump(dt, label) {
    const d = v.duration || 0, t = Math.max(0, Math.min(d > 0 ? d - 0.05 : Infinity, (rsm ? 0 : tNow()) + dt));
    if (rsm) rsmGo(false, false, t);   // קפיצה / גרירה לפני הבחירה — המקום שבחרת, לא ההמשך
    else goTo(t, true);
    paintBar(); paintSub();
    const sum = label || dt, r = sum < 0 ? rl : rr;
    (sum < 0 ? rr : rl).classList.remove('on');
    r.textContent = (sum < 0 ? '−' : '+') + Math.abs(sum) + ' ' + T('studioPlSec');
    r.classList.add('on'); clearTimeout(ripT); ripT = setTimeout(() => r.classList.remove('on'), label ? TAP_RUN + 150 : 450);
    poke();
  }
  function tapSeek(side) {
    if (runSide !== side) { runSide = side; runSum = 0; }
    runSum += side * TAP_STEP;
    jump(side * TAP_STEP, runSum);
    clearTimeout(runT); runT = setTimeout(() => { runSide = 0; runSum = 0; }, TAP_RUN);
  }
  function seekX(x) {
    const r = bar.getBoundingClientRect(), d = v.duration || 0;
    if (!(r.width > 0) || !(d > 0)) return;
    const t = Math.max(0, Math.min(1, (x - r.left) / r.width)) * d;
    if (rsm) rsmGo(false, false, t); else goTo(t, false);
    paintBar(); paintSub(); paintChap();
  }
  // נגיעה: אחת = הצגה/הסתרה של הפקדים; כפולה בשליש הימני/השמאלי = ±5, ועוד הקשות ברצף = עוד 5 כל אחת (לפי ת־נגן; לפי הצד הפיזי, גם ב־RTL)
  wrap.addEventListener('click', (e) => {
    if (held) { held = false; revealTap = 0; return; }   // סוף לחיצה ארוכה — לא הקשה
    if (e.target.closest && e.target.closest('.st-pl-b, .st-pl-bar, .st-pl-chb, .st-pl-rsm')) return;
    const now = Date.now(), r = wrap.getBoundingClientRect(), x = (e.clientX - r.left) / Math.max(1, r.width);
    const side = x < 0.35 ? -1 : x > 0.65 ? 1 : 0;
    if (side && runSide === side) { clearTimeout(tapT); lastTap = 0; tapSeek(side); return; }
    if (now - lastTap < 300 && side) { clearTimeout(tapT); lastTap = 0; tapSeek(side); return; }
    lastTap = now;
    clearTimeout(tapT);
    // 21/12/2026: הפקדים כבר הופיעו ב־pointerdown (מגע האצבע) — ה־click שסוגר את אותה נגיעה לא מסתיר אותם
    if (revealTap && now - revealTap < 600) { revealTap = 0; return; }
    // 19/12/2026 (בקשת המשתמש): הקשה על המסך בזמן ניגון = הפקדים מופיעים מיד (בלי להשהות את הסרטון ובלי השהיית ההמתנה להקשה כפולה)
    if (wrap.classList.contains('hide')) { poke(); return; }   // עכבר/עט שלא עברו ב־pointerdown
    tapT = setTimeout(() => { wrap.classList.add('hide'); }, 280);   // 21/12/2026 (בקשת המשתמש): גם בהשהיה — נגיעה במקום ריק מסתירה את הפקדים
  });
  // הקשה שנחתה בדיוק כשהפקדים חזרו לא מפעילה כפתור (אחרת "נגעתי במסך והסרטון נעצר"); הקשה כפולה לדילוג אינה כפתור ואינה נחסמת
  wrap.addEventListener('click', (e) => {
    const now = Date.now();
    // הנגיעה שהציגה את הפקדים לא מפעילה כפתור — גם אם האצבע נחה שנייה שלמה לפני שעזבה (revealTap),
    // וגם אם הפקדים חזרו מסיבה אחרת רגע לפני הלחיצה (revealAt).
    if (!(revealTap && now - revealTap < 600) && !(revealAt && now - revealAt < 350)) return;
    if (e.target.closest && e.target.closest('.st-pl-b')) { revealTap = 0; e.stopPropagation(); e.preventDefault(); }
  }, true);
  // לחיצה ארוכה על התמונה = מהירות ×2 עד שהאצבע עוזבת (לפי ת־נגן); זזה — זו גלילה, לא לחיצה
  let holdT = 0, held = false, holding = false, holdX = 0, holdY = 0, rate0 = 1, revealTap = 0;
  const holdOn = (e) => !(e.target.closest && e.target.closest('.st-pl-b, .st-pl-bar, .st-pl-chb, .st-pl-menu, .st-pl-ftoast, .st-pl-rsm'));
  wrap.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !holdOn(e)) return;
    // 21/12/2026 (בקשת המשתמש): הפקדים מופיעים ברגע שהאצבע נוגעת ולא כשהיא עוזבת — ה־click מגיע ב־pointerup,
    // ודחיית ההופעה עד אז היא ה"דילאיי" שנראה כקפיצה. (הכפתורים אינם לחיצים כשהפקדים מוסתרים — 2.237.4.)
    revealTap = 0;
    if (wrap.classList.contains('hide')) { revealTap = Date.now(); poke(); }   // חותמת זמן — גרירה שלא הסתיימה ב־click לא תבלע את הנגיעה הבאה
    holdX = e.clientX; holdY = e.clientY; clearTimeout(holdT);
    holdT = setTimeout(() => {
      holding = true; held = true; rate0 = v.playbackRate || 1; v.playbackRate = FAST_RATE;
      if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
      clearTimeout(hideT); wrap.classList.add('hide'); fastL.hidden = false;
    }, HOLD_MS);
  });
  wrap.addEventListener('pointermove', (e) => { if (!holding && (Math.abs(e.clientX - holdX) > 12 || Math.abs(e.clientY - holdY) > 12)) clearTimeout(holdT); });
  const holdEnd = () => {
    clearTimeout(holdT);
    if (!holding) return;
    holding = false; v.playbackRate = rate0; fastL.hidden = true;
    setTimeout(() => { held = false; }, 400);   // הקליק שאחרי השחרור מגיע מיד; בלי קליק (גלילה/ביטול) — לא נתקעים
  };
  wrap.addEventListener('pointerup', holdEnd); wrap.addEventListener('pointercancel', holdEnd);
  wrap.addEventListener('contextmenu', (e) => { if (holdOn(e)) e.preventDefault(); });
  bar.addEventListener('pointerdown', (e) => { dragging = true; bar.classList.add('cmt-drag'); try { bar.setPointerCapture(e.pointerId); } catch (x) {} seekX(e.clientX); poke(); e.stopPropagation(); });
  bar.addEventListener('pointermove', (e) => { if (dragging) seekX(e.clientX); });
  const endDrag = () => { if (dragging) { dragging = false; bar.classList.remove('cmt-drag'); if (seekP >= 0) goTo(seekP, true); paintBar(); poke(); } };   // עזבה — הדילוג מיד   // ת־פס: בגרירה המסילה מתעבה
  bar.addEventListener('pointerup', endDrag); bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); jump(e.key === 'ArrowRight' ? 5 : -5); }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
  });
  // תצוגת מחשב (11/11/2026, docs/desktop-plan.md): מקשי הנגן בלי ללחוץ קודם על הפס — רווח/K נגינה והשהיה, ← → 5 שנ׳, F מסך מלא.
  // רק לנגן הגלוי הראשון, לא כשמקלידים, לא על כפתור אחר בפוקוס (שם רווח לוחץ עליו) ולא כשחלון/תפריט פתוח מעליו
  const deskKeys = (e) => {
    if (destroyed || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !wrap.isConnected || !menu.hidden) return;
    const k = e.key, c = e.code || '', tg = e.target, one = c === 'KeyK' || c === 'KeyF', sp = k === ' ' || c === 'KeyK';   // לפי המקש הפיזי (במקלדת עברית K = "ל")
    if (!sp && k !== 'ArrowRight' && k !== 'ArrowLeft' && c !== 'KeyF') return;
    if (one && (e.shiftKey || (typeof deskK1 === 'function' && !deskK1()))) return;   // מקש בודד — כבוי לפי הבחירה בחלון הקיצורים
    if (tg === bar || (tg && tg.closest && tg.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]'))) return;
    if (sp && tg && tg.closest && tg.closest('button, a[href], [role="button"], [role="option"], [role="tab"], [role="menuitem"], summary')) return;
    if (document.querySelector('.dlg-veil, .dk-veil, .st-rs')) return;
    const vis = Array.prototype.filter.call(document.querySelectorAll('.st-pl'), (x) => x.getClientRects().length);
    if (vis[0] !== wrap) return;
    e.preventDefault();
    if (sp) toggle(); else if (c === 'KeyF') fsB.click(); else jump(k === 'ArrowRight' ? 5 : -5);
  };
  document.addEventListener('keydown', deskKeys);
  v.addEventListener('timeupdate', () => { paintBar(); paintSub(); paintChap(); paintFlagB(); if (opts.onTime) opts.onTime(v.currentTime); });
  v.addEventListener('progress', paintBar);
  v.addEventListener('loadedmetadata', () => { paintBar(); paintHeat(); paintMarks(); paintFlags(); });
  v.addEventListener('durationchange', () => { paintHeat(); paintMarks(); paintFlags(); });
  /* 18/11/2026 (בקשת המשתמש: "אחרי שעושים play לא קורה כלום"): מקור שלא נטען ולא נכשל — בקשה שלא נענית, או ניסיונות
     חוזרים של הדפדפן בלי אירוע error — השאיר מסך שחור בלי משך ובלי הודעה. אחרי STALL_MS מלחיצת ניגון בלי נתונים: כמו שגיאה */
  const STALL_MS = 30000;
  let stallT = 0;
  const stallArm = () => {   // opts.dead(כתובת) — הקורא כבר יודע שהקובץ לא ייטען (הסיבה מ־Drive): בלי לחכות 30 שניות
    clearTimeout(stallT);
    const t0 = Date.now();
    const tick = () => {
      if (destroyed || hls || mode !== 'file' || v.error || v.readyState >= 1) return;
      if (Date.now() - t0 >= STALL_MS || (typeof opts.dead === 'function' && opts.dead(v.currentSrc || v.src))) { srcFail(); return; }
      stallT = setTimeout(tick, 1500);
    };
    stallT = setTimeout(tick, 1500);
  };
  v.addEventListener('play', () => {
    if (rsm) rsmGo(true, false);   // ניגון בלי לבחור — ממשיכים
    if (!wentPlay) { wentPlay = true; if (hls) Object.assign(hls.config, bufCfg()); }   // 5/12/2026: מעכשיו — 30 שנ׳ קדימה וטעינה מראש
    paintPlay(); poke(); if (v.readyState < 1) stallArm();
  });   // ניגון בלי לבחור — ממשיכים
  v.addEventListener('pause', () => { paintPlay(); poke(); });
  v.addEventListener('loadedmetadata', () => clearTimeout(stallT));
  /* 18/11/2026: עד היום הבדיקה "כבר בחלופי?" הייתה v.src.indexOf(opts.fallback) — v.src כתובת מלאה ו־fallback יחסית
     (‎./studio-media/…), כך שהיא אף פעם לא התאימה: חלופי שגם הוא נכשל הוגדר שוב ושוב בלולאה, בלי הודעה. עכשיו דגל */
  function srcFail() {
    clearTimeout(stallT);
    if (opts.fallback && !fbOn) {   // המקור לא מתנגן (קודק / MKV) — הסרטון הצרוב, בלי כתוביות מעליו
      fbOn = true;
      const t = v.currentTime || 0, go = !v.paused || !!v.error;
      if (!orig) { cc = 'off'; paintCc(); paintSub(); ccB.disabled = true; }   // הניתוח: החלופי (same/small) בלי כתוביות צרובות — התמליל נשאר
      v.src = opts.fallback; v.currentTime = t;
      if (go) { try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
      return;
    }
    try { v.removeAttribute('src'); v.load(); } catch (e) {}   // בלי ניסיונות חוזרים ברקע
    err.hidden = false; err.textContent = T('studioPlErr');
    if (opts.onError) opts.onError();
  }
  v.addEventListener('error', () => {
    if (hls) return;   // ב־hls התקלות מגיעות מ־hls.js (ERROR) — שם הנפילה לקובץ
    srcFail();
  });
  // רצועת הזמנים של הכתוביות — גם כשהווידאו עומד (seek ידני)
  v.addEventListener('seeked', () => { paintBar(); paintSub(); paintChap(); });

  paintCc(); paintPlay(); paintBar(); paintChap();
  if (opts.burned) ccB.disabled = !hasEn();
  if (ladder && !opts.burned) startHls(); else v.src = opts.src || opts.fallback || '';
  // 22/10/2026: קול Dolby שהטלפון לא מנגן — פענוח בדפדפן (רק כשמנגנים קובץ, לא hls — שם יש עותק Opus)
  let bridge = null, bridgeSrc = '';
  async function audioFix() {
    const dec = opts.decodeAudio === undefined ? decodeDolby : opts.decodeAudio;
    if (!dec || destroyed || opts.localFile || mode !== 'file' || !v.currentSrc || bridgeSrc === v.currentSrc) return;
    bridgeSrc = v.currentSrc;
    if (bridge) { bridge.destroy(); bridge = null; }
    try {
      const D = await dec(v.currentSrc);
      if (!D || destroyed || bridgeSrc !== v.currentSrc) return;
      bridge = createAudioBridge(v, D.open, D.ctx, { onError: () => {} });
      wrap.classList.add('ab');
    } catch (e) {}
  }
  v.addEventListener('loadedmetadata', audioFix);
  if (opts.localFile) fileTracks();
  return {
    el: wrap, video: v,
    seek: seekTo,
    setPoster,
    play() { const p = v.play(); if (p && p.catch) p.catch(() => {}); },
    pause() { v.pause(); },
    setCues(c, iss) {
      cues = c || []; issues = iss || issuesList(cues); shown = -2;
      if (opts.burned) ccB.disabled = !hasEn();
      if (!ccB.disabled) { cc = orig ? (ccTouched && cues.length ? cc : ccAuto()) : resolveCc(pref.cc, ccAuto(), hasEn(), !!opts.burned); paintCc(); }   // 23/10/2026: הכתוביות הגיעו — ברירת המחדל מחדש
      paintSub(); paintHeat(); paintFlags(); paintFlagB();
    },
    flags: () => [...flags],   // QA ובדיקות
    /* סבב 5: תצוגה של העיצוב (גודל, צבע, רקע, גובה) — כמו שהצריבה תצא, בקירוב */
    setStyle(o) {
      const st = normSty(o) || {};
      wrap.style.setProperty('--sub-k', String((st.k || 100) / 100));
      wrap.style.setProperty('--sub-c', STY_COLORS[st.c || 'w']);
      wrap.style.setProperty('--sub-lift', (st.y || 0) + '%');
      wrap.classList.toggle('boxed', !!st.bx);
    },
    setChapters(c) { chs = normChapters(c); chNow = -2; paintChap(); paintMarks(); if (!menu.hidden && menu.dataset.p === 'c') openMenu('c'); },
    chapters: () => chs.slice(),   // QA ובדיקות
    quality: () => ({ mode, pq, levels: levels.map(qLabel), now: qNow() }),   // QA ובדיקות
    audioBridge: () => (bridge ? bridge.state() : fBridge ? fBridge.state() : null),   // QA ובדיקות
    audio: () => ({ list: audList().map((a) => a.l || ''), now: audNow() }),             // QA ובדיקות
    destroy() {
      if (destroyed) return; destroyed = true; document.removeEventListener('keydown', deskKeys); clearTimeout(stallT); clearTimeout(hideT); clearTimeout(tapT); clearTimeout(ftT); clearTimeout(holdT); clearTimeout(runT); clearTimeout(ripT); clearTimeout(oriT); oriBack();
      if (bridge) { bridge.destroy(); bridge = null; }
      if (fBridge) { fBridge.destroy(); fBridge = null; }
      if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
      if (rc) { rc.clear(); rc = null; }
      stopLives();
      clearTimeout(seekT);
      menu.remove();
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
    },
  };
}

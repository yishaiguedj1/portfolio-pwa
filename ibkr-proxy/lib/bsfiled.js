/* המאזן המודפס של כל הגשה (17/11/2026, בדיקת העומק של מנתח החברות — גל 2, ‏docs/research/fund-deep/wave-2.md §1).
   החוב לכל תאריך נקרא מהמאזן כפי שהודפס ב־10-K/10-Q (FilingSummary.xml ← דף ה־R של המאזן, ‏lib/secface.js) — לא משוחזר מתגיות
   companyfacts (הכלל של F7 פספס 18% מהתאריכים: שורות שנעלמו, תגיות פרטיות, חלויות בתוך שורה אחרת).
   אחסון: אובייקט אחד לחברה ב־R2, ‏fund/bsf/<CIK>.json.gz — לכל הגשה רק צד ההתחייבויות של המאזן. מידע ציבורי של SEC בלבד.
   · load — בכל op:'fund': קריאה מ־R2, ועד MAX_LIVE ההגשות החדשות ביותר שחסרות (2 בקשות להגשה, בתקרת זמן), ונכתב בחזרה.
   · tick — עבודת רקע בשרת שלנו (server.js → startBsf): משלימה את כל ההגשות מ־SINCE_Y שנים, עד 2 בקשות לשנייה ל־SEC.
   כל תקלה — מחזיר מה שיש (או null), והחוב של אותו תאריך נשאר בכלל של F7. אף פעם לא מפיל את התשובה.
   באותו אובייקט, שדה p (גל 2, F2): ההודעה לעיתונות על התוצאות השנתיות (8-K ‏Item 2.02 ← EX-99.1) לכל סוף שנה — שורות "Diluted"
   (lib/secpr.js), למניות ולרווח למניה של הרבעון הרביעי. רק בעבודת הרקע (הרבעון האחרון — ממילא מ־Yahoo, qShares).
   ובכל 10-K גם שדה cf (גל 3, F13): מדף התזרים — רק שורות הפחת וההשקעות ההוניות כפי שהודפסו (bsfCf ב־fundamentals). הגשה שנקראה
   לפני כן — משלימים לה רק את התזרים (FilingSummary ← דף התזרים), בלי לקרוא שוב את המאזן. */
'use strict';
const zlib = require('zlib');
const SECFACE = require('./secface');
const SECPR = require('./secpr');
const SBC = require('./secsbc');
const R2 = require('./r2');

const PRE = 'fund/bsf/';
const V = 1;                 // גרסת המבנה (שינוי בחיתוך / בפענוח = מספר חדש → נקרא מחדש)
const SINCE_Y = 13;          // כמה שנים אחורה (המסך: 12 שנים ו־~48 רבעונים)
const MAX_LIVE = 4;          // הגשות חסרות שנקראות בתוך op:'fund'
const LIVE_MS = 3000;        // תקרת הזמן שלהן
const SX_LIVE = 2;           // הודעות תוצאות חדשות (מדיניות התגמול במניות, lib/secsbc.js) שנקראות בתוך op:'fund'
const PERIODIC = /^(10-K|10-Q|10-KT|10-QT|20-F)$/; // בלי ‎/A‎ — תיקון עלול להכיל דוחות של חברה אחרת (כמו ב־secxbrl)
const key = (cik) => PRE + String(cik).padStart(10, '0') + '.json.gz';

/* צד ההתחייבויות בלבד: מסך הנכסים ועד "סך התחייבויות והון" (כולל) — מה ש־debtFace קורא. בלי סך נכסים — הכל.
   גל 9 (F41): וגם שורת חלויות שוטפות שדף ה־R הציג **אחרי** "סך התחייבויות והון" (Seagate ‏10-Q ‏2020: "Less: current portion of debt"
   ‏25; ‏Halliburton ‏10-K ‏2021: ‏695) — debtFace סופר אותה כשהיא משלימה את "סך התחייבויות שוטפות". עד היום החיתוך זרק אותה, והחוב
   בייצור היה רק הלא שוטף (STX ‏2020–2024 ב־14 הגשות, ‏HAL ‏2020–2021). ‏t: 1 — נחתך בכלל הזה */
const TAIL_C = new Set(['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'OtherLongTermDebtCurrent', 'ConvertibleNotesPayableCurrent',
  'ConvertibleDebtCurrent', 'SeniorNotesCurrent', 'SecuredDebtCurrent', 'UnsecuredDebtCurrent']);
function slim(p) {
  if (!p || !p.rows) return null;
  const a0 = p.rows.findIndex((r) => r.tag === 'Assets');
  let z = p.rows.findIndex((r) => r.tag === 'LiabilitiesAndStockholdersEquity');
  if (z < 0) z = p.rows.length - 1;
  const tail = a0 >= 0 && z >= a0 ? p.rows.slice(z + 1).filter((r) => r.ns === 'us-gaap' && (TAIL_C.has(r.tag) || TAIL_D.test(r.tag))) : [];
  const rows = (a0 >= 0 && z >= a0 ? p.rows.slice(a0, z + 1).concat(tail) : p.rows).map((r) => ({ ns: r.ns, tag: r.tag, label: r.label, total: r.total, v: r.v }));
  return { cols: p.cols, scale: p.scale, rows, t: 2 };
}
/* גל 13 (F51): וגם כל שורת חוב שאחרי הסך — Caterpillar ו־AES מדפיסות ב־10-Q את כל החוב שם, לפי מגזר (debtFace סופר אותן רק כשהן
   משלימות את הפערים של צד ההתחייבויות). ‏t: 2 — נחתך בכלל הזה */
const TAIL_D = /Debt|Borrowings|NotesPayable|LoansPayable|CommercialPaper|LinesOfCredit|LineOfCredit|BankOverdrafts|SeniorNotes|NotesAndLoans/;
/* מאזן שנשמר לפני F51 (t < 2) שיש בו פער בצד ההתחייבויות (שוטף או לא שוטף) — אולי שורות החוב אחרי הסך. נקרא שוב פעם אחת */
function tailGap(bs) {
  const G = SECFACE.liabGaps(bs); if (!G) return false;
  const big = (g, ci) => g && g[ci] != null && g[ci] > Math.max(1, 1e-4 * Math.abs(g[ci]));
  return bs.cols.some((c, ci) => big(G.cur, ci) || big(G.nc, ci));
}
/* מאזן שנשמר לפני F41 (בלי t) ש"סך התחייבויות שוטפות" שלו גדול מהשורות שלפניו בעמודה כלשהי — חסרה שורה, אולי זו שאחרי הסך.
   רק אותו נקרא שוב (FilingSummary ודף המאזן), לא כל המאזנים: העלאת V מוחקת את כל הרשומה (גם ההודעות לעיתונות והתגמול) */
function lcGap(bs) {
  if (!bs || bs.t || !bs.rows || !bs.cols) return false;
  const rows = bs.rows, a0 = rows.findIndex((r) => r.tag === 'Assets'), lc = rows.findIndex((r, i) => i > a0 && r.tag === 'LiabilitiesCurrent');
  if (a0 < 0 || lc < 0) return false;
  const from = rows.slice(a0 + 1, lc).reduce((k, r, i) => (r.total || /^total\b/i.test(r.label || '') ? a0 + 1 + i : k), a0);
  const vLc = SECFACE.rowVals(bs, rows[lc]);
  return bs.cols.some((c, ci) => {
    if (vLc[ci] == null) return false;
    let t = 0; for (let k = from + 1; k < lc; k++) { const x = SECFACE.rowVals(bs, rows[k])[ci]; if (x != null) t += x; }
    return vLc[ci] - t > Math.max(1, 1e-4 * Math.abs(vLc[ci]));
  });
}

/* דף התזרים — רק השורות של פחת/הפחתות ושל רכישת רכוש קבוע (מה ש־bsfCf קורא); שאר הדף לא נשמר */
const CF_ROW = /Depreci|Amortiz|PaymentsToAcquire(PropertyPlantAndEquipment|ProductiveAssets)/;
function slimCf(p) {
  if (!p || !p.rows) return null;
  const rows = p.rows.filter((r) => CF_ROW.test(r.tag)).map((r) => ({ ns: r.ns, tag: r.tag, label: r.label, v: r.v }));
  return { cols: p.cols, scale: p.scale, rows };
}
/* דף רווח והפסד (גל 5 בבדיקת העומק, F20 — bsfIs): כל השורות עם ערכים, בלי שורות למניה ובלי מניות (bsfIs קורא רק סכומים) */
const IS_SKIP = /PerShare|Shares|PerOutstanding|Units?Outstanding/;
/* גל 13 (F52): רווח למניה ומניות שמודפסים רק לפי סוג מניה (Visa: ‏"Class A common stock", ‏B-1, ‏C… — ב־XBRL רק בממד, ולכן
   companyfacts בלי רווח למניה בכלל) — נשמרים, עם הכותרת (h). ‏e: 1 — נחתך בכלל הזה */
const IS_CLS = /^(EarningsPerShareDiluted|EarningsPerShareBasicAndDiluted|WeightedAverageNumberOfDilutedSharesOutstanding|WeightedAverageNumberOfShareOutstandingBasicAndDiluted)$/;
function slimIs(p) {
  if (!p || !p.rows) return null;
  const rows = p.rows.filter((r) => r.v && r.v.some((x) => x != null) && (!IS_SKIP.test(r.tag) || (IS_CLS.test(r.tag) && /\bclass\b/i.test(r.h || ''))))
    .map((r) => (IS_SKIP.test(r.tag) ? { ns: r.ns, tag: r.tag, label: r.label, v: r.v, h: r.h } : { ns: r.ns, tag: r.tag, label: r.label, v: r.v }));
  return { cols: p.cols, scale: p.scale, rows, e: 1 };
}
/* דף רווח והפסד שנשמר לפני F52, שבו "Net income" (אותה תגית) מודפס שלוש פעמים או יותר — כנראה פירוט לפי סוג מניה. נקרא שוב פעם אחת */
const isCls = (is) => !!(is && !is.e && is.rows && is.rows.filter((r) => r.tag === 'NetIncomeLoss').length >= 3);
const annual = (f) => /^10-K/.test(f.form);
const dead = (r) => !!(r.err && r.err !== 'nobs' && r.err !== 'empty');
const needCf = (r) => !!(r && annual(r) && !r.cf && !r.cfErr && !dead(r));
// דף רווח והפסד: 10-K (גל 5, F20) וגם 10-Q (גל 6 — F20 ברבעונים; הגשה שכבר נשמרה בלעדיו מושלמת ב־readMissing)
const needIs = (r) => !!(r && !r.isErr && !dead(r) && (!r.is || isCls(r.is)));
const needBs = (r) => !!(r && r.bs && (r.bs.t ? r.bs.t < 2 && tailGap(r.bs) : lcGap(r.bs)));
const needX = (r) => needCf(r) || needIs(r) || needBs(r);
/* דף אחד של הגשה שנתית לפי הסוג (cf / is): {cf} / {cfErr} (נשמר) / null (תקלת רשת). xml — FilingSummary כשכבר נקרא */
async function readSt(k, base, xml, getText) {
  const E = k + 'Err';
  if (xml == null) { try { xml = await getText(base + 'FilingSummary.xml'); } catch (e) { return /http_404/.test(String(e && e.message)) ? { [E]: 'nofs' } : null; } }
  const pick = SECFACE.pickStatements(xml);
  if (!pick[k]) return { [E]: 'no' + k };
  let h;
  try { h = await getText(base + pick[k]); } catch (e) { return /http_404/.test(String(e && e.message)) ? { [E]: 'nor' } : null; }
  const st = (k === 'cf' ? slimCf : slimIs)(SECFACE.parseR(h));
  return st && st.cols && st.cols.length ? { [k]: st } : { [E]: 'empty' };
}
const readCf = (base, xml, getText) => readSt('cf', base, xml, getText);
/* מה שחסר בהגשה שנתית שכבר נשמרה (התזרים / רווח והפסד) — FilingSummary פעם אחת. {…} / null (תקלת רשת באחד מהם) */
async function readMissing(r, base, xml, getText) {
  const out = {};
  if (xml == null && needX(r)) { try { xml = await getText(base + 'FilingSummary.xml'); } catch (e) { if (!/http_404/.test(String(e && e.message))) return null; return { ...(needCf(r) ? { cfErr: 'nofs' } : {}), ...(needIs(r) ? { isErr: 'nofs' } : {}), ...(needBs(r) ? { bs: { ...r.bs, t: 2 } } : {}) }; } }
  // גל 9 (F41): המאזן מחדש, עם השורות שאחרי הסך. בכל תוצאה שאינה תקלת רשת — מסומן t, ולא נקרא שוב
  if (needBs(r)) {
    const pick = SECFACE.pickStatements(xml);
    let h = null;
    if (pick.bs) { try { h = await getText(base + pick.bs); } catch (e) { if (!/http_404/.test(String(e && e.message))) return Object.keys(out).length ? out : null; } }
    const bs = h ? slim(SECFACE.parseR(h)) : null;
    out.bs = bs && bs.rows.length ? bs : { ...r.bs, t: 2 };
  }
  for (const k of ['cf', 'is']) {
    if (!(k === 'cf' ? needCf : needIs)(r)) continue;
    const c = await readSt(k, base, xml, getText).catch(() => null);
    if (!c) return Object.keys(out).length ? out : null;
    Object.assign(out, c);
  }
  return out;
}

/* ההגשות התקופתיות מ־submissions (recent, ודפי ההמשך כשמועברים) — החדשה ראשונה */
function periodic(sub, files, sinceY, now) {
  const since = String(new Date(now || Date.now()).getUTCFullYear() - (sinceY || SINCE_Y)) + '-01-01';
  const out = [], seen = new Set();
  const add = (r) => {
    if (!r || !r.form) return;
    for (let i = 0; i < r.form.length; i++) {
      const acc = r.accessionNumber[i];
      if (!PERIODIC.test(r.form[i]) || r.filingDate[i] < since || seen.has(acc)) continue;
      seen.add(acc); out.push({ acc, form: r.form[i], filed: r.filingDate[i], rep: r.reportDate ? r.reportDate[i] : null });
    }
  };
  add(sub && sub.filings && sub.filings.recent);
  for (const f of files || []) add(f);
  return out.sort((a, b) => (a.filed < b.filed ? 1 : a.filed > b.filed ? -1 : 0));
}

/* הגשה אחת: FilingSummary ← דף המאזן. {form, filed, bs} / {form, filed, err} (err נשמר — לא נקרא שוב) / null (תקלת רשת — ינוסה שוב) */
const baseOf = (cik, acc) => 'https://www.sec.gov/Archives/edgar/data/' + (+cik) + '/' + acc.replace(/-/g, '') + '/';
async function readOne(cik, f, getText) {
  const base = baseOf(cik, f.acc);
  const rec = { form: f.form, filed: f.filed };
  let xml;
  try { xml = await getText(base + 'FilingSummary.xml'); } catch (e) { return /http_404/.test(String(e && e.message)) ? { ...rec, err: 'nofs' } : null; }
  const pick = SECFACE.pickStatements(xml);
  // 10-K — גם דף התזרים ודף רווח והפסד; ‏10-Q — דף רווח והפסד (גל 6). תקלת רשת באחד = בלי הוא; יושלם בסבב הבא
  const withCf = async (r) => { if (r.err === 'xml') return r; const c = await readMissing(r, base, xml, getText).catch(() => null); return c ? { ...r, ...c } : r; };
  if (!pick.bs) return withCf({ ...rec, err: /R\d+\.xml/.test(String(xml)) ? 'xml' : 'nobs' });
  let h;
  try { h = await getText(base + pick.bs); } catch (e) { return /http_404/.test(String(e && e.message)) ? { ...rec, err: 'nor' } : null; }
  const bs = slim(SECFACE.parseR(h));
  return withCf(bs && bs.rows.length ? { ...rec, bs } : { ...rec, err: 'empty' });
}

/* ההודעה לעיתונות של סוף שנה אחד: המועמדים (8-K ‏2.02 עד 100 יום אחרי; בלעדיהם — 8-K בלי 2.02 עד 75 יום) ← index.json ← עד 3
   קבצים (בלי נספח — המסמך הראשי), הראשון שיש בו שורות "מדולל" (בטבלה, ובלעדיה — ברצף הטקסט) וגם שורת מניות.
   {end, acc, filed, file, rows} / {end, err} (נשמר) / null (תקלת רשת — ינוסה שוב) */
const PR_V = 4; // גרסת המפענח של ההודעות (2 — רצף הטקסט, מועמדים בלי 2.02 והמסמך הראשי, גל 5; 3 — רווח למניה בלי "מדולל" ומועמד עם שורת מניות, גל 6): רשומה ישנה בלי מניות נקראת שוב פעם אחת
// גל 8 (4): המפענח משנה מספרים בתוך שורות שכבר נשמרו (".45" בלי אפס מוביל, "($" בתא משלו — secpr.js), ולכן כל רשומה מלפני 4 —
// גם רשומה תקינה — נקראת שוב פעם אחת (~16 אלף בקשות ביקום, ~2 שעות של עבודת הרקע). מעכשיו כל רשומה נשמרת עם pv
const PR_ALL = 4;
// גל 9 (F37): שורות הרווח הנקי (ni, ‏secpr.parseNi; ‏nv) — רשומה עם שורות מהשנתיים האחרונות (‏800 יום — ה־12 חודשים של המסך) בלי nv
// נקראת שוב פעם אחת (~2 הודעות לחברה, ~1,000 קבצים ביקום); הישנות — לא (מחוץ לחלון, ובלי עומס על הסבב של PR_V 4)
const PR_NI = 1, PR_NI_DAYS = 800;
const prNeed = (r, end, now) => !r || (r.pv || 1) < PR_ALL || ((!!r.err || (!!r.rows && !r.rows.some(SECPR.shRow))) && (r.pv || 1) < PR_V)
  || (!!end && !!r.rows && (r.nv || 0) < PR_NI && (now || Date.now()) - Date.parse(end) < PR_NI_DAYS * 864e5);
async function readPr(cik, it, getText) {
  let last = { end: it.end, err: 'nofile', pv: PR_V }, first = null, fbr = null;
  const sh = (x) => !!x && x.rows.some(SECPR.shRow);
  for (const k of it.cands) {
    const base = 'https://www.sec.gov/Archives/edgar/data/' + (+cik) + '/' + k.acc.replace(/-/g, '') + '/';
    let idx;
    try { idx = JSON.parse(await getText(base + 'index.json')); } catch (e) { if (/http_404/.test(String(e && e.message))) continue; return null; }
    let names = SECPR.exhibits(idx, k.doc).slice(0, 3);
    // בלי נספח — ההודעה בגוף ה־8-K (Halliburton; גל 5, F26)
    const main = !names.length && !!k.doc;
    if (main) names = [k.doc];
    if (!names.length) { last = { end: it.end, err: 'noex', pv: PR_V }; continue; }
    // כמה קבצים באותה הגשה: עד שנמצאה גם שורת מניות (UPS: ‏EX-99.1 — רק התאמות לרווח המתואם; הדוחות המלאים ב־EX-99.2)
    let rows = [], files = [], fb = null, ni = [];
    for (const nm of names) {
      let h;
      try { h = await getText(base + nm); } catch (e) { if (/http_404/.test(String(e && e.message))) continue; return null; }
      // בלי טבלה שיש בה "מדולל" — רצף הטקסט (מצגת, PDF שהומר; גל 5, F24)
      let r0 = SECPR.parse(h); if (!r0.length) r0 = SECPR.parseText(h);
      // בלי "מדולל" בכלל — "רווח למניה" ו"מניות" (גל 6, F30; מסומן b — q4Press מקבל רק בשנה בלי דילול). רק כגיבוי: קובץ אחר עם "מדולל" גובר
      if (!r0.length) { const e = SECPR.parseEps(h); if (e.length && (!fb || (!sh(fb) && e.some(SECPR.shRow)))) fb = { rows: e, file: nm }; continue; }
      const r = r0.map((x) => ({ ...x, t: x.t + 1000 * files.length }));
      ni = ni.concat(SECPR.parseNi(h).map((x) => ({ ...x, t: x.t + 1000 * files.length })));
      rows = rows.concat(r); files.push(nm);
      if (r.some(SECPR.isShares)) break;
    }
    const rec = rows.length ? { end: it.end, acc: k.acc, filed: k.filed, file: files.join(' '), rows, ...(ni.length ? { ni } : {}), nv: PR_NI } : null;
    // מועמד בלי שורת מניות — ממשיכים למועמד הבא (גל 6, F31 — AbbVie ‏2025: ‏8-K של תחזית ב־6 בינואר עם "Diluted EPS Range",
    // ההודעה על התוצאות ב־31 בינואר; בלי מניות q4From לא מאמת כלום)
    if (sh(rec)) return { ...rec, pv: PR_V };
    if (rec && !first) first = { ...rec, pv: PR_V };
    if (fb && (!fbr || (!sh(fbr) && sh(fb)))) fbr = { end: it.end, acc: k.acc, filed: k.filed, file: fb.file, rows: fb.rows, pv: PR_V, nv: PR_NI };
    if (main && !rec && !fb) last = { end: it.end, err: 'noex', pv: PR_V };
  }
  return (sh(fbr) && fbr) || first || fbr || last;
}

/* כל ה־8-K של התוצאות מ־submissions (recent ודפי ההמשך), וה־8-K רק עם 7.01 / ‏8.01 / ‏9.01 (F25) — לבחירה לפי סוף השנה */
function merge8k(sub, files) {
  const r = { form: [], items: [], accessionNumber: [], filingDate: [], primaryDocument: [] };
  for (const x of [sub && sub.filings && sub.filings.recent, ...(files || [])]) {
    if (!x || !x.form) continue;
    for (let i = 0; i < x.form.length; i++) {
      const it = (x.items && x.items[i]) || '';
      if (!(/^8-K/.test(x.form[i]) && /2\.02/.test(it)) && !(x.form[i] === '8-K' && SECPR.ALT.test(it))) continue; // גם המועמדים בלי 2.02 (F25)
      for (const k of Object.keys(r)) r[k].push(x[k] ? x[k][i] : '');
    }
  }
  return { filings: { recent: r } };
}

/* ---------- R2 (deps.store — מחסן בזיכרון לבדיקות) ---------- */
async function getObj(cik, deps) {
  if (deps.store) return deps.store.get(key(cik)) || null;
  const c = deps.r2c || R2.config(); if (!c.ok) return null;
  const b = await R2.getBuf(c, deps, key(cik), 8 * 1024 * 1024);
  if (!b) return null;
  try { const o = JSON.parse(zlib.gunzipSync(b).toString('utf8')); return o && o.v === V ? o : null; } catch (e) { return null; }
}
async function putObj(cik, o, deps) {
  if (deps.store) { deps.store.put(key(cik), o); return true; }
  const c = deps.r2c || R2.config(); if (!c.ok) return false;
  await R2.putBuf(c, deps, key(cik), zlib.gzipSync(JSON.stringify(o)), 'application/gzip');
  return true;
}

/* משלים עד max הגשות חסרות (החדשות קודם), בתקרת זמן. מחזיר {o, added} */
async function fill(cik, list, o, deps, max, ms) {
  const t0 = Date.now(), miss = list.filter((f) => !o.f[f.acc] || needX(o.f[f.acc])).slice(0, max);
  let added = 0;
  const one = async (f) => {
    if (ms && Date.now() - t0 > ms) return;
    if (o.f[f.acc]) { const c = await readMissing(o.f[f.acc], baseOf(cik, f.acc), null, deps.getText).catch(() => null); if (c && Object.keys(c).length) { Object.assign(o.f[f.acc], c); added++; } return; }
    const r = await readOne(cik, f, deps.getText).catch(() => null);
    if (r) { o.f[f.acc] = r; added++; }
  };
  if (deps.par > 1) { for (let i = 0; i < miss.length; i += deps.par) await Promise.all(miss.slice(i, i + deps.par).map(one)); }
  else for (const f of miss) await one(f);
  return { o, added };
}

/* בתוך op:'fund': מה שיש ב־R2 + עד MAX_LIVE ההגשות החסרות החדשות ביותר. {f, p, sx} (p — ההודעות לעיתונות, רק מה שכבר נשמר;
   sx — מדיניות התגמול במניות בהודעות התוצאות, SBC.forClient — עד SX_LIVE חדשות נקראות כאן, השאר בעבודת הרקע) / null — אין R2 / תקלה */
async function load(cik, sub, deps = {}) {
  try {
    const o = (await getObj(cik, deps)) || { v: V, f: {} };
    const list = periodic(sub, null, SINCE_Y, deps.now);
    const race = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
    const fP = deps.getText && list.some((f) => !o.f[f.acc] || needX(o.f[f.acc]))
      ? race(fill(cik, list, o, { ...deps, par: MAX_LIVE }, MAX_LIVE, LIVE_MS), LIVE_MS + 500) : null;
    const sP = deps.getText ? race(fillSx(cik, sub, o, deps, SX_LIVE), LIVE_MS + 500).catch(() => 0) : null;
    const [r, sx] = await Promise.all([fP, sP]);
    const added = (r ? r.added : 0) + (sx || 0);
    if (added) await race(putObj(cik, o, deps).catch(() => false), 1500);
    return Object.keys(o.f).length || (o.p && Object.keys(o.p).length) || (o.sx && Object.keys(o.sx).length)
      ? { f: o.f, p: o.p || {}, sx: SBC.forClient(o.sx) } : null;
  } catch (e) { return null; }
}

/* מדיניות התגמול במניות (lib/secsbc.js): הודעות התוצאות מ־15 החודשים האחרונים שעוד לא נקראו (או נקראו בגרסה קודמת של
   המסווג) — עד max, החדשות קודם, במקביל. מחזיר כמה נוספו */
async function fillSx(cik, sub, o, deps, max) {
  o.sx = o.sx || {};
  const miss = SBC.pick(sub, deps.now).filter((k) => !o.sx[k.acc] || o.sx[k.acc].sv !== SBC.SV).slice(0, max);
  const got = await Promise.all(miss.map((k) => SBC.readOne(cik, k, deps.getText).catch(() => null)));
  let n = 0;
  got.forEach((r, i) => { if (r) { o.sx[miss[i].acc] = r; n++; } });
  // רק 15 החודשים האחרונים נשמרים (הישנות לא משמשות)
  const keep = new Set(SBC.pick(sub, deps.now).map((k) => k.acc));
  for (const a of Object.keys(o.sx)) if (!keep.has(a)) { delete o.sx[a]; n++; }
  return n;
}

/* עבודת הרקע: חברה אחת — כל ההגשות החסרות מ־SINCE_Y שנים (גם מדפי ההמשך של submissions). "at" נרשם רק כשלא נשאר חסר */
async function fillAll(cik, deps) {
  const sub = JSON.parse(await deps.getText('https://data.sec.gov/submissions/CIK' + String(cik).padStart(10, '0') + '.json'));
  const files = [];
  const since = String(new Date(deps.now || Date.now()).getUTCFullYear() - SINCE_Y);
  for (const f of (sub.filings && sub.filings.files) || []) {
    if (f.filingTo && f.filingTo < since) continue;
    try { files.push(JSON.parse(await deps.getText('https://data.sec.gov/submissions/' + f.name))); } catch (e) { /* דף חסר — רק הוא */ }
  }
  const o = (await getObj(cik, deps)) || { v: V, f: {} };
  const list = periodic(sub, files, SINCE_Y, deps.now);
  const t0 = Date.now();
  let { added } = await fill(cik, list, o, { ...deps, par: 1 }, 1e4, deps.budgetMs || 0);
  // ההודעות לעיתונות: לכל 10-K (סוף השנה = reportDate) שעוד אין לו רשומה
  o.p = o.p || {};
  const ends = [...new Set(list.filter((f) => /^10-K/.test(f.form) && f.rep).map((f) => f.rep))];
  const its = SECPR.pickItems(merge8k(sub, files), ends).filter((it) => prNeed(o.p[it.end], it.end, deps.now));
  let prLeft = 0;
  for (const it of its) {
    if (deps.budgetMs && Date.now() - t0 > deps.budgetMs) { prLeft++; continue; }
    const r = await readPr(cik, it, deps.getText).catch(() => null);
    if (r) { o.p[it.end] = r; added++; } else prLeft++;
  }
  // מדיניות התגמול במניות בהודעות התוצאות (lib/secsbc.js)
  let sxLeft = 0;
  if (!deps.budgetMs || Date.now() - t0 <= deps.budgetMs) added += await fillSx(cik, sub, o, deps, SBC.MAX).catch(() => 0);
  sxLeft = SBC.pick(sub, deps.now).filter((k) => !(o.sx || {})[k.acc] || o.sx[k.acc].sv !== SBC.SV).length;
  const left = list.filter((f) => !o.f[f.acc] || needX(o.f[f.acc])).length + prLeft + sxLeft;
  if (!left) o.at = new Date(deps.now || Date.now()).toISOString();
  if (added || !left) await putObj(cik, o, deps);
  return { n: list.length, added, left };
}

/* סבב של עבודת הרקע (server.js → startBsf, כל 10 דק׳): עובר על 517 החברות (xsyms.txt) מהמקום שבו עצר, ומשלים חברה שלא הושלמה
   ב־20 השעות האחרונות — עד תקרת הזמן, ועד 2 בקשות לשנייה ל־SEC (המגבלה שלהם: 10). מצב: fund/bsf/_state.json ‏{i} */
const STATE = PRE + '_state.json';
const FRESH = 20 * 3600e3;
async function tick(deps = {}) {
  const t0 = Date.now(), budget = deps.budgetMs || 9 * 60e3, gap = deps.gap == null ? 500 : deps.gap;
  const syms = deps.syms || require('fs').readFileSync(require('path').join(__dirname, 'xsyms.txt'), 'utf8').split(/\s+/).filter(Boolean);
  if (!syms.length) return { ok: true, done: 0 };
  let last = 0;
  const getText = async (u) => { const w = last + gap - Date.now(); if (w > 0) await new Promise((r) => setTimeout(r, w)); last = Date.now(); return deps.getText(u); };
  const st = deps.store ? deps.store.get(STATE) || {} : await (async () => { const c = deps.r2c || R2.config(); if (!c.ok) return null; try { return JSON.parse((await R2.getText(c, deps, STATE)) || '{}'); } catch (e) { return {}; } })();
  if (!st) return { ok: false, error: 'no_r2' };
  const cmap = await deps.cikMap();
  let i = (st.i || 0) % syms.length, done = 0, added = 0, k = 0, failed = 0;
  for (; k < syms.length && Date.now() - t0 < budget; k++, i = (i + 1) % syms.length) {
    const cik = cmap.get(deps.secSym ? deps.secSym(syms[i]) : syms[i]);
    if (!cik) continue;
    const o = await getObj(cik, deps).catch(() => null);
    if (o && o.at && (deps.now || Date.now()) - Date.parse(o.at) < FRESH) continue;
    // נשאר חסר כי נגמר התקציב — עוצרים, והסבב הבא ממשיך מאותה חברה. נשאר חסר בגלל תקלה (קובץ שנכשל בכל ניסיון: timeout,
    // ‏403/500) — ממשיכים לחברה הבאה; היא תנוסה שוב בסבב הבא על הרשימה. עד 18/11/2026 גם תקלה עצרה את הסבב, וחברה אחת כזו
    // תקעה אותו (בכל 10 דק׳ — רק היא; גל 5 בבדיקת העומק, F23)
    try { const r = await fillAll(cik, { ...deps, getText, budgetMs: budget - (Date.now() - t0) }); done++; added += r.added; if (r.left && Date.now() - t0 >= budget) break; if (r.left) failed++; }
    catch (e) { /* חברה אחת — לא עוצרת את הסבב */ }
  }
  const ns = { i, at: new Date(deps.now || Date.now()).toISOString() };
  if (deps.store) deps.store.put(STATE, ns);
  else { const c = deps.r2c || R2.config(); if (c.ok) await R2.putText(c, deps, STATE, JSON.stringify(ns), 'application/json').catch(() => {}); }
  return { ok: true, done, added, failed, i, ms: Date.now() - t0 };
}

module.exports = { load, fillSx, fillAll, tick, slim, slimCf, slimIs, needCf, needIs, needBs, lcGap, needX, readMissing, periodic, readOne, readCf, readPr, prNeed, PR_V, PR_NI, merge8k, key, PRE, V, SINCE_Y, MAX_LIVE };

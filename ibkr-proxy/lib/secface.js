/* הדוחות כפי שהחברה הגישה אותם (25/10/2026, שכבה 1 בבקרת הדיוק של מנתח החברות).
   לכל 10-K / 20-F ב־EDGAR יש FilingSummary.xml ודפי R — הדוח המעובד: לכל שורה התגית, הכותרת שהחברה בחרה והערכים.
   מזה: (1) איזו תגית החברה עצמה מציגה בדוח רווח והפסד / מאזן / תזרים — במקום לנחש מרשימה;
   (2) הערכים של 3 השנים האחרונות כפי שהודפסו — להשוואה אוטומטית של כל מספר שאנחנו מציגים.
   טהור ובלי תלויות; הרשת — ב־fundamentals.js. */

const STMT = {
  is: /statements? of (consolidated )?(\((loss|income)\) )?(operations|income|earnings)|statements? of comprehensive (earnings|\(loss\) earnings)|income statements?|statements? of (comprehensive )?(income|loss)|profit (and|or) loss|operations and comprehensive|results of operations/i,
  bs: /balance sheets?|(statements? of )?financial (position|condition)|statement of condition/i,
  cf: /cash flows?/i,
};
const SKIP = /parenthetical|comprehensive income(?! and)|changes in|equity|segment|supplement/i;

/* מתוך FilingSummary.xml — קובץ ה־R של כל אחד משלושת הדוחות (הראשון שמתאים בקטגוריה Statements) */
function pickStatements(xml) {
  const out = {};
  let seen = false; // כבר נראה דוח בקטגוריה Statements
  let alt = null; // "Statements of Comprehensive Income" — רק כשאין דוח רווח והפסד אחר (Royal Caribbean: דוח אחד משולב)
  const re = /<Report\b[^>]*>([\s\S]*?)<\/Report>/g;
  let m;
  while ((m = re.exec(String(xml || '')))) {
    const r = m[1], g = (t) => { const x = new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>').exec(r); return x ? x[1].trim() : ''; };
    // הגשות ישנות (עד ~2015, McDonald's ‏10-Q ‏2014) בלי MenuCategory — הסוג בתוך LongName: "1001000 - Statement - …"
    let cat = g('MenuCategory') || (/^\s*\d+\s*-\s*Statement\s*-/i.test(g('LongName')) ? 'Statements' : '');
    // "Uncategorized" לפני הדוח הראשון בקטגוריה Statements — דוח של החברה שסווג בטעות (Eversource ‏10-K ‏2022: המאזן המאוחד ב־R3
    // סומן Uncategorized, וה־"Statements" הראשון היה המאזן של חברת־בת — בלי שורות החוב השוטף; ‏wave-2.md ‏F12)
    if (cat === 'Uncategorized' && !seen) cat = 'Statements';
    if (cat !== 'Statements') continue;
    seen = true;
    // רווח שהפך ל־"??" בכותרת (Sherwin-Williams: "STATEMENTS??OF??CONSOLIDATED??INCOME" — כך בקובץ של SEC) / רווח קשיח — בלי זה הדוח לא זוהה, ו־OperatingIncomeLoss
    // מביאור המגזרים (סך רווח המגזרים, ‏$4.16B ב־2023) נשאר "רווח תפעולי" בלי דוח לבדוק מולו
    const name = g('ShortName').replace(/&#160;|&nbsp;|\?+|\s+/g, ' '), file = g('HtmlFileName');
    if (!/^R\d+\.htm$/.test(file)) continue;
    for (const k of ['is', 'bs', 'cf']) {
      if (out[k] || !STMT[k].test(name)) continue;
      // "Statements of Comprehensive Income" לבד — לא דוח רווח והפסד; "of Operations and Comprehensive Income" — כן
      if (k === 'is' && SKIP.test(name) && !/operations|income and comprehensive|earnings/i.test(name)) { if (!alt && !/parenthetical|changes in|equity|segment|supplement/i.test(name)) alt = file; continue; }
      if (k !== 'is' && /parenthetical/i.test(name)) continue;
      out[k] = file;
      break;
    }
  }
  if (!out.is && alt) { out.is = alt; out.isAlt = true; }
  return out;
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function isoDate(s) {
  const m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s+(\d{4})/.exec(s || '');
  if (!m || !MON[m[1].toLowerCase()]) return null;
  return m[3] + '-' + String(MON[m[1].toLowerCase()]).padStart(2, '0') + '-' + m[2].padStart(2, '0');
}
// ישויות מספריות (€ = &#8364;, ¥ = &#165;) — מפוענחות: קנה המידה והמטבע של עמודה כתובים בהן.
// התגיות יורדות בלולאה עד שאין שינוי, ובסוף בלי < ו־> בכלל (ישות כמו &#60; הופכת לתו רק אחרי הפענוח) — טקסט בלבד
function strip(s) {
  let t = String(s), p;
  do { p = t; t = t.replace(/<sup[\s\S]*?<\/sup>/g, '').replace(/<br\s*\/?>|<\/div>/g, ' ').replace(/<[^>]+>/g, ''); } while (t !== p);
  return t.replace(/&#160;|&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => (+n < 0x10000 ? String.fromCharCode(+n) : '')).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
}
function num(s) {
  // סימני מטבע (גם ₩, kr, CHF…) והערות שוליים יורדים — נשארות רק ספרות, נקודה, פסיק, סוגריים ומינוס
  const t = strip(s).replace(/\[\d+\]/g, '').replace(/[^\d.,()\-—–]/g, '');
  if (!t || /^[—–-]+$/.test(t)) return null;
  const neg = /^\(.*\)$/.test(t), v = parseFloat(t.replace(/[(),]/g, ''));
  return isFinite(v) ? (neg ? -v : v) : null;
}
const SCALE = { thousands: 1e3, millions: 1e6, billions: 1e9 };
// סימן מטבע בכותרת → קודי ISO (¥ = יואן או ין)
const SYM_CUR = { '$': ['USD'], 'US$': ['USD'], '€': ['EUR'], '£': ['GBP'], '¥': ['CNY', 'JPY'], '₩': ['KRW'], '₹': ['INR'], 'NT$': ['TWD'], 'R$': ['BRL'], 'C$': ['CAD'], 'A$': ['AUD'],
  'HK$': ['HKD'], 'S$': ['SGD'], '₪': ['ILS'], 'kr': ['SEK', 'NOK', 'DKK'], 'CHF': ['CHF'], 'RUB': ['RUB'], '₽': ['RUB'], '₨': ['INR', 'PKR'], 'Rs': ['INR'], 'S/': ['PEN'], 'R': ['ZAR'], 'Mex$': ['MXN'], 'MX$': ['MXN'] };

/* דף R → { title, cols:[{end, months}], scale:{cur, sh}, rows:[{tag, label, total, v:[...]}] } — הערכים כבר בדולרים/מניות מלאים */
function parseR(html) {
  const h = String(html || '');
  const tm = /<th class="tl"[\s\S]*?<strong>([\s\S]*?)<\/strong>/.exec(h);
  const title = tm ? strip(tm[1].replace(/<br\s*\/?>/g, ' | ')) : '';
  // "€ in Millions, shares in Millions" / "¥ in Millions, shares in Millions, $ in Millions" — קנה המידה של המניות ושל הכסף (הראשון שאינו מניות)
  const scale = { cur: 1, sh: 1 }, bySym = [];
  let curSet = false;
  for (const seg of title.split(/[|,]/)) {
    const x = /(\S*)\s+in\s+(Thousands|Millions|Billions)\b/i.exec(seg); if (!x) continue;
    const f = SCALE[x[2].toLowerCase()] || 1;
    if (/^shares?$/i.test(x[1])) { scale.sh = f; continue; }
    bySym.push([x[1], f]);
    if (!curSet) { scale.cur = f; curSet = true; }
  }
  // כותרות: שורה ראשונה = קבוצות ("12 Months Ended", colspan), שנייה = תאריכים
  const heads = [...h.matchAll(/<tr>\s*([\s\S]*?)<\/tr>/g)].slice(0, 3).map((x) => x[1]);
  // הקבוצה של תאריך — לפי המיקום הפיזי שלו בשורה (גל 5 בבדיקת העומק, F27): תאריך יכול לתפוס שתי עמודות (colspan="2"), ואחריו
  // עמודת הערת שוליים ("[1]"), והקבוצות נספרות בעמודות פיזיות. ‏ADI ‏10-K ‏2019: "3 Months Ended" ‏colspan=16 ו־"12 Months Ended"
  // ‏colspan=5 מעל 11 תאריכים — לפי המספר הסידורי כולם קיבלו "3", ושלוש השנים לא נקראו. תאריך באותה שורה עם הקבוצות — כמו קודם
  const groups = [], ends = [];
  let gRow = -1;
  heads.forEach((row, ri) => {
    let pos = 0;
    const ths = [...row.matchAll(/<th class="th"([^>]*)>([\s\S]*?)<\/th>/g)];
    const hasG = ths.some((th) => /Months?\s+Ended/i.test(strip(th[2])));
    if (hasG && gRow < 0) gRow = ri;
    for (const th of ths) {
      const txt = strip(th[2]), span = +((/colspan="(\d+)"/.exec(th[1]) || [])[1] || 1), d = isoDate(txt);
      // מטבע העמודה ("USD ($)", "CNY (¥)") — בדוחות של חברות זרות יש לפעמים עמודת המרה לדולר באותה שנה
      if (d) ends.push([d, (/\b([A-Z]{3})\s*\(/.exec(txt) || [])[1] || null, gRow >= 0 && ri > gRow && !hasG ? pos : null]);
      else if (hasG || !ends.length) { const mm = /(\d+)\s+Months?\s+Ended/i.exec(txt); for (let i = 0; i < span; i++) groups.push(mm ? +mm[1] : null); }
      pos += span;
    }
  });
  // מיקום פיזי רק כשכל התאריכים בשורה שמתחת לקבוצות, והקבוצות מכסות אותם; אחרת — לפי המספר הסידורי (כמו עד היום)
  const byPos = ends.length && ends.every((x) => x[2] != null) && ends[ends.length - 1][2] < groups.length;
  const cols = ends.map(([end, cur, p], i) => { const g = byPos ? groups[p] : groups[i]; return { end, months: groups.length ? (g != null ? g : null) : null, cur }; });
  // קנה מידה לכל עמודה לפי המטבע שלה: "¥ in Millions, $ in Millions" — לכל מטבע משלו; "$ in Millions" כשיש גם עמודת NT$
  // (Chunghwa) — רק הדולר במיליונים, השאר ביחידות
  // ("$ in Thousands, $ in Thousands" — גם NT$ מוצג כ־$): כשמספר המקטעים = מספר המטבעות בעמודות — לפי סדר ההופעה
  const curs = [...new Set(cols.map((c) => c.cur).filter(Boolean))];
  if (bySym.length > 1 && bySym.length === curs.length) scale.cols = cols.map((c) => (c.cur ? bySym[curs.indexOf(c.cur)][1] : scale.cur));
  else if (bySym.length && curs.length) {
    scale.cols = cols.map((c) => {
      if (!c.cur) return scale.cur;
      const m = bySym.find(([sy]) => (SYM_CUR[sy] || [sy.toUpperCase()]).includes(c.cur));
      // מקטע אחד ומטבע אחד בעמודות (בנקים קנדיים: "$ in Millions" על עמודות CAD) — הוא שלהן
      // ...וכל המקטעים באותו קנה מידה ("$ in Millions, $ in Millions" על עמודות CAD — Canadian Pacific) — גם הוא שלהן
      const same = bySym.every(([, f]) => f === bySym[0][1]);
      return m ? m[1] : (bySym.length === 1 && (curs.length === 1 || !(SYM_CUR[bySym[0][0]] || []).length)) || (same && curs.length === 1) ? scale.cur : 1;
    });
  }
  const rows = [];
  // שורת כותרת בתוך הדוח ("Financial Service", ‏"Product and Services, excluding Financial Services" — Snap-on): נשמרת
  // בשורות שאחריה (h) — השורות עצמן באותה כותרת ("Net sales") והממד רק בכותרת; finArmOf ב־fundamentals קורא אותה
  let head = '';
  for (const tr of h.matchAll(/<tr class="(r[eoh]u?)">([\s\S]*?)<\/tr>/g)) {
    // דוח משותף לכמה ישויות מדווחות (Dominion + Virginia Electric, Entergy + חברות הבת): אחרי החברה המאוחדת באה שורת
    // כותרת של ישות משפטית (dei_LegalEntityAxis) — ומשם הדוחות של חברות הבת. רק המאוחדת היא שלנו (Dominion: ההשקעות
    // ההוניות של 2023–2025 הושלמו מהשורה של Virginia Electric — ‏$10.3B במקום ‏$12.6B)
    if (tr[1] === 'rh') { if (/defref_dei_LegalEntityAxis/.test(tr[2])) break; head = strip(tr[2]).slice(0, 120); continue; }
    const body = tr[2], tag = (/defref_([A-Za-z0-9-]+)_([A-Za-z0-9_]+)/.exec(body) || []);
    if (!tag[2]) continue;
    const lab = /<td class="pl(?: [^"]*)?"[\s\S]*?<\/td>/.exec(body); // גם "pl custom" — שורה בתגית פרטית של החברה
    // תא עם מאפיינים נוספים (<td colspan="2" class="nump"> — SAP) הוא עדיין תא של ערך; תאי הערות שוליים (fn) — לא
    const v = [...body.matchAll(/<td\b[^>]*\bclass="(?:nump|num|text)"[^>]*>([\s\S]*?)<\/td>/g)].map((x) => num(x[1]));
    if (!v.some((x) => x != null)) continue;
    const row = { ns: tag[1], tag: tag[2], label: lab ? strip(lab[0]) : '', total: /u$/.test(tr[1]), v };
    if (head) row.h = head;
    rows.push(row);
  }
  return { title, cols, scale, rows };
}

/* ערך של שורה, בקנה המידה הנכון: למניה — כמו שהוא; מניות — לפי "shares in"; השאר — לפי "$ in" */
const PER_SH = /PerShare|Per(Basic|Diluted)(And(Basic|Diluted))?Share|PerOutstandingLimitedPartnershipUnit/;
/* עמודה במטבע אחר ממטבע הדיווח (עמודת המרה) — לא משווים אליה */
const colOk = (c, cur) => !c.cur || !cur || c.cur === cur;
const SHARES = /Shares(Outstanding|Issued)?$|NumberOfShares|SharesOutstanding/;
function rowVals(st, row) {
  const ps = PER_SH.test(row.tag), sh = !ps && SHARES.test(row.tag);
  return row.v.map((x, i) => {
    if (x == null) return null;
    const f = ps ? 1 : sh ? st.scale.sh : (st.scale.cols && st.scale.cols[i] != null ? st.scale.cols[i] : st.scale.cur);
    return Math.round(x * f * 1e4) / 1e4;
  });
}

/* הפערים בצד ההתחייבויות של מאזן (גל 13 בבדיקת העומק, F51): לכל עמודה — "סך התחייבויות שוטפות" פחות השורות שמעליו (מהסך
   הקודם), והחלק הלא שוטף: "סך התחייבויות לא שוטפות" פחות השורות שמעליו, או "סך התחייבויות" פחות השוטפות והשורות שביניהן.
   פער = שורות שהמאזן סופר אבל לא הדפיס בגוף הדוח (Caterpillar ו־AES ב־10-Q: החוב מודפס אחרי "סך התחייבויות והון", לפי מגזר).
   {a0, stop, lc, cur:[…], nc:[…]|null} / null (בלי סך נכסים או סך התחייבויות שוטפות) */
function liabGaps(st) {
  const rows = st && st.rows; if (!rows || !st.cols) return null;
  const a0 = rows.findIndex((r) => r.tag === 'Assets');
  let stop = rows.findIndex((r) => r.tag === 'LiabilitiesAndStockholdersEquity'); if (stop < 0) stop = rows.length;
  const lc = rows.findIndex((r, i) => i > a0 && i < stop && r.tag === 'LiabilitiesCurrent');
  if (a0 < 0 || lc < 0) return null;
  const isT = (r) => r.total || /^total\b/i.test(r.label || '');
  const seg = (lo, hi) => {
    let from = lo; for (let k = lo + 1; k < hi; k++) if (isT(rows[k])) from = k;
    return { from, s: st.cols.map((c, ci) => { let t = 0; for (let k = from + 1; k < hi; k++) { const x = rowVals(st, rows[k])[ci]; if (x != null) t += x; } return t; }) };
  };
  const vLc = rowVals(st, rows[lc]), c = seg(a0, lc);
  const cur = st.cols.map((x, ci) => (vLc[ci] == null ? null : vLc[ci] - c.s[ci]));
  let nc = null;
  const ln = rows.findIndex((r, i) => i > lc && i < stop && r.tag === 'LiabilitiesNoncurrent');
  const lt = rows.findIndex((r, i) => i > lc && i < stop && r.tag === 'Liabilities');
  if (ln > 0) { const g = seg(lc, ln), v = rowVals(st, rows[ln]); nc = st.cols.map((x, ci) => (v[ci] == null ? null : v[ci] - g.s[ci])); }
  else if (lt > 0) { const g = seg(lc, lt), v = rowVals(st, rows[lt]); if (g.from === lc) nc = st.cols.map((x, ci) => (v[ci] == null || vLc[ci] == null ? null : v[ci] - vLc[ci] - g.s[ci])); }
  return { a0, stop, lc, cur, nc };
}

module.exports = { pickStatements, parseR, rowVals, colOk, isoDate, num, liabGaps };

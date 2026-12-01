#!/usr/bin/env node
/* בונה את סט הזהב (ibkr-proxy/lib/golden.json) — שכבה 4 בבקרת הדיוק של מנתח החברות.
   המקור: הדוח השנתי האחרון של כל חברה כפי שהודפס (דפי R של EDGAR), והשורה נבחרת לפי **הכותרת שהחברה כתבה**
   ("Total revenues", "Net income", "Total assets"…) — לא לפי התגיות, כך שזו בדיקה בלתי תלויה של בחירת התגיות שלנו.
   מדפיס טבלה לבדיקה בעין; כותב רק עם --write. אחרי שנכתב — הסט קפוא: fund-audit.js נכשל כשמספר בו זז.
   שימוש: node tools/fund-golden.js [--syms A,B] [--write]
   שלב 4 בבדיקת העומק (1/12/2026, ‏docs/fund-deep-audit.md §7): ‏--q — גם ה־10-Q האחרון (עמודות של 3 חודשים: הכנסות, רווח נקי,
   רווח למניה; וסך הנכסים בסוף הרבעון) → שדה q ליד v; ‏--add — **הוספה בלבד**: חברה חדשה נכנסת שלמה, ובחברה קיימת רק q ושנים
   שאין בסט. ערך קיים לא משתנה (הסט קפוא). ‏--write בלי --add בונה הכל מחדש — רק בהחלטה מפורשת. */
const fs = require('fs');
const path = require('path');
const F = require('../ibkr-proxy/lib/fundamentals.js');
const SF = require('../ibkr-proxy/lib/secface.js');

// 30 חברות מכל הענפים (טכנולוגיה, פיננסים, צריכה, תעשייה, אנרגיה, בריאות, תקשורת, נדל״ן) — כולל המקרים הקשים שנמצאו
const DEF = 'AAPL,MSFT,GOOGL,AMZN,META,NVDA,MA,V,JPM,AXP,BAC,BRK-B,PG,KO,MCD,WMT,COST,NKE,CAT,GE,BA,XOM,CVX,JNJ,PFE,UNH,T,VZ,O,ADBE';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const syms = arg('syms', DEF).split(',');

// כותרות שורה (מהדוח עצמו) → מדד. הראשונה שמתאימה בדוח הנכון. סדר = עדיפות.
const LABELS = {
  rev: ['is', [/^total (net )?revenues?(,? net of interest expense)?$/i, /^revenues?,? net$/i, /^net revenues?$/i, /^total net sales$/i, /^net sales$/i,
    /^total (net )?operating revenues?$/i, /^net operating revenues?$/i, /^total revenues and other income$/i, /^total sales and revenues$/i, /^sales to customers$/i,
    /^(total )?revenues?$/i, /^total net revenue$/i, /^operating revenues?$/i,
    // Deere: "Net sales and revenues"; Ford: "Total revenues (Note 4)" (שלב 4)
    /^(total )?net sales and revenues$/i, /^total revenues \(note \d+\)$/i,
    // ריט עם שורת הכנסות אחת בלי סך (VMRK/EQR: ‏"Rental income" ואחריה ההוצאות; גל 13) — רק כשהיא השורה הראשונה בדוח
    /^rental income$/i], (r, i) => i === 0 || !/^rental income$/i.test(r.label.trim())],
  // לבעלי המניות של החברה (לא זכויות מיעוט, לא "לבעלי המניות הרגילות" אחרי דיבידנד בכורה); ואם אין — השורה הכללית
  ni: ['is', [/^(consolidated )?net (income|earnings)(\s*\/?\s*\(?loss\)?)? attributable to (?!.*(noncontrolling|common|non-controlling))[a-z .,&'’-]+$/i,
    /^profit attributable to common (stock|share)holders$/i, /^net (income|earnings) attributable to [a-z .,&'’-]+ common (share|stock)holders$/i,
    /^(consolidated )?net (income|earnings)( \(loss\)|\/\(loss\))?$/i, /^profit( \(loss\))?$/i]],
  // רווח למניה מדולל — רק שורה שהיא באמת "למניה" (התגית רק ליחידות), והכותרת אומרת diluted
  eps: ['is', [/diluted/i], (r) => /PerShare|PerDilutedShare/.test(r.tag) && !/Continuing|Discontinued/.test(r.tag)],
  // כשהכותרת לא אומרת "diluted" (Pfizer, Verizon) — השורה שהתגית שלה מדוללת; ושם רק לבדוק שהיא "למניה"
  eps2: ['is', [/./], (r) => r.tag === 'EarningsPerShareDiluted'],
  ocf: ['cf', [/^net cash (provided|generated) (by|from)( \(used (in|for)\))?( \/ \(used in\))? operating activities$/i, /^net cash (provided by|from) \(used (in|for)\) operating activities$/i,
    /^net cash \((used in|used for)\)\/?provided by operating activities$/i, /^net cash (\(used in\)\/provided by|provided\/\(used\) by|provided by \/ \(used in\)|provided by\/\(used in\)) operating activities$/i,
    /^net cash flows? (provided by |from )operating activities$/i, /^cash (generated|provided) by operating activities$/i, /^cash flows from operating activities$/i,
    /^total operating activities$/i, /^cash provided( \(used\))? by operations$/i, /^net cash from operations$/i, /^cash from \(used for\) operating activities$/i, /^net cash provided by \(used for\) operating activities$/i]],
  // AMT ו־TSM: שורת סך הנכסים כתובה "TOTAL" — רק בתגית Assets (שלב 4, 1/12/2026)
  ta: ['bs', [/^total assets$/i, /^total$/i], (r) => r.tag === 'Assets' || !/^total$/i.test(r.label.trim())],
};

/* "Net income" שנבחר לפי הכותרת הוא לפעמים הרווח הכולל (ProfitLoss — כולל זכויות מיעוט), כשהשורה לבעלי המניות כתובה בנוסח שאין
   בתבניות ("Earnings attributable to AEP common shareholders", ‏American Tower). אז — השורה לבעלי המניות של החברה באותו דוח (1/12/2026) */
function niParent(k, S, row) {
  if (k !== 'ni' || row.tag !== 'ProfitLoss') return row;
  // AMT ו־AEP: השורה של בעלי המניות מתויגת NetIncomeLossAvailableToCommonStockholdersBasic ("…attributable to … common stockholders")
  return S.rows.find((w) => w.tag === 'NetIncomeLoss') || S.rows.find((w) => w.tag === 'NetIncomeLossAvailableToCommonStockholdersBasic' &&
    /attributable to|available to/i.test(w.label) && !/noncontrolling|non-controlling/i.test(w.label)) || row;
}

/* ה־10-Q האחרון: FilingSummary ← דפי רווח והפסד ומאזן ← אותן כותרות שורה, בעמודות של 3 חודשים (המאזן — כל עמודה) */
async function lastQ(cik, sub, H) {
  const r = sub && sub.filings && sub.filings.recent; if (!r) return null;
  const i = r.form.findIndex((f) => f === '10-Q'); if (i < 0) return null;
  const base = 'https://www.sec.gov/Archives/edgar/data/' + (+cik) + '/' + r.accessionNumber[i].replace(/-/g, '') + '/';
  const get = async (u) => { const x = await fetch(u, H); if (x.status !== 200) throw new Error('http_' + x.status); return x.text(); };
  const pick = SF.pickStatements(await get(base + 'FilingSummary.xml'));
  const q = {};
  for (const [k, [st, res, okRow]] of Object.entries(LABELS)) {
    if (!['rev', 'ni', 'eps', 'eps2', 'ta'].includes(k) || !pick[st]) continue;
    const key = k === 'eps2' ? 'eps' : k; if (q[key]) continue;
    const S = pick['_' + st] || (pick['_' + st] = SF.parseR(await get(base + pick[st])));
    if (!S || !S.rows) continue;
    const ok = okRow || (() => true), lab = (w) => w.label.replace(/\d+$/, '').replace(/\s*\((in|usd|\$)[^)]*\)\s*$/i, '').replace(/[–—]/g, '-').trim();
    let row = null;
    for (const re of res) { row = S.rows.find((w, i) => ok(w, i) && (re.test(lab(w)) || re.test(w.label))); if (row) break; }
    if (!row) continue;
    row = niParent(key, S, row);
    const vals = SF.rowVals(S, row), by = {};
    S.cols.forEach((c, j) => { if (vals[j] == null || (st !== 'bs' && c.months !== 3) || by[c.end] != null) return; by[c.end] = /^eps/.test(key) ? vals[j] : Math.round(vals[j]); });
    if (Object.keys(by).length) q[key] = by;
  }
  return { acc: r.accessionNumber[i], filed: r.filingDate[i], q };
}

(async () => {
  const map = await F.cikMap(), out = {}, H = { headers: { 'User-Agent': process.env.SEC_UA || 'TheSnowball/1.0 data@thesnowball.app' } };
  for (const sym of syms) {
    const cik = map.get(F.secSym(sym));
    if (!cik) { console.log(sym, 'אין CIK'); continue; }
    const sub = await (await fetch('https://data.sec.gov/submissions/CIK' + cik + '.json', H)).json();
    let face = await F.secFace(cik, sub);
    if (!face && F.CIK_PREV[cik]) face = await F.secFace(F.CIK_PREV[cik], await (await fetch('https://data.sec.gov/submissions/CIK' + F.CIK_PREV[cik] + '.json', H)).json());
    if (!face) { console.log(sym, 'אין דוח'); continue; }
    const v = {}, lines = [];
    for (const [k, [st, res]] of Object.entries(LABELS)) {
      const S = face[st]; if (!S) continue;
      let row = null;
      const okRow = LABELS[k][2] || (() => true), lab = (r) => r.label.replace(/\d+$/, '').replace(/\s*\((in|usd|\$)[^)]*\)\s*$/i, '').replace(/[–—]/g, '-').trim();
      for (const re of res) { row = S.rows.find((r, i) => okRow(r, i) && (re.test(lab(r)) || re.test(r.label))); if (row) break; }
      if (!row) { lines.push(`  ${k}: לא נמצאה שורה`); continue; }
      row = niParent(k, S, row);
      const vals = SF.rowVals(S, row), byYear = {};
      // העמודה הראשונה לכל תאריך גוברת: ב־20-F מודפסת אחריה עמודת "המרה לנוחות" במטבע אחר (Alibaba — יואן ואז דולר; 1/12/2026)
      S.cols.forEach((c, i) => { if (vals[i] == null || (st !== 'bs' && c.months != null && c.months !== 12) || byYear[c.end] != null) return; byYear[c.end] = /^eps/.test(k) ? vals[i] : Math.round(vals[i]); });
      const key = k === 'eps2' ? 'eps' : k;
      if (key === 'eps' && v.eps) continue;
      if (Object.keys(byYear).length) { v[key] = byYear; lines.push(`  ${k}: "${row.label}" [${row.tag}] ${JSON.stringify(byYear)}`); }
    }
    out[sym] = { acc: face.acc, filed: face.filed, form: face.form, v };
    console.log(sym, face.form, face.filed); console.log(lines.join('\n'));
    if (process.argv.includes('--q')) {
      const qf = await lastQ(cik, sub, H);
      if (qf && Object.keys(qf.q).length) { out[sym].q = qf.q; out[sym].qacc = qf.acc; out[sym].qfiled = qf.filed; console.log('  10-Q', qf.filed, JSON.stringify(qf.q)); }
      else console.log('  10-Q: לא נמצא דוח');
    }
    await new Promise((z) => setTimeout(z, 250));
  }
  if (process.argv.includes('--add')) {
    const p = path.join(__dirname, '../ibkr-proxy/lib/golden.json'), G = JSON.parse(fs.readFileSync(p, 'utf8'));
    let nAdd = 0;
    for (const [sym, c] of Object.entries(out)) {
      const g = G.companies[sym];
      if (!g) { G.companies[sym] = c; nAdd++; continue; }
      for (const [k, by] of Object.entries(c.v)) for (const [e, x] of Object.entries(by)) if (!(g.v[k] && g.v[k][e] != null)) { (g.v[k] = g.v[k] || {})[e] = x; nAdd++; }
      if (c.q && !g.q) { g.q = c.q; g.qacc = c.qacc; g.qfiled = c.qfiled; nAdd++; }
    }
    G.note += ' 1/12/2026 (בדיקת העומק, שלב 4): q — הרבעונים מה־10-Q האחרון לפי כותרת השורה, וחברות שכבה א\' שלא היו בסט; בהוספה בלבד (--add).';
    fs.writeFileSync(p, JSON.stringify(G, null, 1) + '\n');
    console.log('נוסף', nAdd, p);
  } else if (process.argv.includes('--write')) {
    const p = path.join(__dirname, '../ibkr-proxy/lib/golden.json');
    fs.writeFileSync(p, JSON.stringify({ v: 1, built: new Date().toISOString().slice(0, 10),
      note: 'סט הזהב — ערכים מהדוח השנתי כפי שהודפס, לפי כותרת השורה. נבדק בעין. tools/fund-golden.js בונה, tools/fund-audit.js בודק.', companies: out }, null, 1) + '\n');
    console.log('נכתב', p);
  }
})();

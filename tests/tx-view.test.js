/* 15/11/2026 (בקשת המשתמש): העסקאות לפי חברות ולפי שנים — החישובים הטהורים והחיווט.
   הרצה: node tests/tx-view.test.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let n = 0;
const ok = (cond, name) => { n++; assert(cond, name); console.log('ok -', name); };
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

const store = {};
function elStub() {
  return { value: '', textContent: '', innerHTML: '', classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, appendChild() {},
    insertBefore() {}, removeChild() {}, firstChild: null, dataset: {}, style: {}, setAttribute() {}, querySelectorAll: () => [], querySelector: () => null };
}
const els = {};
const sandbox = {
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  document: { addEventListener() {}, getElementById: (id) => (els[id] || (els[id] = elStub())), querySelectorAll: () => [], createElement: () => elStub() },
  window: {}, navigator: {}, location: { reload() {} }, AbortController, setTimeout, clearTimeout, console,
  fetch: async () => { throw new Error('אין רשת בטסט'); },
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'taxil.js'), 'utf8'), sandbox, { filename: 'taxil.js' });
vm.runInContext(app + '\n;globalThis.__t = { txUnify, txYearsOf, txTotals, txCompanies, txRunning, txReturn, txReturnHTML, txReturnFifo, txCapital, txAmt, txQty, renderTrades, TX_UI, POSITIONS, txDivTotals, txDivQty, txDivEmptyKind, txCoTabsHTML, txDivRowHTML, txCompanyHTML, txYearHTML, txDivEmptyHTML, txDivRows, divQtyAt, calcDivRows, divhPut, divhGet, divLastPay, divhTried, txDivTilesHTML, _txDivPut: (r) => { _txDiv = { d: 1, m: new Map(), rows: r }; } };', sandbox, { filename: 'app.js' });
const T = sandbox.__t;

// --- איחוד: IBKR + ידני, מהחדשה לישנה, צד/כמות/עמלה מוחלטים ---
const ib = [
  { symbol: 'AAPL', date: '2026-11-10', time: '09:45:00', side: 'SELL', qty: -10, price: 228.1, commission: -1, currency: 'USD', tradeId: '9', acct: 'U1' },
  { symbol: 'AAPL', date: '2025-06-10', side: 'BUY', qty: 20, price: 195.5, commission: -1, currency: 'USD', tradeId: '3' },
  { symbol: '', date: '2026-01-01', side: 'BUY', qty: 1, price: 1 },
];
const man = [
  { id: 'm1', sym: 'aapl', date: '2026-04-02', side: 'BUY', qty: 5, price: 198, fee: 1 },
  { id: 'm2', sym: 'LUMI.TA', date: '2024-03-04', side: 'BUY', qty: 100, price: 30, fee: 0 },
];
const rows = T.txUnify(ib, man, (s) => s === 'LUMI.TA');
ok(rows.length === 4, 'איחוד: בלי סימבול ריק');
ok(rows.map((r) => r.date).join(',') === '2026-11-10,2026-04-02,2025-06-10,2024-03-04', 'איחוד: מהחדשה לישנה, משני המקורות');
ok(rows[0].src === 'ibkr' && rows[0].side === 'SELL' && rows[0].qty === 10 && rows[0].fee === 1 && rows[0].time === '09:45' && rows[0].acct === 'U1', 'IBKR: צד, כמות ועמלה מוחלטות, שעה, חשבון');
ok(rows[1].src === 'manual' && rows[1].sym === 'AAPL' && rows[1].id === 'm1' && rows[1].cur === 'USD', 'ידני: סימבול באותיות גדולות, מזהה, מטבע');
ok(rows[3].cur === 'ILS' && rows[3].shadow === true && rows[1].shadow === false, 'ת״א בשקלים; ידנית שלא נספרת מסומנת');

// --- שנים וחברות ---
const ys = T.txYearsOf(rows);
ok(ys.map((x) => x.y + ':' + x.n).join(',') === '2026:2,2025:1,2024:1', 'שנים: מהחדשה, עם מונה');
const cos = T.txCompanies(rows);
ok(cos.length === 2 && cos[0].sym === 'AAPL' && cos[0].rows.length === 3 && cos[0].last === '2026-11-10', 'חברות: לפי העסקה האחרונה, כל העסקאות שלה');

// --- סכומים לפי מטבע ---
const tt = T.txTotals(rows);
ok(tt.nb === 3 && tt.ns === 1 && tt.syms.size === 2, 'סכומים: מונה קניות/מכירות/חברות');
ok(Math.abs(tt.buy.USD - (20 * 195.5 + 5 * 198)) < 1e-6 && tt.buy.ILS === 3000 && Math.abs(tt.sell.USD - 2281) < 1e-6 && tt.fee.USD === 3, 'סכומים: לפי מטבע');
ok(T.txAmt({ USD: 12480.4, ILS: 3000 }) === '$12,480 · ₪3,000' && T.txAmt({}) === '—' && T.txAmt({ USD: 1.5 }, 2) === '$1.50', 'txAmt: דולר ראשון, ריק = מקף');
ok(T.txQty(1500) === '1,500' && T.txQty(1.23456) === '1.2346', 'txQty: מפריד אלפים, שבר עד 4 ספרות');

// --- האחזקה אחרי כל עסקה: מעוגנת להיום, הולכת אחורה ---
const aapl = cos[0].rows;   // מכירה 10, קנייה 5, קנייה 20
const run = T.txRunning(aapl, 15);
ok(run && run.join(',') === '15,25,20', 'אחרי: 15 היום → 25 לפני המכירה → 20 לפני הקנייה של 5');
ok(T.txRunning(aapl, 0) === null, 'אחזקה שלילית איפשהו (חסרה היסטוריה) — לא מציגים');
ok(T.txRunning([{ side: 'BUY', qty: 5, shadow: true }, { side: 'BUY', qty: 3 }], 3).join(',') === ',3', 'ידנית שלא נספרת — בלי ערך ובלי השפעה');

// --- רינדור בלי DOM לא נופל, בשתי התצוגות ---
T.renderTrades();
T.TX_UI.v = 'yr'; T.renderTrades(); T.TX_UI.v = 'co';
ok(true, 'renderTrades רץ בלי DOM בשתי התצוגות');

// --- התשואה הכוללת על מניה: מאז הקנייה הראשונה, כולל מה שנמכר ---
const R = (side, qty, price, fee, date, extra) => Object.assign({ sym: 'HE', side, qty, price, fee, cur: 'USD', feeCur: 'USD', date }, extra || {});
const sold = [R('SELL', 241, 12.18, 5, '2025-08-22'), R('BUY', 74, 10.07, 5, '2024-09-25'), R('BUY', 152, 9.81, 5, '2024-05-01'), R('BUY', 15, 9.5, 5, '2024-02-01')];
const rs = T.txReturn(sold, 0, null);
const buys = 74 * 10.07 + 152 * 9.81 + 15 * 9.5 + 15, sells = 241 * 12.18 - 5;
ok(rs && Math.abs(rs.pl - (sells - buys)) < 1e-9 && rs.from === '2024-02-01' && !rs.open, 'נמכרה כולה: תמורה − קניות − עמלות, מאז הקנייה הראשונה');
// 18/12/2026: האחוז מול שיא הכסף שיצא מהכיס. בלי מכירת ביניים הוא בדיוק סך הקניות
ok(Math.abs(rs.cap - buys) < 1e-9 && Math.abs(rs.pct - (sells - buys) / buys * 100) < 1e-9, 'רק קניות ואז מכירה — שיא הכסף מהכיס = סך הקניות');
const part = [R('SELL', 10, 30, 1, '2026-01-01'), R('BUY', 30, 20, 1, '2025-01-01')];
const rp = T.txReturn(part, 20, 25);
ok(rp && Math.abs(rp.pl - (299 + 500 - 601)) < 1e-9 && rp.open, 'חלק נמכר: כולל שווי האחזקה היום במחיר הנוכחי');
ok(Math.abs(rp.cap - 601) < 1e-9 && Math.abs(rp.pct - 198 / 601 * 100) < 1e-9, 'המכירה שאחרי הקנייה לא מקטינה את השיא שכבר נרשם');
ok(T.txReturn(part, 25, 25) === null, 'היסטוריה חסרה (הכמות נטו ≠ האחזקה) — לא מציגים');
ok(T.txReturn(part, 20, null) === null, 'אחזקה בלי מחיר — לא מציגים');
ok(T.txReturn([R('BUY', 1, 10, 0, '2025-01-01'), R('BUY', 1, 10, 0, '2025-02-01', { cur: 'ILS', feeCur: 'ILS' })], 2, 10) === null, 'כמה מטבעות — לא מציגים');
ok(T.txReturn([R('BUY', 5, 10, 0, '2025-01-01'), R('BUY', 5, 10, 0, '2025-02-01', { shadow: true })], 5, 12).pl === 10, 'עסקה ידנית שלא נספרת — מחוץ לחישוב');
ok(/class="tx-g">\+\$100 · \+25\.0%/.test(T.txReturnHTML({ pl: 100, pct: 25, cur: 'USD', from: '2024-01-01' })) &&
  /class="tx-l">−\$50 · −10\.0%/.test(T.txReturnHTML({ pl: -50, pct: -10, cur: 'USD', from: '2024-01-01' })) && T.txReturnHTML(null) === '', 'התצוגה: סימן וצבע לפי רווח/הפסד');
const rd = T.txReturn(part, 20, 25, { USD: 12, ILS: 99 });
ok(rd && Math.abs(rd.pl - (299 + 500 + 12 - 601)) < 1e-9 && rd.div === 12, 'דיבידנדים נטו — רק במטבע העסקאות, בלי המרה');
ok(/כולל דיבידנדים/.test(T.txReturnHTML({ pl: 1, pct: 1, cur: 'USD', from: '2024-01-01', div: 3 })), 'התצוגה: "כולל דיבידנדים" כשיש');
ok(/function txDivs\(\)[\s\S]{0,1400}tiDividends\(cash, null\)[\s\S]{0,300}r\.gross\)[\s\S]{0,40}r\.wh\)/.test(app) && !/function txDivs\(\)[\s\S]{0,1600}(grossIls|whIls)/.test(app), 'דיבידנדים ממנוע המס — בסכום המקורי (דולר), לא בשקלים');
ok(/txReturnHTML\(txReturnOf\(c\.sym, all, held,/.test(app), 'בכרטיס החברה — מכל העסקאות, לא רק מהשנה שנבחרה');

// --- 18/12/2026: שיא הכסף שיצא מהכיס — המכנה של התשואה ---
const C = (side, qty, price, date) => ({ sym: 'HE', side, qty, price, fee: 0, cur: 'USD', feeCur: 'USD', date });
// המבחן שהפיל את המכנה הישן ביותר (סך הקניות): מכירה וקנייה מיד באותו מחיר לא משנות כלום בפועל
const base = [C('BUY', 100, 10, '2025-01-01')];
const churn = base.concat([C('SELL', 100, 12, '2025-07-01'), C('BUY', 100, 12, '2025-07-01')]);
const rb = T.txReturn(base, 100, 15), rc = T.txReturn(churn, 100, 15);
ok(Math.abs(rb.pl - rc.pl) < 1e-9 && Math.abs(rb.pct - rc.pct) < 1e-9, 'מכירה וקנייה מיד באותו מחיר — לא משנות את הרווח ולא את האחוז');
ok(Math.abs(rc.pl / rc.cost * 100 - rc.pct) > 10, 'סך הקניות היה נותן אחוז אחר לגמרי באותו מצב');
ok(Math.abs(rc.cap - 1000) < 1e-9 && Math.abs(rc.cost - 2200) < 1e-9, 'כסף שחזר ממכירה והושקע מחדש נספר פעם אחת: שיא 1,000, אף שסך הקניות 2,200');
// המבחן שהפיל את Modified Dietz, שהיה כאן אחריו: הוא מודד קצב לתקופה ומניח תשואה אחידה בזמן, ולכן
// כסף שנכנס בסוף מתורגם לאחוז אדיר. התוצאה יצאה מחוץ לתחום האפשרי, ‎−449%‎ על הפסד של 60%
const late = [C('BUY', 10, 10, '2025-01-01'), C('BUY', 1000, 10, '2025-11-16')];
const rl = T.txReturn(late, 1010, 4);
ok(Math.abs(rl.cap - 10100) < 1e-9 && Math.abs(rl.pct + 60) < 1e-9, 'קנייה גדולה בסוף התקופה וירידה של 60% — ‎−60%‎, לא מספר תלוי־זמן');
// הגבול: אי אפשר להפסיד יותר ממה שהוצאת מהכיס, בשום צירוף עסקאות
const wipe = [C('BUY', 100, 10, '2025-01-01'), C('SELL', 100, 0.0001, '2025-12-01')];
const dbl = [C('BUY', 10, 10, '2025-01-01'), C('SELL', 10, 100, '2025-03-01'), C('BUY', 100, 10, '2025-04-01'), C('SELL', 100, 0.0001, '2025-12-01')];
for (const [nm, rows] of [['נמחקה', wipe], ['הכפילה, הושקעה מחדש ונמחקה', dbl], ['קנייה מאוחרת', late], ['סחר חוזר', churn]]) {
  const h = rows.reduce((a, r) => a + (r.side === 'BUY' ? r.qty : -r.qty), 0);
  const rr = T.txReturn(rows, h, h > 0 ? 4 : null);
  ok(rr.pct >= -100.0001, 'לעולם לא פחות מ־‎−100%‎ (' + nm + '): ' + rr.pct.toFixed(1) + '%');
}
ok(Math.abs(T.txReturn(dbl, 0, null).pct + 100) < 0.01, 'הכניס 100, יצא עם אפס — ‎−100%‎ בדיוק, גם אחרי רווח ממומש שהושקע מחדש');
ok(Math.abs(T.txCapital([C('BUY', 10, 10, '2025-01-01')]) - 100) < 1e-9, 'קנייה אחת שמוחזקת — השיא הוא הקנייה כולה');
// הסדר בתוך היום לא ידוע (אותה דקה) ואינו משנה — העסקאות מקובצות לתזרים אחד
const day2 = [C('SELL', 100, 12, '2025-07-01'), C('BUY', 100, 12, '2025-07-01')];
ok(T.txCapital(base.concat(day2)) === T.txCapital(base.concat(day2.slice().reverse())), 'מכירה וקנייה באותה דקה — אותו שיא בשני הסדרים');
ok(Math.abs(T.txCapital([C('BUY', 10, 10, '2025-01-01'), C('SELL', 10, 12, '2025-01-01')]) - 100) < 1e-9, 'קנייה ומכירה באותו יום ברווח — הכסף יצא מהכיס לשעות, והוא המכנה');
ok(T.txCapital([]) === null && T.txCapital(null) === null, 'בלי עסקאות — null (ואז המכנה הוא סך הקניות)');
ok(T.txCapital([C('BUY', 10, 10, '2025-01-01'), Object.assign(C('BUY', 5, 10, '2025-02-01'), { shadow: true })]) === 100, 'עסקה ידנית שלא נספרת — מחוץ לשיא');
// תקופה "ריקה" אחרי מכירה מלאה לא משנה דבר — המכנה אינו תלוי בזמן כלל
const done = [C('BUY', 100, 10, '2025-01-01'), C('SELL', 100, 11, '2025-07-01')];
const rdn = T.txReturn(done, 0, null);
ok(Math.abs(rdn.cap - 1000) < 1e-9 && Math.abs(rdn.pct - 10) < 1e-9, 'נמכרה כולה ברווח 10% — ‎+10%‎, לא יותר ולא פחות');
// הסדר בתוך היום מוגבל: אי אפשר למכור מניה שאין לך. מכירה שמכוסה באחזקה של תחילת היום לא דורשת כסף
// חדש; מכירה שאינה מכוסה חייבת לבוא אחרי הקנייה שמימנה אותה. בלי ההבחנה הזאת, קנייה ומכירה באותו יום
// בלי אחזקה קודמת החזירו null, ואז נפלו לסך הקניות — שנכשל במבחן פעולת הסרק
ok(Math.abs(T.txCapital([C('BUY', 100, 10, '2025-03-05'), C('SELL', 50, 30, '2025-03-05')]) - 1000) < 1e-9, 'קנייה ומכירה באותו יום בלי אחזקה קודמת — הקנייה קדמה, והכסף שלה עמד בסיכון');
ok(Math.abs(T.txCapital(base.concat([C('SELL', 100, 12, '2025-07-01'), C('BUY', 60, 12, '2025-07-01')])) - 1000) < 1e-9, 'מכירה מכוסה וקנייה קטנה ממנה באותו יום — לא מוסיפות לשיא');

// ⭐ 18/12/2026: מבחן התכונות על תרחישים אקראיים. לא "מה התקן אומר" אלא מה חייב להתקיים בכל מקרה.
// המכנים שנפסלו נכשלו כאן באלפי תרחישים (סך הקניות בפעולת סרק; Modified Dietz גם מתחת ל־‎−100%‎).
{
  let seed = 20261218, bad = [];
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const day = (n) => new Date(Date.UTC(2024, 0, 1 + n)).toISOString().slice(0, 10);
  const capOf = (rows) => T.txCapital(rows) || rows.reduce((a, r) => a + (r.side === 'BUY' ? r.qty * r.price : 0), 0);
  const pctOf = (rows, px) => {
    const h = rows.reduce((a, r) => a + (r.side === 'BUY' ? r.qty : -r.qty), 0);
    const pl = rows.reduce((a, r) => a + (r.side === 'SELL' ? r.qty * r.price : -r.qty * r.price), 0) + h * px;
    return { h, pct: pl / capOf(rows) * 100, pl };
  };
  for (let i = 0; i < 1500; i++) {
    const rows = []; let h = 0, d = 0;
    for (let k = 0, n = 1 + Math.floor(rnd() * 7); k < n; k++) {
      d += [0, 0, 1, Math.floor(rnd() * 200)][Math.floor(rnd() * 4)];
      const p = Math.round(rnd() * 50000) / 100 + 0.01;
      if (h > 0 && rnd() < 0.5) { const q = 1 + Math.floor(rnd() * h); rows.push(C('SELL', q, p, day(d))); h -= q; }
      else { const q = 1 + Math.floor(rnd() * 400); rows.push(C('BUY', q, p, day(d))); h += q; }
    }
    const px = Math.round(rnd() * 50000) / 100 + 0.01, a = pctOf(rows, px);
    if (a.pct < -100.0001) bad.push('תחום ‎≥−100%‎: ' + a.pct.toFixed(0) + '%');          // אי אפשר להפסיד יותר ממה שהוצאת
    if (Math.abs(pctOf(rows.map((r) => Object.assign({}, r, { qty: r.qty * 3 })), px).pct - a.pct) > 0.01) bad.push('סקלביליות');
    if (Math.abs(pctOf(rows.slice().reverse(), px).pct - a.pct) > 0.01) bad.push('סדר תוך־יומי');
    if (a.h > 0) {
      const dn = day(d + 7), idle = rows.concat([C('SELL', a.h, px, dn), C('BUY', a.h, px, dn)]);
      if (Math.abs(pctOf(idle, px).pct - a.pct) > 0.01) bad.push('פעולת סרק: ' + a.pct.toFixed(1) + '% → ' + pctOf(idle, px).pct.toFixed(1) + '%');
      if (pctOf(rows, px * 1.1).pct < a.pct - 1e-6) bad.push('מונוטוניות במחיר');
    }
    if (Math.abs(a.pl) > 1e-6 && (a.pl > 0) !== (a.pct > 0)) bad.push('סימן');
    if (bad.length) break;
  }
  ok(!bad.length, '1,500 תרחישים אקראיים: תחום ‎≥−100%‎, פעולת סרק, סקלביליות, סדר תוך־יומי, מונוטוניות וסימן' + (bad.length ? ' — ' + bad[0] : ''));
}
ok(/function txRetFor\(sym\)[\s\S]{0,300}txReturnOf\(sym, rows, txHeld\(sym\)/.test(app) && /kvHTML\(t\('kvTotRet'\)/.test(app), 'כרטיס המניה: שורת התשואה הכוללת מאותו חישוב');

// 18/12/2026: שלושת המספרים ברצף — שניהם יחד או אף אחד, כך שהרשת היא 6 או 8 אריחים ולעולם לא 7
// (שורה אחרונה עם אריח בודד). ורק כשבאמת נמכר: בלי מכירה "תשואה כוללת" = רווח/הפסד פחות העמלות.
{
  const blk = (app.match(/const rows = \(txRowsBySym\(\)\.get\(sym\)[\s\S]{0,2200}?kvHTML\(t\('kvTotRet'\)[^\n]*\n/) || [''])[0];
  ok(/r\.side === 'SELL'\)\) return ''/.test(blk), 'כרטיס המניה: בלי מכירות — אין ממומש ואין תשואה כוללת');
  ok(/tot === null \|\| m\.gl === null\) return ''/.test(blk), 'כרטיס המניה: בלי מחיר — שניהם יורדים יחד, לא 7 אריחים');
  ok(blk.indexOf("kvHTML(t('kvRealized')") >= 0 && blk.indexOf("kvHTML(t('kvRealized')") < blk.indexOf("kvHTML(t('kvTotRet')"),
    'כרטיס המניה: רווח ממומש לפני תשואה כוללת — רווח/הפסד + ממומש = כולל בסדר הקריאה');
  ok(!/Math\.abs\(rz\) > 0\.005 \?/.test(blk), 'כרטיס המניה: הממומש אינו מותנה בגודלו — אחרת 7 אריחים');
}
// המשקל עולה לשורה הראשונה: "כמה יש לי" (מניות·ממוצע·שווי·משקל), ואז "איך אני עומד" (רווח/הפסד·ממומש·כולל·ATH)
{
  const g = (app.match(/function kvGridHTML\(p, m\)[\s\S]*?\n\}/) || [''])[0];
  const at = (k) => g.indexOf(k);
  ok(at("t('kvWeight')") > at("t('kvShares')") && at("t('kvWeight')") < at("t('kvAvg')"),
    'כרטיס המניה: מניות · משקל בתיק · מחיר ממוצע · שווי — סדר השורה הראשונה');
  ok(at("t('kvValue')") < at("t('kvGL')") && at("t('kvGL')") < at("t('kvRealized')"),
    'כרטיס המניה: השורה השנייה פותחת ברווח/הפסד');
  // 18/12/2026: נמדד בדפדפן — אריח בלי שורת אחוז ("רווח ממומש") כבר ממורכז: מרכז הערך 33px,
  // מרכז התיבה 33px, והכותרת והערך באותו גובה בדיוק כמו בשכנים. justify-content: center היה
  // מוריד אותו 8.7px מתחת למרכז ושובר את היישור — לכן התיבות נשארות flex-start, כמו שהיו.
  const css2 = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  ok(!/:not\(:has\(\.v2\)\) \{ justify-content: center/.test(css2),
    'אריח בלי שורת אחוז — נשאר מיושר לשכניו (המרכוז הוציא אותו מהמרכז)');
  // 18/12/2026: ובמקום להזיז אותו — השורה השלישית מתמלאת במספר המכירות, כך שארבע התיבות
  // בשורה זהות במבנה והנתון נשאר על אותו פיקסל כמו שכניו.
  {
    const blk = (app.match(/const ns = rows\.filter[\s\S]{0,400}?kvHTML\(t\('kvTotRet'\)/) || [''])[0];
    ok(/x\.side === 'SELL'\)\.length/.test(blk), 'רווח ממומש: מספר המכירות נספר מהעסקאות');
    ok(/ns === 1 \? t\('kvFromSell'\) : t\('kvFromSells'\)/.test(blk), 'רווח ממומש: לשון יחיד למכירה אחת');
  }
}
// הקווים המפרידים נגזרים מ־3 עמודות; ב־4 הם נופלים באמצע השורה — ולכן מוגדרים מחדש
{
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const has8 = ':has(.kv:nth-child(8))';
  ok(css.includes(has8 + ' { grid-template-columns: repeat(4, 1fr); }'), 'הרשת: שמונה אריחים ב־4 עמודות = שתי שורות');
  ok(css.includes(has8 + ' .kv:nth-child(4n+1)::before { display: none; }'), 'הקווים: בלי קו אנכי בתחילת כל שורה של 4');
  ok(css.includes(has8 + ' .kv:nth-child(n+4) { border-top: 0; }') && css.includes(has8 + ' .kv:nth-child(n+5) { border-top: .5px solid var(--outline); }'),
    'הקווים: הקו האופקי בין השורות — מעל החמישי, לא מעל הרביעי');
}


// --- מניה מ־IBKR: החישוב במנוע מרכז המס (tiFifo), רק בשדות הדולריים ---
const fx1 = () => 1;
const ibT = (o) => Object.assign({ symbol: 'HE', currency: 'USD' }, o);
const fA = sandbox.tiFifo([ibT({ date: '2024-01-02', side: 'BUY', qty: 100, price: 10, commission: -1, tradeId: '1' }),
  ibT({ date: '2024-06-02', side: 'SELL', qty: -40, price: 15, commission: -1, tradeId: '2' })], fx1, {});
const ra = T.txReturnFifo(fA, 'HE', 60, 12, { USD: 5 });
// עלות 1001; מכירה: 599 − 400.4 = 198.6; פתוח: 60×12 − 600.6 = 119.4; דיבידנד 5
ok(ra && Math.abs(ra.pl - (198.6 + 119.4 + 5)) < 1e-6 && Math.abs(ra.pct - ra.pl / 1001 * 100) < 1e-9 && ra.from === '2024-01-02', 'מנוע המס: ממומש + לא־ממומש + דיבידנד, אחוז מעלות הקניות');
const fUs = sandbox.tiFifo([ibT({ date: '2024-01-02', side: 'BUY', qty: 10, price: 10, tradeId: '1' }), ibT({ date: '2024-02-02', side: 'SELL', qty: -10, price: 12, tradeId: '2' })], () => 3.7, {});
ok(Math.abs(T.txReturnFifo(fUs, 'HE', 0, null).pl - 20) < 1e-9, 'מנוע המס: בדולרים — שער השקל לא משנה את התוצאה');
const fCa = sandbox.tiFifo([ibT({ date: '2024-01-02', side: 'BUY', qty: 10, price: 10, tradeId: '1' }), ibT({ date: '2024-01-03', side: 'BUY', qty: 10, price: 10, tradeId: '7' }),
  ibT({ date: '2024-01-03', side: 'BUY (Ca.)', qty: 10, price: 10, tradeId: '8', origTradeId: '7' })], fx1, {});
ok(T.txReturnFifo(fCa, 'HE', 10, 11) && Math.abs(T.txReturnFifo(fCa, 'HE', 10, 11).pl - 10) < 1e-9, 'מנוע המס: עסקה שבוטלה לא נספרת');
const fNo = sandbox.tiFifo([ibT({ date: '2024-02-02', side: 'SELL', qty: -10, price: 12, tradeId: '2' })], fx1, {});
ok(T.txReturnFifo(fNo, 'HE', 0, null) === null && T.txReturnFifo(fA, 'HE', 70, 12) === null && T.txReturnFifo(null, 'HE', 0, 1) === null, 'מנוע המס: היסטוריה חסרה / כמות שונה — לא מציגים');
ok(/function txFifo\(\)[\s\S]{0,500}tiFifo\(tr, \(\) => 1,/.test(app) && !/function txReturnFifo[\s\S]{0,1600}(costIls|proceedsIls|gIls|gFx)\b(?![^\n]*\*\/)/.test(app.replace(/\/\*[\s\S]*?\*\//g, '')), 'מנוע המס: בלי שדות שקליים בחישוב');

// --- חיווט וממשק ---
ok(/id="txSeg"[\s\S]{0,400}data-txv="co"[\s\S]{0,200}data-txv="yr"/.test(html) && /id="txYears"/.test(html) && /id="txSearch"/.test(html), 'HTML: בורר חברות/שנים, שנים, חיפוש');
ok(!/tradeFormHost/.test(html) && /id="addManualTradeBtn"/.test(html), 'HTML: עסקה חדשה בגיליון (בלי מארח טופס בעמוד)');
ok(/<ul id="tradeList" class="tx-list/.test(html) && !/id="tab-trades"[\s\S]{0,1500}class="back/.test(html), 'בתוך הלשונית, בלי עמוד נפרד וכפתור חזור');
ok(/function openTradeSheet\(opts\)[\s\S]{0,400}modalPush\(closeTradeSheet\)/.test(app) && /function closeTradeSheet\(\)[\s\S]{0,200}modalDone/.test(app), 'גיליון העריכה: "חזור" סוגר אותו');
ok(/data-mt="' \+ esc\(r\.id\)/.test(app) && /const ed = r\.src === 'manual'/.test(app), 'רק עסקה ידנית נלחצת לעריכה (IBKR לקריאה בלבד)');
ok(/.mt-del[\s\S]{0,200}color: var\(--loss\)/.test(css) && /\.tx-co-list \{[^}]*var\(--gl-card\)/.test(css), 'CSS: זכוכית, מחיקה באדום');
ok(!/\.tx-[\w-]+[^{}]*\{[^}]*(margin|padding)-(left|right)|\.tx-[\w-]+[^{}]*\{[^}]*text-align: (left|right)/.test(css), 'CSS: יישור לוגי בלבד');
for (const k of ['txByCo', 'txByYr', 'txAll', 'txCount', 'txCount1', 'txCos', 'txCos1', 'txShares', 'txSoldOut', 'txBuys', 'txSells', 'txFees', 'txAfter', 'txNewest', 'txOldest', 'txAddFor', 'txReturn', 'kvTotRet', 'txSince', 'txWithDiv', 'txSearchPh', 'txNoMatch', 'mtDelBtn', 'mtTotal', 'txViewAria', 'txYearAria', 'kvFromSells', 'kvFromSell', 'txTabTrades', 'txTabDivs', 'txDiv', 'txDivNet', 'txDivGrossWh', 'txDivGrossT', 'txDivWhT', 'txDivNetT', 'txDivEmptyNoneH', 'txDivEmptyManualH', 'txDivEmptyManual', 'txDivEmptyNopayH', 'txDivEmptyNopay', 'txDivEmptyNopayLast', 'txDivEmptyWaitH', 'txDivEmptyWait', 'txDivEmptyNodataH', 'txDivEmptyNodata', 'txDivGot', 'txDivCalcNote', 'txDivPays', 'txDivTotT'])
  ok((app.match(new RegExp('\\n  ' + k + ': \'', 'g')) || []).length === 2, 'מחרוזת בעברית ובאנגלית: ' + k);


/* ---------- 19/12/2026: דיבידנדים בכרטיס החברה ---------- */
{
  const dv = [
    { date: '2026-12-15', sym: 'GOOG', kind: 'dividend', cur: 'USD', gross: 12.50, wh: 3.13, per: 0.25 },
    { date: '2026-09-15', sym: 'GOOG', kind: 'dividend', cur: 'USD', gross: 8.40, wh: 2.10, per: 0.21 },
    { date: '2025-12-16', sym: 'GOOG', kind: 'dividend', cur: 'USD', gross: 6.00, wh: 1.50, per: 0.20 },
  ];
  const tt = T.txDivTotals(dv);
  ok(tt.n === 3 && Math.abs(tt.gross.USD - 26.90) < 1e-9, 'סכום הדיבידנדים: ברוטו לפי מטבע');
  ok(Math.abs(tt.wh.USD - 6.73) < 1e-9 && Math.abs(tt.net.USD - 20.17) < 1e-9, 'ניכוי במקור ונטו');
  const mix = T.txDivTotals([{ cur: 'USD', gross: 10, wh: 2.5 }, { cur: 'ILS', gross: 40, wh: 10 }]);
  ok(mix.net.USD === 7.5 && mix.net.ILS === 30, 'שני מטבעות נשארים בנפרד — בלי המרה');
  ok(T.txDivTotals([]).n === 0 && T.txDivTotals(null).n === 0, 'בלי שורות — סיכום ריק');

  ok(T.txDivQty({ gross: 12.50, per: 0.25 }) === 50, 'כמות מחושבת מברוטו חלקי הסכום למניה');
  ok(T.txDivQty({ gross: 12.50, per: 0.25, qty: 48 }) === 48, 'כמות מפורשת גוברת על החישוב');
  ok(T.txDivQty({ gross: 12.50, per: 0 }) === 0 && T.txDivQty(null) === 0, 'בלי סכום למניה — בלי כמות (ולא NaN)');

  ok(T.txDivEmptyKind([{ src: 'manual' }]) === 'manual', 'מניה ידנית בלבד — אין מקור לדיבידנדים');
  ok(T.txDivEmptyKind([]) === 'manual' && T.txDivEmptyKind(null) === 'manual', 'בלי עסקאות — אין מקור');

  const segTx = T.txCoTabsHTML('GOOG', 4, 6, true, 'tx');
  ok(/data-on="tx"/.test(segTx) && /data-txtab="dv"/.test(segTx), 'סגמנט: הטאב הפעיל מסומן ושניהם לחיצים');
  ok(/<i>6<\/i>/.test(segTx) && /data-txadd="GOOG"/.test(segTx), 'מונה הדיבידנדים וכפתור ההוספה');
  ok(!/data-txadd/.test(T.txCoTabsHTML('GOOG', 4, 6, false, 'dv')), 'בטאב הדיבידנדים אין כפתור הוספת עסקה');
  ok((T.txCoTabsHTML('ADBE', 3, 0, true, 'tx').match(/<i>/g) || []).length === 1, 'מניה בלי דיבידנדים — מונה רק לעסקאות');

  const rh = T.txDivRowHTML(dv[0]);
  ok(/\+\$9\.37/.test(rh), 'שורת דיבידנד: הסכום הראשי הוא הנטו');
  ok(/50 × \$0\.25/.test(rh), 'כמות × סכום למניה');
  ok(/\$12\.50/.test(rh) && /\$3\.13/.test(rh), 'ברוטו והמס שנוכה בשורת המשנה');
  ok(!/\+\$12\.50/.test(rh), 'הברוטו לא מוצג כסכום שהתקבל');

  const ibD = [{ symbol: 'GOOG', date: '2025-03-11', side: 'BUY', qty: 50, price: 142.9, commission: -1, currency: 'USD', tradeId: 'd1' }];
  const rD = T.txUnify(ibD, [], null);
  const cD = T.txCompanies(rD)[0];
  T._txDivPut(dv);
  T.TX_UI.coTab = 'tx';
  const hTx = T.txCompanyHTML(cD, rD, true);
  ok(/data-on="tx"/.test(hTx) && /tx-tiles/.test(hTx) && !/tx-side d/.test(hTx), 'טאב עסקאות: האריחים והעסקאות, בלי שורות דיבידנד');
  ok(!/tx-tools/.test(hTx) && /data-txsort/.test(hTx), 'שורת הכלים ירדה, המיון עבר לשורת השנה');
  T.TX_UI.coTab = 'dv';
  const hDv = T.txCompanyHTML(cD, rD, true);
  ok(/data-on="dv"/.test(hDv) && /tx-side d/.test(hDv), 'טאב דיבידנדים: שורות הדיבידנד');
  ok(/מס שנוכה/.test(hDv) && !/מכירות/.test(hDv), 'האריחים מתחלפים לברוטו/מס/נטו');
  ok((hDv.match(/tx-side d/g) || []).length === 3, 'כל שלושת התשלומים מוצגים');
  ok(/>2026</.test(hDv) && />2025</.test(hDv), 'השנים מופרדות גם בדיבידנדים');
  T._txDivPut([]);
  const hEmpty = T.txCompanyHTML(cD, rD, true);
  ok(/tx-empty/.test(hEmpty) && !/tx-tiles/.test(hEmpty), 'בלי דיבידנדים — מצב ריק מוסבר, בלי אריחים ריקים');
  ok(!/לא נמצאו|אין מידע|0 דיבידנד/.test(hEmpty), 'הניסוח לא מרמז על תקלה או על נתון חסר');
  T.TX_UI.coTab = 'tx';
}

/* ---------- 20/12/2026: דיבידנדים למניה שנוספה ידנית לפי עסקאות ---------- */
{
  const DAY = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);
  const tr = T.txUnify([], [
    { id: 'a1', sym: 'KO', date: '2025-02-10', side: 'BUY', qty: 100, price: 60 },
    { id: 'a2', sym: 'KO', date: '2026-03-20', side: 'BUY', qty: 50, price: 68 },
    { id: 'a3', sym: 'KO', date: '2026-07-01', side: 'SELL', qty: 30, price: 71 },
  ], null);

  // --- הכמות שהוחזקה ב-ex-date ---
  ok(T.divQtyAt(tr, '2025-01-01') === 0, 'לפני הקנייה הראשונה — אפס מניות');
  ok(T.divQtyAt(tr, '2025-06-01') === 100, 'אחרי הקנייה הראשונה — 100');
  ok(T.divQtyAt(tr, '2026-04-01') === 150, 'אחרי התוספת — 150');
  ok(T.divQtyAt(tr, '2026-09-01') === 120, 'אחרי המכירה החלקית — 120');
  ok(T.divQtyAt(tr, '2026-03-20') === 100, 'עסקה ביום ה-ex עצמו עוד לא מזכה');
  ok(T.divQtyAt(T.txUnify([], [{ id: 's1', sym: 'X', date: '2024-01-01', side: 'BUY', qty: 10, price: 1 }], () => true), '2026-01-01') === 0,
    'אחזקה לפי מחיר ממוצע (shadow) לא נספרת');

  // --- הצלבה עם החלוקות ---
  T.divhPut('KO', { at: Date.now(), cur: 'USD', d: [
    [DAY('2024-12-13'), 0.485],
    [DAY('2025-06-13'), 0.51],
    [DAY('2026-06-12'), 0.53],
    [DAY('2026-09-14'), 0.53],
  ] });
  const cr = T.calcDivRows('KO', tr);
  ok(cr.length === 3, 'רק חלוקות שאחרי הקנייה הראשונה');
  ok(cr[0].date === '2026-09-14' && cr[2].date === '2025-06-13', 'מהחדשה לישנה');
  ok(Math.abs(cr[2].gross - 51) < 1e-9 && cr[2].qty === 100, '100 × 0.51 = 51');
  ok(Math.abs(cr[1].gross - 79.5) < 1e-9 && cr[1].qty === 150, '150 × 0.53 = 79.5');
  ok(Math.abs(cr[0].gross - 63.6) < 1e-9 && cr[0].qty === 120, 'אחרי המכירה: 120 × 0.53');
  ok(cr.every((r) => r.src === 'calc' && r.wh === 0 && r.kind === 'dividend'), 'מסומן כמחושב, בלי מס (לא ידוע לנו)');
  ok(/התקבל/.test(T.txDivRowHTML(cr[0])) && !/נטו/.test(T.txDivRowHTML(cr[0])), 'בלי ניכוי במקור — "התקבל", לא "נטו"');
  ok(/נטו/.test(T.txDivRowHTML({ date: '2026-01-01', cur: 'USD', gross: 10, wh: 2.5, per: 0.1, qty: 100, src: 'ibkr' })),
    'עם ניכוי במקור — "נטו", כמו קודם');

  // --- האריחים: בלי ניכוי במקור, שניים במקום שלושה ---
  const t2 = T.txDivTilesHTML(T.txDivTotals(cr));
  ok(/tx-tiles two/.test(t2) && /תשלומים/.test(t2) && !/מס שנוכה/.test(t2), 'בלי מס — שני אריחים, בלי אריח מס ריק');
  const t3 = T.txDivTilesHTML(T.txDivTotals([{ cur: 'USD', gross: 10, wh: 2.5 }]));
  ok(!/tx-tiles two/.test(t3) && /מס שנוכה/.test(t3), 'עם מס — שלושה אריחים כרגיל');

  // --- ההערה: פעם אחת מתחת לאריחים, לא תווית בכל שורה ---
  T._txDivPut([]);
  T.TX_UI.coTab = 'dv';
  T.POSITIONS.length = 0;
  T.POSITIONS.push({ sym: 'KO', shares: 120, avg: 63.2, src: 'manual', fromTrades: true });
  const hKo = T.txCompanyHTML({ sym: 'KO', rows: tr, last: tr[0].date }, tr, true);
  ok((hKo.match(/tx-note/g) || []).length === 1, 'הערת "מחושב מהעסקאות" מופיעה פעם אחת');
  ok(/מס שנוכה בפועל אינו כלול/.test(hKo), 'ההערה אומרת במפורש שהמס לא כלול');
  ok((hKo.match(/tx-side d/g) || []).length === 3, 'שלוש שורות דיבידנד מחושבות');
  T.TX_UI.coTab = 'tx';

  // --- סיכום השנה: אריח דיבידנדים רק כשהיו ---
  const y26 = tr.filter((r) => r.date.slice(0, 4) === '2026');
  const hY = T.txYearHTML('2026', y26, false, tr);
  ok(/tx-kv four/.test(hY) && /דיבידנדים/.test(hY), 'שנה עם דיבידנדים — אריח רביעי');
  const y25 = T.txUnify([], [{ id: 'z1', sym: 'ZZZ', date: '2025-05-05', side: 'BUY', qty: 1, price: 1 }], null);
  ok(!/tx-kv four/.test(T.txYearHTML('2025', y25, false, y25)), 'בלי דיבידנדים — שלושה מספרים כמו קודם');

  // --- עסקאות של IBKR: לא מחשבים, IBKR הוא המקור ---
  const trIb = T.txUnify([{ symbol: 'KO', date: '2025-02-10', side: 'BUY', qty: 100, price: 60, currency: 'USD', tradeId: 'x1' }], [], null);
  T._txDivPut([]);
  ok(T.txDivRows('KO', trIb).length === 0, 'מניה מ-IBKR: אין המצאה של דיבידנדים');
  ok(T.txDivRows('KO', tr).length === 3, 'מניה ידנית: השורות המחושבות');
  T._txDivPut([{ kind: 'dividend', sym: 'KO', date: '2026-06-12', cur: 'USD', gross: 79.5, wh: 19.88, per: 0.53, qty: 150, src: 'ibkr' }]);
  ok(T.txDivRows('KO', tr).length === 1 && T.txDivRows('KO', tr)[0].src === 'ibkr', 'יש תשלום אמיתי — הוא גובר על החישוב');
  T._txDivPut([]);

  // --- ארבעת מצבי "אין דיבידנדים" ---
  T.divhPut('ADBE', { at: Date.now(), cur: 'USD', d: [[DAY('2005-03-24'), 0.0065]] });
  ok(T.txDivEmptyKind(tr, 'ADBE') === 'nopay', 'חילקה רק לפני שנים — "לא מחלקת"');
  ok(/03\/2005/.test(T.txDivEmptyHTML('ADBE', tr)), 'ומציינים מתי הייתה החלוקה האחרונה');
  T.divhPut('BRK-B', { at: Date.now(), cur: 'USD', d: [] });
  ok(T.txDivEmptyKind(tr, 'BRK-B') === 'nopay', 'בלי חלוקות בכלל — "לא מחלקת"');
  ok(!/החלוקה האחרונה/.test(T.txDivEmptyHTML('BRK-B', tr)), 'חברה שמעולם לא חילקה — בלי תאריך חלוקה');
  const trNew = T.txUnify([], [{ id: 'n1', sym: 'KO', date: '2026-12-01', side: 'BUY', qty: 10, price: 70 }], null);
  ok(T.txDivEmptyKind(trNew, 'KO') === 'none', 'מחלקת אבל נקנתה אחרי החלוקה — "טרם התקבל"');
  const trAvg = T.txUnify([], [{ id: 'g1', sym: 'KO', date: '2025-01-01', side: 'BUY', qty: 10, price: 60 }], () => true);
  ok(T.txDivEmptyKind(trAvg, 'KO') === 'manual', 'מחיר ממוצע — אין לנו ממה לחשב');
  ok(T.txDivEmptyKind([{ src: 'ibkr', date: '2025-01-01' }], 'KO') === 'none', 'IBKR כיסה את התקופה — "לא התקבל"');

  // --- הנתון לא נטען עדיין / כשל רשת ---
  T.divhPut('NEW1', { at: Date.now() });
  ok(T.divhGet('NEW1') === null && T.divhTried('NEW1'), 'כשל הבאה אינו "אין חלוקות"');
  ok(T.txDivEmptyKind(tr, 'NEW1') === 'nodata', 'כשל רשת למניה עם עסקאות — "לא הצלחנו לבדוק", לא "מחיר ממוצע"');
  ok(/לא הצלחנו/.test(T.txDivEmptyHTML('NEW1', tr)) && !/מחיר ממוצע/.test(T.txDivEmptyHTML('NEW1', tr)), 'הטקסט לא מאשים את ההזנה');
  ok(T.txDivEmptyKind(tr, 'NOPE2') === 'wait', 'לפני שהגיע נתון — "בודק"');
  ok(T.divLastPay('BRK-B') === '' && T.divLastPay('ADBE') === '2005-03-24' && T.divLastPay('NOPE2') === null, 'divLastPay: ריק / תאריך / null');

  // --- מטמון ישן לא משמש ---
  T.divhPut('OLD1', { at: Date.now() - 48 * 3600 * 1000, cur: 'USD', d: [[DAY('2026-06-12'), 0.5]] });
  ok(T.divhGet('OLD1') === null, 'נתון בן יומיים — לא טרי, יובא שוב');
}

/* 21/12/2026 (בקשת המשתמש — "למה ל־SNXX יש רק 6 אריחים במקום 8"): רשת אריחי כרטיס המניה.
   "רווח ממומש" ו"תשואה כוללת" מופיעים בכל מניה שבאמת נמכר בה משהו — גם כשהחישוב שלנו לא יכול
   (מכירה של מניות שנקנו לפני תחילת היסטוריית הדוחות, או פעולה תאגידית בלי מנות): אז נופלים לרווח
   הממומש ש־IBKR עצמו חישב. 6 אריחים נשארים רק כשבאמת אין מכירה או כשאין מאיפה לדעת. */
{
  const run = (c) => vm.runInContext(c, sandbox);
  const setIb = (d) => run('localStorage.setItem(ibkrCfgKey(), ' + JSON.stringify(JSON.stringify({ data: d })) + ')');
  const reset = () => run(`POSITIONS.length = 0; DB.manualTrades = []; state.quotes = {}; state.hist = {}; state.fx = 3.3;
    state.currency = 'USD'; DB.cash = { usd: 0, ils: 0 }; DB.source = 'ibkr';
    _txSymRows = { d: null, man: null, n: -1, m: null }; _txFifo = { d: null, f: null }; _txDiv = { d: null, m: null, rows: null };`);
  const keys = (sym) => {
    const h = vm.runInContext(`kvGridHTML(POSITIONS.find((x) => x.sym === '${sym}'), metrics('${sym}'))`, sandbox);
    return [...h.matchAll(/<div class="k">([\s\S]*?)<\/div>/g)].map((x) => x[1]);
  };
  const val = (sym, k) => {
    const h = vm.runInContext(`kvGridHTML(POSITIONS.find((x) => x.sym === '${sym}'), metrics('${sym}'))`, sandbox);
    const m = h.match(new RegExp('<div class="k">' + k + '</div><div class="v[^"]*">([\\s\\S]*?)</div>'));
    return m ? m[1].replace(/[\u2066-\u2069]/g, '') : null;
  };
  const SELL = { symbol: 'TST', date: '2026-03-05', side: 'SELL', qty: 40, price: 15, commission: 1, currency: 'USD', tradeId: '2', conid: '9', assetCategory: 'STK' };
  const BUY = { symbol: 'TST', date: '2026-01-05', side: 'BUY', qty: 100, price: 10, commission: 1, currency: 'USD', tradeId: '1', conid: '9', assetCategory: 'STK' };
  const hold = (n, avg) => run(`POSITIONS.push({ sym: 'TST', name: 'T', shares: ${n}, avg: ${avg} }); state.quotes = { TST: { close: 12 } };`);

  // --- בלי מכירה: 6 אריחים (מכוון — "תשואה כוללת" הייתה כמעט זהה ל"רווח/הפסד") ---
  reset(); setIb({ trades: [BUY], positions: [], cashTransactions: [], taxEvents: [] }); hold(100, 10.01);
  ok(keys('TST').length === 6 && !keys('TST').includes('רווח ממומש'), 'בלי מכירה — 6 אריחים');

  // --- מכירה והיסטוריה מלאה: 8, עם אחוז ---
  reset(); setIb({ trades: [SELL, BUY], positions: [], cashTransactions: [], taxEvents: [] }); hold(60, 10.01);
  ok(keys('TST').length === 8 && keys('TST').indexOf('רווח ממומש') === 5 && keys('TST').indexOf('תשואה כוללת') === 6,
    'מכירה והיסטוריה מלאה — 8 אריחים בסדר הנכון');

  // --- מכירה של מניות שנקנו לפני תחילת היסטוריית הדוחות (noLots): פעם 6, עכשיו 8 מ־IBKR ---
  reset(); setIb({ trades: [Object.assign({}, SELL, { realized: 177 })], positions: [], cashTransactions: [], taxEvents: [] }); hold(60, 10);
  ok(keys('TST').length === 8, 'היסטוריה חלקית — האריחים לא נעלמים');
  ok(val('TST', 'רווח ממומש') === '+$177' && val('TST', 'תשואה כוללת') === '+$297',
    'הממומש מ־IBKR, והכולל = רווח/הפסד ‎$120‎ + ‎$177');
  ok(!/תשואה כוללת<\/div><div class="v[^"]*">[\s\S]*?<\/div><div class="v2[^"]*">[+\-−\d]/
    .test(vm.runInContext(`kvGridHTML(POSITIONS.find((x) => x.sym === 'TST'), metrics('TST'))`, sandbox)),
    'בלי אחוז — המכנה (שיא הכסף מהכיס) דורש את העסקאות שחסרות');

  // --- פעולה תאגידית בלי מנות (corpNoLots) — אותו דין ---
  reset();
  setIb({ trades: [Object.assign({}, SELL, { realized: 177 })], positions: [], cashTransactions: [],
    taxEvents: [{ k: 'ca', id: 'c1', actionId: 'c1', type: 'RS', symbol: 'TST', date: '2026-02-01', qty: -540, proceeds: 0, cur: 'USD' },
      { k: 'ca', id: 'c2', actionId: 'c1', type: 'RS', symbol: 'TST', date: '2026-02-01', qty: 54, proceeds: 0, cur: 'USD' }] });
  hold(60, 10);
  ok(keys('TST').length === 8, 'פיצול הפוך בלי מנות — האריחים לא נעלמים');

  // --- השדה fifoPnlRealized לא בשאילתת ה־Flex: לא ממציאים אפס ---
  reset(); setIb({ trades: [Object.assign({}, SELL, { realized: 0 })], positions: [], cashTransactions: [], taxEvents: [] }); hold(60, 10);
  ok(keys('TST').length === 6, 'אין נתון ממומש מ־IBKR — 6, בלי מספר שגוי');

  // --- תיק מעורב: הממומש של IBKR לבדו חסר את הצד הידני ---
  reset(); setIb({ trades: [Object.assign({}, SELL, { realized: 177 })], positions: [], cashTransactions: [], taxEvents: [] });
  run(`DB.manualTrades = [{ id: 'm1', sym: 'TST', date: '2026-02-01', side: 'BUY', qty: 5, price: 11, fee: 0 }];`);
  hold(60, 10);
  ok(keys('TST').length === 6, 'עסקאות מעורבות (IBKR + ידני) — לא נופלים ל־IBKR לבדו');

  // --- שורט: מנוע המס פוסל בכוונה, ולא עוקפים ---
  reset(); setIb({ trades: [Object.assign({}, SELL, { realized: 177, openClose: 'O' })], positions: [], cashTransactions: [], taxEvents: [] });
  hold(-40, 15);
  ok(keys('TST').length === 6, 'שורט — בלי עקיפה');

  // --- הפונקציה עצמה: מטבע אחד, שורות ידניות ומוצללות לא נספרות ---
  const R = (rows) => vm.runInContext('txIbkrRealized', sandbox)(rows);
  ok(R([{ src: 'ibkr', cur: 'USD', k: { realized: 5 } }, { src: 'ibkr', cur: 'USD', k: { realized: -2 } }]).pl === 3, 'txIbkrRealized: סכום');
  ok(R([{ src: 'ibkr', cur: 'USD', k: { realized: 5 } }, { src: 'ibkr', cur: 'EUR', k: { realized: 1 } }]) === null, 'txIbkrRealized: שני מטבעות — null');
  ok(R([{ src: 'manual', cur: 'USD', k: { realized: 5 } }]) === null, 'txIbkrRealized: עסקה ידנית לא נספרת');
  ok(R([{ src: 'ibkr', cur: 'USD', shadow: true, k: { realized: 5 } }]) === null, 'txIbkrRealized: עסקה מוצללת לא נספרת');
  ok(R([{ src: 'ibkr', cur: 'USD', k: {} }]) === null, 'txIbkrRealized: בלי השדה — null');
}

console.log('\n' + n + ' בדיקות עברו (כולל אריחי כרטיס המניה)');

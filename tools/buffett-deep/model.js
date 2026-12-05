#!/usr/bin/env node
/* בדיקת העומק של מכפיל באפט (19/11/2026, docs/buffett-pe-audit.md) — "מה המערכת מחשבת", נתון נתון.
   קורא את הצילומים של השרתון בייצור (tools/fund-deep/snap.js — snap/<SYM>.json) ומריץ עליהם את analysis.js עצמו (ב־vm, כמו
   הבדיקות): prep ← bufCalc ← bpeOf/bfpeOf/isAdj ← הערה בגיליון. לכל רבעון מ־4 הרבעונים — כל רכיב בנפרד (רחוב, GAAP, תגמול,
   מניות, מס, המדיניות וההודעה שנבחרה, הניכוי), כדי שכל ערך ייכנס ליומן האימות בשורה משלו. השורות לפי רבעון מחושבות כאן מאותן
   פונקציות (sbcPol, ctx, nowP) ונבדקות מול הסכומים של bufCalc עצמו — אי־התאמה = שגיאה (agree:false), לא "עבר".
   שימוש:
     node tools/buffett-deep/model.js --snap <dir/snap> --out <file.jsonl> [--syms A,B] [--px 1.05]
       --px — מחיר "חי" מדומה (יחס למחיר של Yahoo), לבדיקת המעבר של המכפיל הצפוי למחיר החי
   הפלט (מספרים ציבוריים) — מחוץ לריפו, בסקראצ'פד. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadAnalysis } = require('../fund-deep/snap.js');
const vm = require('node:vm');

const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true; };
const D864 = 864e5;
const num = (x) => (x == null || !isFinite(x) ? null : +x);

// הסיבה ל־null — אותו סדר בדיקות כמו ב־bufCalc (analysis.js), כדי שכל "—" יקבל סיבה מתועדת
function nullWhy(A, co) {
  if (!co || !co.q || !co.Q) return 'no-data';
  if (co.fxMix) return 'fxMix';
  if (co.fxNote) return 'fxNote';
  const n = co.q.length, L = n - 1, p = A.periodList(co, 'fy').slice(-1)[0];
  if (n < 4) return 'q<4';
  if (!p) return 'no-period';
  if (Math.abs(Date.parse(co.q[L]) - Date.parse(p.end)) > 5 * D864) return 'last-q-not-now';
  if (!A.qRun(co, L - 3, L)) return 'q-gap';
  const hist = (co.hist || []).filter((x) => x && x.q && x.a != null && isFinite(x.a));
  for (let i = L - 3; i <= L; i++) {
    const e = co.q[i];
    if (!hist.find((x) => Math.abs(Date.parse(x.q) - Date.parse(e)) <= 20 * D864)) return 'no-hist:' + e;
    const g = co.Q.eps ? co.Q.eps[i] : null, sh = co.Q.sh ? co.Q.sh[i] : null;
    if (g == null || !isFinite(g)) return 'no-gaap:' + e;
    if (!(sh > 0)) return 'no-sh:' + e;
  }
  return 'units'; // ‏'units' — עוד לא ידוע: model() שואל את bufRec (ריט בלי AFFO, סדרה מעורבת, יחידות)
}

// ההודעה שנבחרה לרבעון — sbcRel של analysis.js עצמו (החלון של 100 יום בלי הודעה על רבעון אחר, קודם ספירת האזכורים r[8], אחר כך
// האורך; בלי חלון — הקרובה ל־45 יום). כאן רק נרשם *איך* נבחרה (win/near45), כדי שכל רבעון ייכנס ליומן עם ההודעה שקבעה
function polRec(A, co, e) {
  const r = A.sbcRel(co, e);
  if (!r) return null;
  const t = Date.parse(e), d = (Date.parse(r[0]) - t) / D864;
  return { how: d > 0 && d <= 100 && !(r[7] && Math.abs(Date.parse(r[7]) - t) > 10 * D864) ? 'win' : 'near45', r };
}

function model(sb, d, mac, fx, pxk) {
  const A = sb.A;
  const q = pxk && d.price > 0 ? { close: d.price * pxk } : null;
  const co = A.indFix(A.prep(d, q, fx), mac);
  const b = A.bufCalc(co);
  const out = {
    sym: d.sym, asOf: d.asOf || null, v: d.v || null, cur: co.cur, pxCur: co.pxCur, fxNote: !!co.fxNote, fxMix: !!co.fxMix,
    pxY: num(co.pxY), px: num(co.price), fpeY: num(d.fpe), fpe: num(co.fpe), fe: num(co.fe),
    sbcX: co.sbcX || null, est1: (co.est || []).find((e) => e.p === '+1y') || null, hist: co.hist || [],
    buf: b ? JSON.parse(JSON.stringify(b)) : null, why: b ? null : nullWhy(A, co),
  };
  // אחרי הבדיקות של nullWhy (הקלט) — הסיבות שבתוך החישוב, מהעותק של bufCalc (bufRec)
  // (בסדר של bufCalc: רבעון אחרי רבעון, ובכל רבעון ריט בלי AFFO לפני הקלט — REG, ‏VMRK)
  if (!b && !/^(no-data|fxMix|fxNote|q<4|no-period|last-q-not-now|q-gap)$/.test(out.why)) { sb.__why = null; sb.bufRec(co); if (sb.__why) out.why = sb.__why; else if (out.why === 'units') out.why = 'units?'; }
  const p = A.periodList(co, 'fy').slice(-1)[0];
  out.now = p ? { kind: p.kind, end: p.end } : null;
  if (p) {
    const c = A.ctx(co, p);
    out.ttm = { eps: num(c.eps), sbc: num(c.sbc), rev: num(c.rev), t: num(c.t), pretax: num(A.raw(co, 'pretax', p)), tax: num(A.raw(co, 'tax', p)), sh: num(c.sh) };
  }
  // הערכים שבמסך (metNow — "בדיוק כמו במסך")
  out.tiles = { pe: num(A.metNow(co, 'pe')), fpe: num(A.metNow(co, 'fpe')), bpe: num(A.metNow(co, 'bpe')), bfpe: num(A.metNow(co, 'bfpe')) };
  out.isAdj = !!A.isAdj(co);
  // ההפיכה: מכפיל → מחיר → אותו מכפיל (עריכת המחיר)
  out.inv = {};
  for (const k of ['bpe', 'bfpe']) {
    const m = out.tiles[k];
    if (m > 0) { const px2 = A.pxFrom(co, k, m * 1.1); out.inv[k] = { m11: m * 1.1, px: num(px2), back: px2 ? num(px2 / (k === 'bpe' ? b.eps : b.f.eps)) : null }; }
  }
  if (!b) return out;
  // השורות לפי רבעון — מ־bufCalc עצמו (עותק מתועד של הפונקציה ב־vm, ראו bufRec): אותו קוד בדיוק, ושום שיקוף שיכול לסטות מהייצור.
  // ליד כל שורה — מה שהיומן צריך בנוסף: ההודעה שקבעה (polBy), המניות, הסכום ומקורו, Yahoo (hq)
  // B-014: מגישת 20-F/40-F — הרבעונים מההודעות ב־6-K (q6Co, החברה ה"וירטואלית" שעליה bufCalc רץ)
  const cm = b.k6 ? A.q6Co(co) : co;
  out.k6 = !!b.k6;
  const R = cm ? sb.bufRec(cm) : null;
  if (!R || !R.rows) { out.agree = false; out.why = 'rec-null'; return out; }
  const n = cm.q.length, L = n - 1, hist = (co.hist || []).filter((x) => x && x.q && x.a != null && isFinite(x.a)), rows = [];
  for (let j = 0; j < R.rows.length; j++) {
    const i = L - 3 + j, e = cm.q[i], r = R.rows[j], hq = hist.find((x) => Math.abs(Date.parse(x.q) - Date.parse(e)) <= 20 * D864);
    const pr = polRec(A, co, e), sh = cm.Q.sh[i];
    rows.push({ e, hq: hq ? { q: hq.q, a: hq.a, est: hq.e } : null, s: r.s, rep: r.rep || null, g: r.g, sbc: cm.Q.sbc ? cm.Q.sbc[i] : null, sh,
      ns: r.ns, amt: r.amv, t: r.t, ts: r.ts, as: r.as, oth: !!r.oth, sbAt: r.sb, pre: r.pre,
      so: r.so, ra: r.ra, rx: !!r.rx, amz: r.amz, pol: r.pol, adj: r.adj, ded: r.ded,
      polBy: pr ? { how: pr.how, filed: pr.r[0], ex: pr.r[1], fut: pr.r[2], n: pr.r[3], k: pr.r[8] || 0, pp: pr.r[11] ? 1 : 0 } : null });
  }
  // חברה בלי הודעות: הניכוי הוא סכום (הפער פחות ההפחתה, עד התגמול) — מחולק לרבעונים לפי התגמול, רק לתצוגה ביומן
  if (R.unk && b.ded > 0) { const cap = rows.reduce((t, r) => t + r.sbAt, 0); for (const r of rows) r.ded = cap > 0 ? b.ded * r.sbAt / cap : 0; }
  out.rows = rows;
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  const close = (x, y) => Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
  out.agree = close(sum('s'), b.st) && close(sum('g'), b.g) && close(sum('ded'), b.ded) && close(sum('sbAt'), b.sbcAt);
  // ההערה בגיליון (bufSheet)
  const same = Math.abs(b.gap) <= 0.02 * Math.max(Math.abs(b.st), 0.05);
  out.note = same ? 'anBPolGaap' : ({ ex: 'anBPolEx', in: 'anBPolIn', mix: 'anBPolMix' }[b.pol] || 'anBPolUnk');
  out.qL = cm.Q.sh[L];
  return out;
}

// bufRec — bufCalc של analysis.js עצמו, עם ארבעה תוספות רישום בלבד (בלי שינוי חישוב): השורה שומרת ns ו־amv, הלולאה שומרת את
// הניכוי ואת "מותאם" של כל רבעון, והפונקציה מחזירה גם את השורות. תיקון שלא נמצא במקור = קריסה (המקור השתנה — לעדכן כאן)
function addBufRec(sb) {
  let src = vm.runInContext('bufCalc.toString()', sb);
  const P = [
    ['function bufCalc(co) {', 'function bufRec(co) {'],
    ['rows.push({ s: st, ', 'rows.push({ ns, amv, s: st, '],
    ['    st += r.s; g += r.g;', '    r.adj = adj; r.ded = d; st += r.s; g += r.g;'],
    ['  const out = { st, g, gap: st - g,', '  const __rows = rows, __unk = unk; const out = { st, g, gap: st - g,'],
    // הסיבה ל־null מהקוד עצמו (לא שיקוף): ריט בלי AFFO לרבעון, סדרה מעורבת של Yahoo, יחידות
    ["    if (reit && !(own && rel[17] != null)) { co._bwhy = 'reit-affo'; return null; }", "    if (reit && !(own && rel[17] != null)) { co._bwhy = 'reit-affo'; globalThis.__why = 'reit-affo:' + e; return null; }"],
    ['rows.some((r) => r.pol === 1 && !eqG(r))) return null;', "rows.some((r) => r.pol === 1 && !eqG(r))) { globalThis.__why = 'mixed-street'; return null; }"],
    ['(Math.abs(st / g) > 8 || Math.abs(st / g) < 0.125)) return null;', "(Math.abs(st / g) > 8 || Math.abs(st / g) < 0.125)) { globalThis.__why = 'units'; return null; }"],
  ];
  for (const [a, b] of P) { if (src.split(a).length !== 2) throw new Error('bufRec: לא נמצא במקור: ' + a); src = src.replace(a, b); }
  // כל return out — עם השורות
  src = src.replace(/return out;\s*}\s*$/, 'return { out, rows: __rows, unk: __unk };\n}');
  if (!/rows: __rows/.test(src)) throw new Error('bufRec: לא נמצא return out בסוף');
  vm.runInContext(src + '\n;globalThis.bufRec = bufRec;', sb);
}

function main() {
  const snapDir = arg('snap'), outF = arg('out');
  if (!snapDir || !outF) { console.error('שימוש: --snap <dir> --out <file.jsonl>'); process.exit(2); }
  const sb = loadAnalysis();
  addBufRec(sb);
  const macF = path.join(snapDir, '_macro.json'), mac = fs.existsSync(macF) ? JSON.parse(fs.readFileSync(macF, 'utf8')) : null;
  const fx = +(arg('fx', 0)) || null; // כמו snap.js: שער הדולר־שקל מהאפליקציה; בלעדיו — מניה בת״א בדולרים נשארת fxMix
  let syms = arg('syms') ? String(arg('syms')).split(',') : fs.readdirSync(snapDir).filter((f) => !f.startsWith('_') && f.endsWith('.json')).map((f) => f.slice(0, -5));
  const pxk = arg('px') ? +arg('px') : null, lines = [];
  let bad = 0;
  for (const s of syms.sort()) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(snapDir, s + '.json'), 'utf8')); } catch (e) { continue; }
    if (!d || !d.ok) { lines.push(JSON.stringify({ sym: s, why: 'snap-error', err: d && d.error })); continue; }
    try { const o = model(sb, d, mac, fx, pxk); if (o.buf && !o.agree) bad++; lines.push(JSON.stringify(o)); } catch (e) { bad++; lines.push(JSON.stringify({ sym: s, why: 'model-crash', err: String(e && e.stack || e).slice(0, 400) })); }
  }
  fs.writeFileSync(outF, lines.join('\n') + '\n');
  console.log('חברות: ' + lines.length + ' · אי־התאמה/קריסה: ' + bad);
  process.exit(bad ? 1 : 0);
}

if (require.main === module) main();
module.exports = { model, nullWhy, polRec };

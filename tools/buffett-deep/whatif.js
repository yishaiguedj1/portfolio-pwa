#!/usr/bin/env node
/* בדיקת העומק של מכפיל באפט — "מה אם" לממצא: bufCalc ו־metNow על הצילום, כשערכים בהודעות שצוינו מוחלפים.
   שימוש: node tools/buffett-deep/whatif.js <snap-dir> '{"SYM":[["2026-09-30",16,null],["2026-09-30",1,true]]}'
   כל פריט: [סוף הרבעון, האינדקס ב־sbcX (r[1] ex, ‏r[2] fut, ‏r[16] ae, ‏r[17] af…), הערך]; תאריך לבד = r[16] ריק. */
const fs = require('fs'), path = require('path');
const { loadAnalysis } = require('../fund-deep/snap.js');
const sb = loadAnalysis(), A = sb.A, snap = process.argv[2], spec = JSON.parse(process.argv[3]);
const mac = fs.existsSync(path.join(snap, '_macro.json')) ? JSON.parse(fs.readFileSync(path.join(snap, '_macro.json'))) : null;
for (const [sym, qs] of Object.entries(spec)) {
  const d = JSON.parse(fs.readFileSync(path.join(snap, sym + '.json')));
  const t = () => { const co = A.indFix(A.prep(d, null, null), mac); return co; };
  const c0 = t(), b0 = A.bufCalc(c0), m0 = { bpe: A.metNow(c0, 'bpe'), bfpe: A.metNow(c0, 'bfpe') };
  const c1 = t(); let k = 0;
  for (const q of qs) { const [e, ix, v] = Array.isArray(q) ? q : [q, 16, null]; const r = A.sbcRel(c1, e); if (r) { r[ix] = v; k++; } }
  delete c1._buf;
  const b1 = A.bufCalc(c1), m1 = { bpe: A.metNow(c1, 'bpe'), bfpe: A.metNow(c1, 'bfpe') };
  const f = (x) => (x == null ? '—' : x.toFixed(2)), pc = (a, b) => (a && b ? ((a / b - 1) * 100).toFixed(1) + '%' : '');
  console.log(sym, 'n=' + k, 'eps', f(b0 && b0.eps), '→', f(b1 && b1.eps), '| bpe', f(m0.bpe), '→', f(m1.bpe), pc(m0.bpe, m1.bpe), '| bfpe', f(m0.bfpe), '→', f(m1.bfpe), pc(m0.bfpe, m1.bfpe));
}

#!/usr/bin/env node
/* ניקוי חד־פעמי של זיכרון הסדרה (sm/<uid>.json ב־R2) — בדיקת העומק של שרשרת התרגום, המלצה 2 (4/12/2026).
   כל שורה עוברת את הניקוי החדש (lib/studio.js smClean: smName / smGlHe / chKey מנורמל), שורות שהתאחדו למפתח אחד מתמזגות,
   ומגדר או כתיב סותרים מסומנים "לא ודאי".

   ברירת המחדל = --dry-run: רק קורא ומדפיס מספרים (בלי שמות דמויות, בלי מונחים, ומזהה המשתמש מוסווה).
   כתיבה — רק עם --write, ורק באישור מפורש של המשתמש:
     1. גיבוי של כל קובץ שישתנה — עותק בתוך הדלי (smbak/<חותמת>/<uid>.json, CopyObject) וגם עותק מקומי (--backup-dir,
        ברירת מחדל: תיקייה זמנית חדשה, הרשאות 600 — לא בתוך הריפו).
     2. כתיבה מותנית (If-Match על ה־ETag שנקרא): קובץ שהשתנה בינתיים (עבודה שהסתיימה / עריכה מהטלפון) — מדולג ומדווח.
   הרצה (בשרת, עם משתני R2_* של השרתון):  node tools/sm-clean.js [--write] [--backup-dir DIR] */
const fs = require('fs');
const os = require('os');
const path = require('path');
const R2 = require('../ibkr-proxy/lib/r2.js');
const S = require('../ibkr-proxy/lib/studio.js');

const mask = (uid) => String(uid).slice(0, 4) + '…';
const SUM = ['ser', 'gl', 'ch', 'drop', 'merge', 'unsure', 'renamed'];

async function run({ env = process.env, deps = { fetch: globalThis.fetch }, write = false, backupDir = '', log = console.log, stamp = '' } = {}) {
  const c = R2.config(env);
  if (!c.ok) throw new Error('חסרים משתני R2_* (מריצים בשרת)');
  const ts = stamp || new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '');
  const files = (await R2.list(c, deps, 'sm/')).filter((f) => /^sm\/[A-Za-z0-9]{6,128}\.json$/.test(f.key));
  const tot = Object.fromEntries(SUM.map((k) => [k, 0]));
  const res = { files: files.length, changed: 0, written: 0, skipped: 0, tot };
  let bdir = '';
  for (const f of files) {
    const uid = f.key.slice(3, -5);
    const g = await R2.getCond(c, deps, f.key, S.SM_READ);
    if (g.status !== 200) continue;
    let raw = null;
    try { raw = JSON.parse(g.buf.toString('utf8')); } catch (e) { log(`${mask(uid)}: JSON שבור — מדולג`); res.skipped++; continue; }
    const { doc, st } = S.smClean(raw);
    for (const k of SUM) tot[k] += st[k];
    const ch = st.drop + st.merge + st.unsure + st.renamed;
    log(`${mask(uid)}: ${st.ser} סדרות · ${st.gl} מונחים, ${st.ch} דמויות · בחוץ ${st.drop}, מוזגו ${st.merge}, "לא ודאי" ${st.unsure}, שמות קוצרו ${st.renamed}`
      + (ch ? '' : ' · בלי שינוי'));
    if (!ch) continue;
    res.changed++;
    if (!write) continue;
    if (!bdir) {
      bdir = backupDir || fs.mkdtempSync(path.join(os.tmpdir(), 'sm-backup-'));
      fs.mkdirSync(bdir, { recursive: true, mode: 0o700 });
    }
    fs.writeFileSync(path.join(bdir, uid + '.json'), g.buf, { mode: 0o600 });
    await R2.copy(c, deps, f.key, `smbak/${ts}/${uid}.json`, 'application/json');
    const put = await R2.putCond(c, deps, f.key, JSON.stringify(doc), { type: 'application/json', ifMatch: g.etag || undefined });
    if (put.status === 200) res.written++;
    else { res.skipped++; log(`${mask(uid)}: השתנה בינתיים (${put.status}) — לא נכתב; להריץ שוב`); }
  }
  log(`סה״כ: ${res.files} קבצים, ${res.changed} ישתנו · ${tot.gl} מונחים, ${tot.ch} דמויות · בחוץ ${tot.drop}, מוזגו ${tot.merge}, "לא ודאי" ${tot.unsure}, שמות קוצרו ${tot.renamed}`);
  log(write ? `נכתבו ${res.written}, דולגו ${res.skipped} · גיבוי: smbak/${ts}/ בדלי` + (bdir ? ` ו־${bdir}` : '') : 'הרצת ניסיון (--dry-run) — שום דבר לא נכתב. לכתיבה: --write (רק באישור המשתמש)');
  return res;
}

if (require.main === module) {
  const a = process.argv.slice(2), bi = a.indexOf('--backup-dir');
  run({ write: a.includes('--write'), backupDir: bi >= 0 ? a[bi + 1] : '' }).catch((e) => { console.error('✗ ' + e.message); process.exit(1); });
}
module.exports = { run };

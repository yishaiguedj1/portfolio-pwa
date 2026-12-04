#!/usr/bin/env node
/* ניקוי חד־פעמי של זיכרון הסדרה (sm/<uid>.json ב־R2) — בדיקת העומק של שרשרת התרגום, המלצה 2 (4/12/2026).
   כל שורה עוברת את הניקוי החדש (lib/studio.js smClean: smName / smGlHe / chKey מנורמל), שורות שהתאחדו למפתח אחד מתמזגות,
   ומגדר או כתיב סותרים מסומנים "לא ודאי".

   ברירת המחדל = --dry-run: רק קורא ומדפיס מספרים (בלי שמות דמויות, בלי מונחים, ומזהה המשתמש מוסווה).
   כתיבה — רק עם --write, ורק באישור מפורש של המשתמש:
     1. גיבוי של כל קובץ שישתנה — עותק בתוך הדלי (smbak/<חותמת>/<uid>.json, CopyObject) וגם עותק מקומי (--backup-dir,
        ברירת מחדל: תיקייה זמנית חדשה, הרשאות 600 — לא בתוך הריפו).
     2. כתיבה מותנית (If-Match על ה־ETag שנקרא): קובץ שהשתנה בינתיים (עבודה שהסתיימה / עריכה מהטלפון) — מדולג ומדווח.
   הרצה (בשרת, עם משתני R2_* של השרתון; או מהטלפון — פעולת המנהל smClean, אותה לוגיקה ב־lib/smclean.js):  node tools/sm-clean.js [--write] [--backup-dir DIR] */
const fs = require('fs');
const os = require('os');
const path = require('path');
const R2 = require('../ibkr-proxy/lib/r2.js');
const SMC = require('../ibkr-proxy/lib/smclean.js');   // הלוגיקה — משותפת לפעולת המנהל smClean בשרתון

async function run({ env = process.env, deps = { fetch: globalThis.fetch }, write = false, backupDir = '', log = console.log, stamp = '' } = {}) {
  const c = R2.config(env);
  if (!c.ok) throw new Error('חסרים משתני R2_* (מריצים בשרת, או "ניקוי חד־פעמי" במסך הסדרות — מנהל)');
  let bdir = '';
  const keep = (uid, buf) => {
    if (!bdir) {
      bdir = backupDir || fs.mkdtempSync(path.join(os.tmpdir(), 'sm-backup-'));
      fs.mkdirSync(bdir, { recursive: true, mode: 0o700 });
    }
    fs.writeFileSync(path.join(bdir, uid + '.json'), buf, { mode: 0o600 });
  };
  const res = await SMC.run(c, deps, { write, stamp, log, keep });
  log(write ? `נכתבו ${res.written}, דולגו ${res.skipped} · גיבוי: ${res.bak} בדלי` + (bdir ? ` ו־${bdir}` : '') : 'הרצת ניסיון (--dry-run) — שום דבר לא נכתב. לכתיבה: --write (רק באישור המשתמש)');
  return res;
}

if (require.main === module) {
  const a = process.argv.slice(2), bi = a.indexOf('--backup-dir');
  run({ write: a.includes('--write'), backupDir: bi >= 0 ? a[bi + 1] : '' }).catch((e) => { console.error('✗ ' + e.message); process.exit(1); });
}
module.exports = { run };

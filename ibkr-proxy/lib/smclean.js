/* 4/12/2026 (בדיקת העומק של שרשרת התרגום, המלצה 2): הניקוי החד־פעמי של זיכרון הסדרה (sm/<uid>.json ב־R2) — משותף לכלי
   tools/sm-clean.js ולפעולת המנהל smClean בשרתון (api/studio.js; משתני R2_* קיימים רק בשרת וב־Vercel, ולא בסשן בענן).
   כל שורה עוברת את הניקוי החדש (S.smClean). ברירת המחדל = הרצת ניסיון: קורא ומונה בלבד. הפלט — מספרים בלבד, בלי שמות
   דמויות ומונחים, ומזהה המשתמש מוסווה. write: גיבוי בדלי (smbak/<חותמת>/<uid>.json) + keep (גיבוי מקומי — רק בכלי),
   ואז כתיבה מותנית (If-Match): קובץ שהשתנה בינתיים (עבודה שהסתיימה / עריכה מהטלפון) מדולג ומדווח */
const R2 = require('./r2.js');
const S = require('./studio.js');

const mask = (uid) => String(uid).slice(0, 4) + '…';
const SUM = ['ser', 'gl', 'ch', 'drop', 'merge', 'unsure', 'renamed'];
const stampOf = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\..*$/, '');

async function run(c, deps, { write = false, stamp = '', log = () => {}, keep = null } = {}) {
  const ts = stamp || stampOf(deps.now ? deps.now() : Date.now());
  const files = (await R2.list(c, deps, 'sm/')).filter((f) => /^sm\/[A-Za-z0-9]{6,128}\.json$/.test(f.key));
  const tot = Object.fromEntries(SUM.map((k) => [k, 0]));
  const res = { files: files.length, changed: 0, written: 0, skipped: 0, tot, bak: write ? `smbak/${ts}/` : '' };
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
    if (keep) keep(uid, g.buf);
    await R2.copy(c, deps, f.key, `smbak/${ts}/${uid}.json`, 'application/json');
    const put = await R2.putCond(c, deps, f.key, JSON.stringify(doc), { type: 'application/json', ifMatch: g.etag || undefined });
    if (put.status === 200) res.written++;
    else { res.skipped++; log(`${mask(uid)}: השתנה בינתיים (${put.status}) — לא נכתב; להריץ שוב`); }
  }
  log(`סה״כ: ${res.files} קבצים, ${res.changed} ישתנו · ${tot.gl} מונחים, ${tot.ch} דמויות · בחוץ ${tot.drop}, מוזגו ${tot.merge}, "לא ודאי" ${tot.unsure}, שמות קוצרו ${tot.renamed}`);
  return res;
}

module.exports = { run, mask, SUM };

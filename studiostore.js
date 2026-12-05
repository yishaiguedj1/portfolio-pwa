/* ת4 — העלאה מהטלפון ל־Cloudflare R2 (במקום Drive), מתחדשת אחרי רענון / ניתוק / יציאה מהאפליקציה.
   הטלפון לא מחזיק שום מפתח: השרתון פותח העלאה בחלקים (Multipart) ונותן קישור חתום לכל חלק (שעה),
   והטלפון שולח כל חלק ישירות ל־R2. ב־R2 כל החלקים חוץ מהאחרון באותו גודל — השרתון קובע אותו (ps) פעם אחת להעלאה.
   "מה כבר הגיע" = השרתון שואל את R2 (ListParts) — לא סומכים על הזיכרון של הטלפון, ולא צריך לקרוא ETag מהדפדפן.
   קישור חתום שפג מחזיר 403 בלי CORS — בדפדפן זה נראה כמו שגיאת רשת (status 0), לכן אחרי כל תקלה מבקשים קישורים חדשים.
   בלי DOM: התלויות מוזרקות (api, put, sleep, now, online) — נבדק ב־node. */

export const MAX_FAILS = 12;               // תקלות רצופות בלי שום חלק שהגיע — ואז מוותרים (בלי רשת לא נספר)
export const URL_TTL_MS = 45 * 60e3;       // קישור לחלק חתום לשעה — מחדשים לפני
const backoff = (n) => Math.min(30000, 1000 * 2 ** Math.min(Math.max(n, 1) - 1, 5));
const abortErr = () => { const e = new Error('aborted'); e.name = 'AbortError'; return e; };
const isAbort = (e) => !!e && (e.name === 'AbortError' || e.code === 'aborted');
function fatal(code) { const e = new Error(code); e.code = code; e.fatal = true; return e; }

/* הגבולות של חלק n (1..N) — טהורה, זהה לחישוב בשרתון (partsCheck ב־lib/r2.js) */
export function partRange(size, ps, n) {
  const start = (n - 1) * ps;
  return { start, end: Math.min(size, start + ps) };
}
export const partCount = (size, ps) => Math.max(1, Math.ceil(size / ps));
/* כמה בייטים כבר בשרת, לפי רשימת החלקים שהגיעו */
export function doneBytes(size, ps, done) {
  let b = 0;
  for (const n of done) { const r = partRange(size, ps, n); b += r.end - r.start; }
  return b;
}

/* מזהים של R2 (כמו של Drive, כדי שהקוד שמעל לא ישתנה): תיקייה R2_<עבודה>, קובץ <תיקייה>_<12 אקראיים> */
export const R2_FOLDER_RE = /^R2_j[A-Za-z0-9_-]{20}$/;
export const R2_ID_RE = /^R2_j[A-Za-z0-9_-]{20}_[A-Za-z0-9]{12}$/;
export const isR2Folder = (f) => R2_FOLDER_RE.test(String(f || ''));
export const isR2Id = (id) => R2_ID_RE.test(String(id || ''));
export const r2JobOf = (x) => (isR2Folder(x) || isR2Id(x) ? String(x).slice(3, 24) : '');   // העבודה שהתיקייה שלה

/* העלאה של קובץ אחד. o:
     api(op, body) → JSON מהשרתון; job (העבודה שהתיקייה שלה); name
     blob, size, mime, signal, gate(), onProgress(bytes), onWait(err), onState(st)
     st — מצב שמור מהפעם הקודמת ({ id, up, ps }) כדי להמשיך את אותה העלאה
   מחזיר { id, size, name, mimeType } — כמו קובץ של Drive */
/* 29/10/2026: ארבעה חלקים במקביל (עד היום שניים) — ברשת סלולרית חיבור אחד לא ממלא את קו ההעלאה (השהיה ואיבוד חבילות) */
export const R2_CONC = 4;
/* 1/11/2026 (משימות-פתוחות ב׳ — "הכי מהר בדפדפן"): כשהדף מוסתר — 6. אחרי כדקה ברקע Chrome מקפיא את הדף, אבל חלק שכבר יצא
   עולה מהזיכרון של הדפדפן עד הסוף (Blob, לא הקוד של הדף) — יותר חלקים בדרך ברגע ההקפאה = יותר בתים שעולים במסך כבוי */
export const R2_CONC_HID = 6;
const hiddenNow = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
export const r2ConcNow = (hidden) => (hidden ? R2_CONC_HID : R2_CONC);
/* הפרוטוקול של בקשת חלק (Resource Timing: http/1.1, h2, h3) → 1/2/3, ‏0 = לא ידוע (בלי Timing-Allow-Origin הדפדפן מסתיר) */
export const protoCode = (p) => (/^h3/.test(p) ? 3 : p === 'h2' ? 2 : /^http\/1/.test(p) ? 1 : 0);
function protoOf(url) {
  try { const e = performance.getEntriesByName(url); return e.length ? String(e[e.length - 1].nextHopProtocol || '') : ''; } catch (x) { return ''; }
}
export async function r2Upload(o, env = {}) {
  const dyn = env.conc == null;   // בלי conc מפורש (הבדיקות) — לפי מצב הדף
  const E = Object.assign({ sleep: (ms) => new Promise((r) => setTimeout(r, ms)), now: () => Date.now(), online: () => true, conc: R2_CONC, proto: protoOf }, env);
  const concNow = () => (dyn ? r2ConcNow(hiddenNow()) : E.conc);
  const concMax = dyn && typeof document !== 'undefined' ? R2_CONC_HID : concNow();
  let protoSent = false;
  const size = o.size;
  let st = Object.assign({}, o.st || {});
  let done = new Set(), urls = new Map(), urlAt = 0, fails = 0;
  const live = new Map();           // חלק בדרך → כמה בייטים ממנו כבר יצאו
  const stopped = () => o.signal && o.signal.aborted;
  const report = () => { if (!o.onProgress) return; let b = doneBytes(size, st.ps, done); for (const v of live.values()) b += v; o.onProgress(Math.min(size, b)); };
  const take = (j) => {
    if (j.id && j.up && j.ps) { if (j.id !== st.id || j.up !== st.up || j.ps !== st.ps) { st = { id: j.id, up: j.up, ps: j.ps }; if (o.onState) o.onState(st); } }
    else if (j.id && j.id !== st.id) { st = Object.assign({}, st, { id: j.id }); if (o.onState) o.onState(st); }
    if (Array.isArray(j.done)) done = new Set(j.done.map(Number));
    if (j.urls && typeof j.urls === 'object') { urls = new Map(Object.entries(j.urls).map(([k, v]) => [Number(k), v])); urlAt = E.now(); }
  };
  const done1 = (j) => ({ id: j.id || st.id, size, name: (j.file && j.file.name) || o.name || '', mimeType: (j.file && j.file.mimeType) || o.mime || '' });
  const missing = () => { const out = []; for (let n = 1; n <= partCount(size, st.ps); n++) if (!done.has(n)) out.push(n); return out; };
  /* פותח / ממשיך: השרתון בודק ב־R2 מה הגיע ומחזיר קישורים לחלקים החסרים (עד כמה עשרות בכל פעם) */
  async function sync() {
    const j = await o.api(st.up ? 'r2parts' : 'r2up', st.up ? { job: o.job, id: st.id, up: st.up }
      : Object.assign({ job: o.job, id: st.id || '', size, type: o.mime || 'application/octet-stream', name: o.name || '' }, o.fp ? { fp: o.fp } : {}));   // 5/12/2026: fp — טביעת הקובץ (טיוטה בתור: אותו סרטון פעם אחת)
    if (j && j.ok) { take(j); return j; }
    const err = (j && j.error) || 'net';
    if (err === 'r2_gone' && st.up) { st = { id: st.id }; if (o.onState) o.onState(st); return sync(); }   // ההעלאה פגה / בוטלה — מחדש, אותו קובץ
    if (/^(signin|forbidden|bad_|r2_off|not_found|too_big|r2_full|draft_full)/.test(err)) throw Object.assign(fatal(err), j && j.dl ? { dl: j.dl } : {});   // draft_full — מגבלת הטיוטות (dl: כמה מתוך כמה)
    throw Object.assign(new Error(err), { code: 'net' });
  }
  async function sendPart(n) {
    const { start, end } = partRange(size, st.ps, n);
    live.set(n, 0);
    try {
      const r = await E.put(urls.get(n), o.blob.slice(start, end), {}, (b) => { live.set(n, Math.min(b, end - start)); report(); }, o.signal);
      if (r.status === 200) {
        if (!protoSent && o.onProto) { const c = protoCode(E.proto(urls.get(n))); if (c) { protoSent = true; o.onProto(c); } }
        done.add(n); urls.delete(n); return true;
      }
      if (r.status === 404) throw Object.assign(new Error('r2_gone'), { code: 'net', gone: true });
      if (r.status >= 400 && r.status < 500 && r.status !== 403 && r.status !== 408 && r.status !== 429) throw fatal('r2_http_' + r.status);
      throw Object.assign(new Error(r.stalled ? 'stalled' : 'r2_http_' + r.status), { code: r.stalled ? 'stalled' : 'net' });
    } finally { live.delete(n); report(); }
  }

  for (;;) {
    if (stopped()) throw abortErr();
    if (o.gate) await o.gate();
    try {
      if (!st.up || !urls.size || E.now() - urlAt > URL_TTL_MS) {
        const j = await sync();
        if (j.file) { if (o.onProgress) o.onProgress(size); return done1(j); }     // כבר הושלם (רענון אחרי הסיום)
      }
      report();
      const todo = missing();
      if (!todo.length) {
        const j = await o.api('r2done', { job: o.job, id: st.id, up: st.up });
        if (j && j.ok) { if (o.onProgress) o.onProgress(size); return done1(j); }
        if (j && Array.isArray(j.missing) && j.missing.length) { done = new Set([...done].filter((n) => !j.missing.includes(n))); urls.clear(); continue; }
        if (j && j.error === 'r2_gone') { st = { id: st.id }; if (o.onState) o.onState(st); urls.clear(); continue; }
        throw Object.assign(new Error((j && j.error) || 'net'), { code: 'net' });
      }
      const ready = todo.filter((n) => urls.has(n));
      if (!ready.length) throw Object.assign(new Error('r2_nourls'), { code: 'net' });   // אין קישורים לחלקים החסרים — מבקשים שוב (עם המתנה)
      /* כמה חלקים במקביל: מי שסיים לוקח את הבא */
      /* 27/10/2026 (בטלפון: ההעלאה איטית לפעמים, וההתקדמות קופצת אחורה): חלק שנכשל הפיל את Promise.all מיד, והחלק
         השני המשיך לעלות "יתום" — הסבב הבא שלח אותו שוב במקביל לעצמו (רוחב פס כפול לאותם בתים). עכשיו חלק שנכשל רק עוצר
         את החלוקה של חלקים חדשים, מחכים שהחלקים שבדרך יסתיימו, ואז מטפלים בתקלה */
      let i = 0, sent = 0, err = null;
      const worker = async (k) => {
        while (i < ready.length && !err) {
          if (stopped()) throw abortErr();
          if (k >= concNow()) { await new Promise((r) => setTimeout(r, 400)); continue; }   // מעבר ל־R2_CONC (הדף מוצג) — מחכה עד שיוסתר
          const n = ready[i++];
          try { if (await sendPart(n)) { sent++; fails = 0; } } catch (e) { if (!err) err = e; }
        }
      };
      await Promise.all(Array.from({ length: Math.min(concMax, ready.length) }, (x, k) => worker(k)));
      if (err) throw err;
      if (!sent) throw Object.assign(new Error('r2_none'), { code: 'net' });
    } catch (e) {
      if (isAbort(e) || stopped()) throw abortErr();
      if (e.fatal) throw e;
      if (e.gone && st.up) { urls.clear(); }
      if (E.online && !E.online()) fails = Math.min(fails, 3);     // בלי רשת מחכים כמה שצריך — זו לא שגיאה
      else fails++;
      if (fails > MAX_FAILS) throw e;
      urls.clear();                                                // אחרי תקלה — קישורים חדשים + "מה הגיע?" מהשרתון
      if (o.onWait) o.onWait(e);
      await E.sleep(backoff(fails || 1));
    }
  }
}

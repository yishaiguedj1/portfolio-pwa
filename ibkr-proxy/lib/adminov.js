/* מרכז הניהול — הסקירה, "מחכה לך" והתשתית (15/10/2026, סבב 3 בתוכנית; התצוגה המקדימה אושרה).
   טהור: מקבל עובדות שכבר נאספו (שרתים, גיבוי, ניטור הכתובות, GitHub, הגרסאות החיות, התאריכים) ומחזיר:
     items  — "מחכה לך": מה דורש החלטה שלך, ממוין לפי דחיפות (sev 1 = הכי דחוף). קודים בלבד — הטקסט בטלפון
     run    — "מה רץ איפה": הייצור, הניסוי, השרתים, הגיבוי, הכתובות
     sum    — משפט אחד (מספר הפריטים הדחופים) לראש המסך
   בלי פרטים אישיים: שמות שרתים (שהמנהל נתן), מספרי PR, גרסאות ותאריכים בלבד. */
'use strict';
const crypto = require('crypto');

const DAY = 86400000;
/* תאריכים שחייבים לזכור (CLAUDE.md, משימות-פתוחות.md). k = קוד; d = התאריך; warn = כמה ימים לפני מתחילים להזכיר */
const DATES = [
  { k: 'ant_key', d: '2027-01-16', warn: 30 },      // מפתח Anthropic של השרת פג
  { k: 'sec_txt', d: '2027-10-14', warn: 30 },      // security.txt פג
  { k: 'drill', d: '2027-01-14', warn: 14 },        // תרגיל חירום: הקמה מאפס בניסוי
];
const ymd = (s) => Date.parse(s + 'T00:00:00Z');
const daysTo = (s, now) => Math.ceil((ymd(s) - now) / DAY);

/* הגרסה מתוך sw.js החי ('portfolio-pwa-v427' → 427) */
function swBuild(txt) {
  const m = /CACHE_NAME = 'portfolio-pwa-v(\d{3,5})'/.exec(String(txt || ''));
  return m ? +m[1] : 0;
}

/* f = {
     now, prodBuild, stagBuild,                          // הגרסאות החיות (מ־sw.js); 0 = לא נקרא
     servers: [serverView…], backup: sysBackup/cfg, sites: { sd: 'api,invest' },
     gh: { waiting: [{id, name, sha, at}], prs: [{n, t, dep, at}], tag: 'v2.7.1' } | null
   } */
function overview(f) {
  const now = f.now || Date.now();
  const items = [];
  const gh = f.gh || null;
  // 1. פריסה שמחכה לאישור שלך — הדבר הכי דחוף (אחרת הניסוי והייצור נפרדים)
  for (const w of (gh && gh.waiting) || []) items.push({ k: 'deploy_wait', sev: 1, v: { id: w.id, at: w.at || 0 } });
  // 2. כתובת שנפלה (שתי בדיקות רצופות)
  const down = String((f.sites && f.sites.sd) || '').split(',').filter(Boolean);
  if (down.length) items.push({ k: 'site_down', sev: 1, v: { l: down } });
  // 3. שרת שכבר דיווח ונעלם
  for (const s of f.servers || []) if (s && s.seen && !s.online && !s.paused) items.push({ k: 'srv_off', sev: 1, v: { n: s.name, seen: s.seen } });
  // 4. הגיבוי אצל ספק שני — לא הצליח יותר מיומיים / שגיאה
  const bk = f.backup || null;
  if (!bk || !bk.okAt) items.push({ k: 'bk_none', sev: 2, v: {} });
  else if (now - bk.okAt > 2 * DAY) items.push({ k: 'bk_stale', sev: 2, v: { at: bk.okAt } });
  else if (bk.err) items.push({ k: 'bk_err', sev: 2, v: { e: String(bk.err).slice(0, 30) } });
  // 5. PR פתוחים — של Dependabot בנפרד (לבדוק יחד), ושל הסשנים (מחכים למיזוג)
  const prs = (gh && gh.prs) || [];
  const dep = prs.filter((p) => p.dep), own = prs.filter((p) => !p.dep);
  for (const p of own) items.push({ k: 'pr_open', sev: 2, v: { n: p.n, t: String(p.t || '').slice(0, 120), at: p.at || 0 } });
  if (dep.length) items.push({ k: 'pr_dep', sev: 3, v: { n: dep.length } });
  // 6. תאריכים שמתקרבים
  for (const x of DATES) {
    const d = daysTo(x.d, now);
    if (d <= x.warn) items.push({ k: 'date_' + x.k, sev: d <= 7 ? 2 : 3, v: { d: x.d, left: d } });
  }
  // 7. הניסוי לפני הייצור בהרבה בניות — כדאי לשחרר
  if (f.prodBuild && f.stagBuild && f.stagBuild - f.prodBuild >= 3 && !((gh && gh.waiting) || []).length) items.push({ k: 'release_due', sev: 3, v: { p: f.prodBuild, s: f.stagBuild } });
  // 8. פריט 16 (21/10/2026): ריצת מבחן מומלצת — הקוד או ההנחיות השתנו מאז הריצה האחרונה, או שעבר שבוע. רק תזכורת:
  //    שום דבר לא רץ לבד (עולה כסף — רק באישור שלך, במסך ריצת המבחן)
  const gd = goldDue(f.jobs, now);
  if (gd) items.push({ k: 'gold_due', sev: 3, v: gd });
  items.sort((a, b) => a.sev - b.sev);

  const run = [];
  run.push({ k: 'prod', ok: !!f.prodBuild, v: { b: f.prodBuild || 0, tag: (gh && gh.tag) || '' } });
  run.push({ k: 'stag', ok: !!f.stagBuild, v: { b: f.stagBuild || 0, ahead: f.prodBuild && f.stagBuild ? f.stagBuild - f.prodBuild : 0 } });
  for (const s of f.servers || []) if (s) run.push({ k: 'srv', ok: !!s.online || !!s.paused, v: { n: s.name, seen: s.seen || 0, paused: !!s.paused, jobs: s.hb && s.hb.q != null ? s.hb.q : null } });
  run.push({ k: 'backup', ok: !!(bk && bk.okAt && now - bk.okAt <= 2 * DAY && !bk.err), v: { at: (bk && bk.okAt) || 0, up: (bk && bk.up) || 0 } });
  run.push({ k: 'sites', ok: !down.length, v: { down } });
  const urgent = items.filter((x) => x.sev <= 2).length;
  const dates = DATES.map((x) => ({ k: x.k, d: x.d, left: daysTo(x.d, now) })).sort((a, b) => a.left - b.left);
  return { v: 1, at: now, sum: { urgent, all: items.length }, items, run, dates };
}

/* פריט 16: מתי כדאי ריצת מבחן על סט הזהב. ver = גרסת הסביבה (ev) או ההנחיות (pv) של העבודה האחרונה שונה מזו של הריצה
   האחרונה; wk = עבר שבוע (או אף פעם). בלי עבודת זהב / ריצה פתוחה — כלום */
const GOLD_WK = 7 * DAY;
function goldDue(jobs, now) {
  const L = (Array.isArray(jobs) ? jobs : []).filter((j) => j && j.kind === 'tr' && !j.sm);   // בלי עבודות הבדיקה (פריט 13)
  if (!L.some((j) => j.gd && j.state === 'done' && !j.gs)) return null;
  const runs = L.filter((j) => j.gs).sort((a, b) => (b.created || 0) - (a.created || 0));
  if (runs.some((j) => ['new', 'queued', 'running'].includes(j.state))) return null;
  const ver = (j) => (j && j.ev ? j.ev + '|' + JSON.stringify(j.pv || {}) : '');
  const lastRun = runs[0] || null, ranVer = ver(runs.find((j) => j.ev));
  const cur = L.filter((j) => !j.gs && j.ev).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
  if (cur && ranVer && ver(cur) !== ranVer && (cur.created || 0) > ((lastRun && lastRun.created) || 0)) return { r: 'ver', at: lastRun.created || 0 };
  if (!lastRun || now - (lastRun.created || 0) > GOLD_WK) return { r: 'wk', at: (lastRun && lastRun.created) || 0 };
  return null;
}

/* ---- AI ועלויות (15/10/2026, סבב 4 בתוכנית) ----
   aiUse/{יום} (lib/aicache.js): t = כל הקריאות, i = ניתוחי מכתבים, u_<hash> = לכל קורא — כאן רק כמה קוראים (מספר).
   f = { now, days: { 'YYYY-MM-DD': doc|null }, lim: {total,user,anon,ins}, month: { usd, users, cap }, fns: { n, max } } */
const AI_DAYS = 14;
function dayKeys(now, n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(now - i * DAY).toISOString().slice(0, 10));
  return out;
}
function aiUseDay(doc) {
  const d = doc || {};
  const u = Object.keys(d).filter((k) => /^u_/.test(k)).length;
  return { t: Math.max(0, +d.t || 0), i: Math.max(0, +d.i || 0), u };
}
function aiView(f) {
  const now = f.now || Date.now();
  const lim = f.lim || { total: 2000, user: 150, anon: 40, ins: 100 };
  const days = dayKeys(now, AI_DAYS).map((d) => Object.assign({ d }, aiUseDay(f.days && f.days[d])));
  const td = days[days.length - 1];
  const wk = days.slice(-7), pw = days.slice(-14, -7);
  const sumT = (l) => l.reduce((s, x) => s + x.t, 0);
  const peak = days.reduce((m, x) => Math.max(m, x.t), 0);
  const mo = f.month || null;
  const fns = f.fns || null;
  // אזהרות: רק מה שדורש פעולה (תקרה יומית קרובה, תקציב חודשי של Studio, פונקציות Vercel)
  const warn = [];
  if (lim.total > 0 && td.t >= 0.8 * lim.total) warn.push({ k: 'ai_day', sev: td.t >= lim.total ? 1 : 2, v: { n: td.t, m: lim.total } });
  if (lim.ins > 0 && td.i >= 0.8 * lim.ins) warn.push({ k: 'ai_ins', sev: 2, v: { n: td.i, m: lim.ins } });
  if (mo && mo.cap > 0 && mo.top >= 0.8 * mo.cap) warn.push({ k: 'st_cap', sev: 2, v: { p: Math.round(mo.top / mo.cap * 100) } });
  if (fns && fns.max && fns.n >= fns.max) warn.push({ k: 'fn_full', sev: 3, v: { n: fns.n, m: fns.max } });
  return {
    v: 1, at: now, lim, days, today: td,
    wk: { t: sumT(wk), p: sumT(pw), i: wk.reduce((s, x) => s + x.i, 0), u: Math.max(0, ...wk.map((x) => x.u)) },
    peak, pct: lim.total > 0 ? Math.round(td.t / lim.total * 1000) / 10 : 0,
    month: mo ? { usd: Math.round((mo.usd || 0) * 100) / 100, users: mo.users || 0, cap: mo.cap || 0, top: Math.round((mo.top || 0) * 100) / 100 } : null,
    fns, warn: warn.sort((a, b) => a.sev - b.sev),
  };
}


/* ---- סשנים ומשימות (15/10/2026): משימות-פתוחות.md מהריפו (ציבורי) — מה פתוח, מה בעבודה ובידי איזה סשן, מה עם תאריך.
   טהור: מקבל את הטקסט ומחזיר רשימה קצרה. בלי Markdown בפלט (רק טקסט), כל שדה חתוך */
const plain = (x) => String(x || '').replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]*)\*\*/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*>#]/g, '').replace(/\s+/g, ' ').trim();
const DATE_RE = /(?:^|[\s*~])(\d{2})\/(\d{2})\/(\d{4})/;
function tasksParse(md, now) {
  const out = [], secs = [];
  let sec = '';
  for (const ln of String(md || '').split('\n')) {
    const hm = /^##\s+(.+)$/.exec(ln);
    if (hm) { sec = plain(hm[1]).replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s*\(.*$/, '').slice(0, 40); if (!secs.includes(sec)) secs.push(sec); continue; }
    const sm = /^\s+- (.+)$/.exec(ln);
    if (sm && out.length && out[out.length - 1]._c) { const L = out[out.length - 1]; L.t = (L.t + (L._n++ ? ' · ' : ': ') + plain(sm[1])).slice(0, 120); continue; }
    const im = /^- \[( |x)\]\s+(.+)$/.exec(ln);
    if (!im || im[1] === 'x') continue;
    const body = im[2];
    const bm = /^\*\*(.+?)\*\*/.exec(body);
    const w = /‹בעבודה:\s*([^·›]+?)\s*(?:\(([^)]*)\))?\s*·\s*([^›]+)›/.exec(body);
    const onlyDate = bm && /^~?\d{2}\/\d{2}\/\d{4}$/.test(bm[1].trim());
    let t = plain(bm && !onlyDate ? bm[1] : (onlyDate ? body.slice(bm[0].length) : body).replace(/‹[^›]*›/g, '').replace(/^[\s—–-]+/, '').split(/[.(]\s/)[0]);
    const colon = !bm && /:\s*$/.test(body);
    t = t.replace(/[.:;—-]+\s*$/, '').replace(/\s*\([^)]*\)?\s*$/, '').replace(/[.:;—-]+\s*$/, '').slice(0, 90);
    const dm = DATE_RE.exec(bm ? bm[1] : body.slice(0, 40));
    const at = dm ? Date.UTC(+dm[3], +dm[2] - 1, +dm[1]) : 0;
    const id = crypto.createHash('sha1').update(sec + '|' + t).digest('hex').slice(0, 12);
    out.push({ id, s: sec, t, w: w ? { by: plain(w[1]).slice(0, 24), n: plain(w[2] || '').slice(0, 30), d: plain(w[3]).slice(0, 12) } : null,
      at, left: at && now ? Math.ceil((at - now) / DAY) : null, _c: colon, _n: 0 });
  }
  for (const x of out) { delete x._c; delete x._n; }
  return { items: out, secs: secs.map((s) => ({ s, n: out.filter((x) => x.s === s).length })).filter((x) => x.n) };
}

/* ---- האפליקציות (15/10/2026): מספרים בלבד. f = { now, counts: { users, ibkr, lib, studio, sess } (null = לא נמדד),
   cat: קטלוג הספרייה (libcat) או null, readers: מספר הקוראים שנוספו מהאפליקציה או null } */
function catStats(cat, now) {
  if (!cat || !Array.isArray(cat.books)) return null;
  const live = cat.books.filter((b) => b && !b.del);
  const by = (st) => live.filter((b) => b.st === st).length;
  const pub = live.filter((b) => b.st === 'pub');
  const fm = {};
  let bytes = 0;
  for (const b of live) for (const f of b.files || []) { fm[f.fmt || '?'] = (fm[f.fmt || '?'] || 0) + 1; bytes += +f.size || 0; }
  const hist = Array.isArray(cat.hist) ? cat.hist : [];
  return { n: live.length, pub: pub.length, draft: by('draft'), hide: by('hide'), del: cat.books.length - live.length,
    noCover: pub.filter((b) => !b.cover).length, fm, mb: Math.round(bytes / 1048576),
    at: cat.at || 0, ch7: hist.filter((h) => h && h.at >= now - 7 * DAY).length, src: (cat.cfg && cat.cfg.source) || 'drive' };
}
function appsView(f) {
  const now = f.now || Date.now();
  const c = f.counts || {};
  const num = (x) => (Number.isFinite(x) && x >= 0 ? x : null);
  return { v: 1, at: now,
    invest: { users: num(c.users), ibkr: num(c.ibkr) },
    academy: { cat: catStats(f.cat, now), readers: num(f.readers), backup: num(c.lib) },
    studio: { conn: num(c.studio) },
    shared: { sess: num(c.sess) } };
}

/* משתמשים והרשאות (15/10/2026, מסך 3 בתוכנית 5א): מי מורשה לאן. רק למנהל — כאן כן יש מיילים (זה כל העניין), אבל לא uid.
   f = { admins, acEnv (LIBRARY_READERS), acApp ([{email, at}] מ־academy/config), acErr, stEnv (STUDIO_USERS), am (sysCfg.amEm), ts (sysCfg.tsEm),
   ibEnv (IBKR_SYNC_USERS), counts: { ibkr, lib, studio } }. "*" ברשימת הקוראים = פתוח לכל מחובר (לא מייל) */
const EM_RE = /^[^\s@,;]{1,64}@[^\s@,;]{1,190}\.[a-z]{2,24}$/i;
function emList(l) { return Array.from(new Set((l || []).map((x) => String(x || '').trim().toLowerCase()).filter((x) => EM_RE.test(x)))).slice(0, 500); }
function usersView(f) {
  const c = f.counts || {};
  const num = (x) => (Number.isFinite(x) && x >= 0 ? x : null);
  const raw = (f.acEnv || []).map((x) => String(x || '').trim());
  const app = (Array.isArray(f.acApp) ? f.acApp : []).filter((x) => x && EM_RE.test(x.email)).map((x) => ({ e: String(x.email).toLowerCase(), at: +x.at || 0 }))
    .sort((a, b) => b.at - a.at).slice(0, 500);
  return { v: 1,
    admins: emList(f.admins),
    ac: { open: raw.includes('*'), env: emList(raw), app, store: f.acApp == null ? 'none' : f.acErr ? 'no_access' : 'ok', backup: num(c.lib) },
    st: { env: emList(f.stEnv), am: emList(f.am), ts: emList(f.ts), conn: num(c.studio) },
    ib: { env: emList(f.ibEnv), on: num(c.ibkr) } };
}

/* בדיקות בטלפון (15/10/2026, "אימות אחרי שינוי"): המקטע ברשימה + התשובות של המנהל (sysChecks). st: ok = עובד, no = לא עובד.
   "עובד" יורד מהרשימה הפתוחה; "לא עובד" נשאר, עם ההערה — עד שהסשן מתקן ומוחק את השורה מהקובץ */
const CHECK_SEC = /^בדיקות בטלפון/;
function checksView(tk, answers) {
  const A = answers || {};
  const all = ((tk && tk.items) || []).filter((x) => CHECK_SEC.test(x.s)).map((x) => Object.assign({ id: x.id, t: x.t }, A[x.id] ? { st: A[x.id].st, n: A[x.id].n || '', at: A[x.id].at || 0 } : {}));
  return { open: all.filter((x) => x.st !== 'ok'), done: all.filter((x) => x.st === 'ok') };
}
const noteClean = (x) => String(x || '').replace(/[\u0000-\u001f<>`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
/* ---- בדיקת מוכנות לכל המערכת (15/10/2026, Instance Scan — כל בדיקה נולדה מתקלה שכבר הייתה אצלנו).
   f = { now, cache: { host: 'cache-control' | null }, builds: { invest, academy, studio } (0 = לא נקרא),
         sess: { last: [[זמן, קוד, אפליקציה]] } | null, links: מספר החבילות ב־assetlinks | null,
         api: { main: bool, fb: bool }, sec: 'Expires' של security.txt | null }
   כל בדיקה: { k, ok, sev (1 דחוף / 2), v } — הטקסט, ו"מה עושים", בטלפון */
function readyView(f) {
  const now = f.now || Date.now();
  const out = [];
  const cache = f.cache || {};
  const bad = Object.entries(cache).filter(([, v]) => v != null && !/no-cache|no-store/.test(String(v))).map(([h]) => h);
  const miss = Object.entries(cache).filter(([, v]) => v == null).map(([h]) => h);
  out.push({ k: 'cache', sev: 1, ok: !bad.length && !miss.length, v: { bad, miss, n: Object.keys(cache).length } });
  const b = f.builds || {};
  const vals = Object.values(b).filter((x) => x > 0);
  out.push({ k: 'live', sev: 1, ok: vals.length === 3 && new Set(vals).size === 1, v: { b } });
  const api = f.api || {};
  out.push({ k: 'api', sev: 1, ok: !!api.main, v: {} });
  out.push({ k: 'fb', sev: 2, ok: !!api.fb, v: {} });
  const sl = (f.sess && f.sess.last) || null;
  const signBad = sl ? sl.filter((x) => /sign_http_40[34]/.test(String(x[1]))) : [];
  out.push({ k: 'sess', sev: 2, ok: !!sl && !signBad.length, v: { n: signBad.length, read: !!sl } });
  out.push({ k: 'links', sev: 2, ok: f.links != null && f.links >= 3, v: { n: f.links } });
  const ex = f.sec ? Date.parse(f.sec) : 0;
  const exLeft = ex ? Math.ceil((ex - now) / DAY) : null;
  out.push({ k: 'sec', sev: 2, ok: exLeft != null && exLeft > 30, v: { left: exLeft } });
  // 25/10/2026: חשבון יוטיוב ייעודי לשרת — רק כשהוגדר. נחסם = כשל (ושתי בדיקות ברצף = התראה למנהל, כמו כל כשל כאן)
  if (f.yt && f.yt.on) out.push({ k: 'yt', sev: 2, ok: f.yt.st !== 'bad', v: { sc: f.yt.sc || '', soon: !!f.yt.soon } });
  const soon = DATES.map((x) => ({ k: x.k, left: daysTo(x.d, now), warn: x.warn })).filter((x) => x.left <= x.warn);
  out.push({ k: 'dates', sev: 2, ok: !soon.length, v: { soon: soon.map((x) => ({ k: x.k, left: x.left })), next: DATES.map((x) => daysTo(x.d, now)).sort((a, c) => a - c)[0] } });
  const fails = out.filter((x) => !x.ok).sort((a, c) => a.sev - c.sev);
  return { v: 1, at: now, n: out.length, pass: out.length - fails.length, checks: [...fails, ...out.filter((x) => x.ok)] };
}

/* ההחלטה של הבדיקה המתוזמנת (טהורה): מה לשלוח לטלפון. prev = sysWatch/ready, rd = readyView, bk = sysBackup/cfg */
function watchStep(prev, rd, bk, now) {
  // כשל נחשב רק כשהוא חוזר בשתי בדיקות רצופות (שעה) — באמצע פריסה הכתובות מגישות לרגע בניות שונות
  const cur = ((rd && rd.checks) || []).filter((x) => !x.ok && x.k !== 'dates').map((x) => x.k).sort();
  const sp = (x) => String(x || '').split(',').filter(Boolean);
  const pp = sp(prev.pp), fp = sp(prev.fp);
  const conf = cur.filter((k) => pp.includes(k));
  const send = [];
  const patch = {};
  if (cur.join() !== pp.join()) patch.pp = cur.join();
  if (conf.join() !== fp.join()) { patch.fp = conf.join(); if (conf.some((k) => !fp.includes(k))) send.push('ready_fail'); }
  const day = new Date(now).toISOString().slice(0, 10);
  const stale = !bk || !bk.okAt || now - bk.okAt > 2 * DAY;
  if (stale && prev.bkd !== day) { send.push('bk_fail'); patch.bkd = day; }
  if (Object.keys(patch).length) patch.at = now;
  return { send, patch: Object.keys(patch).length ? patch : null };
}

/* נתיב הפריסה (15/10/2026, Work queues — CLAUDE.md סעיף 11): PR עם מספר בנייה בכותרת ("2.9.0 (429): …" / "(429): …") מחזיק את
   הנתיב; PR שכתוב בו "ממתין לתור אחרי #NN" — בתור אחריו. waiting = ריצת deploy שמחכה לאישור (הנתיב עוד תפוס עד שהיא ירוקה) */
const BUILD_RE = /^(?:(\d+\.\d+\.\d+)\s+)?\((\d{3,5})\)/;
function laneView(prs, waiting) {
  const own = (prs || []).filter((p) => p && !p.dep).map((p) => {
    const q = /^\s*ממתין לתור אחרי\s*#(\d+)\s*[—–:-]?\s*/.exec(String(p.t || ''));
    const t0 = String(p.t || '').slice(q ? q[0].length : 0), m = BUILD_RE.exec(t0);
    return { n: p.n, t: t0.replace(BUILD_RE, '').replace(/^[:\s]+/, '').slice(0, 90), b: m ? +m[2] : 0, rel: m && m[1] ? m[1] : '', after: q ? +q[1] : 0, at: p.at || 0 }; });
  const withB = own.filter((x) => x.b && !x.after).sort((a, c) => a.b - c.b || a.at - c.at);
  const holder = withB[0] || null;
  const queue = [...withB.slice(1), ...own.filter((x) => x.after).sort((a, c) => a.at - c.at)];
  const other = own.filter((x) => !x.b && !x.after);
  const w = (waiting || []).length;
  return { holder, queue, other, deploy: w, free: !holder && !w };
}

/* יומן פעולות (15/10/2026, מסך 6 בתוכנית 5א): כל שינוי שהמנהל עושה ממרכז הניהול נרשם ב־sysLog — מה, מי (מייל), מתי, ופרט קצר.
   סוגים רק מהקטלוג (בלי טקסט חופשי בסוג), הפרט מנוקה (noteClean, עד 120). נשמר LOG_DAYS ימים */
const LOG_KINDS = ['srv_pause', 'srv_resume', 'srv_del', 'an_on', 'an_off', 'fb_done', 'fb_del', 'mt_on', 'mt_upd', 'mt_off', 'fl_on', 'fl_off', 'am_add', 'am_del', 'ts_add', 'ts_del', 'ac_add', 'ac_del', 'ck_ok', 'ck_no', 'ck_clr', 'yt_set', 'yt_clr', 'yt_px', 'yt_pxc', 'yt_w', 'us_cap', 'us_pause', 'us_resume', 'gd_set'];   // 17/11/2026: gd_set — סוד חדש ללקוח ה־Drive של הסטודיו   // 29/10/2026: תקרה / השהיה למשתמש   // 10/12/2026: yt_px/yt_pxc — הכתובת הביתית ליוטיוב, yt_w — המסלול החינמי (WARP)
const LOG_DAYS = 90, LOG_SHOW = 200;
function logEntry(k, d, who, now) {
  if (!LOG_KINDS.includes(k)) return null;
  const w = String(who || '').trim().toLowerCase();
  return { k, d: noteClean(d).slice(0, 120), w: EM_RE.test(w) ? w : '', at: Math.floor(now) };
}
/* מה ש־adminCfg עשה, לפי ה־set ומה שהיה לפניו */
function cfgLogKind(set, before, now) {
  if (!set || typeof set !== 'object') return null;
  if (set.an && typeof set.an === 'object') return set.an.on === true ? ['an_on', set.an.t || set.an.b] : ['an_off', ''];
  if (set.mt && typeof set.mt === 'object') return set.mt.on === true ? [before && before.mtOn && (!before.mtTil || before.mtTil > now) ? 'mt_upd' : 'mt_on', set.mt.msg] : ['mt_off', ''];
  if (typeof set.flag === 'string' && typeof set.on === 'boolean') return [set.on ? 'fl_on' : 'fl_off', set.flag];
  if (typeof set.am === 'string' && typeof set.on === 'boolean') return [set.on ? 'am_add' : 'am_del', set.am.trim().toLowerCase()];
  if (typeof set.ts === 'string' && typeof set.on === 'boolean') return [set.on ? 'ts_add' : 'ts_del', set.ts.trim().toLowerCase()];
  return null;
}
function logView(list, now, me) {
  const m = String(me || '').toLowerCase();
  const items = (list || []).filter((x) => x && LOG_KINDS.includes(x.k) && +x.at > now - LOG_DAYS * DAY)
    .sort((a, b) => b.at - a.at).slice(0, LOG_SHOW)
    .map((x) => ({ k: x.k, d: noteClean(x.d).slice(0, 120), w: x.w && x.w !== m ? String(x.w) : '', at: +x.at }));
  return { items, n7: items.filter((x) => x.at > now - 7 * DAY).length, days: LOG_DAYS };
}
const logOld = (list, now) => (list || []).filter((x) => x && x.id && !(+x.at > now - LOG_DAYS * DAY)).map((x) => x.id).slice(0, 20);

/* סודות ותאריכים (15/10/2026, מסך "סודות ותאריכים" ב־5א): הקטלוג של SECURITY.md. **רק אם מוגדר — אף פעם לא ערך**, גם לא חלק ממנו.
   r: 1 = חובה (חסר = אדום), 2 = מומלץ (חסר = כתום), 3 = רשות. w: איפה הוא חי — vercel (גם השרת שלנו מקבל את אותם משתנים),
   srv (רק בשרת), gh (GitHub Secrets), worker (קובץ בשרת העובד), vault (כספת בשרתון, לכל משתמש). מה שלא נקרא מהשרתון — set: null.
   d: התאריך מ־DATES שקשור אליו. סוד חדש ב־SECURITY.md = שורה כאן */
const SECRETS = [
  { k: 'sa', w: 'vercel', r: 1, env: ['GDRIVE_SA_KEY'] },
  { k: 'vault', w: 'vercel', r: 2, env: ['IBKR_VAULT_KEY'] },
  { k: 'gd_lib', w: 'vercel', r: 1, env: ['GDRIVE_CLIENT_ID', 'GDRIVE_CLIENT_SECRET'] },
  { k: 'gd_st', w: 'vercel', r: 1, env: ['STUDIO_GDRIVE_CLIENT_ID', 'STUDIO_GDRIVE_CLIENT_SECRET'] },
  { k: 'r2', w: 'vercel', r: 1, env: ['R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] },
  { k: 'r2l', w: 'vercel', r: 3, env: ['R2L_ACCESS_KEY_ID', 'R2L_SECRET_ACCESS_KEY'] },
  { k: 'gemini', w: 'vercel', r: 2, env: ['GEMINI_API_KEY'] },
  { k: 'mistral', w: 'vercel', r: 3, env: ['MISTRAL_API_KEY'] },
  { k: 'books', w: 'vercel', r: 3, env: ['GOOGLE_BOOKS_KEY'] },
  { k: 'picker', w: 'vercel', r: 3, env: ['STUDIO_PICKER_KEY'] },
  { k: 'cron', w: 'vercel', r: 3, env: ['CRON_SECRET'] },
  { k: 'watch', w: 'vercel', r: 3, env: ['STUDIO_WATCH_SECRET'] },
  { k: 'gh', w: 'vercel', r: 3, env: ['GITHUB_TOKEN'] },
  { k: 'sess', w: 'srv', r: 3, env: ['SNB_SESSION_KEY'] },
  { k: 'ant', w: 'worker', r: 1, env: null, d: 'ant_key' },
  { k: 'apk', w: 'gh', r: 1, env: null },
  { k: 'srv_tok', w: 'worker', r: 1, env: null },
  { k: 'ibkr', w: 'vault', r: 3, env: null },
  { k: 'routine', w: 'vault', r: 3, env: null },
];
/* f = { has: (name) => bool, host: 'vercel'|'srv', now, vaults: { ibkr, routine } (מספרים או null) } */
function secretsView(f) {
  const now = f.now || Date.now();
  const has = typeof f.has === 'function' ? f.has : () => false;
  const V = f.vaults || {};
  const items = SECRETS.map((x) => {
    let set = null, part = 0;
    // srv רק כשהבקשה רצה בשרת שלנו; ב־Vercel — לא נבדק מכאן
    if (x.env && (x.w !== 'srv' || f.host === 'srv')) { part = x.env.filter((n) => has(n)).length; set = part === x.env.length; }
    const o = { k: x.k, w: x.w, r: x.r, set };
    if (set === false && part) o.part = part + '/' + x.env.length;
    if (x.w === 'vault') { const n = V[x.k]; o.n = Number.isFinite(n) && n >= 0 ? n : null; }
    if (x.d) { const dt = DATES.find((y) => y.k === x.d); if (dt) o.date = { d: dt.d, left: daysTo(dt.d, now) }; }
    o.sev = set === false ? (x.r === 1 ? 1 : x.r === 2 ? 2 : 4) : o.date && o.date.left <= 30 ? 2 : 4;
    return o;
  });
  return { v: 1, host: f.host === 'srv' ? 'srv' : 'vercel', items, bad: items.filter((x) => x.sev <= 2).length,
    dates: DATES.map((x) => ({ k: x.k, d: x.d, left: daysTo(x.d, now) })).sort((a, b) => a.left - b.left) };
}

/* סוכנים ומודלים (15/10/2026, Studio במרכז הניהול): של כל המערכת — 30 יום של עבודות התרגום מכל המשתמשים (לא רק שלי כמו במגדל).
   מצבי התרגום: מי פתוח לכולם, כמה עבודות, כמה הסתיימו, כמה עלו, ומה "הרגיל" לשעת סרטון (Routine / השרת). בלי uid ובלי שמות */
function modesView(f) {
  const now = f.now || Date.now();
  const jobs = (f.jobs || []).filter((j) => j && j.kind === 'tr' && (j.created || 0) >= now - 30 * DAY);
  const r4 = (x) => Math.round(x * 1e4) / 1e4;
  const usdOf = (j) => [].concat(Array.isArray(j.use) ? j.use : [], Array.isArray(j.use0) ? j.use0 : []).reduce((a, r) => a + (r && typeof r.usd === 'number' ? r.usd : 0), 0);
  const modes = (f.modes || []).map((m) => {
    const js = jobs.filter((j) => j.spec && j.spec.mode === m);
    const ended = js.filter((j) => j.state === 'done' || j.state === 'failed');
    const api = js.filter((j) => j.spec && j.spec.eng === 'api').length;
    return { m, pub: (f.pub || []).includes(m), def: m === f.dflt, n: js.length, ok: ended.length ? ended.filter((j) => j.state === 'done').length / ended.length : null,
      usd: r4(js.reduce((a, j) => a + usdOf(j), 0)), api, ph: (f.def || {})[m] == null ? null : f.def[m], pha: (f.defApi || {})[m] == null ? null : f.defApi[m] };
  });
  return { jobs: jobs.length, modes };
}
/* שרתים ומשאבים: כל השרתים של המערכת עם מה שהדופק מדווח (דיסק, זיכרון, עומס, בידוד, מנוע היישור, גרסה, אירועים).
   list = serverView לכל שרת; busy = { [sid]: { st, p } } — רק השלב, בלי מזהה עבודה ושם */
function serversAdmin(list, busy, now) {
  const B = busy || {};
  const out = (list || []).filter(Boolean).map((s) => {
    const hb = s.hb || {};
    const warn = [];
    if (s.ba) warn.push('auth');
    if (!s.online && s.seen && !s.paused) warn.push('down');
    if ((hb.disk != null && hb.disk >= 85) || hb.dl) warn.push('disk');
    if (hb.mem != null && hb.mem >= 90) warn.push('mem');
    if (hb.iso === 'r') warn.push('iso');
    if (hb.be) warn.push('bt');   // 2/11/2026: תור החיסכון נכשל ברצף (translator/agent.py — bt_hb)
    const b = B[s.id];
    return { id: s.id, n: s.name, online: s.online, paused: s.paused, seen: s.seen, created: s.created, warn,
      hb: { v: hb.v || '', disk: hb.disk, free: hb.free, dl: hb.dl ? 1 : 0, mem: hb.mem, load: hb.load, up: hb.up, iso: hb.iso || '', iw: hb.iw || '', al: hb.al || '',
        be: hb.be || '', bn: hb.bn || 0, bp: hb.bp || 0, bf: hb.bf || 0, bo: hb.bo || 0, ev: Array.isArray(hb.ev) ? hb.ev.slice(-8) : [],
        // 4/12/2026: mm (מודל הזיכרון, 18/11) ו־mp (סביבת הזיכרון) — כבר מסוננים ב־normHb (serverView); בלעדיהם שתי השורות
        // לא הופיעו במסך אף פעם. כל שדה שמסך השרתים ב־admin-app.js קורא חייב לעבור כאן (tests/adminov.test.js)
        mm: hb.mm || null, mp: hb.mp || null, rm: hb.rm || null },   // 12/12/2026: rm — מנהל המשאבים (normRm)
      job: b ? { st: String(b.st || '').slice(0, 24), p: typeof b.p === 'number' ? b.p : null } : null };
  }).sort((a, b) => (b.online - a.online) || (b.seen - a.seen));
  return { servers: out, online: out.filter((x) => x.online && !x.paused).length, warn: out.filter((x) => x.warn.length).length, at: now };
}

/* שימוש ומשפכים (15/10/2026): מכמה שנכנסו עד כמה שהגיעו לערך — רק מספרים קיימים (ספירות של אוספים + עבודות 30 יום).
   משפך = שלבים { k, n }; n = null כשלא נמדד. בלי מעקב חדש ובלי uid בפלט (רק ספירת uid שונים) */
function usageView(f) {
  const now = f.now || Date.now();
  const c = f.counts || {};
  const num = (x) => (Number.isFinite(x) && x >= 0 ? x : null);
  const jobs = (f.jobs || []).filter((j) => j && j.kind === 'tr');
  const uids = (l) => new Set(l.map((j) => j.uid).filter(Boolean)).size;
  const sv = num(c.studioVault), sd = num(c.studioDrive);   // חיבור ל־Claude (Routine) או ל־Drive — הגדול מבין השניים
  const wk = [3, 2, 1, 0].map((w) => { const a = now - (w + 1) * 7 * DAY, b = now - w * 7 * DAY; const l = jobs.filter((j) => j.created >= a && j.created < b); return { n: l.length, u: uids(l) }; });
  return { v: 1,
    invest: [{ k: 'acc', n: num(c.users) }, { k: 'sess', n: num(c.sessions) }, { k: 'ibkr', n: num(c.ibkrVault) }],
    academy: [{ k: 'open', n: num(c.academyUsers) }, { k: 'backup', n: num(c.driveVault) }],
    studio: [{ k: 'open', n: num(c.studioStats) }, { k: 'conn', n: sv == null && sd == null ? null : Math.max(sv || 0, sd || 0) },
      { k: 'job', n: f.jobs ? uids(jobs) : null }, { k: 'done', n: f.jobs ? uids(jobs.filter((j) => j.state === 'done')) : null }],
    jobs: f.jobs ? { n: jobs.length, done: jobs.filter((j) => j.state === 'done').length, wk } : null };
}

/* משוב ופניות (15/10/2026): מה שמשתמש שולח מההגדרות של כל אפליקציה. נשמר ב־sysFeedback — סוג מקטלוג, טקסט מנוקה, האפליקציה,
   הגרסה, סוג המכשיר והמייל (כדי שתוכל לענות; בלי uid). st: n = חדש, d = טופל */
const FB_KINDS = ['bug', 'idea', 'other'], FB_APPS = ['invest', 'academy', 'studio'];
function fbEntry(b, user, now) {
  const t = noteClean(b && b.t).slice(0, 1000);
  if (t.length < 3) return null;
  const plat = /android/i.test(String(b && b.ua || '')) ? 'android' : /iphone|ipad|mac os/i.test(String(b && b.ua || '')) ? 'apple' : /windows/i.test(String(b && b.ua || '')) ? 'windows' : 'other';
  const em = String((user && user.email) || '').trim().toLowerCase();
  return { k: FB_KINDS.includes(b.k) ? b.k : 'other', t, app: FB_APPS.includes(b.app) ? b.app : 'invest', ver: /^v\d{3,5}$/.test(String(b.ver || '')) ? b.ver : '',
    plat, em: EM_RE.test(em) ? em : '', at: Math.floor(now), st: 'n' };
}
function fbView(list) {
  const items = (list || []).filter((x) => x && x.id && x.t).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 200)
    .map((x) => ({ id: x.id, k: FB_KINDS.includes(x.k) ? x.k : 'other', t: noteClean(x.t).slice(0, 1000), app: x.app || '', ver: x.ver || '', plat: x.plat || '', em: x.em || '', at: +x.at || 0, st: x.st === 'd' ? 'd' : 'n' }));
  return { items, open: items.filter((x) => x.st === 'n').length };
}

/* גיבויים (15/10/2026 → 17/10, "מה עובר" למרכז הניהול): (1) הגיבוי היומי ל־R2 — `bk/<יום>/{fs,catalog,cat2}.json.gz`, 14 יום;
   (2) הגיבוי אצל ספק שני — Drive של המנהל (sysBackup/cfg: day, okAt, up, left, err, uid). r2 = רשימת R2.list של 'bk/' או null */
function backupsView(f) {
  const now = f.now || Date.now();
  const yday = new Date(now - DAY).toISOString().slice(0, 10);
  let r2 = null;
  if (Array.isArray(f.r2)) {
    const by = {};
    for (const it of f.r2) {
      const m = /^bk\/(\d{4}-\d{2}-\d{2})\/(fs|catalog|cat2)\.json\.gz$/.exec(String((it && it.key) || ''));
      if (!m) continue;
      const d = by[m[1]] || (by[m[1]] = { d: m[1], b: 0, fs: false, cat: false, cat2: false });
      d.b += +it.size || 0; d[m[2]] = true;
    }
    const days = Object.values(by).sort((a, b) => (a.d < b.d ? 1 : -1)).map((x) => ({ d: x.d, mb: Math.round(x.b / 1048576 * 10) / 10, fs: x.fs, cat: x.cat, cat2: x.cat2 }));
    const full = days.filter((x) => x.fs);
    r2 = { days, n: full.length, last: full.length ? full[0].d : '' };
  }
  const o = f.off;
  const off = o ? { day: String(o.day || ''), okAt: +o.okAt || 0, up: +o.up || 0, left: +o.left || 0, err: /^[a-z0-9_]{1,30}$/.test(String(o.err || '')) ? o.err : '', mine: !!(o.uid && o.uid === f.me), owner: !!o.uid } : null;
  const warn = [];
  if (r2 && !r2.n) warn.push('r2_none'); else if (r2 && r2.last < yday) warn.push('r2_stale');
  if (!off || !off.okAt) warn.push('off_none'); else if (now - off.okAt > 2 * DAY) warn.push('off_stale');
  if (off && off.err) warn.push('off_err');
  return { r2, off, warn, keep: 14 };
}

module.exports = { goldDue, GOLD_WK, backupsView, FB_KINDS, fbEntry, fbView, usageView, modesView, serversAdmin, SECRETS, secretsView, LOG_KINDS, LOG_DAYS, logEntry, cfgLogKind, logView, logOld, usersView, laneView, watchStep, readyView, checksView, noteClean, CHECK_SEC, DATES, overview, swBuild, daysTo, aiView, aiUseDay, dayKeys, AI_DAYS, tasksParse, appsView, catStats };

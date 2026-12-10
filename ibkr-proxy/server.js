'use strict';
/* השרתון כשרת HTTP רגיל (ת3 בתוכנית השרת המאוחד, 10/10/2026 — הכנה; טרם בשימוש).

   אותן פונקציות בדיוק שרצות היום ב־Vercel (api/*.js) — בלי שינוי בהן: המתאם הזה נותן להן את מה ש־Vercel נותן
   (req.body לפי Content-Type, req.query, res.status/json/send), את מגבלת הזמן של כל פונקציה מ־vercel.json, ואת
   הקרון היומי (crons ב־vercel.json). כך המעבר מ־Vercel הוא החלפת כתובת, לא שכתוב — ו־Vercel נשאר גיבוי.

   רץ בקונטיינר בלי הרשאות מאחורי השער (Caddy או Cloudflare Tunnel) — לא חשוף לאינטרנט ישירות:
     PORT (3000) · SNB_CLIENT_IP_HEADER (למשל cf-connecting-ip — הכתובת האמיתית מהשער) · SNB_CRON (הקרון — cronOn) ·
     CRON_SECRET (כמו ב־Vercel).
*/
const http = require('http');
const fs = require('fs');
const path = require('path');
const FSM = require('./lib/fsmeter');

/* הסודות של השרתון בייצור (ת3, 12/10/2026): הקמת השרת מעתיקה את משתני Vercel לשורה אחת ב־/etc/snb/app.env —
   SNB_ENV_GZ = gzip+base64 של {שם: ערך}. כך ערך עם רווח, #, $ או מירכאות עובר כמו שהוא (קובץ env של compose
   מפרש תווים כאלה), וכל הסודות נכנסים ב־32KB של Hetzner. מה שכבר מוגדר בסביבה (compose) גובר. */
const ENV_KEY_RE = /^[A-Z][A-Z0-9_]{1,60}$/;
function unpackEnv(env) {
  const raw = env.SNB_ENV_GZ;
  if (!raw) return 0;
  delete env.SNB_ENV_GZ;
  let obj;
  try { obj = JSON.parse(require('zlib').gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')); } catch (e) { return -1; }
  let n = 0;
  for (const [k, v] of Object.entries(obj || {})) {
    if (!ENV_KEY_RE.test(k) || typeof v !== 'string' || env[k] != null) continue;
    env[k] = v; n++;
  }
  return n;
}

const MAX_BODY = 4.5 * 1024 * 1024;           // כמו Vercel (4.5MB); כל פונקציה בודקת מגבלה משלה
const DEF_DURATION = 10;                       // כמו Vercel Hobby כשלא הוגדר

/* 5/11/2026 (ת3 שלב 4 — Vercel רק גיבוי): הקרונים ב־crons.json (הוצאו מ־vercel.json — Vercel כבר לא מריץ אותם).
   רצים בשרת שהוקם עם הסודות (SNB_ENV_GZ נפתח) או עם SNB_CRON=on. SNB_CRON=off הישן (= "Vercel מריץ") כבר לא עוצר —
   לכיבוי: SNB_CRON=none. כך השרת הקיים (compose עם off) מתחיל להריץ אותם בעדכון התמונה, בלי הקמה מחדש */
function cronOn(env, unpacked) {
  if (env.SNB_CRON === 'none') return false;
  return env.SNB_CRON === 'on' || unpacked > 0;
}
function loadCrons(dir) {
  try { return { crons: JSON.parse(fs.readFileSync(path.join(dir, 'crons.json'), 'utf8')).crons || [] }; } catch (e) { return { crons: [] }; }
}

function loadConfig(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'vercel.json'), 'utf8')); } catch (e) { return {}; }
}

function maxDuration(cfg, name) {
  const f = (cfg.functions || {})['api/' + name + '.js'];
  return f && f.maxDuration > 0 ? f.maxDuration : DEF_DURATION;
}

/* הוספת העזרים של Vercel ל־ServerResponse */
function decorate(res) {
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(o));
    return res;
  };
  res.send = (b) => {
    if (Buffer.isBuffer(b) || b instanceof Uint8Array) {
      if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/octet-stream');
      res.end(b);
    } else if (b && typeof b === 'object') res.json(b);
    else {
      if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(b == null ? '' : String(b));
    }
    return res;
  };
  return res;
}

/* req.body כמו ב־Vercel: JSON → אובייקט (לא תקין → המחרוזת, הפונקציות מטפלות), טקסט → מחרוזת,
   טופס → אובייקט, אחר → Buffer, בלי גוף → undefined */
function parseBody(buf, type) {
  if (!buf || !buf.length) return undefined;
  const t = String(type || '').split(';')[0].trim().toLowerCase();
  const s = () => buf.toString('utf8');
  if (t === 'application/json' || t.endsWith('+json')) { try { return JSON.parse(s()); } catch (e) { return s(); } }
  if (t.startsWith('text/')) return s();
  if (t === 'application/x-www-form-urlencoded') return Object.fromEntries(new URLSearchParams(s()));
  return buf;
}

function queryOf(url) {
  // שם פרמטר מהכתובת לא נכתב כשם שדה באובייקט (CodeQL: remote property injection) — קודם Map, ואז fromEntries
  // (יוצר שדות "רגילים" בלי setter של prototype). מפתחות מסוכנים — בכלל לא.
  const m = new Map();
  for (const [k, v] of url.searchParams) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    m.set(k, m.has(k) ? [].concat(m.get(k), v) : v);
  }
  return Object.fromEntries(m);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > MAX_BODY) { reject(Object.assign(new Error('too_large'), { code: 413 })); req.destroy(); return; }
      parts.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

/* פונקציות של השרת בלבד (לא ב־api/, ולכן Vercel לא רואה אותן — שם כבר 12 מתוך 12):
   session — החיבור המשותף (שלב 2 בתוכנית שלוש האפליקציות). העוגייה שלו עובדת רק תחת thesnowball.app,
   כלומר רק בשרת שלנו — ב־Vercel (דומיין אחר) אין לה משמעות.
   udata — התיק והספרייה דרך המסד שלנו (שלב 4 בתוכנית העצמאות מ־Firebase, 6/11/2026). ב־Vercel אין — הטלפון ממשיך ל־Firestore.
   cashflow — Cashflow, האפליקציה הרביעית (גל 1, 6/11/2026): הדוחות מרייזאפ דרך המנוע של riseup-finance (lib/cashflow/). ב־Vercel אין.
   ldbping — הודעה חתומה "שיניתי" מ־Vercel (8/11/2026): האיחוד מול היומן snbChg רץ רק אחריה (lib/ldbping.js). */
const SERVER_ONLY = { session: 'lib/session.js', udata: 'lib/udata.js', cashflow: 'lib/cashflow.js', ldbping: 'lib/ldbping.js' };

function createServer(opts = {}) {
  const dir = opts.dir || __dirname;
  const apiDir = opts.apiDir || path.join(dir, 'api');
  const cfg = opts.config || loadConfig(dir);
  const only = opts.serverOnly || (opts.dir ? {} : SERVER_ONLY);
  const names = new Set(fs.readdirSync(apiDir).filter((f) => /^[a-z0-9-]+\.js$/.test(f)).map((f) => f.slice(0, -3)));
  for (const n of Object.keys(only)) names.add(n);
  const ipHeader = String(opts.ipHeader != null ? opts.ipHeader : process.env.SNB_CLIENT_IP_HEADER || '').toLowerCase();
  const load = (name) => require(Object.prototype.hasOwnProperty.call(only, name) ? path.join(dir, only[name]) : path.join(apiDir, name + '.js'));

  async function invoke(name, req, res) {
    const handler = load(name);
    const fn = typeof handler === 'function' ? handler : handler && handler.default;
    if (typeof fn !== 'function') return res.status(500).json({ ok: false, error: 'no_handler' });
    const ms = (opts.durationScale || 1) * maxDuration(cfg, name) * 1000;
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => {
        if (!res.headersSent) res.status(504).json({ ok: false, error: 'timeout' });
        resolve();
      }, ms);
    });
    try {
      await Promise.race([FSM.run(FSM.tagOf(name, req), () => Promise.resolve().then(() => fn(req, res))), timeout]);   // 28/10/2026: מונה קריאות Firestore לפי פעולה (lib/fsmeter.js)
    } catch (e) {
      if (!res.headersSent) res.status(500).json({ ok: false, error: 'internal' });
      if (opts.log !== false) console.error('[api]', name, e && e.message);
    } finally {
      clearTimeout(timer);
    }
  }

  const server = http.createServer(async (req, res) => {
    decorate(res);
    let url;
    try { url = new URL(req.url, 'http://local'); } catch (e) { return res.status(400).json({ ok: false }); }
    // 26/10/2026 (בעקבות Vid Hub): ?v=1 = איזו גרסה רצה (ה־commit שממנו נבנתה התמונה). בלי — "ok" כמו תמיד (כלי השדרוג בודקים את הטקסט)
    if (url.pathname === '/healthz') return url.searchParams.get('v') === '1'
      ? res.status(200).json({ ok: true, sha: /^[0-9a-f]{40}$/.test(process.env.SNB_GIT_SHA || '') ? process.env.SNB_GIT_SHA : '' })
      : res.status(200).send('ok');
    const m = /^\/api\/([a-z0-9-]+)\/?$/.exec(url.pathname);
    if (!m || !names.has(m[1])) return res.status(404).json({ ok: false, error: 'not_found' });
    // הכתובת של הלקוח: רק מהכותרת של השער (שאר הכותרות ניתנות לזיוף מבחוץ)
    if (ipHeader) {
      const ip = String(req.headers[ipHeader] || '').split(',')[0].trim();
      if (ip) req.headers['x-forwarded-for'] = ip;
      else delete req.headers['x-forwarded-for'];
    }
    req.query = queryOf(url);
    try {
      req.body = parseBody(await readBody(req), req.headers['content-type']);
    } catch (e) {
      return res.status(e.code === 413 ? 413 : 400).json({ ok: false, error: e.code === 413 ? 'too_large' : 'bad_body' });
    }
    return invoke(m[1], req, res);
  });
  server.requestTimeout = 120e3;
  server.headersTimeout = 20e3;
  server.invoke = invoke;
  server.names = names;
  return server;
}

/* ---------------------------------------------------------------- הקרון (crons ב־vercel.json) */
// הצורה "דקות שעות * * *" (UTC): מספר, רשימה ("5,35") או טווח ("4-11") בכל אחד מהשניים — מה שיש לנו;
// צורה אחרת לא נתמכת ולא רצה (ולא רצה בשקט — נרשם). 10/12/2026: הרשימה והטווח — לחלון הבוקר של IBKR
function cronField(f, max) {
  const out = [];
  for (const part of String(f).split(',')) {
    const r = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part);
    if (!r) return null;
    const a = +r[1], b = r[2] === undefined ? a : +r[2];
    if (a > max || b > max || b < a) return null;
    for (let i = a; i <= b; i++) out.push(i);
  }
  return out;
}
function parseCron(expr) {
  const m = /^(\S+) (\S+) \* \* \*$/.exec(String(expr || '').trim());
  const ms = m && cronField(m[1], 59), hs = m && cronField(m[2], 23);
  if (!ms || !hs) return null;
  return { m: ms[0], h: hs[0], ms, hs };
}

function cronDue(jobs, now, last) {
  const d = new Date(now);
  const key = d.toISOString().slice(0, 16);           // דקה ב־UTC — פעם אחת לכל דקה
  return jobs.filter((j) => (j.ms || [j.m]).includes(d.getUTCMinutes()) && (j.hs || [j.h]).includes(d.getUTCHours()) && last[j.path] !== key)
    .map((j) => { last[j.path] = key; return j; });
}

function startCron(server, cfg, opts = {}) {
  const jobs = [];
  for (const c of cfg.crons || []) {
    const t = parseCron(c.schedule);
    const name = (/^\/api\/([a-z0-9-]+)$/.exec(c.path || '') || [])[1];
    if (!t || !name || !server.names.has(name)) { console.error('[cron] לא נתמך:', c.path, c.schedule); continue; }
    jobs.push(Object.assign({ path: c.path, name }, t));
  }
  const last = {};
  const tick = () => {
    for (const j of cronDue(jobs, Date.now(), last)) {
      const headers = { 'user-agent': 'vercel-cron/1.0' };
      if (process.env.CRON_SECRET) headers.authorization = 'Bearer ' + process.env.CRON_SECRET;
      const req = { method: 'GET', url: j.path, headers, query: {}, body: undefined, socket: { remoteAddress: '127.0.0.1' } };
      const res = decorate(new http.ServerResponse(req));
      res.assignSocket(new (require('stream').PassThrough)());
      server.invoke(j.name, req, res).then(() => console.log('[cron]', j.path, res.statusCode));
    }
  };
  const iv = setInterval(tick, opts.every || 20e3);
  iv.unref();
  return { jobs, tick, stop: () => clearInterval(iv) };
}

/* 27/10/2026: הבודק של התראות המחיר ברקע (GET /api/ibkr-sync?job=px) — כל 5 שנ׳ (28/10: מ־30 — ההתראה מגיעה בזמן; בלי התראות פעילות אין בקשה החוצה), רק כאן (ב־Vercel אין קרון לדקות).
   לא תלוי ב־SNB_CRON: אין לו כפיל ב־Vercel, ולכן גם בחדר הייצור (SNB_CRON=off) הוא רץ. SNB_PXA=off — כבוי */
const PX_EVERY = 5e3;
function startPx(server, opts = {}) {
  if (!server.names.has('ibkr-sync')) return null;
  const tick = () => {
    const headers = { 'user-agent': 'snb-px/1.0' };
    if (process.env.CRON_SECRET) headers.authorization = 'Bearer ' + process.env.CRON_SECRET;
    const req = { method: 'GET', url: '/api/ibkr-sync?job=px', headers, query: { job: 'px' }, body: undefined, socket: { remoteAddress: '127.0.0.1' } };
    const res = decorate(new http.ServerResponse(req));
    res.assignSocket(new (require('stream').PassThrough)());
    return server.invoke('ibkr-sync', req, res).catch((e) => console.error('[px]', e && e.message));
  };
  const iv = setInterval(tick, opts.every || PX_EVERY);
  iv.unref();
  return { tick, stop: () => clearInterval(iv) };
}

/* 28/10/2026: הבודק של קריאות Firestore (GET /api/studio?fsw=1) — כל 5 דק׳, כאן בלבד (המונה lib/fsmeter.js חי בתהליך הזה).
   SNB_FSW=off — כבוי */
const FSW_EVERY = 5 * 60e3;
function startFsWatch(server, opts = {}) {
  if (!server.names.has('studio')) return null;
  const tick = () => {
    const headers = { 'user-agent': 'snb-fsw/1.0' };
    const sec = process.env.STUDIO_WATCH_SECRET || process.env.CRON_SECRET;
    if (sec) headers.authorization = 'Bearer ' + sec;
    const req = { method: 'GET', url: '/api/studio?fsw=1', headers, query: { fsw: '1' }, body: undefined, socket: { remoteAddress: '127.0.0.1' } };
    const res = decorate(new http.ServerResponse(req));
    res.assignSocket(new (require('stream').PassThrough)());
    return server.invoke('studio', req, res).catch((e) => console.error('[fsw]', e && e.message));
  };
  const iv = setInterval(tick, opts.every || FSW_EVERY);
  iv.unref();
  return { tick, stop: () => clearInterval(iv) };
}

/* 16/11/2026: העדכון האוטומטי של תיק אקמן (GET /api/history?job=ackman, lib/ackmanjob.js) — כל 10 דק׳ ודקה אחרי העלייה,
   רק כאן. בודק הגשות חדשות ב־SEC (13F, Form 4, 13D) ובונה מחדש את הספר; פעם ביום אחרי הסגירה בניו יורק. SNB_ACKMAN=off — כבוי */
const ACKMAN_EVERY = 10 * 60e3;
function startAckman(server, opts = {}) {
  if (!server.names.has('history')) return null;
  const tick = () => {
    const headers = { 'user-agent': 'snb-ackman/1.0' };
    if (process.env.CRON_SECRET) headers.authorization = 'Bearer ' + process.env.CRON_SECRET;
    const req = { method: 'GET', url: '/api/history?job=ackman', headers, query: { job: 'ackman' }, body: undefined, socket: { remoteAddress: '127.0.0.1' } };
    const res = decorate(new http.ServerResponse(req));
    res.assignSocket(new (require('stream').PassThrough)());
    return server.invoke('history', req, res).catch((e) => console.error('[ackman]', e && e.message));
  };
  const iv = setInterval(tick, opts.every || ACKMAN_EVERY);
  iv.unref();
  const first = setTimeout(tick, opts.first == null ? 60e3 : opts.first);
  first.unref();
  return { tick, stop: () => { clearInterval(iv); clearTimeout(first); } };
}

/* 17/11/2026 (בדיקת העומק של מנתח החברות, גל 2): המאזן המודפס של כל הגשה ל־517 החברות (lib/bsfiled.js — tick) — כל 10 דק׳,
   עד 9 דק׳ בסבב ו־2 בקשות לשנייה ל־SEC. בתוך התהליך (לא דרך /api — בלי מגבלת 30 השניות ובלי נקודה חשופה). ב־Vercel לא רץ:
   שם op:'fund' משלים עד 4 הגשות בכל פתיחה. SNB_BSF=off מכבה */
const BSF_EVERY = 10 * 60e3;
function startBsf(opts = {}) {
  let busy = false;
  const tick = async () => {
    if (busy) return null;
    busy = true;
    try {
      const F = require('./lib/fundamentals');
      return await require('./lib/bsfiled').tick({ getText: F.secText, cikMap: F.cikMap, secSym: F.secSym, ...(opts.deps || {}) });
    } catch (e) { console.error('[bsf]', e && e.message); return null; } finally { busy = false; }
  };
  const iv = setInterval(tick, opts.every || BSF_EVERY);
  iv.unref();
  const first = setTimeout(tick, opts.first == null ? 180e3 : opts.first);
  first.unref();
  return { tick, stop: () => { clearInterval(iv); clearTimeout(first); } };
}

module.exports = { createServer, startCron, cronOn, loadCrons, startPx, startFsWatch, startAckman, startBsf, SERVER_ONLY, parseBody, parseCron, cronDue, maxDuration, decorate, unpackEnv };

if (require.main === module) {
  const unpacked = unpackEnv(process.env);
  if (unpacked < 0) console.error('[snb-app] ✗ SNB_ENV_GZ לא נפתח — השרתון עולה בלי הסודות שבו');
  // 24/10/2026: תור ההעברה של "המנוי שלי" (lib/relay.js) — חי בזיכרון של התהליך הזה בלבד (ב־Vercel אין)
  if (process.env.SNB_RELAY_HUB_ON == null) process.env.SNB_RELAY_HUB_ON = '1';
  const inner = FSM.wrapFetch(globalThis.fetch);   // 28/10/2026: כל בקשה ל־Firestore נספרת (GET /api/session מציג את הפילוח)
  // 5/11/2026 (שלב 3 בתוכנית העצמאות מ־Firebase): האוספים של השרתון — מהמסד שלנו (lib/ldb.js), Firestore עותק במנות.
  // בלי הנפח /data (infra/compose.yaml) או עם SNB_LDB=off — כבוי, והכל ל־Firestore כמו קודם
  const LDB = require('./lib/ldbsync').forServer(inner);
  globalThis.fetch = LDB.wrapFetch(inner);
  LDB.start().then((ok) => console.log('[snb-app] מסד הנתונים שלנו:', ok ? 'פעיל' : 'כבוי (' + LDB.status().why + ')'));
  const server = createServer();
  const port = +process.env.PORT || 3000;
  server.listen(port, '0.0.0.0', () => console.log('[snb-app] מאזין על', port, '·', server.names.size, 'פונקציות'));
  if (cronOn(process.env, unpacked)) startCron(server, loadCrons(__dirname));
  if (process.env.SNB_PXA !== 'off') startPx(server);
  if (process.env.SNB_FSW !== 'off') startFsWatch(server);
  if (process.env.SNB_ACKMAN !== 'off') startAckman(server);
  if (process.env.SNB_BSF !== 'off') startBsf();
  // לפני יציאה: מה שעוד לא נשלח לעותק ב־Firestore (עד 8 שנ׳)
  const stop = () => Promise.race([LDB.flush(), new Promise((r) => setTimeout(r, 15000))]).finally(() => server.close(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

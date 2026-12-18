#!/usr/bin/env node
/* צילומי ההדר והקובייה ב-Studio וב-Academy (18/12/2026, בקשת המשתמש — ההדר הסטטי והמתכווץ, והקובייה באקדמיה).
   מצלם לכל עמוד ראשי: ראש העמוד, אותו עמוד גלול, וסרט פריימים של המעבר בין עמודים (לבדוק אם זו קובייה).
   הרצה: node tools/hdr/shots.js --out <dir> [--app academy|studio] [--theme dark] [--port 8792]
   דורש שרת מקומי על 8792 (python3 -m http.server 8792). הנתונים מדומים — כמו tools/qa-deep.js. */
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PW_PATH || '/opt/node22/lib/node_modules/playwright');
const QM = require('../qa-motion.js');

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : d; };
const OUT = path.resolve(String(arg('out', 'hdr-out')));
const ONLY = String(arg('app', ''));
const THEME = String(arg('theme', 'light'));
const BASE = 'http://localhost:' + String(arg('port', '8792'));   // --port 8793 = עותק "לפני" (git worktree)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

const JOBS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: 'j' + String(n).padStart(20, 'Q'), created: Date.now() - n * 3600e3, state: 'done', fired: Date.now() - n * 3600e3, done: Date.now() - n * 3500e3,
  spec: { name: 'Demo.Show.S01E0' + n + '.720p.mkv', size: 3e8, from: 'en', to: 'he', mode: 'std' }, files: { a: { id: 'fa' + n, size: 1e6 }, v: { id: 'fv' + n, size: 3e8 } } }));

const AUTH = `(function(){var cbs=[],u={uid:'qa',email:'qa@example.com',displayName:'QA',getIdToken:async()=>'tok'};
  window.firebase=window.firebase||{apps:[1],auth:function(){return {currentUser:u}}};
  window.SnbAuth={start(){setTimeout(()=>cbs.forEach(f=>f('in')),50)},onChange(f){cbs.push(f);return()=>{}},user(){return u},state(){return 'in'},sub(){return null},signIn(){},signOut(){},hasEmail(){return true}};})();`;

async function mkctx(b) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' });
  await ctx.addInitScript(QM.INIT);
  await ctx.addInitScript(({ theme }) => { try { localStorage.setItem('pwa_theme_v1', theme); localStorage.setItem('pwa_lang_v1', 'he'); localStorage.setItem('pwa_owner_v1', 'qa'); } catch (e) {} }, { theme: THEME });
  await ctx.route(/\/auth\.js(\?|$)/, (r) => r.fulfill({ contentType: 'application/javascript', body: AUTH }));
  await ctx.route(/\/\.qa-books\/(.+)$/, (r) => { const n = decodeURIComponent(r.request().url().split('/.qa-books/')[1]); const f = QM.BOOKS.find((x) => x.name === n); if (!f) return r.fulfill({ status: 404 }); r.fulfill({ status: 200, contentType: 'application/epub+zip', body: f.data }); });
  await ctx.route(/\/api\/studio/, (r) => { let b2 = {}; try { b2 = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    const now = Date.now(), J = (o) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } }).catch(() => {});
    if (b2.op === 'status') return J({ ok: true, kinds: [], conn: { hint: 'x', ok: now }, drive: { connected: true, email: 'qa@example.com' }, now });
    if (b2.op === 'jobs') return J({ ok: true, jobs: JOBS, now });
    if (b2.op === 'job') return J({ ok: true, job: JOBS.find((x) => x.id === b2.job) || null });
    return r.fallback(); });
  await ctx.route(/\/api\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }).catch(() => {}));
  return ctx;
}

/* סרט פריימים של מעבר: לוחצים על פריט בחוגה ומצלמים כל ~55ms */
async function strip(pg, name, act, n = 12, gap = 42) {
  const shots = [];
  const p = act();
  for (let i = 0; i < n; i++) { shots.push(pg.screenshot({ path: `${OUT}/${name}-f${String(i).padStart(2, '0')}.png` })); await sleep(gap); }
  await p.catch(() => {});
  await Promise.all(shots);
}

/* לחיצה על פריט בחוגה: הפריט זז (קפיץ), ו-pg.click נכשל ב"מחוץ למסך" */
const tap = (pg, sel, k) => pg.evaluate(({ sel, k }) => { const b = document.querySelector(sel + ' .tab[data-tab="' + k + '"]'); if (b) b.click(); }, { sel, k });

async function probe(pg) {
  return pg.evaluate(() => {
    const r = document.querySelector('.lib-root, .st-root');
    const ab = document.querySelector('.appbar');
    const art = document.querySelector('.appbar .brand-art');
    return { scrollTop: r ? r.scrollTop : null, scrollH: r ? r.scrollHeight : null, clientH: r ? r.clientHeight : null,
      appbar: !!ab, abTop: ab ? Math.round(ab.getBoundingClientRect().top) : null, abPos: ab ? getComputedStyle(ab).position : null,
      artScale: art ? getComputedStyle(art).scale : null, head: (() => { const t = document.querySelector('.st-nav, .lib-hrow, .st-top'); return t ? t.className : null; })() };
  });
}

(async () => {
  const b = await chromium.launch();
  const log = [];

  if (ONLY !== 'studio') {
    const ctx = await mkctx(b); const pg = await ctx.newPage();
    pg.on('pageerror', (e) => console.log('AC ERR', String(e).slice(0, 160)));
    await pg.goto(BASE + '/academy.html', { waitUntil: 'load' }); await sleep(2500);
    await pg.click('.lib-dial .tab[data-tab="mine"]').catch(() => {}); await sleep(900);
    await pg.evaluate(async (names) => { const dt = new DataTransfer(); for (const n of names) { const bl = await (await fetch('/.qa-books/' + n)).blob(); dt.items.add(new File([bl], n, { type: 'application/epub+zip' })); } const inp = document.querySelector('input[type=file]'); if (inp) { inp.files = dt.files; inp.dispatchEvent(new Event('change')); } }, QM.BOOKS.map((x) => x.name));
    await sleep(9000);
    for (const k of ['mine', 'snb', 'notes']) {
      await tap(pg, '.lib-dial', k); await sleep(1400);
      await pg.evaluate(() => { const r = document.querySelector('.lib-root'); if (r) r.scrollTop = 0; }); await sleep(400);
      await pg.screenshot({ path: `${OUT}/ac-${k}-top.png` });
      log.push(['ac', k, 'top', await probe(pg)]);
      await pg.evaluate(() => { const r = document.querySelector('.lib-root'); if (r) r.scrollTop = 260; }); await sleep(700);
      await pg.screenshot({ path: `${OUT}/ac-${k}-scroll.png` });
      log.push(['ac', k, 'scroll260', await probe(pg)]);
      await pg.evaluate(() => { const r = document.querySelector('.lib-root'); if (r) r.scrollTop = 0; }); await sleep(400);
    }
    await tap(pg, '.lib-dial', 'mine'); await sleep(1500);
    await strip(pg, 'ac-move', () => tap(pg, '.lib-dial', 'snb'));
    await sleep(1500);
    await tap(pg, '.lib-dial', 'snb'); await sleep(1500);
    await strip(pg, 'ac-notes', () => tap(pg, '.lib-dial', 'notes'));   // המעבר אל "מה למדתי" — הטאב שההדר נוסף בו
    await sleep(1200);
    await ctx.close();
  }

  if (ONLY !== 'academy') {
    const ctx = await mkctx(b); const pg = await ctx.newPage();
    pg.on('pageerror', (e) => console.log('ST ERR', String(e).slice(0, 160)));
    await pg.goto(BASE + '/studio.html', { waitUntil: 'load' }); await sleep(3500);
    await pg.locator('.dlg-ok').click({ timeout: 1200 }).catch(() => {}); await sleep(500);
    const keys = await pg.evaluate(() => [...document.querySelectorAll('.st-dial .tab')].filter((t) => !t.hidden).map((t) => t.dataset.tab));
    log.push(['st', 'keys', keys]);
    for (const k of keys) {
      await tap(pg, '.st-dial', k); await sleep(1600);
      await pg.evaluate(() => { const r = document.querySelector('.st-root'); if (r) r.scrollTop = 0; }); await sleep(400);
      await pg.screenshot({ path: `${OUT}/st-${k}-top.png` });
      log.push(['st', k, 'top', await probe(pg)]);
      await pg.evaluate(() => { const r = document.querySelector('.st-root'); if (r) r.scrollTop = 260; }); await sleep(700);
      await pg.screenshot({ path: `${OUT}/st-${k}-scroll.png` });
      log.push(['st', k, 'scroll260', await probe(pg)]);
      await pg.evaluate(() => { const r = document.querySelector('.st-root'); if (r) r.scrollTop = 0; }); await sleep(400);
    }
    await tap(pg, '.st-dial', 'home'); await sleep(1600);
    await strip(pg, 'st-move', () => tap(pg, '.st-dial', 'job'));
    await sleep(1200);
    await ctx.close();
  }

  await b.close();
  fs.writeFileSync(path.join(OUT, 'probe.json'), JSON.stringify(log, null, 1));
  console.log(JSON.stringify(log, null, 1));
})();

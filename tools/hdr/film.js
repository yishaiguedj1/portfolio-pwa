#!/usr/bin/env node
/* סרטון של תרחיש שימוש מלא (18/12/2026, בקשת המשתמש: "תצוגה מקדימה מלאה שאוכל ממש להרגיש").
   מקליט ב־CDP screencast: גלילה למטה ולמעלה בכל טאב, ומעבר בין הטאבים — ומרכיב MP4 עם ffmpeg.
   הרצה: node tools/hdr/film.js --out <dir> --app studio|academy|invest [--port 8792] [--tag after] */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require(process.env.PW_PATH || '/opt/node22/lib/node_modules/playwright');
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? (args[i+1] && !args[i+1].startsWith('--') ? args[i+1] : true) : d; };
const OUT = path.resolve(String(arg('out', 'film'))), APP = String(arg('app', 'studio')), PORT = String(arg('port', '8792')), TAG = String(arg('tag', 'now'));
const FILE = { studio: 'studio.html', academy: 'academy.html', invest: 'index.html' }[APP];
const DIAL = { studio: '.st-dial', academy: '.lib-dial', invest: 'nav.tabs' }[APP];
const ROOT = { studio: '.st-root', academy: '.lib-root', invest: null }[APP];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const AUTH = `(function(){var cbs=[],u={uid:'qa',email:'qa@example.com',displayName:'QA',getIdToken:async()=>'tok'};
  window.firebase=window.firebase||{apps:[1],auth:function(){return {currentUser:u}}};
  window.SnbAuth={start(){setTimeout(()=>cbs.forEach(f=>f('in')),50)},onChange(f){cbs.push(f);return()=>{}},user(){return u},state(){return 'in'},sub(){return null},signIn(){},signOut(){},hasEmail(){return true}};})();`;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' });
  await ctx.addInitScript(() => { try { localStorage.setItem('pwa_theme_v1','light'); localStorage.setItem('pwa_lang_v1','he'); localStorage.setItem('pwa_owner_v1','qa'); } catch(e){} });
  await ctx.route(/\/auth\.js(\?|$)/, r => r.fulfill({ contentType: 'application/javascript', body: AUTH }));
  await ctx.route(/\/api\//, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }).catch(()=>{}));
  const pg = await ctx.newPage();
  await pg.goto(`http://localhost:${PORT}/${FILE}`, { waitUntil: 'load' }); await sleep(3400);
  await pg.locator('.dlg-ok').click({ timeout: 1000 }).catch(()=>{});
  // ממלאים תוכן כדי שיהיה מה לגלול — פס ריק בתחתית הדף (לא משנה את ההדר ולא את החוגה)
  const pad = () => pg.evaluate(r => { const sc = (r && document.querySelector(r)) || document.scrollingElement;
    const host = document.querySelector('.st-page, .lib-home, .tabpage.on, .tabpage') || document.body;
    if (!host.querySelector('#__pad') && sc.scrollHeight - sc.clientHeight < 500) {
      const d = document.createElement('div'); d.id = '__pad'; d.style.cssText = 'height:760px'; host.appendChild(d); } }, ROOT);
  const keys = await pg.evaluate(d => [...document.querySelectorAll(d + ' .tab')].filter(t => !t.hidden).map(t => t.dataset.tab), DIAL);
  const tap = k => pg.evaluate(({d,k}) => { const t = document.querySelector(d + ' .tab[data-tab="'+k+'"]'); if (t) t.click(); }, { d: DIAL, k });
  const scrollTo = y => pg.evaluate(({r,y}) => { const sc = (r && document.querySelector(r)) || document.scrollingElement; sc.scrollTo({ top: y, behavior: 'smooth' }); }, { r: ROOT, y });

  const cdp = await ctx.newCDPSession(pg);
  let n = 0;
  cdp.on('Page.screencastFrame', async ({ data, sessionId }) => {
    fs.writeFileSync(path.join(OUT, 'f' + String(n++).padStart(5,'0') + '.png'), Buffer.from(data, 'base64'));
    try { await cdp.send('Page.screencastFrameAck', { sessionId }); } catch (e) {}
  });
  await tap(keys[Math.min(1, keys.length-1)]); await sleep(1600); await pad();
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: 390, maxHeight: 844 });
  await sleep(700);
  for (const k of keys) {                       // מעבר לכל טאב, ובכל אחד: גלילה למטה, שהייה, חזרה למעלה
    await tap(k); await sleep(1000); await pad();
    await scrollTo(340); await sleep(1100);
    await scrollTo(0); await sleep(1000);
  }
  await tap(keys[0]); await sleep(1100);        // מעבר ארוך — מהקצה האחרון לראשון
  await cdp.send('Page.stopScreencast');
  await sleep(300);
  await b.close();
  const mp4 = path.join(path.dirname(OUT), TAG + '-' + APP + '.mp4');
  execFileSync('ffmpeg', ['-y','-loglevel','error','-framerate','30','-i', path.join(OUT,'f%05d.png'),
    '-vf','scale=390:-2:flags=lanczos,format=yuv420p','-c:v','libx264','-preset','slow','-crf','30','-movflags','+faststart', mp4]);
  fs.rmSync(OUT, { recursive: true, force: true });
  console.log(`${APP} (${TAG}): ${n} פריימים → ${mp4} · ${Math.round(fs.statSync(mp4).size/1024)}KB`);
})();

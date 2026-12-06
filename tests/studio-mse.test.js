// 5/12/2026 — הנגן המהיר של הסטודיו (docs/studio-player-research.md): הזיכרון של הטווחים (rangeCache), הפיצול תוך כדי הגעה
// (fragSplitter — כל פריים זהה לקובץ, framemd5), תחילת הרצועות (trackStarts — גם "דגימה ראשונה מתוחה") והתיקון ב־hls.js.
// הרצה: node tests/studio-mse.test.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

(async () => {
  const P = await import(path.join(root, 'studioplay.js'));

  /* ---------- 1. rangeCache מול "רשת" מדומה ---------- */
  const file = new Uint8Array(1000).map((_, i) => (i * 7) & 255);
  const same = (buf, a) => { const u = new Uint8Array(buf); return u.every((x, i) => x === file[a + i]); };
  const mk = (cap = 1e9) => {
    const calls = [], sig = [];
    const get = (u, a, b, signal, onHead) => new Promise((res, rej) => {
      calls.push([a, b]); sig.push(signal);
      setTimeout(() => {
        if (signal && signal.aborted) { rej(new Error('abort')); return; }
        onHead(file.length);
        const e = Math.min(b, a + cap - 1, file.length - 1);
        res(file.slice(a, e + 1).buffer);
      }, 5);
    });
    return { calls, sig, get };
  };
  let F = mk(), rc = P.rangeCache(F.get, 1 << 20);
  const [r1, r2] = await Promise.all([rc.read('u', 0, 99), rc.read('u', 50, 149)]);
  ok(same(r1, 0) && same(r2, 50) && r1.byteLength === 100 && r2.byteLength === 100, 'read: הבתים הנכונים');
  ok(JSON.stringify(F.calls) === '[[0,99],[100,149]]', 'read: בקשה שכבר בדרך משמשת שוב — רק החלק החסר יוצא לרשת');
  ok(rc.size('u') === 1000 && (await rc.read('u', 990, 5000)).byteLength === 10, 'גודל הקובץ מהכותרות — קריאה מעבר לסוף נחתכת');
  F = mk(64); rc = P.rangeCache(F.get, 1 << 20);
  const r3 = await rc.read('u', 200, 399);
  ok(r3.byteLength === 200 && same(r3, 200) && F.calls.length === 4, 'תשובה קצרה (תקרה) — ממשיכים מאיפה שנעצרה עד הסוף');
  F = mk(); rc = P.rangeCache(F.get, 1 << 20);
  rc.pre('u', 500, 599);
  rc.cancel('u', 0, 100);
  await new Promise((r) => setTimeout(r, 0));   // הבקשה יוצאת ב־microtask
  ok(F.sig[0] && F.sig[0].aborted && rc.busy('u') === 0, 'דילוג: טעינה מראש מחוץ לטווח הנדרש — מבוטלת (רוחב הפס לקטע שצריך)');
  rc.pre('u', 500, 599);
  const r4 = rc.read('u', 500, 599);
  rc.cancel('u', 0, 100);
  ok(same(await r4, 500) && F.calls.length === 2, 'טעינה מראש שנדרשה — לא מבוטלת ולא נטענת פעמיים');
  F = mk(); rc = P.rangeCache(F.get, 250);
  for (const a of [0, 100, 200]) await rc.read('u', a, a + 99);
  ok(rc.bytes() <= 250 && rc.has('u', 200, 299) && !rc.has('u', 0, 99), 'תקרת זיכרון — הישן ביותר יוצא');
  rc.forget('u', 200, 299);
  ok(!rc.any('u', 200, 299), 'forget: קטע שכבר ב־MSE — לא מחזיקים עותק');
  rc.put('u', 600, file.slice(600, 700).buffer);
  const c0 = F.calls.length;
  ok(same(await rc.read('u', 620, 650), 620) && F.calls.length === c0, 'put: בתים שהגיעו בזרם של הראש — בלי בקשה');

  /* 6/12/2026: מטמון הראש במכשיר — המפתח בלי query, בדיקת הגודל מול Content-Range, ובלי IndexedDB — בלי מטמון (מיד) */
  ok(P.hcKey('https://x.app/studio-media/abc?sig=SECRET#t=3') === 'https://x.app/studio-media/abc' && P.hcKey('blob:https://x/1') === '' && P.hcKey('') === '', 'hcKey: הכתובת הקבועה בלי query (בלי קישורים חתומים), רק http(s)');
  {
    const seen = [];
    F = mk(); rc = P.rangeCache(F.get, 1 << 20, (u, o, n2) => seen.push([u, o, n2]));
    rc.setSize('u', 1000);
    await rc.read('u', 0, 9);
    ok(!seen.length, 'onSize: אותו גודל — שקט');
    rc.setSize('u', 777);
    ok(seen.length === 1 && seen[0].join() === 'u,1000,777' && rc.size('u') === 777, 'onSize: גודל אחר מזה שהיה ידוע (הראש מהמכשיר, הקובץ הוחלף) — מדווח');
    rc.setSize('v', 5);
    ok(seen.length === 1, 'onSize: גודל ראשון לקובץ — לא נחשב שינוי');
  }
  {
    const t0 = Date.now(), m = await P.hcGet(['https://x/a']);
    ok(m instanceof Map && m.size === 0 && Date.now() - t0 < 100, 'hcGet בלי IndexedDB — ריק ומיד (מתחילים מהרשת)');
    P.hcPut('https://x/a', 10, new Uint8Array(4)); P.hcDel('https://x/a');
    ok(P.HC_BYTES === 1 << 20 && P.HC_N === 300 && P.HC_WAIT <= 300, 'תקרות: ראש עד 1MB, 300 קבצים, המתנה קצרה');
  }
  const spj = read('studioplay.js');
  ok(/const keep = \(url, h\) => \{ if \(h && !fromHc\.has\(url\) && h\.segs\.length && rc\.size\(url\) > 0\) hcPut/.test(spj) && /hcDel\(hcKey\(u\)\);\s+if \(fromHc\.has\(u\) && !destroyed && rc === rc0\)/.test(spj)
    && /if \(destroyed \|\| \(rc0 && rc !== rc0\)\) return;/.test(spj), 'הנגן: ראש מהרשת נשמר עם הגודל; גודל אחר — נמחק, ומהמכשיר — לקובץ בלי להתחיל פעמיים');

  /* ---------- 2. התיקון ב־hls.js (tools/hls-patch.js) ---------- */
  const HP = require(path.join(root, 'tools/hls-patch.js'));
  const ver = read('vendor/hls/VERSION');
  for (const f of Object.keys(HP.FILES)) {
    const src = read(f);
    ok(HP.isPatched(src), 'hls.js מתוקן: ' + f);
    ok(ver.includes(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex')) && ver.includes(HP.FILES[f]), 'VERSION: ה־sha256 של המקור ושל המתוקן: ' + f);
  }
  const pl = read('studioplay.js');
  ok(/self\.SNB_PTS_TOL = PTS_TOL;\n\s+hls = new Hls\(/.test(pl) && P.PTS_TOL >= 3600, 'הנגן מדליק את הדגל לפני יצירת hls.js');
  ok(/modified|שונה/.test(read('vendor/hls/hls.min.js').slice(0, 300)), 'רישיון Apache-2.0: כותרת "שונה" בראש הקובץ');

  /* ---------- 3. מול ffmpeg אמיתי ---------- */
  let ff = false;
  try { execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=d=0.1', '-c:v', 'libx264', '-f', 'null', '-'], { stdio: 'ignore' }); ff = true; } catch (e) {}
  if (!ff) { console.log('ok - אין ffmpeg עם libx264 — דילוג על הבדיקות מול קובץ אמיתי'); console.log(`\n${n} בדיקות עברו`); return; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mse-'));
  try {
    const src = path.join(tmp, 's.mkv'), top = path.join(tmp, 'top.mp4');
    // וידאו עם B-frames (cts), מפתח כל 2 שנ׳; שתי רצועות קול — השנייה מתחילה 0.3 שנ׳ אחרי (כמו קובץ עם השהיה בקול)
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25:d=8', '-f', 'lavfi', '-i', 'sine=frequency=440:d=8',
      '-itsoffset', '0.3', '-f', 'lavfi', '-i', 'sine=frequency=660:d=7.5', '-map', '0:v', '-map', '1:a', '-map', '2:a',
      '-c:v', 'libx264', '-bf', '2', '-g', '50', '-pix_fmt', 'yuv420p', '-c:a', 'aac', src]);
    // כמו remux_cmd ב־translator/ladder.py
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', '0:a:0', '-map', '0:a:1', '-c', 'copy', '-map_metadata', '-1',
      '-movflags', '+frag_keyframe+empty_moov+default_base_moof+global_sidx', '-f', 'mp4', top]);
    const all = new Uint8Array(fs.readFileSync(top)), h = P.parseMp4Head(all.subarray(0, P.HEAD_BYTES));
    ok(h && h.init > 0 && h.segs.length >= 4, 'הקובץ הארוז: אתחול ואינדקס קטעים');
    const init = all.slice(0, h.init), segs = P.groupSegs(h.segs), ti = P.initTiming(init), inf = P.mp4Info(init);
    const vid = inf.tracks.find((t) => t.kind === 'vide').id, aud = inf.tracks.filter((t) => t.kind === 'soun').map((t) => t.id);
    ok(aud.length === 2, 'שתי רצועות קול');

    // תחילת הרצועות: ההפרש בין שתי רצועות הקול = ההשהיה במקור (ffmpeg שומר אותה כ־edit list או כדגימה ראשונה מתוחה)
    const s0 = P.trackStarts(init, all.subarray(segs[0].o, segs[0].o + segs[0].s));
    ok(Math.abs((s0[aud[1]] - s0[aud[0]]) - 0.3) < 0.03, 'trackStarts: הקול השני מתחיל 0.3 שנ׳ אחרי הראשון (' + (s0[aud[1]] - s0[aud[0]]).toFixed(3) + ')');

    // הפיצול: כל קטע מוזן בחתיכות (כמו בתים שמגיעים ברשת), הקול בבקשה נפרדת והזרם נעצר בסוף הווידאו
    const out = [], trex = P.trexOf(init);
    for (const sg of segs) {
      const frag = all.slice(sg.o, sg.o + sg.s);
      const sp = P.fragSplitter({ trex, ts: ti.ts, drop: [], lead: vid, a: sg.o, size: sg.s });
      let x = 0, plan = null, guard = 0;
      while (!sp.done() && guard++ < 10000) {
        x = Math.min(sg.s, x + 7919);
        if (!plan) { const sn = sp.sideNeed(); if (sn) { plan = sn; sp.addSide(sn.s0, frag.slice(sn.s0, sn.s1)); } }
        out.push(...sp.feed(frag, plan ? Math.min(x, plan.lead) : x));
      }
      ok(sp.done(), 'הפיצול הסתיים: קטע ב־' + sg.o);
    }
    ok(out.length > segs.length * 4, 'חתיכות קטנות (~' + P.CHUNK_SEC + ' שנ׳) — ' + out.length + ' חתיכות ב־' + segs.length + ' קטעים');
    const split = path.join(tmp, 'split.mp4');
    fs.writeFileSync(split, Buffer.concat([Buffer.from(init), ...out.map((c) => Buffer.from(c))]));
    const md5 = (f, map) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', map, '-f', 'framemd5', '-'], { maxBuffer: 1 << 26 }).toString().split('\n').filter((l) => /^\d+,/.test(l));
    for (const map of ['0:v:0', '0:a:0', '0:a:1']) {
      const a = md5(split, map), b = md5(top, map);
      ok(a.length > 50 && a.join('\n') === b.join('\n'), 'אחרי הפיצול כל פריים זהה לקובץ — זמן, משך ותוכן (framemd5, ' + map + ', ' + a.length + ')');
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(`\n${n} בדיקות עברו`);
})().catch((e) => { console.error(e); process.exit(1); });

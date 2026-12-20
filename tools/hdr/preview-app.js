#!/usr/bin/env node
/* חבילת תצוגה מקדימה חיה (18/12/2026, בקשת המשתמש: "לדפדף בעמודים עצמם כאילו אני משתמש באפליקציה").
   אוספת את קבצי שלוש האפליקציות לתיקייה אחת שאפשר לפרסם כ־artifact: auth מדומה, בלי service worker,
   בלי meta CSP (ה־hash של סקריפט inline נשבר כשמוסיפים קוד), ו־index.html = מעטפת עם מסגרת טלפון ובורר.
   הרצה: node tools/hdr/preview-app.js <תיקיית-יעד> */
const fs = require('fs'), path = require('path');
const SRC = process.cwd(), OUT = path.resolve(process.argv[2] || 'preview-app');

const sw = fs.readFileSync(path.join(SRC, 'sw.js'), 'utf8');
const pull = (n) => {
  const m = sw.match(new RegExp('const ' + n + '\\s*=\\s*\\[([\\s\\S]*?)\\];'));
  return m ? [...m[1].matchAll(/'\.\/([^']+)'/g)].map((x) => x[1]) : [];
};
const files = [...new Set([...pull('APP_SHELL'), ...pull('LIB_SHELL'), ...pull('STUDIO_SHELL')])];

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

/* משתמש מחובר, בלי Firebase: אותו חוזה של auth.js שהאפליקציות מצפות לו */
const AUTH = `/* תצוגה מקדימה — משתמש מדומה, בלי Firebase */
(function () {
  var cbs = [], u = { uid: 'preview', email: 'preview@thesnowball.app', displayName: 'תצוגה מקדימה',
    photoURL: null, getIdToken: function () { return Promise.resolve('preview'); } };
  window.firebase = window.firebase || { apps: [1], auth: function () { return { currentUser: u }; } };
  window.SnbAuth = {
    start: function () { setTimeout(function () { cbs.forEach(function (f) { f('in'); }); }, 30); },
    onChange: function (f) { cbs.push(f); return function () {}; },
    user: function () { return u; }, state: function () { return 'in'; }, sub: function () { return null; },
    signIn: function () {}, signOut: function () {}, hasEmail: function () { return true; }
  };
})();`;

/* כל בקשת רשת יוצאת נחסמת במסגרת של artifact — עונים מיד במקום לחכות לפסק זמן */
const BACK = `<style>
  #pvBack { position: fixed; inset-inline-start: 10px; bottom: 10px; z-index: 2147483000;
    font: 600 13px/1 system-ui, sans-serif; color: #fff; background: rgba(20,22,28,.82);
    border: 1px solid rgba(255,255,255,.22); border-radius: 999px; padding: 9px 15px; text-decoration: none;
    -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
  /* סרגל ולא מסך מלא: משאב חיצוני שנחסם בתצוגה המקדימה הוא צפוי, ואסור שיסתיר את האפליקציה */
  #pvErr { position: fixed; inset-inline: 0; bottom: 0; max-height: 34vh; z-index: 2147483001;
    background: rgba(13,17,23,.94); color: #ffb4b4; display: none;
    font: 11px/1.5 ui-monospace, monospace; padding: 8px 12px; overflow: auto; white-space: pre-wrap; direction: ltr; }
</style>
<a id="pvBack" href="./index.html">\u2190 כל האפליקציות</a>
<div id="pvErr"></div>
<script>
(function () {
  try { if (self !== top) { var bb = document.getElementById('pvBack'); if (bb) bb.style.display = 'none'; } } catch (e) {}
  var box = null, seen = {};
  function show(m) {
    m = String(m).slice(0, 400); if (seen[m]) return; seen[m] = 1;
    box = box || document.getElementById('pvErr');
    if (!box) return;
    box.style.display = 'block';
    box.textContent += m + '\\n\\n';
  }
  addEventListener('error', function (e) {
    if (e.target && e.target.src) {
      /* משאב חיצוני (Firebase וכו׳) נחסם כאן תמיד, והקוד מטפל בזה בעצמו — לא מדווחים */
      var u = String(e.target.src);
      if (u.indexOf(location.origin) !== 0) return;
      show('לא נטען: ' + u);
    } else show((e.message || 'שגיאה') + ' @ ' + (e.filename || '') + ':' + (e.lineno || ''));
  }, true);
  addEventListener('unhandledrejection', function (e) { show('rejection: ' + (e.reason && e.reason.message || e.reason)); });
})();
</script>`;

const NET = `<script>
(function () {
  /* לא מעלימים את navigator.serviceWorker — הקוד ניגש ל‎-.controller. נותנים דמה שלא נרשם לעולם */
  var nosw = { controller: null, ready: new Promise(function () {}),
    register: function () { return Promise.reject(new Error('preview: no service worker')); },
    getRegistration: function () { return Promise.resolve(undefined); },
    getRegistrations: function () { return Promise.resolve([]); },
    addEventListener: function () {}, removeEventListener: function () {}, startMessages: function () {} };
  try { Object.defineProperty(navigator, 'serviceWorker', { configurable: true, get: function () { return nosw; } }); } catch (e) {}
  var ok = function (u) { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return true; } };
  var f = window.fetch;
  window.fetch = function (r) { var u = typeof r === 'string' ? r : (r && r.url) || '';
    if (ok(u)) return f.apply(this, arguments);
    return Promise.reject(new TypeError('preview: offline')); };
  /* מסך ההתחברות לא רלוונטי כאן — אין שרת ואין Firebase */
  var kill = function () { var o = document.getElementById('loginOverlay'); if (o && o.offsetHeight) o.remove(); };
  document.addEventListener('DOMContentLoaded', kill);
  try { new MutationObserver(kill).observe(document.documentElement, { childList: true, subtree: true, attributes: true }); } catch (e) {}
  /* הספרייה בחוגה של Studio תלויה ב‎-driveOk(); זורעים חיבור ריק כדי שהטאב יהיה נגיש בתצוגה */
  try { if (!localStorage.getItem('pwa_studio_v1')) localStorage.setItem('pwa_studio_v1', '{"drive":{}}'); } catch (e) {}
  var op = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { this.__out = !ok(u); return op.apply(this, arguments); };
  var sn = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () { if (this.__out) { var t = this;
      return setTimeout(function () { try { t.dispatchEvent(new Event('error')); } catch (e) {} }, 0); }
    return sn.apply(this, arguments); };
})();
</script>`;

let n = 0, miss = [];
for (const rel of files) {
  const from = path.join(SRC, rel);
  if (!fs.existsSync(from)) { miss.push(rel); continue; }
  const to = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (rel === 'auth.js') { fs.writeFileSync(to, AUTH); n++; continue; }
  if (rel.endsWith('.html')) {
    let h = fs.readFileSync(from, 'utf8');
    h = h.replace(/<meta http-equiv="Content-Security-Policy"[\s\S]*?>\n?/, '');   // ה־hash נשבר ממילא
    // 18/12/2026 — זה היה הדף הלבן: מגן ה־clickjacking (self!==top -> display:none) מחביא את כל הדף,
    // כי artifact תמיד מריץ בתוך iframe. מנוטרל רק בחבילת התצוגה המקדימה; בייצור ההגנה נשארת.
    const fb = h.match(/if\(self!==top\)\{[^\n]*\}/);
    if (!fb) throw new Error('מגן ה־clickjacking לא נמצא ב־' + rel + ' — הצורה השתנתה, לעדכן כאן');
    h = h.replace(fb[0], '/* frame-bust הוסר לתצוגה המקדימה */');
    h = h.replace('</head>', NET + '\n</head>');
    h = h.replace('</body>', BACK + '\n</body>');
    fs.writeFileSync(to, h); n++; continue;
  }
  fs.copyFileSync(from, to); n++;
}
fs.copyFileSync(path.join(OUT, 'index.html'), path.join(OUT, 'invest.html'));
/* index.html נהיה המעטפת: מסגרת טלפון, בורר אפליקציה ובורר בהיר/כהה. Invest עבר ל־invest.html */
fs.copyFileSync(path.join(__dirname, 'preview-shell.html'), path.join(OUT, 'index.html'));
console.log(`${n} קבצים הועתקו · חסרים: ${miss.join(' ') || 'אין'}`);

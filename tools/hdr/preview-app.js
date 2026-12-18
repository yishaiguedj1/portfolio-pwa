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
    h = h.replace('</head>', NET + '\n</head>');
    fs.writeFileSync(to, h); n++; continue;
  }
  fs.copyFileSync(from, to); n++;
}
fs.copyFileSync(path.join(OUT, 'index.html'), path.join(OUT, 'invest.html'));
/* index.html נהיה המעטפת: מסגרת טלפון, בורר אפליקציה ובורר בהיר/כהה. Invest עבר ל־invest.html */
fs.copyFileSync(path.join(__dirname, 'preview-shell.html'), path.join(OUT, 'index.html'));
console.log(`${n} קבצים הועתקו · חסרים: ${miss.join(' ') || 'אין'}`);

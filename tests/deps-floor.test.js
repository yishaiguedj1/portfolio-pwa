// רצפות גרסה לתלויות (12/12/2026): Node בתמונת השרתון, ספריות Python של העובד, pip, כלים בתמונות.
// גרסה מתחת לרצפה = כישלון, אלא אם יש חריג מנומק בתוקף ב־infra/dep-exceptions.txt.
// חריג שפג או שכבר לא צריך — גם כישלון (הרשימה נשארת נקייה). מעדכנים רצפה אחרי כל סבב עדכוני אבטחה.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0;
function t(name, fn) { fn(); n++; console.log('✓ ' + name); }

// השוואת גרסאות: מספרים בלבד (v2.3.1, ‏2.11.0+cpu, ‏2026.11.20, ‏0.0.post1)
function parts(v) { return String(v).replace(/^v/, '').replace(/\+.*$/, '').split(/[.\-]/).map((x) => parseInt(x, 10) || 0); }
function cmp(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
  return 0;
}

// החריגים
function loadExceptions(txt) {
  const out = new Map();
  for (const line of txt.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const f = line.split('·').map((s) => s.trim());
    assert.strictEqual(f.length, 3, 'שורת חריג: מפתח · נימוק · תאריך — ' + line);
    assert.ok(f[1].length >= 10, 'חריג בלי נימוק: ' + f[0]);
    assert.match(f[2], /^\d{4}-\d{2}-\d{2}$/, 'תאריך תפוגה: ' + f[0]);
    assert.ok(!out.has(f[0]), 'חריג כפול: ' + f[0]);
    out.set(f[0], { why: f[1], until: f[2] });
  }
  return out;
}
const today = new Date().toISOString().slice(0, 10);

// הבדיקה עצמה — פונקציה טהורה, כדי שאפשר לבדוק גם את המנגנון
function evaluate(checks, exc, now) {
  const errs = [], used = new Set();
  for (const c of checks) {
    const ok = c.found != null && cmp(c.found, c.floor) >= 0;
    const e = exc.get(c.key);
    if (e) used.add(c.key);
    if (ok) { if (e) errs.push(`${c.key}: עומד ברצפה (${c.found}) — להסיר את החריג`); continue; }
    if (c.found == null) { errs.push(`${c.key}: הגרסה לא נמצאה ב־${c.file}`); continue; }
    if (!e) errs.push(`${c.key}: ${c.found} < ${c.floor} (${c.file})`);
    else if (e.until < now) errs.push(`${c.key}: החריג פג ב־${e.until} — ${c.found} < ${c.floor}`);
  }
  for (const k of exc.keys()) if (!used.has(k)) errs.push(`${k}: חריג למפתח שהבדיקה לא מכירה`);
  return errs;
}

const m1 = (re, s) => { const m = re.exec(s); return m ? m[1] : null; };
const LOCKS = ['infra/worker/requirements.lock', 'infra/worker/requirements-arm64.lock'];
const pin = (lock, name) => m1(new RegExp('^' + name.replace(/[.\-]/g, '[.\\-_]') + '==(\\S+)', 'mi'), lock);

function collect() {
  const checks = [];
  const add = (key, file, found, floor) => checks.push({ key, file, found, floor });

  // השרתון — Node בתמונה (לפי ההודעות הרשמיות של קו 22; מעבר ל־24 לפני סוף התמיכה ב־22)
  const app = read('infra/app/Dockerfile');
  add('node', 'infra/app/Dockerfile', m1(/^ARG NODE_IMAGE=node:(\d+\.\d+\.\d+)-/m, app), '22.24.0');

  // Node ב־CI — כל node-version
  const wf = path.join(ROOT, '.github/workflows');
  let ciMin = null;
  for (const f of fs.readdirSync(wf).filter((x) => /\.ya?ml$/.test(x))) {
    for (const m of fs.readFileSync(path.join(wf, f), 'utf8').matchAll(/node-version:\s*['"]?(\d+)/g)) {
      if (ciMin == null || cmp(m[1], ciMin) < 0) ciMin = m[1];
    }
  }
  add('ci-node', '.github/workflows', ciMin, '22');

  // העובד — ספריות Python, בשני קובצי הנעילה
  const floors = {
    'curl-cffi': '0.17.1', certifi: '2026.10.19', filelock: '4.3.0', pillow: '13.0.0',
    transformers: '5.10.0', setuptools: '84.1.0', torch: '2.13.0', torchaudio: '2.13.0',
    'yt-dlp': '2026.12.6', 'yt-dlp-ejs': '0.9.0',
  };
  for (const f of LOCKS) {
    const lock = read(f);
    for (const [name, floor] of Object.entries(floors)) {
      const v = pin(lock, name);
      if (v == null && name === 'setuptools') continue; // לא חובה שתהיה בנעילה
      add(name, f, v, floor);
    }
  }

  // pip בתמונת העובד, Deno, רכיבי WARP
  const wd = read('infra/worker/Dockerfile');
  add('pip', 'infra/worker/Dockerfile', m1(/'pip(?:==|>=)(\d+(?:\.\d+)*)/, wd), '26.2');
  add('deno', 'infra/worker/Dockerfile', m1(/^ARG DENO_VERSION=(\S+)/m, wd), '2.8.1');
  add('go', 'infra/worker/Dockerfile', m1(/^ARG GO_VERSION=(\S+)/m, wd), '1.26.12');
  add('wgcf', 'infra/worker/Dockerfile', m1(/^ARG WGCF_VERSION=(\S+)/m, wd), 'v2.3.1');
  add('wireproxy', 'infra/worker/Dockerfile', m1(/^ARG WIREPROXY_VERSION=(\S+)/m, wd), 'v1.1.3');

  // השער
  add('cloudflared', 'infra/compose.yaml', m1(/cloudflared:(\d[\w.]*)@/, read('infra/compose.yaml')), '2026.9.3');

  // ספריות לקוח ותלויות פיתוח
  add('mammoth', 'vendor/mammoth/VERSION', m1(/^mammoth (\S+)/m, read('vendor/mammoth/VERSION')), '1.11.0');
  add('org.json', 'android/app/build.gradle.kts', m1(/org\.json:json:(\d+)/, read('android/app/build.gradle.kts')), '20260719');
  add('firebase-tools', 'firestore/package.json', m1(/"firebase-tools":\s*"[\^~]?([\d.]+)"/, read('firestore/package.json')), '15.0.0');
  return checks;
}

t('השוואת גרסאות', () => {
  assert.strictEqual(cmp('22.24.0', '22.20.0'), 1);
  assert.strictEqual(cmp('2.11.0+cpu', '2.13.0'), -1);
  assert.strictEqual(cmp('v2.3.1', 'v2.3.1'), 0);
  assert.strictEqual(cmp('2026.11.20', '2026.10.19'), 1);
  assert.strictEqual(cmp('26', '26.2'), -1);
  assert.strictEqual(cmp('26.3.1', '26.2'), 1);
});

t('מנגנון החריגים: מתחת לרצפה, חריג בתוקף, חריג שפג, חריג מיותר, מפתח לא מוכר', () => {
  const c = [{ key: 'a', file: 'f', found: '1.0', floor: '2.0' }, { key: 'b', file: 'f', found: '3.0', floor: '2.0' }];
  const ex = (o) => new Map(Object.entries(o));
  assert.strictEqual(evaluate(c, ex({}), '2026-12-12').length, 1, 'מתחת לרצפה בלי חריג');
  assert.deepStrictEqual(evaluate(c, ex({ a: { until: '2027-01-01' } }), '2026-12-12'), [], 'חריג בתוקף');
  assert.match(evaluate(c, ex({ a: { until: '2026-12-01' } }), '2026-12-12')[0], /פג/);
  assert.match(evaluate(c, ex({ a: { until: '2027-01-01' }, b: { until: '2027-01-01' } }), '2026-12-12')[0], /להסיר/);
  assert.match(evaluate(c, ex({ a: { until: '2027-01-01' }, z: { until: '2027-01-01' } }), '2026-12-12')[0], /לא מכירה/);
  assert.match(evaluate([{ key: 'q', file: 'f', found: null, floor: '1' }], ex({}), '2026-12-12')[0], /לא נמצאה/);
});

t('כל הרצפות מתקיימות (או חריג מנומק בתוקף)', () => {
  const errs = evaluate(collect(), loadExceptions(read('infra/dep-exceptions.txt')), today);
  assert.deepStrictEqual(errs, []);
});

t('בסיס השרתון נעול ב־digest', () => {
  assert.match(read('infra/app/Dockerfile'), /^ARG NODE_IMAGE=node:[\w.-]+@sha256:[0-9a-f]{64}$/m);
});

t('העובד: חבילות ההדגמה ומה שרק הן גוררות — לא בנעילה ולא בתמונה', () => {
  const ex = read('infra/worker/excludes.txt');
  for (const p of ['gradio', 'flask', 'pytz']) assert.match(ex, new RegExp('^' + p + '$', 'm'), 'excludes.txt: ' + p);
  for (const f of LOCKS) {
    const lock = read(f);
    assert.match(lock, /--excludes /, f + ': נוצר עם --excludes');
    for (const p of ['gradio', 'gradio-client', 'flask', 'brotli', 'orjson', 'opentelemetry-api', 'fastapi', 'uvicorn', 'starlette', 'python-multipart']) {
      assert.strictEqual(pin(lock, p), null, f + ': ' + p + ' לא אמורה להיות בנעילה');
    }
  }
  const wd = read('infra/worker/Dockerfile');
  assert.match(wd, /find_spec\(m\)\], 'excludes\.txt'/, 'בדיקת עשן בבנייה: החבילות לא הותקנו');
  assert.ok(!/pip==25/.test(wd), 'pip 25 בתמונה');
  // הנעילה בלי החבילות המושמטות — pip שפותר מחדש את התלויות של qwen-asr ידרוש אותן ויפיל את הבנייה (12/12/2026)
  const deps = wd.slice(wd.indexOf('AS deps'), wd.indexOf('AS aligner'));
  assert.match(deps, /pip install [^\n]*--no-deps --require-hashes/, 'התקנת הנעילה הראשית עם --no-deps');
  // audio-separator מייבא pydub ישירות — אחרי ההסרה מהנעילה הראשית הוא בנעילת הקריוקי
  const main = read('infra/worker/requirements.lock'), kar = read('infra/worker/requirements-karaoke.lock');
  assert.ok(pin(main, 'pydub') || pin(kar, 'pydub'), 'pydub זמין ל־audio-separator');
});

t('העובד: Pillow פותח רק פורמטים מוצהרים (בלי זיהוי אוטומטי)', () => {
  const dir = path.join(ROOT, 'translator/vt');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.py'))) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of s.matchAll(/Image\.open\(([^\n]*)/g)) assert.match(m[1], /formats=/, `translator/vt/${f}: Image.open בלי formats=`);
  }
});

console.log(`\n${n} בדיקות עברו`);

// privacy-guard.test.js — שומר פרטיות: הריפו ציבורי (CLAUDE.md סעיף 3).
// נכשל אם קובץ כלשהו בריפו מכיל מספר חשבון IBKR, טוקן Flex, מפתח Google מחוץ
// לקובץ ההגדרות של Firebase, או כתובת מייל פרטית. הבדיקה לא מכילה את הערכים עצמם —
// רק תבניות — כדי שהיא לא תחשוף בעצמה את מה שהיא שומרת.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const root = path.join(__dirname, '..');
let n = 0;
const fails = [];
function ok(cond, name) { n++; if (!cond) fails.push(name); else console.log('ok - ' + name); }

let files;
try {
  files = execSync('git -c core.quotepath=off ls-files', { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean); // 28/10: quotepath=off — אחרת קבצים בשם עברי (היומן!) מדולגים
} catch (e) {
  // בלי git (למשל ארכיון) — סורקים את תיקיית הפרויקט
  files = [];
  const walk = (d) => { for (const f of fs.readdirSync(path.join(root, d))) {
    if (f === '.git' || f === 'node_modules') continue;
    const rel = d ? d + '/' + f : f; const st = fs.statSync(path.join(root, rel));
    if (st.isDirectory()) walk(rel); else files.push(rel); } };
  walk('');
}
const textExt = /\.(js|md|html|css|json|yml|yaml|webmanifest|txt|py|sh|tsv)$/i;   // v355: גם העובד בענן (translator/)
files = files.filter((f) => textExt.test(f) && fs.existsSync(path.join(root, f)));
ok(files.length > 20, 'נסרקו ' + files.length + ' קבצים');

// 23/10/2026: קובץ צד שלישי מקובע — מפענח ה־AC-3 (WASM בתוך מחרוזת: טבלאות של 0/1 נראות כמו "20+ ספרות").
// מוחרג רק כשהקובץ זהה בדיוק לטביעה ב־VERSION — כל שינוי בו נסרק כרגיל.
const PINNED = new Set(['vendor/mediabunny/ac3-worker.js'].filter((f) => {
  try {
    const h = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
    return fs.readFileSync(path.join(root, 'vendor/mediabunny/VERSION'), 'utf8').includes(f.split('/').pop() + ' ') &&
      new RegExp(f.split('/').pop().replace('.', '\\.') + '\\s+sha256 ' + h).test(fs.readFileSync(path.join(root, 'vendor/mediabunny/VERSION'), 'utf8'));
  } catch (e) { return false; }
}));
const DUMMY_TOKEN = '1234567890'.repeat(3).slice(0, 24); // הטוקן המדומה של בדיקות השרתון
const rules = [
  { name: 'מספר חשבון IBKR', re: /\b[UI]\d{7,8}\b/g },
  // 21/12/2026: טבלת ה־md5 ב־sw.js (נוצרת ב־swgen) — גיבוב הקסדצימלי שיוצא ברובו ספרות נראה כמו טוקן.
  // מוחרג רק כשכל הערך הוא 32 תווי הקס בשורת `"./קובץ": "..."` של sw.js — טוקן Flex לעולם לא נראה כך.
  { name: 'טוקן Flex (20+ ספרות)', re: /(?<![\d.])\d{20,}(?![\d.])/g, allow: (m) => m === DUMMY_TOKEN,
    allowAt: (f, src, i, m) => f === 'sw.js' && /^\s*"\.\/[^"]+": "[0-9a-f]{32}",?$/.test(src.slice(src.lastIndexOf('\n', i) + 1, src.indexOf('\n', i))) &&
      /^[0-9a-f]{32}$/.test((src.slice(i - 32, i + 32).match(/[0-9a-f]{32}/) || [''])[0]) && m.length < 32 },
  { name: 'מפתח Google API', re: /AIza[0-9A-Za-z_-]{30,}/g, allowFile: (f) => f === 'firebase-config.js' },
  { name: 'כתובת מייל פרטית', re: /[A-Za-z0-9._%+-]+@(gmail|yahoo|hotmail|outlook|icloud|walla)\.[a-z.]+/gi },
  { name: 'Query ID בטקסט', re: /Query ?ID[^\n]{0,12}?\b\d{6,}\b/gi, allow: (m) => /999999/.test(m) },
];
for (const r of rules) {
  const hits = [];
  for (const f of files) {
    if (f === 'tests/privacy-guard.test.js') continue;
    if (r.allowFile && r.allowFile(f)) continue;
    if (PINNED.has(f)) continue;
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of src.matchAll(r.re)) {
      if (r.allow && r.allow(m[0])) continue;
      if (r.allowAt && r.allowAt(f, src, m.index, m[0])) continue;
      const line = src.slice(0, m.index).split('\n').length;
      hits.push(f + ':' + line); // לא מדפיסים את הערך עצמו
    }
  }
  ok(hits.length === 0, r.name + (hits.length ? ' — נמצא ב: ' + hits.slice(0, 5).join(', ') : ': לא נמצא'));
}

if (fails.length) {
  for (const f of fails) console.error('FAIL - ' + f);
  console.error('\nמידע פרטי בריפו הציבורי. להסיר לפני push (CLAUDE.md סעיף 3).');
  process.exit(1);
}
console.log('\n' + n + ' בדיקות עברו');

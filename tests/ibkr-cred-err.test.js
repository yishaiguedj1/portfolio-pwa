/* 01/01/2027: הטוקן של Flex פג ב־21/12, והעדכון האוטומטי נכשל 10 ימים בשתיקה מוחלטת.
   ארבעה באגים, כל אחד מהם לבדו היה מספיק כדי למנוע את האירוע:
   1. כישלון שקט נזרק לפח (if (silent) return) — בלי שום סימן למשתמש.
   2. הסיבה נכתבה רק אל #ibkrErr שמאחורי הדיאלוג — הכותרת הייתה כללית.
   3. ibkrFriendlyErr לא נקראה בנתיב הכשל החלקי — הוצג flex_1012 גולמי, והכותרת אמרה
      "המתן כמה דקות ונסה שוב", עצה שלא יכולה לעזור לטוקן שפג.
   4. 1012 סווג כ"תקלה חולפת" — האפליקציה ניסתה שוב כל יום בלי סיכוי, ושרפה בקשות אצל IBKR. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const store = {};
function elStub() { return { value: '', textContent: '', innerHTML: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, appendChild() {}, dataset: {}, style: {}, setAttribute() {}, querySelectorAll: () => [], querySelector: () => null }; }
const els = {};
const sandbox = {
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  document: { addEventListener() {}, getElementById: (id) => (els[id] || (els[id] = elStub())), querySelectorAll: () => [], querySelector: () => null, createElement: () => elStub() },
  window: {}, navigator: {}, location: { reload() {} }, AbortController, fetch: async () => { throw new Error('no fetch'); },
  setTimeout, clearTimeout, confirm: () => true, console,
};
vm.createContext(sandbox);
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
vm.runInContext(app + '\n;globalThis.__t = { ibkrIsCredErr, ibkrIsLockoutErr, ibkrIsThrottleErr, ibkrSilentResult, ibkrFriendlyErr, ibkrRememberErr, ibkrForgetErr, ibkrSaveCfg, ibkrCfg, renderIbkrCard, STRINGS };', sandbox, { filename: 'app.js' });
const T = sandbox.__t;

/* ---- 1. סיווג: מה דורש פעולה של המשתמש ומה ייפתר מעצמו ---- */
for (const c of ['1012', '1013', '1014', '1015', '1016']) {
  ok(T.ibkrIsCredErr('flex_' + c), 'flex_' + c + ' = שגיאה שדורשת פעולה של המשתמש');
}
ok(T.ibkrIsCredErr(new Error('chunk failed: flex_1012 — Token has expired')), 'הטוקן שפג מזוהה גם בתוך הודעה מלאה (המקרה מ־21/12)');
for (const c of ['1003', '1018', '1020', '1025', '1001', '1017']) {
  ok(!T.ibkrIsCredErr('flex_' + c), 'flex_' + c + ' — לא דורש פעולה; ניסיון חוזר עשוי לעזור');
}
ok(!T.ibkrIsCredErr('') && !T.ibkrIsCredErr(null) && !T.ibkrIsCredErr('flex_10125'), 'ריק / קוד ארוך יותר — לא מזוהה בטעות');
ok(!T.ibkrIsLockoutErr('flex_1012') && !T.ibkrIsThrottleErr('flex_1012'), 'טוקן שפג אינו נעילה ואינו חריגת קצב');

/* ---- 2. העדכון האוטומטי מפסיק לנסות (הבאג: 10 ימי ניסיונות חסרי סיכוי) ---- */
ok(T.ibkrSilentResult('', null, new Error('flex_1012')) === 'fail', 'טוקן שפג → fail, לא מנסים שוב מחר');
ok(T.ibkrSilentResult('', { _chunks: [{ ok: false, error: 'flex_1012' }] }) === 'fail', 'גם כשהכשל הוא בחלק בודד — fail');
ok(T.ibkrSilentResult('', null, new Error('Failed to fetch')) === 'retry', 'תקלת רשת — עדיין מנסים שוב');
ok(T.ibkrSilentResult('', { _chunks: [{ ok: false, error: 'flex_1003' }] }) === 'retry', 'הדוח עוד לא פורסם — עדיין מנסים שוב');
ok(T.ibkrSilentResult('ok', null, null) === 'ok', 'הצלחה — ok');

/* ---- 3. ההודעה למשתמש: הסבר, לא קוד גולמי ---- */
const he = T.STRINGS.he;
ok(T.ibkrFriendlyErr('flex_1012') === he.ibkrErrTokenExp, 'flex_1012 מתורגם ל"הטוקן פג תוקף — צור טוקן חדש"');
ok(!/המתן|נסה שוב בעוד/.test(he.ibkrErrTokenExp), 'ההודעה על טוקן שפג לא מציעה להמתין — המתנה לא תעזור לעולם');
ok(/flex_1012/.test(he.ibkrErrTokenExp) === false, 'ההודעה לא מכילה את הקוד הגולמי');
for (const k of ['ibkrAutoFailed', 'ibkrAutoFailedDays']) {
  ok(typeof he[k] === 'string' && he[k] && typeof T.STRINGS.en[k] === 'string' && T.STRINGS.en[k], k + ' קיימת בעברית ובאנגלית');
}

/* ---- 4. מבנה: הכותרת והכפתור בנתיב הכשל החלקי ---- */
ok(/const credErr = \(fails\.find\(\(c\) => ibkrIsCredErr\(c\.error\)\) \|\| \{\}\)\.error/.test(app), 'הכשל החלקי מזהה שגיאת פרטי חיבור');
ok(/const head = credErr \? ibkrFriendlyErr\(credErr\)/.test(app), 'הכותרת היא ההסבר למשתמש, לא "הסנכרון לא הושלם" הכללי');
ok(/uiFail\(head, !locked && !throttled && !credErr\)/.test(app), 'טוקן שפג — בלי כפתור "נסו שוב" (הוא לא יכול לעזור)');
ok(/err: ibkrFriendlyErr\(c\.error \|\| ''\)/.test(app), 'פירוט החלקים שנכשלו עובר דרך התרגום, לא קוד גולמי');

/* ---- 5. כישלון שקט משאיר סימן ---- */
ok(/ibkrRememberErr\(e && e\.message, acctId\);\s+\/\/ 01\/01\/2027[^\n]*\n\s+if \(silent\) return;/.test(app), 'ה־catch זוכר את השגיאה לפני היציאה השקטה');
ok(/ibkrRememberErr\(credErr \|\| \(fails\[0\] \|\| \{\}\)\.error, acctId\);[\s\S]{0,80}if \(silent\) return result;/.test(app), 'גם כשל חלקי שקט נזכר לפני היציאה');

T.ibkrSaveCfg({ lastErr: '', lastErrAt: 0, lastSync: 1000 });
T.ibkrRememberErr('flex_1012 — Token has expired', 'main');
let c = T.ibkrCfg();
ok(c.lastErr && c.lastErrAt > 0 && c.lastErrAcct === '', 'השגיאה נשמרה (ובחשבון הראשי — בלי מזהה חשבון)');
ok(c.lastErr.length <= 120, 'הטקסט נחתך — לא נשמר פלט ארוך');
T.ibkrRememberErr('', 'main');
ok(T.ibkrCfg().lastErr === c.lastErr, 'הודעה ריקה לא דורסת שגיאה קיימת');
T.ibkrForgetErr();
ok(!T.ibkrCfg().lastErr && !T.ibkrCfg().lastErrAt, 'סנכרון מוצלח / פרטים חדשים — השגיאה נשכחת');

/* ---- 6. הסימן בכרטיס: מופיע כשצריך, לא דורס הודעה חיה, נעלם אחרי הצלחה ---- */
const errEl = sandbox.document.getElementById('ibkrErr');
const dayMs = 86400000;
const render = (cfg, pre) => {
  T.ibkrSaveCfg(cfg);
  errEl.textContent = pre || '';
  T.renderIbkrCard();
  return errEl.textContent;
};
const old = { lastErr: 'flex_1012', lastErrAt: Date.now() - 10 * dayMs, lastSync: Date.now() - 11 * dayMs };
const shown = render(old);
ok(/10/.test(shown) && shown.includes(he.ibkrErrTokenExp), 'אחרי 10 ימים — "נכשל כבר 10 ימים" + הסיבה (בדיוק המקרה שקרה)');
ok(render(Object.assign({}, old, { lastErrAt: Date.now() - 1000 })) === he.ibkrAutoFailed.replace('{err}', he.ibkrErrTokenExp), 'פחות מיממה — בלי ספירת ימים');
ok(render(Object.assign({}, old, { lastSync: Date.now() })) === '', 'סנכרון מוצלח אחרי השגיאה — הסימן נעלם מעצמו');
ok(render(Object.assign({}, old, { lastErr: '' })) === '', 'בלי שגיאה זכורה — אין סימן');
ok(render(old, 'הודעה חיה') === 'הודעה חיה', 'לא דורס הודעה של סנכרון שרץ עכשיו');

console.log('\n' + n + ' בדיקות עברו');

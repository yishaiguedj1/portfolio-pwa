/* בדיקות ערכת נושא ל־v29: בהיר/כהה/מערכת, שמירה מקומית, ושילוב עם שפה וכיוון.
   הרצה: node tests/theme.test.js */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

let n = 0;
const ok = (cond, name) => { n++; assert(cond, name); console.log('ok -', name); };

const root = path.join(__dirname, '..');
const appSrc = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

/* ---------- stubs ---------- */
const store = {};
const localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};
function elStub() {
  const cls = new Set();
  return {
    value: '', textContent: '', innerHTML: '', placeholder: '', title: '',
    classList: {
      add: (c) => cls.add(c), remove: (c) => cls.delete(c),
      toggle: (c, f) => { if (f) cls.add(c); else cls.delete(c); },
      contains: (c) => cls.has(c),
    },
    addEventListener() {}, appendChild() {}, dataset: {}, style: {},
    setAttribute() {}, disabled: false,
  };
}
const els = {};
const docEl = { lang: '', dir: '', dataset: {} };
let sysDark = false;
const matchMedia = () => ({ matches: sysDark, addEventListener() {}, addListener() {} });
const document = {
  addEventListener() {},
  getElementById: (id) => (els[id] || (els[id] = elStub())),
  querySelectorAll: () => [],
  querySelector: () => null,
  createElement: () => elStub(),
  documentElement: docEl,
  title: '',
};
const sandbox = {
  localStorage, document,
  window: { matchMedia }, navigator: {}, location: { reload() {} },
  setTimeout, clearTimeout, confirm: () => true, console,
};
vm.createContext(sandbox);
vm.runInContext(
  appSrc + '\n;globalThis.__th = { getThemeMode, setThemeMode, resolveTheme, applyTheme, renderThemeToggle, LS_THEME, setLang, getLang, t, cssVar, applyI18n, themeIcon, themeNext, THEME_ORDER, ICON_SUN, ICON_MOON, ICON_THEME_SYS };',
  sandbox, { filename: 'app.js' });
// מנטרלים רינדורים כבדים — כאן נבדקת מכניקת הערכה/שפה, לא הציור
vm.runInContext('renderAll = undefined; renderIbkrCard = undefined; renderTdKeyStatus = undefined; updateSourceLabel = undefined;', sandbox);
const T = sandbox.__th;
ok(!!T, 'מנוע הערכה נטען');

/* ---------- 1. ברירת מחדל: מערכת ---------- */
Object.keys(store).forEach((k) => delete store[k]);
ok(T.getThemeMode() === 'system', 'ברירת מחדל: system');
sysDark = false;
ok(T.resolveTheme() === 'light', 'מערכת בהירה → light');
sysDark = true;
ok(T.resolveTheme() === 'dark', 'מערכת כהה → dark');
sysDark = false;

/* ---------- 2. בחירה ידנית נשמרת ומוחלת ---------- */
T.setThemeMode('dark');
ok(store[T.LS_THEME] === 'dark', 'הבחירה נשמרת ב־localStorage');
ok(docEl.dataset.theme === 'dark', 'data-theme=dark על <html>');
ok(els.themeDark.classList.contains('active'), 'כפתור כהה מסומן');
ok(!els.themeLight.classList.contains('active'), 'כפתור בהיר לא מסומן');
T.setThemeMode('light');
ok(docEl.dataset.theme === 'light', 'data-theme=light');
ok(els.themeLight.classList.contains('active'), 'כפתור בהיר מסומן');
T.setThemeMode('system');
ok(docEl.dataset.theme === 'light', 'system + מערכת בהירה → light');
ok(els.themeSystem.classList.contains('active'), 'כפתור מערכת מסומן');
sysDark = true;
T.applyTheme();
ok(docEl.dataset.theme === 'dark', 'system עוקב אחרי מערכת כהה');
sysDark = false;
T.applyTheme();

/* ---------- 3. ערך לא תקין נופל ל־system ---------- */
store[T.LS_THEME] = 'junk';
ok(T.getThemeMode() === 'system', 'ערך לא תקין → system');
delete store[T.LS_THEME];

/* ---------- 4. שילוב שפה + ערכה + כיוון ---------- */
T.setThemeMode('dark');
T.setLang('en');
ok(docEl.dir === 'ltr' && docEl.lang === 'en', 'אנגלית: dir=ltr');
ok(docEl.dataset.theme === 'dark', 'הערכה נשמרת אחרי החלפת שפה');
ok(T.t('themeDark') === 'Dark', 'מחרוזת ערכה באנגלית');
T.setLang('he');
ok(docEl.dir === 'rtl' && docEl.lang === 'he', 'עברית: dir=rtl');
ok(docEl.dataset.theme === 'dark', 'הערכה נשמרת גם בחזרה לעברית');
ok(T.t('themeDark') === 'כהה', 'מחרוזת ערכה בעברית');
T.applyI18n();
ok(docEl.dataset.theme === 'dark', 'applyI18n לא דורס את הערכה');

/* ---------- 5. cssVar נופל לברירת מחדל בלי דפדפן ---------- */
ok(T.cssVar('--gain', '#137333') === '#137333', 'cssVar מחזיר fallback בטסטים');
ok(T.cssVar('--nope', 'x') === 'x', 'cssVar למפתח לא קיים');

/* ---------- 6. כפתורי הערכה קיימים ב־HTML עם מפתחות i18n ---------- */
for (const [id, key] of [['themeLight', 'themeLight'], ['themeSystem', 'themeSystem'], ['themeDark', 'themeDark']]) {
  ok(html.includes('id="' + id + '"'), 'כפתור ' + id + ' קיים ב־HTML');
  ok(html.includes('data-i18n="' + key + '"'), 'ל־' + id + ' יש data-i18n=' + key);
}
ok(html.includes('pwa_theme_v1'), 'סקריפט ה־pre-paint קיים ב־<head>');
ok(html.includes('id="themeColorMeta"'), 'meta theme-color עם id לעדכון דינמי');

/* ---------- 7. טוקני הערכה ב־CSS ---------- */
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
ok(css.includes('[data-theme="dark"]'), 'בלוק ערכת כהה קיים ב־CSS');
for (const tok of ['--bg', '--surface', '--glass', '--primary', '--gain', '--loss', '--on-surface']) {
  const inDark = css.split('[data-theme="dark"]')[1] || '';
  ok(inDark.includes(tok + ':'), 'טוקן ' + tok + ' מוגדר גם בערכה הכהה');
}
ok(!/text-align:\s*(left|right)/.test(css), 'אין text-align פיזי ב־CSS');
ok(css.includes('backdrop-filter'), 'אפקט זכוכית (backdrop-filter) קיים');

/* ---------- 8. הלחצן בשלושה מצבים (בקשת המשתמש): מחזור בהיר ← כהה ← מערכת, והאייקון של המצב הנבחר ---------- */
ok(JSON.stringify(T.THEME_ORDER) === '["light","dark","system"]', 'סדר המחזור: בהיר, כהה, מערכת');
ok(T.themeNext('light') === 'dark', 'מחזור: בהיר ← כהה');
ok(T.themeNext('dark') === 'system', 'מחזור: כהה ← מערכת');
ok(T.themeNext('system') === 'light', 'מחזור: מערכת ← בהיר (סוגר מעגל)');
T.setThemeMode('light');
ok(T.themeNext() === 'dark', 'themeNext בלי ארגומנט קורא את המצב השמור');
ok(T.themeIcon('light') === T.ICON_SUN, 'בהיר → שמש');
ok(T.themeIcon('dark') === T.ICON_MOON, 'כהה → ירח');
ok(T.themeIcon('system') === T.ICON_THEME_SYS, 'מערכת → האייקון המשולב');
T.setThemeMode('system');
ok(T.themeIcon() === T.ICON_THEME_SYS, 'themeIcon בלי ארגומנט — לפי המצב השמור (לא לפי הערכה בפועל)');
/* האייקון המשולב: אותן שמונה קרניים של ICON_SUN, ובמרכז הסהר במקום העיגול */
const rays = T.ICON_SUN.match(/<line [^>]*\/>/g) || [];
ok(rays.length === 8, 'ICON_SUN: שמונה קרניים');
ok(rays.every((r) => T.ICON_THEME_SYS.includes(r)), 'האייקון המשולב מכיל את שמונה הקרניים המקוריות, מילה במילה');
ok(!T.ICON_THEME_SYS.includes('<circle'), 'במרכז אין את עיגול השמש — הוחלף בסהר');
ok(/<path d="M16\.68 12\.42A4\.68 4\.68 0 1 1 /.test(T.ICON_THEME_SYS), 'הסהר הוא ICON_MOON מוקטן ב־0.52 סביב (12,12)');
ok(T.ICON_THEME_SYS.includes('viewBox="0 0 24 24"') && T.ICON_THEME_SYS.includes('stroke-width="2"'),
  'אותו viewBox ואותו עובי קו כמו כל האייקונים');

/* הלחצן המשותף לאקדמיה ולסטודיו (shell.js) משתמש באותן פונקציות מ־core */
const shellSrc = fs.readFileSync(path.join(root, 'shell.js'), 'utf8');
ok(shellSrc.includes('themeIcon()'), 'shell.js מצייר את הלחצן עם themeIcon');
ok(shellSrc.includes('setThemeMode(themeNext())'), 'shell.js מקדם במחזור עם themeNext');
ok(!/resolveTheme\(\) === 'dark' \? 'light' : 'dark'/.test(shellSrc), 'לא נשאר מתג דו־מצבי ב־shell.js');
ok(!/resolveTheme\(\) === 'dark' \? 'light' : 'dark'/.test(appSrc), 'לא נשאר מתג דו־מצבי ב־app.js');
const coreSrc = fs.readFileSync(path.join(root, 'core.js'), 'utf8');
ok(coreSrc.includes('ICON_THEME_SYS') && coreSrc.includes('function themeNext'),
  'core.js (נוצר) כולל את האייקון ואת המחזור — אותו לחצן בשלוש האפליקציות');

console.log('\nכל בדיקות הערכה עברו: ' + n + ' assertions');

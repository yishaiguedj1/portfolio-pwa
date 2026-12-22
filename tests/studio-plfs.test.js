// 19/12/2026 (בקשת המשתמש, שני הסרטונים של יוטיוב): 1. הגדלת הנגן = מסך מלא אופקי תמיד, והקטנה = חזרה לעמוד האנכי הרגיל.
// 2. הקשה על המסך בזמן ניגון מציגה את הפקדים — ולא משהה את הסרטון.
// הרצה: node tests/studio-plfs.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const pl = fs.readFileSync(path.join(root, 'studioplay.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'studio.css'), 'utf8');
const grab = (name) => { const a = pl.indexOf('  function ' + name + '('); return pl.slice(a, pl.indexOf('\n  }\n', a) + 4); };

/* 1. הנעילה עצמה — אופקי לסרטון רוחבי, אנכי לסרטון לאורך (לפי ת־נגן) */
function run(vid, wasTall, support) {
  const calls = [];
  const ori = support ? { lock: (m) => { calls.push('lock:' + m); return Promise.resolve(); }, unlock: () => calls.push('unlock') } : null;
  const box = {
    screen: ori ? { orientation: ori } : {}, v: vid, oriWas: wasTall, oriHeld: false, oriT: 0, calls,
    setTimeout: (f) => { box.timer = f; return 7; }, clearTimeout: () => { box.cleared = true; },
  };
  vm.createContext(box);
  const src = pl.match(/ {2}const scrOri = [^\n]*/)[0] + '\n' + grab('oriLock') + grab('oriBack') + '\nthis.oriLock = oriLock; this.oriBack = oriBack;';
  vm.runInContext(src, box);
  return box;
}
let b = run({ videoWidth: 1920, videoHeight: 1080 }, true, true);
b.oriLock();
ok(b.calls.join() === 'lock:landscape', 'הגדלה: סרטון רוחבי → נעילה לאופקי');
ok(b.oriHeld === true, 'הנעילה נרשמת (כדי לשחרר ביציאה)');
b.oriBack();
ok(b.calls.join() === 'lock:landscape,lock:portrait', 'הקטנה: חזרה לעמוד האנכי');
b.timer();
ok(b.calls.join() === 'lock:landscape,lock:portrait,unlock', 'ואז שחרור — המכשיר שוב חופשי לסיבוב');
ok(b.oriHeld === false, 'אחרי היציאה אין נעילה פתוחה');

b = run({ videoWidth: 1080, videoHeight: 1920 }, true, true);
b.oriLock();
ok(b.calls.join() === 'lock:portrait', 'סרטון לאורך נשאר לאורך (לא מסובבים סתם)');

b = run({ videoWidth: 1920, videoHeight: 1080 }, false, true);
b.oriLock(); b.oriBack();
ok(b.calls.join() === 'lock:landscape,unlock', 'עמוד שלא היה אנכי (טאבלט/מחשב) — ביציאה רק שחרור, בלי כפייה לאנכי');

b = run({ videoWidth: 1920, videoHeight: 1080 }, true, false);
b.oriLock(); b.oriBack();
ok(b.calls.length === 0 && b.oriHeld === false, 'דפדפן בלי screen.orientation — לא נופלים וכלום לא קורה');

/* 2. החיבור: הכפתור מבקש מסך מלא וזוכר את מצב העמוד; הנעילה על אירוע המסך המלא (גם ב"חזור" של המערכת) */
const fsSrc = pl.slice(pl.indexOf("const fsB = ib('fs'"), pl.indexOf("const fsB = ib('fs'") + 600);
ok(/oriWas = winTall\(\)/.test(fsSrc) && /wrap\.requestFullscreen\(/.test(fsSrc), 'הכפתור: זוכר שהעמוד אנכי ומבקש מסך מלא');
ok(/document\.exitFullscreen\(\)/.test(fsSrc), 'הכפתור במסך מלא: יציאה');
ok(/fullscreenchange'[\s\S]{0,220}fullscreenElement === wrap\) oriLock\(\); else oriBack\(\)/.test(pl), 'הנעילה והשחרור תלויים באירוע המסך המלא');
ok(/clearTimeout\(oriT\); oriBack\(\);/.test(pl), 'הריסת הנגן משחררת את הנעילה');

/* 3. הקשה על המסך בזמן ניגון */
const tap = pl.slice(pl.indexOf("wrap.addEventListener('click'"), pl.indexOf("// לחיצה ארוכה על התמונה"));
ok(/if \(wrap\.classList\.contains\('hide'\)\) \{ poke\(\); return; \}/.test(tap), 'פקדים מוסתרים → הקשה מציגה אותם מיד, בלי השהיה');
ok(!/v\.pause\(\)|toggle\(\)/.test(tap), 'הקשה על המסך לא משהה את הסרטון');
ok(/revealAt && now - revealAt < 350\)\) return;/.test(tap) && /closest\('\.st-pl-b'\)[\s\S]{0,60}stopPropagation/.test(tap), 'הקשה שנחתה בדיוק כשהפקדים חזרו לא מפעילה כפתור');
ok(/if \(wrap\.classList\.contains\('hide'\)\) revealAt = Date\.now\(\);/.test(pl), 'הרגע שבו הפקדים חזרו נרשם ב־poke');
ok(/now - lastTap < 300 && side/.test(tap), 'הקשה כפולה בצד לדילוג — נשמרה');
ok(/tapT = setTimeout\(\(\) => \{ wrap\.classList\.add\('hide'\); \}/.test(tap), 'פקדים גלויים → נגיעה במקום ריק מסתירה אותם — גם כשהסרטון מושהה');

/* 3ב. 21/12/2026: ההופעה ברגע המגע, ולא כשהאצבע עוזבת */
const pd = pl.slice(pl.indexOf("wrap.addEventListener('pointerdown'"), pl.indexOf("wrap.addEventListener('pointermove'"));
ok(/contains\('hide'\)\) \{ revealTap = Date\.now\(\); poke\(\); \}/.test(pd), 'pointerdown: הפקדים מופיעים עם מגע האצבע');
ok(/revealTap && now - revealTap < 600\) \{ revealTap = 0; return; \}/.test(tap), 'ה־click שסוגר את אותה נגיעה לא מסתיר אותם מיד');
ok(/revealTap && now - revealTap < 600\)[\s\S]{0,120}closest\('\.st-pl-b'\)\) \{ revealTap = 0; e\.stopPropagation/.test(tap), 'ואותה נגיעה גם לא מפעילה כפתור — גם אם האצבע נחה לפני שעזבה');
ok(/if \(held\) \{ held = false; revealTap = 0;/.test(tap), 'לחיצה ארוכה מאפסת את הסימון');
ok(/\.st-pl-ui \{[^}]*transition: opacity \.14s ease-out; \}/.test(css) && /\.st-pl\.hide \.st-pl-ui \{[^}]*transition: opacity \.24s ease; \}/.test(css), 'עיצוב: הופעה מהירה, היעלמות רכה');
ok(/\.st-pl-sub \{ transition: bottom \.14s ease-out, top \.14s ease-out; \}/.test(css) && /\.st-pl\.hide \.st-pl-sub \{ transition: bottom \.24s ease, top \.24s ease; \}/.test(css), 'שורת הכתוביות זזה באותו תזמון — תנועה אחת');

/* 4. עיצוב: במסך מלא הנגן ממלא את המסך */
ok(/\.st-pl:fullscreen \{ aspect-ratio: auto; width: 100%; height: 100%; \}/.test(css), 'במסך מלא בלי יחס 16/9 — הנגן ממלא את המסך');
ok(/\.st-pl\.hide \.st-pl-mid \.st-pl-b \{ pointer-events: none; \}/.test(css), 'פקדים מוסתרים — כפתור ההשהיה שבמרכז אינו לחיץ (אחרת נגיעה במרכז המסך משהה)');
ok(/\.st-pl-mid \.st-pl-b \{ pointer-events: auto; \}/.test(css), 'וכשהם גלויים — הכפתור לחיץ כרגיל');

console.log('\nכל ' + n + ' הבדיקות עברו');

// v353 (17/12/2026) — "חלק מהתוכן חסר בקורא": בלוק מונוליטי גבוה מעמוד נחתך בעימוד עמודות והטקסט אבוד.
// נמדד ב־Chromium מול EPUB משחזר: 8/11 פסקאות נגישות לפני, 11/11 אחרי (שתי השכבות).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }

const lib = fs.readFileSync(path.join(__dirname, '..', 'library.js'), 'utf8');

/* ---------- שכבה א': הכלל ב־bookCSS ---------- */
const iCss = lib.indexOf('function bookCSS');
const css = lib.slice(iCss, lib.indexOf('\n}\n', iCss));
ok(/body, body \*:not\(img\):not\(svg\):not\(svg \*\):not\(video\):not\(canvas\):not\(#_snbA\):not\(#_snbB\):not\(#_snbC\) \{ overflow: visible !important; contain: none !important; content-visibility: visible !important; \}/.test(css),
  'bookCSS משחרר overflow, contain ו־content-visibility על בלוקים (ולא על מדיה)');
// v354: בלי שלושת ה־:not(#id) הכלל מפסיד לכל `.turn { overflow: hidden !important }` בספר (class=10 מול 6) — נמדד
ok((css.match(/:not\(#_snb[A-C]\)/g) || []).length === 3, 'שלושה :not(#id) — specificity גבוה מכלל class עם !important בספר');
ok(!/\bhtml[^{]*\{[^}]*overflow:\s*visible/.test(css),
  'ה־overflow של documentElement לא נגוע — הוא של מנוע העימוד');

/* ---------- שכבה ב': readerUnclip רצה באמת ---------- */
const iU = lib.indexOf('const UNCLIP_SKIP');
const src = lib.slice(iU, lib.indexOf('\n}\n', lib.indexOf('function readerUnclip')) + 2);
ok(iU > 0 && /function readerUnclip\(doc\)/.test(src), 'readerUnclip קיימת');
ok(/const unclip = \(\) => \{ try \{[\s\S]{0,900}?readerUnclip\(doc\)/.test(lib),
  'wireDoc קורא ל־readerUnclip אחרי שהעימוד מוכן');
// v354: סריקה אחת לא מספיקה — הגופן נטען אחרי העימוד הראשון, והגדרות משנות גבהים בלי אירוע load
ok(/doc\.fonts\.ready\.then\(\(\) => setTimeout\(unclip, 0\)\)/.test(lib), 'סריקה חוזרת אחרי טעינת הגופן');
/* v940: העיתוי. ב-rAF הסריקה רצה אחרי ה-paint — נמדד מול המנוע האמיתי: הבועה מוצגת שני frames בצורתה
   החתוכה ורק ב-frame 2 משתנה (קפיצה שהעין קולטת). ב-microtask: block כבר ב-frame 0. */
ok(/Promise\.resolve\(\)\.then\(unclip\)/.test(lib),
  'הסריקה הראשונה ב-microtask — אחרי render() של המנוע ולפני ה-paint');
const iMicro = lib.indexOf('Promise.resolve().then(unclip)');
const iRaf = lib.indexOf('requestAnimationFrame(unclip)');
ok(iMicro > 0 && iRaf > iMicro, 'ה-rAF נשאר *אחרי* ה-microtask — רשת ביטחון בלבד, לא המסלול הראשי');

// v943 (סרטון המשתמש 19/12/2026, "עדיין יש את הקפיצה במעברים"): שחרור בלי עימוד מחדש = קפיצה.
// המנוע מודד את המסמך פעם אחת, אנחנו משנים את הפריסה אחריו, והוא מתקן רק כשה-ResizeObserver שלו
// נורה — frame אחרי ה-paint. נמדד בהאטת מעבד ×10: 4/10 מעברים הציגו עמוד חלקי ואז קפצו; עם
// render() סינכרוני — 0/10. לכן כל נתיב שמשחרר חייב לקרוא ל-render() מיד, באותו frame.
ok(/if \(readerUnclip\(doc\)\) \{[^}]*r\.render\(\)/.test(lib),
  'wireDoc: אחרי שחרור בפועל — render() מיד, באותו frame');
ok(/freed \+= readerUnclip\(c\.doc\)[\s\S]{0,120}if \(freed && r\.render\) r\.render\(\)/.test(lib),
  'readerUnclipAll (שינוי הגדרות): אותו עימוד מחדש, רק כששוחרר משהו');
{
  const m = lib.match(/function readerUnclipAll\(\)[\s\S]*?\n\}/);
  ok(m && /if \(freed/.test(m[0]), 'העימוד מחדש מותנה בשחרור — ספר תקין לא משלם על זה');
}

// v945 (סרטון המשתמש 19/12/2026, "עדיין אותו דבר לא עובד טוב"): השכפול שאנימציית הדפדוף מציירת
// (ensureNeighbor ב-pagecurl.js) נבנה מה-URL מאפס, ולכן שחרור החיתוך לא חל עליו. ה-CSS לבדו אינו
// מספיק — בועה מונוליטית נשארת כזו. נמדד: השכפול חישב 2 עמודים במקום 3, כלומר האנימציה הציגה
// פריסה אחרת מזו שתוצג בסוף. חייב לרוץ לפני n.pages, שנגזר מהטווח.
{
  const curl = fs.readFileSync(path.join(__dirname, '..', 'pagecurl.js'), 'utf8');
  ok(/env\.unclip/.test(curl), 'pagecurl: השכפול של הפרק השכן משחרר גם הוא את החיתוך');
  const iU = curl.indexOf('env.unclip'), iP = curl.indexOf('n.pages = Math.max');
  ok(iU > 0 && iP > iU, 'השחרור קודם לחישוב n.pages — אחרת מספר העמודים נגזר מפריסה לא נכונה');
  const iF = curl.indexOf('await d.fonts.ready');
  ok(iF > 0 && iU > iF, 'השחרור אחרי fonts.ready — הגבהים כבר סופיים');
  ok(/unclip: \(doc\) =>[^\n]*readerUnclip\(doc\)/.test(lib), 'library מספק את unclip ל-pagecurl דרך env');
}
ok(/function readerUnclipAll\(\)/.test(lib) && /requestAnimationFrame\(readerUnclipAll\)/.test(lib),
  'applyReaderStyle (גודל גופן / ריווח / ערכה) מפעיל סריקה חוזרת');

const ctx = vm.createContext({});
vm.runInContext(src + '\nthis.readerUnclip = readerUnclip;', ctx);
const run = ctx.readerUnclip;

/* DOM מדומה: עמודה בגובה 742 (טלפון), כמו במדידה */
const COL = 742;
function el(tag, o = {}) {
  const st = {};
  const cs = Object.assign({ overflow: 'visible', contain: 'none', maxHeight: 'none', height: 'auto', position: 'static', display: 'block' }, o.cs);
  cs.getPropertyValue = (k) => cs[k] || '';          // כמו CSSStyleDeclaration אמיתי
  const e = {
    tagName: tag, children: o.children || [], __cs: cs,
    clientHeight: o.clientHeight === undefined ? Math.min(o.h || 0, COL) : o.clientHeight,
    scrollHeight: o.scrollHeight === undefined ? (o.h || 0) : o.scrollHeight,
    getBoundingClientRect: () => ({ height: o.h || 0 }),
    // דמה נאמן: ברגע שהחיתוך משוחרר, הדפדפן מרחיב את התיבה ו־clientHeight מתיישר עם התוכן
    style: { setProperty: (k, v) => {
      st[k] = v;
      if (o.stubborn) return;                       // שורש שלא חזינו: השחרור לא עוזר — בשבילו המדרגה האחרונה
      if (k === 'contain' || k === 'content-visibility') { cs[k === 'contain' ? 'contain' : 'content-visibility'] = k === 'contain' ? 'none' : 'visible'; e.__h = o.h = (o.realH || 900); }
      if ((k === 'overflow' && v === 'visible') || k === 'max-height' || k === 'height') {
        cs[k === 'overflow' ? 'overflow' : (k === 'height' ? 'height' : 'maxHeight')] = k === 'overflow' ? 'visible' : (k === 'height' ? 'auto' : 'none');
        if (st.overflow === 'visible') e.clientHeight = e.scrollHeight;
      }
    } }, __set: st,
  };
  return e;
}
function doc(items) {
  const body = el('BODY', { h: COL });
  body.querySelectorAll = () => items;
  return { body, documentElement: { clientHeight: COL },
    defaultView: { getComputedStyle: (e) => e.__cs } };
}

// 1. המקרה של המשתמש: בועה עם overflow:hidden, 1528px — פי שניים מעמוד
const bubble = el('DIV', { h: 1528, cs: { overflow: 'hidden' }, clientHeight: 1528, scrollHeight: 1528 });
const small = el('P', { h: 120, cs: { overflow: 'hidden' } });           // קטן — לא מסוכן
const plain = el('P', { h: 90 });
ok(run(doc([bubble, small, plain])) === 1, 'בועה גבוהה מעמוד עם overflow:hidden — שוחררה (אחת בלבד)');
ok(bubble.__set.overflow === 'visible', 'ה־overflow של הבועה שוחרר');
ok(small.__set.overflow === undefined, 'בלוק קטן עם overflow:hidden — לא נגעו בעיצוב שלו');
ok(plain.__set.overflow === undefined, 'בלוק תקין — לא נגעו בו');

// 2. max-height שחותך בתוכו (גובה קטן מעמוד, אבל התוכן גולש)
const clipped = el('DIV', { h: 300, clientHeight: 300, scrollHeight: 2700, cs: { overflow: 'hidden', maxHeight: '300px' } });
ok(run(doc([clipped])) === 1, 'max-height + overflow שחותך תוכן — זוהה גם כשהגובה קטן מעמוד');
ok(clipped.__set['max-height'] === 'none' && clipped.__set.overflow === 'visible', 'גם ה־max-height וגם ה־overflow שוחררו');

// 3. contain: size — הגובה קורס ל־0 והתוכן נעלם
const flat = el('DIV', { h: 0, clientHeight: 0, scrollHeight: 0, cs: { contain: 'strict' }, children: [el('P', { h: 80 })] });
ok(run(doc([flat])) >= 1, 'contain שמקריס את הגובה — זוהה דרך "גובה 0 עם ילדים"');
ok(flat.__set.contain === 'none', 'ה־contain שוחרר');

// 4. position: absolute על בלוק גבוה מעמוד
const abs = el('DIV', { h: 1500, clientHeight: 1500, scrollHeight: 1500, cs: { position: 'absolute' } });
ok(run(doc([abs])) === 1 && abs.__set.position === 'static', 'position:absolute גבוה מעמוד — הוחזר לזרימה');

// 5. בלי שינוי מיותר ובלי לגעת במדיה
const img = el('IMG', { h: 2000, clientHeight: 2000, scrollHeight: 2000, cs: { overflow: 'hidden' } });
const hidden = el('DIV', { h: 1500, clientHeight: 1500, scrollHeight: 1500, cs: { overflow: 'hidden', display: 'none' } });
ok(run(doc([img, hidden])) === 0, 'תמונה ואלמנט מוסתר — לא נגעו בהם');

// 6. מסמך תקין = אפס עבודה; וקריאה שנייה לא חוזרת על עצמה
const clean = [el('P', { h: 90 }), el('DIV', { h: 400 })];
ok(run(doc(clean)) === 0, 'מסמך תקין — אפס שחרורים');
const again = el('DIV', { h: 1528, clientHeight: 1528, scrollHeight: 1528, cs: { overflow: 'hidden' } });
const d2 = doc([again]);
ok(run(d2) === 1 && run(d2) === 0, 'אלמנט ששוחרר לא נסרק שוב (__unclipped)');

// 7. בלי עמודה (גלילה / טרם עימוד) — לא נוגעים
const noCol = doc([bubble]); noCol.documentElement.clientHeight = 0;
ok(run(noCol) === 0, 'בלי גובה עמודה — יוצאים בלי לשנות דבר');

// 8. v354 — תכונות נוספות שחותכות
const clamp = el('DIV', { h: 200, clientHeight: 200, scrollHeight: 1800, cs: { overflow: 'hidden', height: '200px' } });
clamp.__cs['-webkit-line-clamp'] = '8';
ok(run(doc([clamp])) >= 1, 'line-clamp שחותך — זוהה');
ok(clamp.__set['-webkit-line-clamp'] === 'none', 'ה־line-clamp שוחרר');
ok(clamp.__set.height === 'auto', 'גם ה־height הקבוע שוחרר');

// 9. מדרגת הביטחון: אלמנט ששוחרר ועדיין חותך → display: contents
const stub = el('DIV', { h: 300, clientHeight: 300, scrollHeight: 3000, stubborn: true, cs: { overflow: 'hidden' } });
const d3 = doc([stub]);
ok(run(d3) >= 1, 'סבב ראשון — שחרור');
ok(stub.__set.display === 'contents', 'עדיין חותך אחרי השחרור — display: contents כמדרגה אחרונה');

// 10. גבוה מעמוד אך לא חותך — לא מקבל display: contents (הוא פשוט יישבר)
const tallOk = el('DIV', { h: 1500, clientHeight: 1500, scrollHeight: 1500, stubborn: true, cs: { overflow: 'hidden' } });
const d4 = doc([tallOk]);
run(d4); run(d4);
ok(tallOk.__set.display === undefined, 'בלוק גבוה שכבר אינו חותך — נשאר בעיצובו, בלי display: contents');

/* ---------- v355: קופסה inline אטומית — מונוליטית בעימוד עמודות ---------- */
ok(/const UNCLIP_BLOCKIFY = \{ 'inline-block': 'block', 'inline-table': 'table', 'inline-grid': 'grid', 'inline-flex': 'flex' \}/.test(src),
  'מפת ההמרה הבלוקית קיימת — לכל קופסה inline אטומית יש מקבילה שהדפדפן כן שובר');
ok(/const blockish = UNCLIP_BLOCKIFY\[cs\.display\];/.test(src) && /if \(blockish && h > colH \+ 1\)/.test(src),
  'ההמרה חלה רק על אלמנט שבאמת גבוה מעמוד');

// 11. המקרה שהפיל את v353 ו־v354: בועת דובר inline-block, שוחרר ה־overflow ועדיין נחתכה
for (const [disp, want] of [['inline-block', 'block'], ['inline-table', 'table'], ['inline-grid', 'grid'], ['inline-flex', 'flex']]) {
  const bub = el('DIV', { h: 1528, clientHeight: 1528, scrollHeight: 1528, cs: { display: disp, overflow: 'hidden', width: '360px' } });
  ok(run(doc([bub])) >= 1, 'display: ' + disp + ' גבוה מעמוד — זוהה');
  ok(bub.__set.display === want, 'הומר ל־' + want + ' — הדפדפן ישבור אותו בין עמודים');
  ok(bub.__set.width === 'fit-content', 'fit-content שומר על ההתכווצות לרוחב הטקסט (נמדד: 360px לכל fragment, כמו במקור)');
}

// 12. אותו display אבל נמוך מעמוד — לא נוגעים בו (רוב הבועות בספר)
const okBub = el('DIV', { h: 300, clientHeight: 300, scrollHeight: 300, cs: { display: 'inline-block', overflow: 'hidden', width: '360px' } });
run(doc([okBub]));
ok(okBub.__set.display === undefined && okBub.__set.width === undefined,
  'בועה inline-block שנכנסת בעמוד — העיצוב שלה לא נגוע');

// 13. resize כופה overflow על האלמנט — גם הוא משוחרר
const rz = el('DIV', { h: 1200, clientHeight: 742, scrollHeight: 1200, cs: { overflow: 'hidden', resize: 'both' } });
run(doc([rz]));
ok(rz.__set.resize === 'none', 'resize שוחרר — אחרת הדפדפן מחזיר overflow בכוח');

// 14. column-span: all — משתרע על כל העמודות, ולכן אין לאן לשבור (נמדד: 7/24 → 24/24)
const span = el('DIV', { h: 1528, clientHeight: 1528, scrollHeight: 1528, cs: { overflow: 'hidden', 'column-span': 'all' } });
run(doc([span]));
ok(span.__set['column-span'] === 'none', 'column-span: all בוטל — האלמנט חוזר לעמודה אחת ונשבר');
const spanOk = el('DIV', { h: 300, clientHeight: 300, scrollHeight: 300, cs: { 'column-span': 'all' } });
run(doc([spanOk]));
ok(spanOk.__set['column-span'] === undefined, 'כותרת שמשתרעת ונכנסת בעמוד — לא נגועה');

console.log(n + ' בדיקות עברו');

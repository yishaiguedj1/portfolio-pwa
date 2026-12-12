// pf-v133.test.js — תרשים עוגה: גודל, צבעי מותג + פלטת גיבוי, סידור
// שכנים־מובדלים, לוגואים בתוך המשולשים ובליד המקרא. בקשת המשתמש 24/09/2026.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

let n = 0;
function ok(cond, name) {
  n++;
  if (!cond) { console.error('FAIL - ' + name); process.exit(1); }
  console.log('ok - ' + name);
}

/* קנבס מדומה: מספיק כדי ש-drawPie ירוץ מקצה לקצה בלי DOM אמיתי,
   ותופס אילו צבעים/לוגואים נצוירו (calls) לבדיקה. */
function fakeCanvas() {
  const calls = [];
  const backing = {};
  const ctx = new Proxy({}, {
    get(_, k) {
      if (k === 'fillStyle' || k === 'font' || k === 'textAlign' || k === 'textBaseline' ||
        k === 'shadowColor' || k === 'shadowBlur' || k === 'lineWidth') return backing[k];
      return (...args) => { calls.push([String(k), args]); };
    },
    set(_, k, v) { backing[k] = v; if (k === 'fillStyle') calls.push(['fillStyle', [v]]); return true; },
  });
  return {
    calls,
    clientWidth: 400, clientHeight: 400,
    getContext: () => ctx,
  };
}

function makeSandbox() {
  const store = {};
  const legendChildren = [];
  const legendEl = {
    innerHTML: '', children: legendChildren,
    appendChild(c) { legendChildren.push(c); },
  };
  const canvas = fakeCanvas();
  const sb = {
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    },
    document: {
      addEventListener() {},
      getElementById: (id) => (id === 'pieChart' ? canvas : id === 'pieLegend' ? legendEl : null),
      querySelectorAll: () => [], querySelector: () => null,
      createElement: () => ({ innerHTML: '', classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, style: {} }),
    },
    window: { devicePixelRatio: 1 }, navigator: {}, location: {},
    AbortController, fetch: () => Promise.reject(new Error('no net')),
    setTimeout, clearTimeout, console, Image: class { set src(_) {} },
  };
  vm.createContext(sb);
  vm.runInContext(src, sb);
  return { sb, canvas, legendChildren };
}

(async () => {
  const { sb, canvas, legendChildren } = makeSandbox();
  const A = (k) => vm.runInContext(k, sb);
  const run = (code) => vm.runInContext(code, sb);

  // --- 1. צבע מותג ידוע (מפוסטל) לעומת פלטת גיבוי ---
  const pastelize = A('pastelizeBrand');
  ok(A('pieColorFor')('META', 5).toUpperCase() === pastelize(A('PIE_BRAND_COLORS').META).toUpperCase(),
    'META: גוון פסטלי של צבע המותג הידוע, לא הפלטה');
  ok(A('pieColorFor')('meta', 5) === A('pieColorFor')('META', 5), 'סימבול תלוי-רישיות: אותו צבע');
  ok(A('pieColorFor')('XYZ', 0) === A('PIE_FALLBACK_PALETTE')[0], 'סימבול לא ממותג: הצבע הראשון בפלטת הגיבוי');
  ok(A('pieColorFor')('XYZ', 1) === A('PIE_FALLBACK_PALETTE')[1], 'סימבול לא ממותג הבא: הצבע הבא בפלטה');
  const plen = A('PIE_FALLBACK_PALETTE').length;
  ok(A('pieColorFor')('XYZ', plen) === A('PIE_FALLBACK_PALETTE')[0], 'הפלטה מסתובבת (מודולו)');
  // הצבע הפסטלי עדיין באותו גוון (h) כמו צבע המותג המקורי — מזוהה כמו קודם, רק רך יותר
  const hsl = A('pieHexToHsl');
  const metaBrand = hsl(A('PIE_BRAND_COLORS').META), metaPastel = hsl(A('pieColorFor')('META', 0));
  ok(Math.abs(metaBrand.h - metaPastel.h) < 1, 'META: הגוון הפסטלי שומר על ה-hue של צבע המותג');
  ok(metaPastel.l > metaBrand.l, 'META: הפסטל בהיר יותר מצבע המותג הרווי');

  // --- 2. מרחק צבעים ---
  const dist = A('pieColorDistance');
  ok(dist('#FF0000', '#FF0000') < 1e-9, 'אותו צבע: מרחק 0');
  ok(dist('#FF0000', '#00FF00') > dist('#FF0000', '#FF3300'), 'אדום-ירוק רחוקים יותר מאדום-אדום-כתמתם');
  ok(dist('#000000', '#FFFFFF') > 0.25, 'שחור-לבן: מרחק גדול (הפרש בהירות)');

  // --- 3. סידור שכנים־מובדלים ---
  const arrange = A('pieArrangeSlices');
  const wrapDistOk = (arr) => {
    for (let i = 0; i < arr.length; i++) {
      const d = dist(arr[i].color, arr[(i + 1) % arr.length].color);
      if (d < 0.1) return false;
    }
    return true;
  };
  const tricky = [
    { sym: 'A', color: '#FF0000' }, { sym: 'B', color: '#FF1500' }, // כמעט זהים לאדום
    { sym: 'C', color: '#00FF00' }, { sym: 'D', color: '#0000FF' },
    { sym: 'E', color: '#FFFF00' },
  ];
  const out = arrange(tricky);
  ok(out.length === tricky.length, 'סידור: אותו מספר חתיכות');
  ok(out.map((s) => s.sym).sort().join(',') === 'A,B,C,D,E', 'סידור: אותן חתיכות (רק סדר שונה)');
  ok(wrapDistOk(out), 'סידור: אין שתי שכנות (כולל התפר המעגלי) בצבע כמעט זהה');
  ok(arrange([]).length === 0, 'סידור: מערך ריק לא קורס');
  ok(arrange([tricky[0]]).length === 1, 'סידור: חתיכה אחת לא קורסת');
  const two = arrange([tricky[0], tricky[1]]);
  ok(two.length === 2, 'סידור: שתי חתיכות מוחזרות כמו שהן (אין מה לסדר)');

  // --- 3ב. פיזור צבעים גלובלי (לא רק שכנות) — כמה "כחולים" רשמיים לא יתכנסו לאותו גוון ---
  const dedupe = A('pieDedupeColors');
  const manyBlues = ['#0866FF', '#236CFF', '#1A1F71', '#263D96', '#3AA76D'].map((c, i) => ({ sym: 'S' + i, color: c }));
  const deduped = dedupe(manyBlues);
  ok(deduped.length === manyBlues.length, 'פיזור: אותו מספר חתיכות');
  let worstPair = Infinity;
  for (let i = 0; i < deduped.length; i++) {
    for (let j = i + 1; j < deduped.length; j++) worstPair = Math.min(worstPair, dist(deduped[i].color, deduped[j].color));
  }
  const worstBefore = (() => {
    let w = Infinity;
    for (let i = 0; i < manyBlues.length; i++) for (let j = i + 1; j < manyBlues.length; j++) w = Math.min(w, dist(manyBlues[i].color, manyBlues[j].color));
    return w;
  })();
  ok(worstPair > worstBefore, 'פיזור: הזוג הכי קרוב מתרחק אחרי הפיזור');
  ok(dedupe([]).length === 0, 'פיזור: מערך ריק לא קורס');
  ok(dedupe([manyBlues[0]]).length === 1, 'פיזור: חתיכה אחת לא קורסת (אין למה להשוות)');
  const farColors = [{ sym: 'X', color: '#FF0000' }, { sym: 'Y', color: '#00FF00' }];
  ok(dedupe(farColors).map((s) => s.color).join(',') === farColors.map((s) => s.color).join(','), 'פיזור: צבעים כבר מרוחקים לא זזים');

  // --- 4. drawPie: גודל מרובע, לוגו במקרא, ללא קריסה ---
  run(`
    POSITIONS.length = 0;
    POSITIONS.push({ sym: 'META', name: 'Meta', shares: 10, avg: 100 });
    POSITIONS.push({ sym: 'ADBE', name: 'Adobe', shares: 5, avg: 200 });
    state.quotes = { META: { close: 300 }, ADBE: { close: 400 } };
    DB.cash = { usd: 0, ils: 0 };
    drawPie();
  `);
  const fills = canvas.calls.filter((c) => c[0] === 'fillStyle').map((c) => c[1][0].toUpperCase());
  ok(fills.includes(A('PIE_RANK_PALETTE')[0].toUpperCase()), 'drawPie (v178): הפרוסה הגדולה בצבע הראשון בפלטת הדירוג');
  ok(fills.includes(A('PIE_RANK_PALETTE')[1].toUpperCase()), 'drawPie (v178): השנייה בצבע השני');
  ok(legendChildren.length === 2, 'drawPie: שורת מקרא לכל חברה');
  ok(legendChildren.every((li) => /pie-leg-logo/.test(li.innerHTML)), 'מקרא: לוגו קטן בכל שורה');
  ok(legendChildren.every((li) => /class="lg-bar"[^>]*><i style="width:[\d.]+%;background:/.test(li.innerHTML)), 'v770: מקרא: פס המשקל בצבע הפרוסה (במקום עיגול הצבע)');
  ok(/pie-leg-logo[\s\S]*?lg-bar/.test(legendChildren[0].innerHTML), 'מקרא: הלוגו לפני הפס (ימני יותר ב-RTL)');
  ok(legendChildren.every((li) => /financialmodelingprep\.com\/image-stock\//.test(li.innerHTML)), 'מקרא: מקור הלוגו כמו בטאב המניות');

  // --- 4ב. המזומן = פרוסה משלו, והאחוזים מתוך כל התיק (מניות + מזומן) ---
  legendChildren.length = 0;
  run(`
    state.fx = 3.1;
    DB.cash = { usd: 1000, ils: 3100 }; // = $2,000
    drawPie();
  `);
  ok(legendChildren.length === 4, 'מזומן (12/12/2026): שורה לכל מטבע במקרא — דולרים ושקלים');
  const usdLi = legendChildren.find((li) => /lg-sym">מזומן בדולרים</.test(li.innerHTML));
  const ilsLi = legendChildren.find((li) => /lg-sym">מזומן בשקלים</.test(li.innerHTML));
  ok(usdLi && /14\.3%/.test(usdLi.innerHTML), 'מזומן בדולרים: 1,000 מתוך 7,000 = 14.3%');
  ok(ilsLi && /14\.3%/.test(ilsLi.innerHTML), 'מזומן בשקלים: 3,100₪ = 1,000$ מתוך 7,000 = 14.3%');
  ok(usdLi && /pie-leg-fb">\$</.test(usdLi.innerHTML) && ilsLi && /pie-leg-fb">₪</.test(ilsLi.innerHTML), 'מזומן: סימן המטבע של הפרוסה עצמה ($ / ₪)');
  ok(usdLi && !/financialmodelingprep/.test(usdLi.innerHTML) && !/financialmodelingprep/.test(ilsLi.innerHTML), 'מזומן: בלי לוגו מהרשת');
  ok(/background:#C7C7CC/i.test(usdLi.innerHTML) && /background:#A1A1A6/i.test(ilsLi.innerHTML), 'מזומן: צבע נפרד לכל מטבע');
  legendChildren.length = 0;
  run(`state.currency = 'ILS'; drawPie(); state.currency = 'USD';`);
  const usdLiIls = legendChildren.find((li) => /lg-sym">מזומן בדולרים</.test(li.innerHTML));
  ok(usdLiIls && /pie-leg-fb">\$</.test(usdLiIls.innerHTML), 'מזומן בדולרים: סימן $ גם כשהתצוגה בשקלים');
  const sl = A('pieCashSlices');
  ok(JSON.stringify(sl({ usd: 1000, ils: 3100 }, 3.1)) === JSON.stringify([{ cur: 'USD', value: 1000 }, { cur: 'ILS', value: 1000 }]), 'pieCashSlices: שני מטבעות — שתי פרוסות');
  ok(JSON.stringify(sl({ usd: 0, ils: 3100 }, 3.1)) === JSON.stringify([{ cur: 'ILS', value: 1000 }]), 'pieCashSlices: רק שקלים — פרוסה אחת בשקלים');
  ok(JSON.stringify(sl({ usd: -500, ils: 3100 }, 3.1)) === JSON.stringify([{ cur: 'ILS', value: 500 }]), 'pieCashSlices: מינוף בדולרים — פרוסה אחת נטו בשקלים (הסכום = pieCashUSD)');
  ok(JSON.stringify(sl({ usd: 300, ils: 3100 }, 0)) === JSON.stringify([{ cur: 'USD', value: 300 }]), 'pieCashSlices: בלי שער — רק הדולרים');
  ok(sl({ usd: -500, ils: 0 }, 3.1).length === 0 && sl({ usd: 0.2, ils: 0 }, 3.1).length === 0, 'pieCashSlices: שלילי/זעיר — בלי פרוסה');
  legendChildren.length = 0;
  run(`DB.cash = { usd: 1000, ils: 3100 }; drawPie();`);
  const metaLi = legendChildren.find((li) => />META</.test(li.innerHTML));
  ok(metaLi && /42\.9%/.test(metaLi.innerHTML), 'META: 3,000 מתוך 7,000 (כולל מזומן) = 42.9%');
  ok(A('weightTxt')('META') === '42.9%', 'משקל בתיק בכרטיס המניה — כולל מזומן, כמו בעוגה');
  ok(A('pieCashUSD')({ usd: -500, ils: 0 }, 3.1) === 0, 'יתרה שלילית (מינוף) — לא פרוסה');
  legendChildren.length = 0;
  run(`DB.cash = { usd: 20000, ils: 0 }; drawPie();`);
  ok(/lg-sym">מזומן בדולרים</.test(legendChildren[legendChildren.length - 1].innerHTML), 'מזומן תמיד אחרון במקרא — גם כשהוא הגדול');
  ok(/pie-leg-logo cash/.test(legendChildren[legendChildren.length - 1].innerHTML), 'מזומן: אריח בצבע המערכת (cash)');
  const segs = A('state').pieGeom.segs;
  ok(segs[segs.length - 1].sym === A('PIE_CASH'), 'מזומן: הפרוסה האחרונה בעוגה (משמאל, לפני 12)');
  legendChildren.length = 0;
  run(`DB.cash = { usd: 0, ils: 0 }; drawPie();`);
  ok(legendChildren.length === 2 && A('weightTxt')('META') === '60.0%', 'בלי מזומן — כמו קודם');

  // --- 5. CSS: קנבס מרובע וגדול, כרטיס לוגו למקרא ---
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  ok(/#pieChart\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*1/.test(css), 'CSS: הקנבס מרובע (aspect-ratio 1/1) — גדל עם הרוחב');
  ok(/#pieChart\s*\{[^}]*max-width:\s*[45]\d\dpx/.test(css), 'CSS: max-width גדול משמעותית מ-340px הישן');
  ok(/\.pie-leg-logo\s*\{/.test(css), 'CSS: מחלקת לוגו המקרא קיימת');

  // גרסאות
  const ver = (src.match(/APP_VERSION = '(v\d+)'/) || [])[1];
  ok(require('./_swver').swVersionOk(ver), 'CACHE_NAME תואם לגרסה');

  console.log('\n' + n + ' בדיקות עברו');
})().catch((e) => { console.error('נכשל:', e && e.stack || e); process.exit(1); });

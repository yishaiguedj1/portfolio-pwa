// widget.test.js — v211: ווידג'ט למסך הבית (/api/widget). לוח המסחר זהה לאפליקציה, מודל הטקסטים, פרמטרי
// הקישור, הכותרת בשורה/שתיים בכל החגים, ה־HTML (escape, לוגו 84px) והקישור שהאפליקציה יוצרת.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
let n = 0;
function ok(cond, name) { n++; if (!cond) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }

const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const libSrc = fs.readFileSync(path.join(root, 'ibkr-proxy/lib/market.js'), 'utf8');
const fnText = (src, name) => { const i = src.indexOf('\nfunction ' + name + '('); return i < 0 ? null : src.slice(i + 1, src.indexOf('\n}\n', i) + 2); };
for (const f of ['easterSunday', 'nyseHolidays', 'etDateParts', 'marketClosedReason', 'ilDateParts', 'taseHolidayKey', 'taseMarketNow']) {
  ok(fnText(app, f) && fnText(app, f) === fnText(libSrc, f), 'lib/market.js: ' + f + ' זהה לאפליקציה (שינוי ב־app.js → לעדכן גם כאן)');
}
const market = require('../ibkr-proxy/lib/market');
const M = require('../ibkr-proxy/lib/widget-model');

// פרמטר s
const items = M.parseItems('aapl~i~Apple,LUMI.TA~m~לאומי~leumi,TSLA~w~Tesla,bad sym~i,AAPL~m~dup,X<Y~i,OXY~m~<b>Occ</b>~../x');
ok(items.length === 4 && items[0].sym === 'AAPL' && items[0].src === 'ibkr' && items[1].logo === 'leumi' && items[2].src === 'watch', 'parseItems: סימבול/מקור/שם/לוגו, כפילות וסימבול לא חוקי נזרקים');
ok(items[3].name === 'bOcc/b' && items[3].logo === '', 'parseItems: שם מנוקה מ־<>, מזהה לוגו לא חוקי נזרק');
ok(M.parseItems(Array.from({ length: 40 }, (_, i) => 'S' + i + '~i').join(','), 30).length === 30, 'parseItems: עד 30');
ok(/MAX_ITEMS = 30/.test(fs.readFileSync(path.join(root, 'ibkr-proxy/api/widget.js'), 'utf8')) && !/id="widgetN"/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), 'v212: עד 30 מניות בשרתון, אין בורר כמות בהגדרות');

// ציטוט: META 25/9 אחרי־מסחר (מבנה /api/quotes) — כמו Yahoo: −25.93 (−3.33%), אחרי־מסחר −0.51%
const T0 = 1790366401, TP = 1790380799;
const ctp = { pre: { start: 1790323200, end: 1790343000 }, regular: { start: 1790343000, end: 1790366400 }, post: { start: 1790366400, end: 1790380800 } };
const meta = { currency: 'USD', symbol: 'META', regularMarketPrice: 751.66, previousClose: 777.59, regularMarketTime: T0, currentTradingPeriod: ctp, longName: 'Meta Platforms, Inc.' };
const chart = { chart: { result: [{ meta, timestamp: [TP], indicators: { quote: [{ close: [747.82] }] } }] } };
const sat = Date.parse('2026-09-26T12:00:00Z');
let q = M.parseQuote(chart, sat);
ok(Math.abs(q.regCh + 25.93) < 1e-6 && Math.abs(q.regPct + 3.3347) < 1e-3 && q.ext.kind === 'post' && Math.abs(q.ext.pct + 0.5109) < 1e-3 && q.session === 'closed', 'parseQuote בלי v7: שינוי רשמי + אחרי־מסחר + סגור');
q = M.parseQuote(Object.assign({}, chart, { x: { state: 'CLOSED', reg: { p: 751.66, ch: -25.9301, pct: -3.33467 }, post: { p: 747.82, ch: -3.84, pct: -0.51086 } } }), sat);
ok(q.regPct === -3.33467 && q.ext.pct === -0.51086, 'parseQuote עם v7: המספרים של Yahoo');
// ת״א באגורות + חג: Yahoo מחזיר 0 → מהסגירות היומיות (בלי יום בלי מסחר)
const ta = { chart: { result: [{ meta: { currency: 'ILA', symbol: 'LUMI.TA', regularMarketPrice: 7588, previousClose: 7588, regularMarketTime: 1790260020 }, timestamp: [1790260020], indicators: { quote: [{ close: [7588] }] } }] } };
const qa = M.parseQuote(ta, sat);
ok(qa.price === 75.88 && qa.regCh === 0 && qa.ext === null, 'ת״א: אגורות → שקלים, בלי מסחר מורחב');
const d = M.dayChange(qa, [76.89, 75.88]);
ok(Math.abs(d.ch + 1.01) < 1e-9 && Math.abs(d.pct + 1.3136) < 1e-3, 'ת״א בחג: השינוי של יום המסחר האחרון (לא 0.00%)');

// מודל מלא
const m = M.buildModel(M.parseItems('META~i~Meta Platforms,LUMI.TA~m~לאומי~leumi,TSLA~w~Tesla'), { META: chart, 'LUMI.TA': ta }, { 'LUMI.TA': [76.89, 75.88] }, { lang: 'he', nowMs: sat });
const c0 = m.cards[0], c1 = m.cards[1], c2 = m.cards[2];
ok(c0.price === '\u2066$747.82\u2069' && c0.chg === '\u2066\u2212$25.93\u2069 (\u2066\u22123.33%\u2069)' && c0.dir === 'neg', 'כרטיס: מחיר חי + צ׳יפ "‎−$25.93 (−3.33%)"');
ok(c0.sub === 'מסחר־מאוחר' && c0.subPct === '\u2066\u22120.51%\u2069' && c0.subDir === 'neg', 'כרטיס: שורת אחרי־מסחר');
ok(c1.price === '\u20677,588 אג׳\u2069' && c1.chg.startsWith('\u2066\u2212101 אג׳\u2069') && c1.sub === 'סגור · סוכות', 'ת״א: "7,588 אג׳", "−101 אג׳", "סגור · סוכות" (שבת בסוכות — החג קודם)');
ok(c2.price === '—' && c2.chg === '', 'בלי ציטוט: מקף, בלי צ׳יפ');
ok(c0.logo === 'https://financialmodelingprep.com/image-stock/META.png' && c1.logo === 'https://yishaiguedj1.github.io/portfolio-pwa/logos/ta/leumi.png', 'לוגו: FMP / ת״א = PNG מוכן באתר (v242 — ה־SVG יצא זעיר בווידג׳ט)');
ok(m.header.lines.join('') === 'השוק סגור ·סופ״ש' && m.header.two === false && /^עודכן \d\d:\d\d$/.test(m.updated), 'כותרת: "השוק סגור · סופ״ש" בשורה אחת + שעת עדכון');
const en = M.buildModel(M.parseItems('META~i'), { META: chart }, {}, { lang: 'en', nowMs: sat });
ok(en.header.lines[0] === 'Closed' && en.header.lines[1] === 'Weekend' && en.header.two === true && en.dir === 'ltr' && en.cards[0].name === 'Meta Platforms, Inc.', 'אנגלית: "Closed / Weekend" בשתי שורות, LTR, שם מ־Yahoo כשאין מהאפליקציה');

// כל חגי NYSE: עם סיבה → שתי שורות (הבועה לא נוגעת בלוגו — נמדד בתצוגה המקדימה), סופ״ש בשורה אחת
const regNow = { META: { chart: { result: [{ meta: Object.assign({}, meta, { currentTradingPeriod: {} }), timestamp: [], indicators: { quote: [{ close: [] }] } }] }, x: { state: 'CLOSED' } } };
for (const [iso, key] of [['2026-01-01T15:00:00Z', 'hdNewYear'], ['2026-01-19T15:00:00Z', 'hdMlk'], ['2026-04-03T15:00:00Z', 'hdGoodFriday'], ['2026-05-25T15:00:00Z', 'hdMemorial'], ['2026-06-19T15:00:00Z', 'hdJuneteenth'], ['2026-07-03T15:00:00Z', 'hdIndependence'], ['2026-09-07T15:00:00Z', 'hdLabor'], ['2026-11-26T15:00:00Z', 'hdThanksgiving'], ['2026-12-25T15:00:00Z', 'hdChristmas']]) {
  const mm = M.buildModel(M.parseItems('META~i'), regNow, {}, { lang: 'he', nowMs: Date.parse(iso) });
  ok(market.marketClosedReason(Date.parse(iso)) === key && mm.header.two === true && mm.header.lines[0] === 'השוק סגור' && mm.header.lines[1] === M.STR.he[key], 'כותרת בחג ' + key + ': שתי שורות, בלי "·"');
}
const open = M.buildModel(M.parseItems('META~i'), { META: Object.assign({}, chart, { x: { state: 'REGULAR', reg: { p: 751, ch: 1, pct: 0.1 } } }) }, {}, { lang: 'he', nowMs: sat });
ok(open.header.lines[0] === 'המסחר פתוח' && open.header.live === true && open.cards[0].sub === '', 'שוק פתוח: "המסחר פתוח" עם נקודה חיה, בלי שורת מסחר מורחב');

// Vercel (v215: בלי Chromium — רק JSON)
const vj = JSON.parse(fs.readFileSync(path.join(root, 'ibkr-proxy/vercel.json'), 'utf8'));
ok(vj.functions['api/widget.js'] && !vj.functions['api/widget.js'].includeFiles, 'vercel.json: widget בלי קבצי Chromium');
const pj = JSON.parse(fs.readFileSync(path.join(root, 'ibkr-proxy/package.json'), 'utf8'));
ok(!pj.dependencies || !pj.dependencies['@sparticuz/chromium'], 'package.json: בלי Chromium/puppeteer');
ok(!/buildHtml|puppeteer|chromium/.test(fs.readFileSync(path.join(root, 'ibkr-proxy/api/widget.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'השרתון מחזיר רק JSON (ציור ה־KWGT הוסר)');
ok(fs.readFileSync(path.join(root, 'ibkr-proxy/.gitignore'), 'utf8').includes('node_modules'), 'node_modules לא נכנס לגיט');


// ---- האפליקציה: רשימה + קישור עמוק ----
const sb = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, style: {} }) }, window: {}, navigator: {}, location: {}, AbortController, fetch: () => Promise.reject(new Error('x')), setTimeout, clearTimeout, console, Image: class { set src(_) {} } };
sb.TextEncoder = TextEncoder; sb.location = { origin: 'https://yishaiguedj1.github.io', pathname: '/portfolio-pwa/index.html' };
vm.createContext(sb); vm.runInContext(app, sb);
const R = (c) => vm.runInContext(c, sb);
R("POSITIONS.length = 0; POSITIONS.push({ sym: 'KO', name: 'Coca-Cola', shares: 10, avg: 50, src: 'manual' }, { sym: 'AAPL', name: 'Apple', shares: 10, avg: 100 }, { sym: 'LUMI.TA', name: 'לאומי', shares: 100, avg: 30, src: 'manual' }, { sym: 'ZERO', shares: 0, avg: 1 });" +
  "WISHLIST.length = 0;" +
  "state.quotes = { KO: { close: 87 }, AAPL: { close: 341 }, 'LUMI.TA': { close: 75.88 } }; state.fx = 3.05; state.lang = 'he';");
const wi = R('widgetItems()');
ok(wi.map((x) => x.sym).join(',') === 'AAPL,LUMI.TA,KO', 'רשימה (v212): כל האחזקות לפי שווי, בלי כמות 0');
ok(wi[1].logo === 'leumi' && wi[2].src === 'm', 'רשימה: מזהה לוגו ת״א, תגית ידני');
const param = R('widgetParam(widgetItems())');
ok(/^AAPL~[im]~Apple,LUMI\.TA~m~לאומי~leumi,KO~m~Coca-Cola$/.test(param) && !/\d{2,}~/.test(param), 'קישור: סימבול~מקור~שם — בלי כמויות/שווי');
ok(M.parseItems(param).length === 3, 'השרתון מפענח את מה שהאפליקציה יוצרת');
// קישור עמוק באפליקציה
R("var __sw = null, __opened = []; switchTab = (n) => { __sw = n; }; toggleStock = (s) => { __opened.push(s); state.open[s] = true; }; globalThis.history = { replaceState: () => { location.hash = ''; } };");
R("location.hash = '#stock=LUMI.TA'; document.querySelector = (q) => (/data-sym=\"LUMI\.TA\"/.test(q) ? { getBoundingClientRect: () => ({ top: 500, height: 50 }) } : null); window.scrollTo = () => {}; window.scrollY = 0;");
ok(R('openStockFromHash()') === true && R('__sw') === 'stocks' && R('__opened.join()') === 'LUMI.TA' && R('location.hash') === '', '#stock=SYM → טאב מניות, הכרטיס נפתח, ה־hash נמחק');
R("location.hash = '#stock=NOPE'; __sw = null;");
ok(R('__sw') === null && (R('openStockFromHash()'), R('__sw')) === null, 'מניה שלא בתיק — לא עוברים טאב (v214: מחכים עד 8 שניות לטעינת התיק)');
// v214: ווידג'ט אפליקציית האנדרואיד — חתימה זהה ל־Java String.hashCode, ‎#app= מזהה את האפליקציה, שליחת רשימה ב־intent
ok(R("javaHash36('hello')") === (99162322).toString(36) && R("javaHash36('')") === '0' && R("javaHash36('AAPL~i~Apple|he')") === ((() => { let h = 0; for (const ch of 'AAPL~i~Apple|he') h = (Math.imul(31, h) + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); })()), 'חתימה = String.hashCode של Java (בסיס 36, בלי סימן)');
R("globalThis.__ss = {}; globalThis.sessionStorage = { getItem: (k) => (k in __ss ? __ss[k] : null), setItem: (k, v) => { __ss[k] = String(v); } };");
R("location.hash = ''; location.href = '';");
ok(R('inAndroidApp()') === false && R('appWidgetSync(true)') === false && R('location.href') === '', 'בדפדפן רגיל (בלי ‎#app=) — לא שולחים intent');
R("location.hash = '#app=0'; appSessionFromHash();");
ok(R('inAndroidApp()') === true && R('location.hash') === '', '‎#app= מזהה את האפליקציה ונמחק מהכתובת');
ok(R('appWidgetSync(false)') === true && /^intent:\/\/widget\?s=AAPL~[im]~Apple%2CLUMI\.TA~m~.+&l=he#Intent;scheme=snowball;package=io\.github\.yishaiguedj1\.snowball;end$/.test(R('location.href')), 'רשימה שונה מהווידג׳ט → intent עם הרשימה (בלי כמויות)');
R("location.href = '';");
ok(R('appWidgetSync(false)') === false && R('location.href') === '', 'אחרי שליחה — לא שולחים שוב עד שהתיק משתנה');
ok(R('appWidgetSync(true)') === true, 'כפתור "סנכרון לווידג׳ט" שולח תמיד');
// v243: שינוי סדר בלבד (מחירים זזו — הסדר לפי שווי) לא שולח; שינוי אמיתי ברשימה — כן
R("location.href = ''; state.quotes.KO.close = 9999;");
ok(R('widgetItems()')[0].sym === 'KO' && R('appWidgetSync(false)') === false && R('location.href') === '', 'v243: רק הסדר השתנה — לא שולחים בכל נגיעה');
R("POSITIONS.push({ sym: 'MSFT', name: 'Microsoft', shares: 1, avg: 100 }); state.quotes.MSFT = { close: 500 };");
ok(R('appWidgetSync(false)') === true && /MSFT/.test(R('location.href')), 'v243: מניה נוספה → נשלח');
R("POSITIONS.pop();");
{
  const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  ok(/function saveDB\(\) \{[^\n]*scheduleAppWidgetSync\(\)/.test(src), 'v243: כל שמירה מתזמנת שליחה לווידג׳ט');
  ok(/document\.addEventListener\('click', \(\) => scheduleAppWidgetSync\(120\)\);/.test(src) && !/addEventListener\('click', \(\) => \{ try \{ appWidgetSync\(false\); \} catch \(e\) \{\} \}, true\)/.test(src),
    'v243: הבדיקה אחרי הנגיעה (לא ב־capture לפני השמירה)');
  ok(/if \(ua && !ua\.isActive\) return;/.test(src), 'v243: בלי נגיעה פעילה — מחכים לנגיעה הבאה (Chrome חוסם intent בלי נגיעה)');
}
ok(!/widgetPreset|zipStore|WIDGET_GEOM|widgetUrl|KWGT/.test(R('Object.keys(globalThis).join()') + fs.readFileSync(path.join(root, 'index.html'), 'utf8')), 'KWGT הוסר מהאפליקציה (v215)');
ok(/id="widgetCard"/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')) && R("tabRenderer('settings') === renderSettingsLive"), 'כרטיס בהגדרות, מצויר כשהטאב נראה');

// v216: בועת הסשן בכרטיס הווידג'ט = הבועה של כרטיס המניה באפליקציה (אותם טקסטים ואותה לוגיקה)
{
  const S = R('STRINGS');
  for (const lg of ['he', 'en']) {
    const P = M.STR[lg], A = S[lg];
    ok(P.closedDot === A.sessClosedPrefix && P.closed === A.sessClosed && P.lastClose === A.sessLastClose && P.tinyPost === A.sessPostTiny && P.tinyPre === A.sessPreTiny && P.tinyNight === A.sessNightTiny && P.cardPost === A.sessPostShort && P.cardPre === A.sessPreShort && P.cardNight === A.sessNightShort, 'טקסטי הבועה זהים לאפליקציה (' + lg + ')');
  }
  const L = M.STR.he, sat = Date.parse('2026-09-26T12:00:00Z');
  const b1 = M.bubbleOf({ sym: 'AAPL' }, { session: 'closed', ext: { kind: 'post', pct: 0.11 } }, { pct: 1.5 }, sat, L, { closed: true });
  ok(b1.closed && b1.l1 === 'השוק סגור · סופ״ש' && b1.l2 === 'מסחר־מאוחר' && b1.pct === '\u2066+0.11%\u2069' && b1.dir === 'pos', 'שוק סגור: שתי שורות — סיבה + הסשן המורחב האחרון');
  const b2 = M.bubbleOf({ sym: 'AAPL' }, { session: 'pre', ext: { kind: 'pre', pct: -0.2 } }, { pct: 1 }, sat, L, { closed: true });
  ok(!b2.closed && b2.l1 === 'מסחר־מוקדם' && b2.dir === 'neg', 'טרום־מסחר: שורה אחת');
  ok(M.bubbleOf({ sym: 'AAPL' }, { session: 'regular', ext: null }, { pct: 1 }, sat, L, { closed: false }) === null, 'מסחר רגיל: בלי בועה');
  const b3 = M.bubbleOf({ sym: 'LUMI.TA' }, { session: 'closed', ext: null }, { pct: -1.31 }, sat, L, { closed: true, reason: 'hdWeekend' });
  ok(b3.closed && b3.l2 === 'סגירה' && b3.dir === 'neg', 'ת״א סגור: "סגירה" + השינוי היומי');
  ok(M.bubbleOf({ sym: 'LUMI.TA' }, {}, { pct: -1 }, sat, L, { closed: false }) === null, 'ת״א פתוח: בלי בועה');
}

// v249: ווידג'ט התיק = רק אחזקות; רשימות המעקב — לווידג'ט נפרד עם טאבים (w = JSON של הרשימות)
R("DB.wishlist.length = 0; DB.wishlist.push({ sym: 'TSLA', name: 'Tesla' }, { sym: 'KO' }, { sym: 'TSLA' }); DB.wlExtra = [{ id: 'x', name: 'ישראל', items: [{ sym: 'TEVA.TA' }] }, { id: 'e', name: 'ריקה', items: [] }];");
{
  ok(!R('widgetItems()').some((x) => x.src === 'w'), 'v249: ווידג׳ט התיק — בלי פריטי מעקב');
  const wl = R('widgetWatchLists()');
  ok(wl.length === 2 && wl[0].i === 'main' && wl[1].n === 'ישראל' && /^TSLA~w~/.test(wl[0].s) && wl[0].s.split(',').length === 2 && /TEVA\.TA~w~.+~teva$/.test(wl[1].s), 'v249: רשימה לכל טאב (בלי ריקות, בלי כפילויות בתוך רשימה, לוגו ת״א)');
  ok(M.parseItems(wl[1].s, 30)[0].src === 'watch', 'v249: השרתון מזהה את פריטי המעקב');
  const pl = R('appWidgetPayload()');
  ok(pl.w === JSON.stringify(wl) && pl.sig === R('javaHash36')(pl.s + '|' + pl.l + '|' + pl.w), 'v249: החתימה כוללת את הרשימות (זהה ל־WidgetStore.sig באנדרואיד)');
  R("location.href = ''; sessionStorage.setItem('pwa_app_widget_sent', ''); sessionStorage.setItem('pwa_app_widget_sig', 'old');");
  ok(R('appWidgetSync(false)') === true && /&w=%5B%7B/.test(R('location.href')), 'v249: ה־intent שולח גם את הרשימות (w)');
  R("DB.wishlist.length = 0; DB.wlExtra = [];");
  ok(R('appWidgetPayload()').w === '' && R('appWidgetPayload()').sig === R('javaHash36')(R('appWidgetPayload()').s + '|he'), 'v249: בלי רשימות — החתימה כמו קודם (תאימות ל־APK ישן)');
  const kt = fs.readFileSync(path.join(root, 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/WidgetData.kt'), 'utf8');
  ok(/\(items\(c\) \+ "\|" \+ lang\(c\) \+ \(if \(watch\(c\)\.isEmpty\(\)\) "" else "\|" \+ watch\(c\)\)\)\.hashCode\(\)/.test(kt), 'v249: האנדרואיד מחשב את אותה חתימה');
  const mf = fs.readFileSync(path.join(root, 'android/app/src/invest/AndroidManifest.xml'), 'utf8');
  ok(/\.SnowballWatchWidgetReceiver/.test(mf) && fs.existsSync(path.join(root, 'android/app/src/invest/res/xml/snowball_watch_widget_info.xml')), 'v249: ווידג׳ט "רשימות מעקב" רשום באפליקציה');
}
// v250: הלוגו של כל ווידג'ט → הטאב שלו; נגיעה במניה בווידג'ט המעקב → המעקב, באותה רשימה
{
  const kt = fs.readFileSync(path.join(root, 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/SnowballWidget.kt'), 'utf8');
  ok(/tabIntent\(context, "stocks"\)/.test(kt) && /tabIntent\(context, "wishlist", sel\?\.id\)/.test(kt) && /"&tab=wishlist&wl=" \+ Uri\.encode/.test(kt), 'v250: לוגו התיק → מניות, לוגו המעקב → מעקב (הרשימה שבווידג׳ט), מניה ממעקב → מעקב');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  ok(/const tab = get\('tab'\), wl = get\('wl'\), sym = normalizeSym\(get\('stock'\)\);/.test(app) && /\(watch \? wlItems\(\) : POSITIONS\)\.find\(\(w\) => w\.sym === sym\)/.test(app) && /openStockCard\(it\.sym, /.test(app), 'v250: האתר פותח את הטאב/הרשימה/המניה מהקישור (גם מניה שלא בתיק)');
}
// v251: מזהה שורה בווידג'ט המעקב כולל את הרשימה (בלי שורות "תקועות" מהרשימה הקודמת); קישור ישן → הרשימה שבה המניה באמת
{
  const kt = fs.readFileSync(path.join(root, 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/SnowballWidget.kt'), 'utf8');
  ok(/itemId = \{ \(listKey \+ "\|" \+ it\.sym\)\.hashCode\(\)\.toLong\(\) \}/.test(kt) && /KEY_LIST\] = id; it\[SnowballWidget\.KEY_STAMP\] = System\.nanoTime\(\)/.test(kt), 'v251: מזהה שורה לפי רשימה+סימבול, ובחירת טאב מאלצת ציור');
  ok(/if \(!inL\(target\)\) \{ const f = ls\.find/.test(fs.readFileSync(path.join(root, 'app.js'), 'utf8')), 'v251: מניה שלא ברשימה שבקישור — נפתחת ברשימה שבה היא נמצאת');
}
// v252: קישור מהווידג'ט כשטאב המעקב כבר פתוח על רשימה אחרת — ציור מחדש של הרשימה הנכונה; הכרטיס נצמד לראש המסך
{
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  ok(/localStorage\.setItem\(LS_WLACTIVE, target\); \} catch \(e\) \{\}\s*try \{ closeStockCards\(\); \} catch \(e\) \{\}\s*try \{ renderWishlist\(\); \}/.test(app), 'v252: החלפת רשימה מקישור מציירת מחדש (לא נשארת על הרשימה הקודמת)');
  ok(/for \(const ms of \[520, 1100, 2000, 3200\]\) setTimeout\(pin, ms\)/.test(app), 'v252: הכרטיס נצמד לראש המסך עד שהכל נטען (אלא אם המשתמש נוגע)');
  ok(/mem\.get\(key\) \?: BitmapFactory\.decodeFile/.test(fs.readFileSync(path.join(root, 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/LogoCache.kt'), 'utf8')), 'v252: לוגואים מהזיכרון — מעבר טאב בווידג׳ט בלי פענוח מהדיסק');
}
// v254: קישור מהווידג'ט כשהאפליקציה כבר פתוחה — מופע חדש מעל ה־TWA (בלי singleTask), Chrome מעביר את הכתובת ללשונית;
// הרשומה שנוספת בהיסטוריה (ניווט הלשונית) מוסרת כדי ש"אחורה" לא ייתקע
{
  const mf = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  const main = (/<activity\s+android:name="\.MainActivity"[^>]*>/.exec(mf) || [''])[0];
  ok(main && !/launchMode/.test(main) && /alwaysRetainTaskState="true"/.test(main), 'v254: MainActivity בלי singleTask — singleTask סגר את ה־TWA והקישור אבד');
  const kt = fs.readFileSync(path.join(root, 'android/app/src/main/java/io/github/yishaiguedj1/snowball/MainActivity.kt'), 'utf8');
  ok(/\{ launched = true; noAnim\(\); if \(!isTaskRoot\) \{ finish\(\); noAnim\(\) \} \}/.test(kt) && /val l = launcher \?: TwaLauncher\(this, pkg\)/.test(kt) && !/launcher\?\.destroy\(\)\s*\n\s*\/\/ שורת/.test(kt), 'v254: המופע שמעל ה־TWA נסגר אחרי ההעברה; בלי השמדת המחבר באמצע פתיחה');
  ok(/savedInstanceState\?\.getBoolean\(KEY_LAUNCHED\) == true/.test(kt) && /private fun restartInOwnTask\(\)/.test(kt) && /referrer\?\.host == packageName/.test(kt), 'v254: שחזור אחרי מוות תהליך לא פותח שוב; קישור מאפליקציה אחרת → למשימה שלנו');
  R("var __backs = 0; history.back = () => { __backs++; }; location.href = 'https://yishaiguedj1.github.io/portfolio-pwa/';");
  R("window.navigation = { canGoBack: true, currentEntry: { index: 1 }, entries: () => [{ url: 'https://yishaiguedj1.github.io/portfolio-pwa/', sameDocument: true }, { url: 'https://yishaiguedj1.github.io/portfolio-pwa/#stock=AMD&app=x', sameDocument: true }] };");
  ok(R('dropAppNavEntry()') === true && R('__backs') === 1, 'v254: הרשומה הקודמת מאותו מסמך ובאותה כתובת → חוזרים אליה');
  R("window.navigation.entries = () => [{ url: 'https://yishaiguedj1.github.io/portfolio-pwa/', sameDocument: false }, {}];");
  ok(R('dropAppNavEntry()') === false && R('__backs') === 1, 'v254: רשומה ממסמך אחר — לא נוגעים');
  R("window.navigation.entries = () => [{ url: 'https://example.com/', sameDocument: true }, {}];");
  ok(R('dropAppNavEntry()') === false && R('__backs') === 1, 'v254: כתובת אחרת — לא נוגעים');
  R("window.navigation.canGoBack = false;");
  ok(R('dropAppNavEntry()') === false, 'v254: אין אחורה — לא נוגעים');
  R("window.navigation = undefined;");
  ok(R('dropAppNavEntry()') === false && R('__backs') === 1, 'v254: בלי Navigation API — בלי שינוי');
  ok(/const fromApp = \/\(\?:\^#\|&\)app=\/\.test\(location\.hash \|\| ''\);[\s\S]{0,400}if \(fromApp && dropAppNavEntry\(\)\) afterBack\(/.test(app), 'v254: רק בקישור מהאפליקציה (‎app=), לא בכל שינוי hash');
  // v353: לוגו הווידג'ט "לא תמיד עובד" — כתובת ייחודית לכל פתיחה, ניקוי ‎n=, רשת ביטחון בחזרה למסך, יישור ההיסטוריה
  ok(/"&n=" \+ java\.lang\.Long\.toString\(System\.currentTimeMillis\(\), 36\)/.test(kt), 'v353: MainActivity מוסיף ‎n=<זמן> — כתובת שונה בכל נגיעה בלוגו');
  R("history.replaceState = (s, _, u) => { const i = String(u).indexOf('#'); location.hash = i < 0 ? '' : String(u).slice(i); };");
  R("location.hash = '#tab=stocks&app=0&n=k2x9'; appSessionFromHash();");
  ok(R('location.hash') === '#tab=stocks', 'v353: ‎app= ו־‎n= נמחקים, ‎tab= נשאר לטיפול');
  R("location.hash = '#app=0&n=k2x9'; appSessionFromHash();");
  ok(R('location.hash') === '', 'v353: פתיחה רגילה מהאפליקציה — כתובת נקייה (בלי ‎#n=)');
  ok(/document\.addEventListener\('visibilitychange', onShow\)/.test(app) && /\(\?:tab\|stock(\|studio)?(\|chart)?(\|watch)?\)=/.test(app), 'v353: קישור שממתין בכתובת מטופל כשהדף חוזר למסך');
  ok(/function appLinkUnwind\(\)[\s\S]{0,300}navCurDepth\(\) - navDepth\(currentTabName\(\)\)\) \+ \(st\.modal \|\| 0\)[\s\S]{0,60}navBack\(-n\)/.test(app), 'v353: אחרי הקישור חוזרים מעל רשומות עמוד משנה/חלון');
}

// v277: לוגואי ת"א לווידג׳ט — PNG לכל מזהה ב־TASE_LOGOS; צבעי הווידג׳ט = האפליקציה
{
  const fs2 = require('fs'), path2 = require('path');
  const appSrc = fs2.readFileSync(path2.join(__dirname, '..', 'app.js'), 'utf8');
  const blk = appSrc.slice(appSrc.indexOf('const TASE_LOGOS'), appSrc.indexOf("').split(' ')", appSrc.indexOf('const TASE_LOGOS')));
  const ids = [...new Set((blk.match(/[A-Z0-9\-]+:([a-z0-9\-]+)/g) || []).map((x) => x.split(':')[1]))];
  const png = require('../ibkr-proxy/lib/ta-logos.json');
  const missing = ids.filter((id) => !png.includes(id) || !fs2.existsSync(path2.join(__dirname, '..', 'logos', 'ta', id + '.png')));
  ok(ids.length >= 200 && !missing.length, 'לכל לוגו ת"א יש PNG לווידג׳ט (' + ids.length + ')' + (missing.length ? ' חסר: ' + missing.join(',') : ''));
  const kt = fs2.readFileSync(path2.join(__dirname, '..', 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/SnowballWidget.kt'), 'utf8');
  // 20/11/2026: זכוכית כמו Invest — הרקע של האפליקציה (תמונה בבהיר ובכהה), כרטיסים/כפתורים/קפסולות במשאבי זכוכית
  const res = path2.join(__dirname, '..', 'android/app/src/invest/res');
  ok(/background\(ImageProvider\(R\.drawable\.widget_bg\), ContentScale\.FillBounds\)/.test(kt) && fs2.existsSync(path2.join(res, 'drawable-nodpi/widget_bg.webp')) && fs2.existsSync(path2.join(res, 'drawable-night-nodpi/widget_bg.webp')), 'ווידג׳ט: הרקע של Invest בבהיר ובכהה');
  // 20/11/2026 (תיקון): הזכוכית = תמונות 9-patch מצולמות מה־CSS שאושר (tools/widget-glass.js), בהיר וכהה; השוליים לצל זהים בקוד ובכלי
  const nine = ['glass_card', 'glass_pill', 'glass_tab', 'glass_fill'], gpng = ['glass_circle', 'glass_arrow', 'logo_disc'];
  ok(nine.every((n) => ['drawable-xxhdpi', 'drawable-night-xxhdpi'].every((d) => fs2.existsSync(path2.join(res, d, n + '.9.png'))))
    && gpng.every((n) => ['drawable-xxhdpi', 'drawable-night-xxhdpi'].every((d) => fs2.existsSync(path2.join(res, d, n + '.png'))))
    && fs2.existsSync(path2.join(res, 'drawable-xxhdpi/glass_tab_on.9.png')), 'ווידג׳ט: תמונות הזכוכית קיימות בבהיר ובכהה');
  const gtool = fs2.readFileSync(path2.join(__dirname, '..', 'tools/widget-glass.js'), 'utf8');
  ok(/\['glass_card', 120, 74, 22, \{ t: 1, s: 3, b: 6 \}/.test(gtool) && /CARD_T = 1; const val CARD_S = 3; const val CARD_B = 6/.test(kt) && /R\.drawable\.glass_card/.test(kt), 'ווידג׳ט: שולי הצל של הכרטיס זהים בכלי ובקוד');
  ok(!/FontWeight\.Medium\)[^\n]*r\.price/.test(kt) && /Text\(ltr\(r\.price\), style = TextStyle\(color = C\.on, fontSize = 20\.sp, fontWeight = FontWeight\.Bold\)/.test(kt), 'ווידג׳ט: המחיר מודגש כמו בתצוגה');
  ok(/R\.drawable\.glass_tab_on else R\.drawable\.glass_tab/.test(kt) && /color = if \(on\) C\.onPrimary else C\.on/.test(kt) && /val onPrimary = ColorProvider\(Color\(0xFF06281A\)/.test(kt), 'ווידג׳ט: טאבים — הנבחר טיפה ירוקה, השאר זכוכית');
  ok(/private fun FxPill[\s\S]{0,1200}?R\.drawable\.glass_pill/.test(kt), 'ווידג׳ט: שער הדולר בקפסולת זכוכית בשורה אחת');
  ok(/Header\(lc, d, model\?\.fx, updated\) \{[\s\S]{0,200}?size\(80\.dp\)/.test(kt) && /top = 0\.dp, bottom = 4\.dp\), parts\)/.test(kt), 'ווידג׳ט המעקב: הלוגו בתוך הכותרת — לא חופף לטאבים');

  // 17/12/2026 (בקשת המשתמש): בלי ריבוע הסימון של אנדרואיד — לכל clickable גוון לחיצה בצורת הרכיב
  // 18/12/2026: גובה הטאב (48) והרדיוס (24) חייבים להתאים בשלושה מקומות — קוטלין, מחולל הזכוכית ומסכת הלחיצה
  {
    const gl = gtool;
    const kh = (kt.match(/defaultWeight\(\)\.height\(\((\d+) \+ G\.T/) || [])[1];
    const ah = (kt.match(/width\(\((\d+) \+ 2 \* G\.S\)\.dp\)\.height\(\((\d+) \+ G\.T \+ G\.B4\)\.dp\)\.background\(ImageProvider\(R\.drawable\.glass_arrow\)/) || []);
    const gt = (gl.match(/\['glass_tab', \d+, (\d+), (\d+),/) || []);
    const ga = (gl.match(/\['glass_arrow', (\d+), (\d+), (\d+),/) || []);
    const rr = (fs2.readFileSync(path2.join(res, 'drawable/ripple_tab.xml'), 'utf8').match(/android:radius="(\d+)dp"/) || [])[1];
    ok(kh === gt[1] && kh === ah[1] && kh === ah[2] && gt[1] === ga[1] && gt[1] === ga[2] && gt[2] === rr && String(+kh / 2) === rr,
      `ווידג׳ט המעקב: גובה הטאב/החץ ורדיוס הקפסולה זהים בקוטלין, ב־widget-glass ובמסכת הלחיצה (קוטלין ${kh}/${ah[1]}x${ah[2]}, glass ${gt[1]}r${gt[2]} חץ ${ga[1]}x${ga[2]}r${ga[3]}, ripple r${rr})`);
  }
  const ripples = { ripple_tab: [2, 1, 4], ripple_arrow: [2, 1, 4], ripple_circle: [2, 1, 3], ripple_card: [3, 1, 6] };
  const shadows = { ripple_tab: 'glass_tab', ripple_arrow: 'glass_arrow', ripple_circle: 'glass_circle', ripple_card: 'glass_card' };
  const badRip = [];
  for (const [n2, [sx, t, b]] of Object.entries(ripples)) {
    const f = path2.join(res, 'drawable', n2 + '.xml');
    if (!fs2.existsSync(f)) { badRip.push(n2 + ':חסר'); continue; }
    const x = fs2.readFileSync(f, 'utf8');
    // אותם שוליי צל כמו התמונה המקבילה ב־tools/widget-glass.js — אחרת הגוון יוצא מהזכוכית
    const m2 = gtool.match(new RegExp("\\['" + shadows[n2] + "', \\d+, \\d+, \\d+, \\{ t: (\\d+), s: (\\d+), b: (\\d+) \\}"));
    if (!m2 || +m2[2] !== sx || +m2[1] !== t || +m2[3] !== b) badRip.push(n2 + ':שוליים');
    if (!x.includes('insetLeft="' + sx + 'dp"') || !x.includes('insetTop="' + t + 'dp"') || !x.includes('insetBottom="' + b + 'dp"')) badRip.push(n2 + ':inset');
    if (!/<ripple[\s\S]*@android:id\/mask/.test(x)) badRip.push(n2 + ':mask');
  }
  ok(!badRip.length, 'ווידג׳ט: גוון הלחיצה בצורת הזכוכית, באותם שוליי צל' + (badRip.length ? ' — ' + badRip.join(' ') : ''));
  const noRipple = (kt.match(/\.clickable\(action(RunCallback<SelectListAction>|SendBroadcast)\([^;]{0,120}?\)\)(?!,)/g) || []).length;
  ok(!noRipple && /WatchTap\.intent\(LocalContext\.current, wid, l\.id\)\), R\.drawable\.ripple_tab\)/.test(kt)
    && /WatchTap\.intent\(LocalContext\.current, wid, target\)\), R\.drawable\.ripple_arrow\)/.test(kt),
    'ווידג׳ט המעקב: לטאב ולחץ יש rippleOverride — בלי ריבוע הסימון');
  ok(/R\.drawable\.ripple_card\)/.test(kt) && /R\.drawable\.ripple_circle\)/.test(kt) && (kt.match(/R\.drawable\.ripple_logo\)/g) || []).length === 2,
    'ווידג׳ט: גם הכרטיס, כפתור הרענון והלוגו — בלי ריבוע');
  // 17/12/2026: update() לא ממתין לציור — בלי החזקה הלחיצה הראשונה (אחרי שהווידג'ט ישן) נבלעת
  const wr = fs2.readFileSync(path2.join(__dirname, '..', 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/WidgetRefresh.kt'), 'utf8');
  // 01/01/2027: ציור המעקב עבר ל־WatchRv, אז בודקים התנהגות (כל update ואז holdForDraw) ולא מבנה קשיח
  const rp = wr.slice(wr.indexOf('suspend fun repaint('));
  const rpBody = rp.slice(0, rp.indexOf('\n    }'));
  ok(/suspend fun holdForDraw\(\) = delay\(DRAW_MS\)/.test(wr)
    && /\.update\(c, id\)[\s\S]*?holdForDraw\(\)\s*$/.test(rpBody)
    && /SnowballWatchWidget\(\)\.update\(context, glanceId\)[\s\S]{0,200}?WidgetRefresh\.holdForDraw\(\)/.test(kt),
    'ווידג׳ט: אחרי update מחזיקים את התהליך עד שהציור נשלח');
  // 30/12/2026: נגיעה בטאב = שליחת RemoteViews מוכן, בלי סשן Glance (שנפתח דרך WorkManager — ‎~1.6 שניות נמדדו)
  const rv = fs2.readFileSync(path2.join(__dirname, '..', 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/WatchRv.kt'), 'utf8');
  const sel = kt.slice(kt.indexOf('class SelectListAction'), kt.indexOf('@Composable', kt.indexOf('class SelectListAction')));
  const fastPath = sel.slice(0, sel.indexOf('// מסלול גיבוי'));
  ok(/WatchRv\.draw\(context, glanceId, wid, id\)/.test(fastPath)
    && !/SnowballWatchWidget\(\)\.update\(/.test(fastPath) && !/WidgetRefresh\.(now|holdForDraw)\(/.test(fastPath),
    'ווידג׳ט המעקב: המסלול המהיר מצייר דרך WatchRv — בלי update(), WorkManager או החזקה');
  const toDraw = fastPath.slice(0, fastPath.indexOf('WatchRv.draw('));
  ok(!/updateAppWidgetState\(/.test(toDraw) && !/WatchRv\.prime\(/.test(toDraw),
    'ווידג׳ט המעקב: עד הציור אין כתיבה ל־DataStore ואין הרכבה מראש (הכול אחרי)');
  const draw = rv.slice(rv.indexOf('suspend fun draw('), rv.indexOf('private fun publish('));
  ok(/AppWidgetManager\.getInstance\(c\)\.updateAppWidget\(widgetId, rv\)/.test(rv)
    && !/updateAppWidgetState\(|GlanceAppWidget\w*\(\)\.update\(|WorkManager/.test(draw),
    'ווידג׳ט המעקב: WatchRv.draw שולח ללאנצ׳ר ישירות — בלי DataStore, update() או WorkManager');
  ok(/WatchTap\.primeLater\(context\)[\s\S]{0,120}?return/.test(fastPath) && /repaint\(c\)[\s\S]{0,260}?WatchRv\.prime\(c\)/.test(wr),
    'ווידג׳ט המעקב: ההרכבה מראש רצה ברקע — אחרי הציור ואחרי כל רענון');
  // ‎LazyColumn מתחת ל־12L נמשך דרך RemoteViewsService מהסשן החי — RemoteViews שמור היה מצייר רשימה ריקה
  ok(/val fast: Boolean = Build\.VERSION\.SDK_INT > Build\.VERSION_CODES\.S/.test(rv) && /if \(!fast\) return null/.test(rv) && /if \(!fast\) return$/m.test(rv),
    'ווידג׳ט המעקב: המסלול המהיר רק מ־Android 12L, אחרת המסלול הישן');
  // חלון הטאבים חייב להיות זהה בשני המקומות, אחרת מרכיבים מראש רשימה שאי אפשר להגיע אליה (ולהפך)
  const win = rv.match(/private const val WIN = (\d+)/), tabMax = kt.match(/fun WatchTabs\([\s\S]{0,600}?val max = (\d+)/);
  ok(win && tabMax && win[1] === tabMax[1], 'ווידג׳ט המעקב: WIN ב־WatchRv = max ב־WatchTabs (' + (win && win[1]) + '/' + (tabMax && tabMax[1]) + ')');
  // חתימת המטמון חייבת לכלול כל מה שמשנה פיקסלים — אחרת הטאב יציג תמונה ישנה
  ok(['WidgetStore.watch(c)', 'WidgetStore.lang(c)', 'uiMode', 'OPTION_APPWIDGET_MIN_WIDTH', 'watchUpdated(c) / 60_000L', 'watchModel(c, listId)'].every(x => rv.includes(x)),
    'ווידג׳ט המעקב: חתימת המטמון מכסה רשימות, שפה, מצב כהה, מידות, דקת "עודכן" והמודל');
  ok(/state = preferencesOf\(SnowballWatchWidget\.KEY_LIST to listId\)/.test(rv) && /options = options/.test(rv),
    'ווידג׳ט המעקב: ההרכבה מראש מקבלת מצב ומידות מפורשים (ולא קוראת את ה־DataStore של הווידג׳ט)');
  // הרענון התקופתי לא פותח סשן Glance כשאפשר לצייר בתהליך שלנו
  ok(/WatchRv\.draw\(c, id, wid, cur\)/.test(rpBody) && /if \(!fast\) \{/.test(rpBody)
    && /suspend fun current\(c: Context, widgetId: Int, gid: GlanceId\): String\?/.test(rv),
    'ווידג׳ט המעקב: גם הרענון התקופתי מצייר דרך WatchRv — update() רק כמסלול נפילה');
  // 01/01/2027: הברודקאסט של הנגיעה לא נשאר פתוח עד סוף העבודה, ולא נכנס לתור הרקעי
  const wt = fs2.readFileSync(path2.join(__dirname, '..', 'android/app/src/invest/java/io/github/yishaiguedj1/snowball/WatchTap.kt'), 'utf8');
  ok(/addFlags\(Intent\.FLAG_RECEIVER_FOREGROUND\)/.test(wt),
    'ווידג׳ט המעקב: הנגיעה נכנסת לתור הברודקאסטים המהיר (FLAG_RECEIVER_FOREGROUND)');
  ok(/data = Uri\.parse\("snb-watch:\/\/tap\/\$widgetId\//.test(wt),
    'ווידג׳ט המעקב: לכל (ווידג׳ט, רשימה) data משלו — הרכבה מראש לא דורסת PendingIntent של טאב אחר');
  // המסלול המהיר: drawCached סינכרוני, ואחריו return — בלי goAsync בכלל (בודקים קוד, לא הערות)
  const bare = wt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/.*$/gm, '');
  const onRecv = bare.slice(bare.indexOf('override fun onReceive'), bare.indexOf('private fun after('));
  const beforeAsync = onRecv.slice(0, onRecv.indexOf('val pending = goAsync()'));
  ok(/if \(wid != 0 && WatchRv\.drawCached\(c, wid, id\)\)[\s\S]{0,120}?return/.test(beforeAsync)
    && !/goAsync|updateAppWidgetState|WatchRv\.prime|\.update\(/.test(beforeAsync),
    'ווידג׳ט המעקב: מטמון חם = ציור סינכרוני ב־onReceive, בלי goAsync ובלי I/O');
  ok(/fun drawCached\(c: Context, widgetId: Int, listId: String\): Boolean/.test(rv)
    && !/suspend fun drawCached/.test(rv),
    'ווידג׳ט המעקב: drawCached אינו suspend — אחרת אי אפשר לצייר בתוך onReceive');
  // ההרכבה מראש חייבת לרוץ אחרי ש-PendingResult נסגר, אחרת הנגיעה הבאה נדחקת אחריה
  ok(/pending\.finish\(\)[\s\S]{0,80}?WatchRv\.primeLater\(c\)/.test(bare)
    && /fun primeLater\(c: Context\) \{[\s\S]{0,160}?priming = bg\.launch/.test(rv)
    && !/WatchRv\.prime\(context\)/.test(kt),
    'ווידג׳ט המעקב: ההרכבה מראש רצה אחרי סגירת הברודקאסט, גם במסלול הישן');
  // 01/01/2027: נגיעה גוברת על ההרכבה מראש, ומטמון שרק התיישן נשלח מיד במקום להמתין להרכבה
  ok(/WatchRv\.stopPriming\(\)/.test(bare)
    && bare.indexOf('WatchRv.stopPriming()') < bare.indexOf('WatchRv.drawCached'),
    'ווידג׳ט המעקב: הנגיעה עוצרת את ההרכבה מראש לפני שהיא מנסה לצייר');
  ok(/fun stopPriming\(\) \{ priming\?\.cancel\(\)/.test(rv) && /currentCoroutineContext\(\)\.ensureActive\(\)/.test(rv),
    'ווידג׳ט המעקב: prime ניתן לביטול ובודק זאת לפני כל הרכבה — אחרת הוא מחזיק את הנעילה');
  ok(/private class Entry\(val hard: String, val soft: String/.test(rv)
    && /private fun sigHard\(c: Context, widgetId: Int\)/.test(rv) && /private fun sigSoft\(c: Context, listId: String\)/.test(rv)
    && /if \(e\.hard != sigHard\(c, widgetId\)\) return null/.test(rv),
    'ווידג׳ט המעקב: חתימה מפוצלת — מבנה פוסל לגמרי, מחירים/שעה מאפשרים ציור מיידי');
  ok(/fun drawStale\(c: Context, widgetId: Int, listId: String\): Boolean/.test(rv)
    && /WatchRv\.drawStale\(c, wid, id\)[\s\S]{0,80}?after\(c, wid, id, refresh = true\)/.test(bare)
    && /if \(refresh && gid != null\) runCatching \{ WatchRv\.draw\(/.test(bare),
    'ווידג׳ט המעקב: מטמון שהתיישן נשלח מיד, והמעודכן נשלח אחריו ברקע');
  // תקרת המטמון — זיכרון: RemoteViews של רשימה נמדד ~137KB ב-20 שורות
  const pre = rv.match(/private const val PRE = (\d+)/), mx = rv.match(/private const val MAX = (\d+)/);
  ok(pre && mx && +mx[1] >= 5 && +mx[1] <= 9 && +pre[1] >= 1,
    'ווידג׳ט המעקב: ההרכבה מראש מרחיבה מעבר לנגיעה אחת, עם תקרה (PRE=' + (pre && pre[1]) + ' MAX=' + (mx && mx[1]) + ')');
  ok(/val want = preload\(lists, cur\)/.test(rv) && /out \+= reachable\(lists, selId\)/.test(rv),
    'ווידג׳ט המעקב: preload מתחיל מהנגישות־בנגיעה־אחת ורק אז מרחיב');
}

// v278: סימבול התצוגה בווידג׳ט = באפליקציה לכל נכס בקטלוג (BRENT, SPX, BTC, USD/ILS…)
{
  const vm2 = require('vm'), fs3 = require('fs'), path3 = require('path');
  const appSrc = fs3.readFileSync(path3.join(__dirname, '..', 'app.js'), 'utf8');
  const sb = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, style: {} }) }, window: {}, navigator: {}, location: { origin: 'https://yishaiguedj1.github.io', pathname: '/portfolio-pwa/' }, AbortController, fetch: () => Promise.reject(new Error('x')), setTimeout, clearTimeout, console, TextEncoder, Image: class { set src(_) {} } };
  vm2.createContext(sb); vm2.runInContext(appSrc, sb);
  const cat = vm2.runInContext('MARKET_INDICES', sb);
  const W2 = require('../ibkr-proxy/lib/widget-model');
  const bad = [];
  for (const x of cat) {
    const c = W2.buildModel(W2.parseItems(x[0] + '~w~x'), {}, {}, { lang: 'he' }).cards[0];
    const want = vm2.runInContext('dispSym(' + JSON.stringify(x[0]) + ')', sb);
    if (!c || c.disp !== want) bad.push(x[0] + ':' + (c && c.disp) + '≠' + want);
  }
  ok(!bad.length, 'ווידג׳ט: סימבול תצוגה כמו באפליקציה לכל ' + cat.length + ' נכסי הקטלוג' + (bad.length ? ' — ' + bad.slice(0, 5).join(' ') : ''));
}
console.log('\n' + n + ' בדיקות עברו');

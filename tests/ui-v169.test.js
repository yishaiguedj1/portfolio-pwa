// ui-v169.test.js — עוגת חלוקת התיק: לוגו + סימבול + בועה (אחוז ושווי) בכל פרוסה שיש בה מקום,
// לוגו לבן על אריח כהה, שם מלא במקרא.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const proxy = fs.readFileSync(path.join(root, 'ibkr-proxy/api/quotes.js'), 'utf8');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const sb = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {} }) }, window: {}, navigator: {}, location: {}, AbortController, fetch: () => Promise.reject(1), setTimeout, clearTimeout, console };
vm.createContext(sb); vm.runInContext(src, sb);
const A = (k) => vm.runInContext(k, sb);
const fits = A('pieBoxFits');
const q = Math.PI / 2;
ok(fits(0, -100, 40, 40, -q - 0.5, -q + 0.5, 60, 140, 3), 'מלבן במרכז פרוסה רחבה — נכנס');
ok(!fits(0, -100, 40, 40, -q - 0.1, -q + 0.1, 60, 140, 3), 'פרוסה צרה — לא נכנס (לא דוחסים)');
ok(!fits(0, -100, 40, 100, -q - 0.8, -q + 0.8, 60, 140, 3), 'גבוה מעובי הטבעת — לא נכנס');
ok(fits(0, 100, 30, 30, q - 0.4, q + 0.4, 60, 140, 3) && fits(-100, 0, 30, 30, Math.PI - 0.4, Math.PI + 0.4, 60, 140, 3), 'עובד בכל כיוון (כולל מעבר ±π)');
const sm = A('fmtShortMoney');
ok(sm(13153, 'USD') === '$13K' && sm(9663, 'USD') === '$9.7K' && sm(950, 'USD') === '$950' && sm(2500000, 'ILS') === '₪2.50M' && sm(20.9e9, 'USD') === '$20.9B' && sm(999.6e6, 'USD') === '$1.00B' && sm(4000, 'USD') === '$4K', 'שווי מקוצר לבועה: $13K / $9.7K / $950 / ₪2.50M / $20.9B (תמיד 3 ספרות משמעותיות מעל מיליון)');
vm.runInContext('state.lang = "he"', sb);
const cn = A('companyName');
ok(cn('MSFT') === 'Microsoft' && cn('META') === 'Meta Platforms' && cn('NOW') === 'ServiceNow', 'שם מלא ונקי (בלי Inc./Corp.)');
ok(cn('POLI.TA') === 'הפועלים' && (vm.runInContext('state.lang = "en"', sb), cn('POLI.TA') === 'Bank Hapoalim'), 'ת"א: שם בעברית / באנגלית לפי השפה');
ok(/'longName', 'shortName'\]/.test(proxy) && /longName: meta\.longName \|\| meta\.shortName/.test(src), 'מניה שלא ברשימה: השם מ־Yahoo דרך השרתון');
ok(/return cnt >= 5 && cnt <= w \* h \* 0\.8 && sum \/ cnt > 225;/.test(src) && /e\.light = logoIsLight\(e\.img\)/.test(src), 'לוגו לבן על שקוף (UNH/UBER/APP) מזוהה; לבן אטום (AAPL, v221) לא');
ok(/ctx\.drawImage\(e\.inv \|\| e\.img,/.test(src) && /pie-leg-logo' \+ \(s\.cash \? ' cash' : \(e && e\.ready && e\.light \? ' inv'/.test(src) && /\.pie-leg-logo\.inv img \{ filter: invert\(1\); background: transparent; \}/.test(css), 'v173: לוגו לבן — מתהפך לשחור על אריח לבן, כמו בטאב המניות (עוגה ומקרא)');
ok(/pctTxt: pct\.toFixed\(1\) \+ '%'/.test(src), 'v172: אחוז עם ספרה עשרונית תמיד (18.1%)');
ok(/ctx\.strokeStyle = surface; ctx\.lineWidth = gap;/.test(src), 'רווח דק בצבע הכרטיס בין הפרוסות');
ok(/\.pie-leg-logo \{[^}]*width: 34px; height: 34px; border-radius: 10px;/.test(css), 'מקרא: לוגו גדול יותר, אריח מעוגל');
ok(!/class="lg-full"/.test(src) && /#pieLegend li \{\s*display: grid; grid-template-columns: 30px 68px 1fr auto;/.test(css) && /<span class="lg-num"><span class="lg-pct">/.test(src), 'v770: מקרא בשורה אחת — לוגו · סימבול · פס · אחוז מעל השווי, בלי שם החברה');
ok(/data-err="hide-self"/.test(src) && /im\.dataset\.err === 'hide-self'/.test(src), 'לוגו שלא נטען — נשארת האות, לא ריבוע ריק');
ok(/const cashLast = \(x, y\) => \(x\.cash \? 1 : 0\) - \(y\.cash \? 1 : 0\) \|\| y\.value - x\.value;/.test(src) && /const ordered = slicesUnique\.slice\(\)\.sort\(cashLast\);/.test(src), 'v170: הפרוסות לפי גודל, מהגדולה ב־12 בשעון עם כיוון השעון (המזומן תמיד אחרון)');
ok(/\.pie-leg-logo\.inv \.pie-leg-fb, \.pie-leg-logo\.ld \.pie-leg-fb \{ display: none; \}/.test(css), 'v174: לוגו לבן מהופך — בלי האות מאחוריו');
ok(/\.pie-wrap \{ display: flex; justify-content: center; margin-inline: -20px; \}/.test(css) && /#pieChart \{ width: 100%; max-width: 560px;/.test(css), 'v175/v770: העוגה ברוחב הכרטיס כולו');
ok(A('PIE_RANK_PALETTE').slice(0, 4).join() === '#0088FF,#34C759,#FF8D28,#CB30E0' && A('PIE_RANK_PALETTE_DARK').length === A('PIE_RANK_PALETTE').length &&
  /const pal = dark \? PIE_RANK_PALETTE_DARK : PIE_RANK_PALETTE;[\s\S]{0,90}x\.color = x\.cash \? PIE_CASH_COLOR : pal\[rk\+\+ % pal\.length\]/.test(src), '12/12/2026: צבעי הפרוסות לפי הדירוג — צבעי המערכת (כחול, ירוק, כתום, סגול…), בהיר וכהה');
ok(new Set(A('PIE_RANK_PALETTE').map((c) => c.toUpperCase())).size === 12, '12/12/2026: 12 גוונים שונים בפלטה');
ok(/\.pie-leg-logo\.ld \.pie-leg-fb/.test(fs.readFileSync(path.join(root, 'styles.css'), 'utf8')) && /classList\.add\('ld'\)/.test(src), '12/12/2026: לוגו שנטען במקרא — בלי האות מאחוריו (.ld)');
const geom = { cx: 100, cy: 100, r: 40, R: 90, segs: [{ sym: 'A', a: -Math.PI / 2, a2: 0 }, { sym: 'B', a: 0, a2: 3 * Math.PI / 2 }] };
ok(A('pieHitSym')(geom, 160, 40) === 'A' && A('pieHitSym')(geom, 40, 160) === 'B' && A('pieHitSym')(geom, 100, 100) === null && A('pieHitSym')(geom, 100, -10) === null, 'v178: זיהוי הפרוסה שנגעו בה (לא במרכז ולא מחוץ לטבעת)');
ok(A('pieShade')('#000000', 0.5) === '#808080' && A('pieShade')('#FFFFFF', -0.5) === '#808080', 'v178: הבהרה/הכהיה של צבע');
ok(/canvas\.addEventListener\('pointerdown'/.test(src) && /navigator\.vibrate\(8\)/.test(src) && /prefers-reduced-motion: reduce/.test(src) && /ctx\.shadowBlur = 22 \* L/.test(src), 'v178: נגיעה מרימה את הפרוסה (צל, רטט קל, מכבד הפחתת תנועה)');
ok(/#pieChart \{ -webkit-tap-highlight-color: transparent;/.test(css), 'v179: בלי הריבוע הכחול בנגיעה');
ok(/const PIE_SPRING = \{ k: 320, c: 20 \};/.test(src) && /ctx\.globalAlpha = dimA;/.test(src) && /ctx\.fillText\(act\.pctTxt, cx,/.test(src), 'v179: אנימציית קפיץ, השאר מתעמעמות, פרטי המניה במרכז');
ok(/const pop = 1 \+ 0\.2 \* gL;/.test(src) && /if \(!g\.chip\) \{ g\.x \+= ox; g\.y \+= oy; \}/.test(src), 'v180: הלוגו והבועה זזים וגדלים יחד עם הפרוסה (אותו קפיץ)');
ok(/#pieLegend li\.active \.pie-leg-logo \{ transform: scale\(1\.18\)/.test(css) && /function pieMarkLegend/.test(src) && /if \(pieAnimRaf && legend\.children && legend\.children\.length\) \{ pieMarkLegend\(legend\); return; \}/.test(src), 'v180: שורת המקרא של הפרוסה מודגשת והלוגו קופץ; בלי בנייה מחדש בזמן אנימציה');
{
  const vals = [77853,46983,35064,27409,27200,17000,15000,12000,11000,11000,10000,9200,7700,5200,4800,3700,3200,3100,2600,2291,1093,1084,1068,1047,601,495,482,400,159];
  const mk = (N) => { const v = vals.slice(0, N), T = v.reduce((a, b) => a + b, 0); let a = -Math.PI / 2; return v.map((x) => { const a2 = a + x / T * 2 * Math.PI; const it = { mid: (a + a2) / 2, span: a2 - a }; a = a2; return it; }); };
  const lay = A('pieCalloutLayout');
  const norm = (t) => { while (t < Math.PI * 5 / 4) t += Math.PI * 2; while (t >= Math.PI * 13 / 4) t -= Math.PI * 2; return t; };
  for (const N of [13, 21, 29]) {
    const its = mk(N), L = lay(its, 340, 510, 54 * 0.76, 44 * 0.76, 12);
    const zone = (z) => L.pos.map((p, i) => ({ p, i })).filter((o) => o.p.zone === z);
    const cnt = { T: zone('T').length, R: zone('R').length, B: zone('B').length, L: zone('L').length };
    const ok1 = L && L.pos.every(Boolean) && L.h <= 510 && L.R >= 0.29 * 340 && cnt.T > 0 && cnt.R > 0 && cnt.B > 0 && cnt.L > 0;
    // v186: לולאה אחת עם כיוון השעון — סדר השבבים בכל צד = סדר הזוויות (T משמאל לימין, R מלמעלה למטה, B מימין לשמאל, L מלמטה למעלה)
    const mono = (z, key) => { const s = zone(z).sort((a, b) => key(a.p) - key(b.p)).map((o) => norm(its[o.i].mid)); return s.every((v, k) => !k || v >= s[k - 1] || s[k - 1] - v > Math.PI); }; // ירידה של ~2π = מעבר דרך נקודת ההתחלה (225°), לא שבירת סדר
    const ok2 = mono('T', (p) => p.x) && mono('R', (p) => p.y) && mono('B', (p) => -p.x) && mono('L', (p) => -p.y);
    // בלי חפיפה בטורים ובשורות
    const gapOk = (z, key, st) => { const s = zone(z).map((o) => key(o.p)).sort((a, b) => a - b); return s.every((v, k) => !k || v - s[k - 1] >= st - 1e-6); };
    const ok3 = gapOk('R', (p) => p.y, 54 * 0.76 + 4) && gapOk('L', (p) => p.y, 54 * 0.76 + 4) && gapOk('T', (p) => p.x, 44 * 0.76 + 6) && gapOk('B', (p) => p.x, 44 * 0.76 + 6);
    // הגדולה (AAPL, מ־12 עם כיוון השעון) — בטור הימני, בחצי העליון
    const big = L.pos[0], ok4 = big.zone === 'R' && big.y < L.cy;
    ok(ok1 && ok2 && ok3 && ok4, 'v186: ' + N + ' מניות — שבבים מסביב לעוגה (' + cnt.T + '/' + cnt.R + '/' + cnt.B + '/' + cnt.L + '), סדר לפי השעון, בלי חפיפה, הגדולה מול הפרוסה שלה, גובה ' + Math.round(L.h) + ', R=' + Math.round(L.R));
  }
  ok(/const OUTER = segs\.length > 12;/.test(src) && /pieCalloutLayout\(items, w, w \* 1\.5, CHIP_H \* sc, colW0 \* sc, 12\)/.test(src) && /canvas\.style\.height = h \+ 'px';/.test(src), 'v183/v186: מעל 12 מניות — שבבים סביב העוגה, הקנבס מתארך לפי הצורך');
  ok(/const CHIP_H = LS \+ 2 \+ BUB_H;/.test(src) && /g\.chipW = Math\.max\(LS, g\.bubW\)/.test(src) && /if \(!g\.chip\) \{ \/\/ סימבול/.test(src) && !/const drawChip = /.test(src), 'v186: שבב אנכי — לוגו מעל בועת אחוז/שווי, בלי סימבול, אותו מצייר כמו במעט מניות');
}
ok(/const len = Math\.min\(18, dist - edge - 3\);/.test(src) && /if \(dist <= edge \+ 6\) continue;/.test(src) && /if \(onSlice\) continue;/.test(src), 'v184/v186: במעט מניות — סיכה קצרה (≤18px) מקצה התווית לתוך הפרוסה; בלי קו כשהתווית יושבת בבירור על הפרוסה שלה');
// 12/12/2026 (בקשת המשתמש): עד 12 מניות — pieRingLayout: כל התוויות באותו גודל, באותו מרווח מחוץ לשפה,
// מול אמצע הפרוסה; כשצפוף — הימנית נצמדת לצד הימני של הפרוסה שלה; בלי חפיפה; לוגו מחוץ לפרוסה — קו לקצה הקרוב שלה
{
  const m = src.match(/function pieRingLayout\(items, w, LS, H\) \{[\s\S]*?\n\}\n/);
  ok(!!m, 'pieRingLayout קיימת');
  const pieRingLayout = vm.runInNewContext('(' + m[0] + ')');
  const TAU = Math.PI * 2, LS = 30, H = 30 + 2 + 14 + 2 + 31;
  const mk = (pcts) => { let a = -Math.PI / 2; const tot = pcts.reduce((x, y) => x + y, 0);
    return pcts.map((v) => { const it = { a, a2: a + v / tot * TAU, W: 52 }; a = it.a2; return it; }); };
  const boxes = (L, items) => L.lx.map((x, i) => [[x - 15 * L.sc, L.ly[i] - 15 * L.sc, x + 15 * L.sc, L.ly[i] + 15 * L.sc],
    [x - 26 * L.sc, L.ly[i] + 15 * L.sc, x + 26 * L.sc, L.ly[i] - 15 * L.sc + H * L.sc]]);
  const hit = (A, B) => A.some((x) => B.some((y) => x[0] < y[2] && y[0] < x[2] && x[1] < y[3] && y[1] < x[3]));
  const inSlice = (q, it) => { let t = q; while (t < it.a) t += TAU; while (t > it.a + TAU) t -= TAU; return t <= it.a2 + 1e-9; };
  // תיק בפיזור כמו של המשתמש: 10 מניות + מזומן זעיר
  const items = mk([18.2, 17.4, 15.4, 11.2, 9.9, 7.7, 7.3, 7.2, 4.2, 1.2, 0.4]);
  const L = pieRingLayout(items, 380, LS, H);
  ok(L.ok && L.sc >= 0.76 && L.R > 380 * 0.3, 'פריסה: גודל אחד לכולם (sc=' + L.sc + '), עוגה גדולה (R=' + Math.round(L.R) + ')');
  const B = boxes(L, items);
  let overlap = false; for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) if (hit(B[i], B[j])) overlap = true;
  ok(!overlap, 'פריסה: אין שתי תוויות שנוגעות');
  ok(B.every((b) => b.every((r) => { const nx = Math.max(r[0], Math.min(0, r[2])), ny = Math.max(r[1], Math.min(0, r[3])); return Math.hypot(nx, ny) >= L.R + 6.9; })), 'פריסה: כל התוויות מחוץ לשפה — באותו מרווח');
  const big = items.map((it, i) => i).filter((i) => items[i].a2 - items[i].a > 0.6);
  ok(big.every((i) => Math.abs(L.p[i] - (items[i].a + items[i].a2) / 2) < 0.2), 'פריסה: פרוסה גדולה — התווית מול אמצעה');
  ok(items.slice(0, 9).every((it, i) => inSlice(L.p[i], it)), 'פריסה: כל תווית של פרוסה שיש לה מקום — בתוך הזווית של הפרוסה שלה');
  // צפוף: שתי פרוסות קטנות — הימנית (עם כיוון השעון) זזה לצד הימני של שלה ולא יוצאת ממנה
  const it2 = mk([30, 30, 6, 6, 28]); const L2 = pieRingLayout(it2, 380, LS, H);
  ok(L2.p[3] > (it2[3].a + it2[3].a2) / 2 && inSlice(L2.p[3], it2[3]) && inSlice(L2.p[2], it2[2]), 'פריסה: כשצפוף — התווית הימנית נצמדת לצד הימני של הפרוסה שלה');
  ok(/if \(thG > g\.a2\) \{[^\n]*\n\s+const ins = Math\.min\(0\.04, \(g\.a2 - g\.a\) \/ 2\), tgt = /.test(src) && /for \(const g of segs\) g\.h = H;/.test(src) && !/g\.mini/.test(src) && !/posAt/.test(src),
    'לוגו מחוץ לזווית של הפרוסה — קו לקצה הקרוב שלה; בועה לכל מניה');
  ok(/g\.x = L\.lx\[i\]; g\.y = L\.ly\[i\] \+ dy;/.test(src) && /state\.pieLayoutCache = \{ key: layKey, L: L \}/.test(src), 'drawPie משתמש ב־pieRingLayout, עם מטמון');
}
console.log('\n' + n + ' בדיקות עברו');
// 12/12/2026 (בקשת המשתמש): תווית שנבחרה גדלה וזזה החוצה — לא נחתכת בקצוות: מרווח בגובה הקנבס, מקום בצדדים, והגבלה לתוך הקנבס
ok(/const M = Math\.ceil\(0\.1 \* H \* L\.sc \+ 10\);/.test(src) && /\(a\(it\) \* 1\.1 \+ 4\) \* \(1 \+ Math\.abs/.test(src) && /tx = Math\.max\(hw - cx, Math\.min\(w - cx - hw, tx\)\);/.test(src) && /ty = Math\.max\(hh - cy, Math\.min\(h - cy - hh, ty\)\);/.test(src),
  'תווית שנבחרה בקצה — נשארת שלמה בתוך הקנבס');

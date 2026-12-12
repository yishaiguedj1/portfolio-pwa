/* שלב 3ד בתוכנית שלוש האפליקציות (13/10/2026): האתחול של studio.html — הסטודיו כדף עצמאי, בלי app.js.
   כמו academy-app.js: לפני הקובץ firebase-config.js, strings-studio.js, core.js, auth.js; אותו studio.js עם opt.standalone.
   קישור מהתראה (#studio=<עבודה>&v=play|subs) פותח את העבודה. עד שלב 5 ההתראות עדיין פותחות את האתר המאוחד. */
import { openStudio } from './studio.js';
import { studioShare, studioProbeRes, studioGot, studioDlErr, studioPhPick, studioPhPicks, studioPhErr } from './studio.js';   // 22/10/2026: קישור מהבועה כש־Studio כבר פתוחה; ההורדה בטלפון
import { createShell, appBoot, APP_URL, loginGate, accountCard, displayCard, advancedRow, advancedCards } from './shell.js';
import { nativeItems, nativeFromHash } from './nativeapps.js';   // 7/12/2026: Studio Browser ו־Studio DM בתפריט, עם החשבון של Studio

if (window.SNB_MOVING) await new Promise(() => {});   // שלב 5: הכתובת הישנה עוברת לחדשה (הסקריפט המוטבע) — לא מתחילים כאן

const de = document.documentElement;
const lang = getLang();
de.lang = lang;
de.dir = lang === 'he' ? 'rtl' : 'ltr';
apkFromHash();                                    // פתיחה מהאפליקציה לאנדרואיד (‎#app=…) — סימן ללשונית, הכתובת מתנקה (core)
wireCoreBack();                                    // "חזור" סוגר חלונות (askConfirm) לפני הסטודיו
appBoot();                                         // עדכון גרסה, רענון כשהיא משתלטת, הפס "סביבת ניסוי" (shell.js)
setTimeout(() => { de.classList.remove('lib-restoring', 'lib-curtain'); }, 6000);

const A = window.SnbAuth;
A.start();
devErrBoot(() => A.user());                        // 15/10/2026: שגיאות לשרתון — רק כשהדגל learn_full דולק (core)
const ready = new Promise((res) => {
  const to = setTimeout(() => res('boot'), 8000);
  A.onChange((st) => { clearTimeout(to); res(st); });
});
/* 14/10/2026 (דיווח המשתמש — מסך שחור ואז הכל בבת אחת): כשבטלפון כבר יש חשבון, הדף מצויר מיד מהנתונים המקומיים
   (כמו Invest), ורק פעולות שצריכות חשבון מחכות לחיבור (sa.ready → idToken). בלי חשבון — מחכים, כדי שלא יופיע דף
   ואחריו מסך הכניסה */
const owned = (() => { try { const o = localStorage.getItem('pwa_owner_v1'); return !!o && o !== 'local' && o !== 'legacy'; } catch (e) { return false; } })();
const first = owned ? 'boot' : await ready;
let known = first;
A.onChange((st) => {
  if (known === 'boot') { known = st; return; }
  if (st === known || (st !== 'in' && st !== 'out')) return;
  known = st;
  let last = 0;
  try { last = +sessionStorage.getItem('pwa_auth_rl') || 0; sessionStorage.setItem('pwa_auth_rl', String(Date.now())); } catch (e) {}
  if (Date.now() - last > 8000) location.reload();
});
const link = /[#&]studio=(j[A-Za-z0-9_-]{20})(?:&v=(play|subs))?(?:&t=(\d{1,5}))?/.exec(location.hash || '');
// 22/10/2026: "שיתוף ← Studio" מאנדרואיד (MainActivity: ‎#share=<הטקסט ששותף>) — דף "מקישור" עם הבדיקה כבר רצה
const hashArg = (k, max) => { const m = new RegExp('[#&]' + k + '=([^&]*)').exec(location.hash || ''); try { return m ? decodeURIComponent(m[1]).slice(0, max) : ''; } catch (e) { return ''; } };
// 30/10/2026 (הצילום: "חסרות הכתוביות שבקובץ"): ‎#phpick= כולל גם את הכתוביות שבקובץ (מקטע שלישי, עד 800 אלף — parsePhPick).
// הגבול הישן (6100) חתך אותן, והפענוח נכשל בשקט
const PHPICK_MAX = 810000;
const PHPICKS_MAX = 41 * 6100;   // 20/11/2026: ‎#phpicks= — עד 40 בחירות (PhCore.Q_MAX), כל אחת בלי מקטע הכתוביות
const share = hashArg('share', 4096);
// שלב 2: קובץ שנמצא בדף (דפדפן הציד) — ‎&ref=<הדף>
const shareRef = hashArg('ref', 2048);
const shareTo = hashArg('to', 10) === 'cloud' ? 'cloud' : '';   // 24/10: מ־Studio DM — "ישר לענן של Studio"
// 23/10/2026: מדפדפן הציד — תוצאת הבדיקה שכבר רצה בטלפון, יחד עם הכתובת (‎&probe=<n>.<תוצאה>)
const shareProbe = share ? hashArg('probe', 200000) : '';
// 22/10/2026: ההורדה בטלפון — הקובץ שחזר (sw.js → ‎#got=<מפתח>) ושגיאה (‎#dle=<n>.<קוד>)
const got = hashArg('got', 40), dle = hashArg('dle', 60);
// 24/10/2026: תרגום בטלפון — הסרטון שנבחר ב־PhActivity (‎#phpick=) ושגיאה מהאפליקציה בקישור לעבודה (‎&phe=<קוד>)
const phpick = hashArg('phpick', PHPICK_MAX), phpicks = hashArg('phpicks', PHPICKS_MAX), phe = link ? hashArg('phe', 24) : '';
if (link || share || got || dle || phpick || phpicks) { try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {} }
const hs = history.state;
/* ההדר המשותף (shell.js) — הלוגו של Studio, הקפסולה "חיבור ל־Claude" בהדר, ובתפריט מגדל הפיקוח. הגלובוס בתפריט הפתוח = ההגדרות */
const sa = { auth: A, home: APP_URL.invest, ready };   // שלב 4: בכתובת הנפרדת — הכתובת של Invest
/* עמוד ההגדרות — כרטיס החשבון, "אפשרויות מתקדמות" (גרסה, ניקוי מטמון, האפליקציה לאנדרואיד) ו"תצוגה" של Invest (shell.js), אחד לאחד */
sa.cards = { account: () => accountCard(A, 'icon-studio-192.png'), display: displayCard, advRow: advancedRow, advanced: advancedCards };
/* מגדל הפיקוח — תא מזוגג (בקשת המשתמש 21/10/2026, אופציה 3): בהדר בצבע של Studio, ובתפריט בצבע השורה */
const TOWER_IC = (c) => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="' + c + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M12 1.2v2"/><path d="M8.2 3.2h7.6"/><path d="M6.8 4.8h10.4L15.7 9H8.3z" fill="' + c + '" fill-opacity=".2"/>'
  + '<path d="M8.8 10.5h6.4"/><path d="M10.6 10.5 10 21.5M13.4 10.5l.6 11"/><path d="M7.5 22h9"/></svg>';
sa.shell = createShell({
  app: 'studio', title: 'THE SNOWBALL Studio', logo: 'logo-studio.webp', logoLg: 'logo-studio-lg.webp',
  items: [
    ...nativeItems(A),   // מתחת ל־Invest ול־Academy, לפני מגדל הפיקוח (רק באנדרואיד)
    { icon: TOWER_IC('currentColor').replace(' class="ic"', ''),
      title: t('studioTwT'), sub: t('shellTowerSub'), on: () => sa.tower && sa.tower() },
  ],
  onSettings: () => sa.settings && sa.settings(),
  inSettings: () => !!(sa.inSettings && sa.inSettings()),   // תצוגת מחשב: ההדגשה של "הגדרות" בסרגל הצד
  /* ליד הגלובוס — מגדל הפיקוח; כשהתפריט פתוח — בהיר/כהה, כמו ב־Academy */
  action: { label: t('studioTwT'), on: () => sa.tower && sa.tower(), icon: TOWER_IC('var(--primary)') },
});
/* לא מחובר — מסך הכניסה של Invest, עם הלוגו והשם של Studio (shell.js) */
nativeFromHash(A, ready);   // ‎#natinfo= (האפליקציה לא מותקנת) / ‎#hand= (האפליקציה ביקשה להתחבר דרך Studio)
if (first === 'out') loginGate({ app: 'studio', auth: A, logo: 'logo-studio.webp', logoLg: 'logo-studio-lg.webp', name: 'Studio' });
else if (first === 'boot') ready.then((st) => { if (st === 'out') loginGate({ app: 'studio', auth: A, logo: 'logo-studio.webp', logoLg: 'logo-studio-lg.webp', name: 'Studio' }); });
/* 21/10/2026: התמונות של העבודות נטענות מהטלפון לפני הציור הראשון — הרשימה מופיעה איתן, בלי הבהוב.
   02/11/2026 (סבב קפיצות 9 — הקלטה: פתיחה מהתפריט, אחרי מסך הפתיחה של אנדרואיד רקע ריק ~170ms): הציור עכשיו, בתוך הריצה
   הסינכרונית של המודול — רק היא חוסמת ציור (blocking="render" ב־studio.html; נמדד: await ברמה העליונה לא חוסם). כך הציור
   הראשון של הדף = הבית המלא, ומסך הפתיחה של ה־TWA יורד אליו. התמונות כבר בזיכרון (נקראו בראש הדף — thumbsSync); אם עוד לא —
   האריחים מקבלים אותן כשהן מגיעות, במקום מסך ריק עד 400ms. qa-sweep: "ציור ראשון בלי תוכן" */
Promise.resolve(openStudio({ standalone: sa, restore: hs && hs.studio && !share && !got ? hs : null, job: link ? link[1] : '', view: link && link[2] ? link[2] : '', t: link && link[3] ? +link[3] : 0, share, ref: shareRef, probe: shareProbe, to: shareTo, got, dle }))
  .then(() => { if (phpick) studioPhPick(phpick); if (phpicks) studioPhPicks(phpicks); if (phe) studioPhErr(link[1], phe); });   // 24/10/2026: תרגום בטלפון
/* 27/10/2026: נגיעה בהתראה כש־Studio כבר פתוחה — sw.js מנווט לאותו דף עם ‎#studio=<עבודה>, וזה מגיע כשינוי ב־hash בלבד.
   עד היום רק הטעינה הראשונה קראה אותו, והנגיעה לא פתחה את העבודה */
function jobLinkNow() {
  const jl = /[#&]studio=(j[A-Za-z0-9_-]{20})(?:&v=(play|subs))?(?:&t=(\d{1,5}))?/.exec(location.hash || '');
  if (!jl) return false;
  const pe = hashArg('phe', 24);
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {}
  openStudio({ standalone: sa, job: jl[1], view: jl[2] || '', t: jl[3] ? +jl[3] : 0 });   // 10/11/2026 (PR 1.5ב, V125): ‎&t= — דף הניתוח מנגן משם
  if (pe) studioPhErr(jl[1], pe);
  return true;
}
/* 27/10/2026: נגיעה בהתראה כשהדף פתוח — sw.js שולח את מזהה העבודה בהודעה (בלי ניווט) */
if (typeof navigator !== 'undefined' && navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.snb === 'studioJob' && /^j[A-Za-z0-9_-]{20}$/.test(String(d.j || ''))) openStudio({ standalone: sa, job: d.j, view: d.v === 'play' || d.v === 'subs' ? d.v : '' });
});
/* 22/10/2026: קישור מהבועה / משיתוף כש־Studio כבר פתוחה — אנדרואיד מעביר אותו ללשונית הקיימת כשינוי ב־hash, בלי טעינה */
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => {
  const s = hashArg('share', 4096), pr = hashArg('probe', 200000), g = hashArg('got', 40), de = hashArg('dle', 60), pk = hashArg('phpick', PHPICK_MAX), pks = hashArg('phpicks', PHPICKS_MAX);
  if (!s && !g && !pk && !pks && jobLinkNow()) return;
  if (!s && !pr && !g && !de && !pk && !pks) return;
  const r = hashArg('ref', 2048), to = hashArg('to', 10) === 'cloud' ? 'cloud' : '';
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {}
  if (s) studioShare(s, r, pr, to);   // 23/10/2026: מדפדפן הציד — עם התוצאה (pr); 24/10: ‏to=cloud מ־Studio DM
  else if (pr) studioProbeRes(pr);   // 22/10/2026: תוצאת הבדיקה בטלפון (DlActivity)
  if (g) studioGot(g);
  if (de) studioDlErr(de);
  if (pks) studioPhPicks(pks);   // 20/11/2026: בחירה מרובה דרך האפליקציה (תור עבודות)
  if (pk) studioPhPick(pk);   // 24/10/2026: תרגום בטלפון — הסרטון שנבחר ב־PhActivity
});

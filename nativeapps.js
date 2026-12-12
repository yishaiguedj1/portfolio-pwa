/* Studio Browser ו־Studio DM בתפריט של Studio (7/12/2026, בקשת המשתמש: "שהמשתמש יוכל להגיע אליהם כמו לאקדמיה או ל־Invest,
   ואם הם לא במכשיר — לחצן הורדה שמוביל לעמוד שמסביר עליהם, עם הורדה והתקנה קלה מהאפליקציה שלנו").
   - שתי שורות בתפריט ההמבורגר (רק באנדרואיד), מתחת ל־Invest ול־Academy. מותקנת → חץ ופתיחה; לא מותקנת → "הורדה".
   - הזיהוי: navigator.getInstalledRelatedApps (related_applications ב־manifest-studio + asset_statements באפליקציות).
     בלי תמיכה / APK ישן בלי ההצהרה — לא יודעים, והשורה פותחת את דף ההסבר (ובו גם "כבר מותקנת? פתיחה").
   - פתיחה = intent ל־snbsso, ועם חשבון מחובר — קוד חד־פעמי מהשרתון (op:'hand', ibkr-proxy/lib/session.js): האפליקציה
     מתחברת לאותו חשבון, ומאז מתנתקת / מחליפה משתמש יחד עם Invest/Academy/Studio במכשיר ("משפחת המכשיר").
   - התקנה: הקובץ ישר מהקישור הקבוע של ה־Release (Chrome מוריד, נגיעה בהודעה מתקינה). התקנה מתוך Studio — משימה פתוחה.
   - 7/12/2026 (סרטון המשתמש: "בחירת פעילות" Chrome / Studio Browser, ואז Studio נפתח בתוך הדפדפן ומבקש כניסה ל־Google):
     ה־intent נפל לכתובת הגיבוי (https), ואותה מקבל גם Studio Browser (דפדפן מלא) — לכן בלי כתובת גיבוי: אם הדף עדיין
     גלוי אחרי 1.6 שניות — דף ההסבר. הקוד נמשך מראש (prime) והניווט רץ מיד בלחיצה, אחרי ה"אחורה" של התפריט (afterBack).
   - ‎#hand=browser|dm — האפליקציה ביקשה "התחברות עם THE SNOWBALL": אחרי שהחשבון כאן מוכן, חוזרים אליה עם קוד. */
const DL = 'https://github.com/yishaiguedj1/portfolio-pwa/releases/download/android-latest/';   // כמו APK_URL ב־shell.js
const SS_HAND = 'pwa_nat_hand';
const svg = (p) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
const I = {
  // 7/12/2026: כמו האייקון של האפליקציה (br_launcher) — קו אמצע, שני קווי רוחב, קו אורך וקשת
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M4.2 7.5h15.6M4.2 16.5h15.6M12 3v18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>').replace('stroke-width="2"', 'stroke-width="1.5"'),
  down: svg('<path d="M12 4v11"/><polyline points="7 10 12 15 17 10"/><path d="M5 20h14"/>'),
  bolt: svg('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  resume: svg('<path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/>'),
  film: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.2v5.6l4.6-2.8z" fill="currentColor" stroke="none"/>'),
  wifi: svg('<path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5 12.6a10 10 0 0 1 14 0"/><path d="M8.5 16.3a5 5 0 0 1 7 0"/><circle cx="12" cy="19.6" r=".6" fill="currentColor"/>'),
  sync: svg('<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><polyline points="4 3 4 8 9 8"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><polyline points="20 21 20 16 15 16"/>'),
  lock: svg('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  sub: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 15h4M13 15h4M7 11.5h10"/>'),
  user: svg('<circle cx="12" cy="8" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
};
export const NATIVE_APPS = {
  browser: { pkg: 'app.thesnowball.browser', file: 'the-snowball-browser.apk', name: 'Studio Browser', sub: 'natBrSub', intro: 'natBrIntro', cls: 'browser-ic', icon: I.globe,
    feats: [[I.down, 'natBrF1', 'natBrF1S'], [I.sub, 'natBrF2', 'natBrF2S'], [I.sync, 'natBrF3', 'natBrF3S'], [I.lock, 'natBrF4', 'natBrF4S']] },
  dm: { pkg: 'app.thesnowball.studiodm', file: 'the-snowball-studio-dm.apk', name: 'Studio DM', sub: 'natDmSub', intro: 'natDmIntro', cls: 'dm-ic', icon: I.down,
    feats: [[I.bolt, 'natDmF1', 'natDmF1S'], [I.resume, 'natDmF2', 'natDmF2S'], [I.film, 'natDmF3', 'natDmF3S'], [I.wifi, 'natDmF4', 'natDmF4S']] },
};

export const isAndroid = () => typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');

/* מה מותקן: Set של חבילות, או null = לא ידוע (אין תמיכה / תקלה). נשמר לזמן הלשונית — הבדיקה מהירה אבל אסינכרונית */
let instP = null;
export function installed(force) {
  if (instP && !force) return instP;
  instP = (async () => {
    try {
      if (!navigator.getInstalledRelatedApps) return null;
      const list = await navigator.getInstalledRelatedApps();
      return new Set((list || []).filter((a) => a && a.platform === 'play').map((a) => String(a.id || '')));
    } catch (e) { return null; }
  })();
  return instP;
}

/* intent לאפליקציה; c = קוד החיבור (אופציונלי). בלי browser_fallback_url — ראו למעלה */
export function openUrl(k, c) {
  const A = NATIVE_APPS[k];
  const lg = (typeof getLang === 'function' ? getLang() : 'he') === 'en' ? 'en' : 'he';
  return 'intent://' + (c ? 'sso?l=' + lg + '&c=' + encodeURIComponent(c) : 'open?l=' + lg) + '#Intent;scheme=snbsso;package=' + A.pkg + ';end';
}
/* התקנה: הקובץ ישירות (בתוך Studio לאנדרואיד — נפתח בלשונית של Chrome, שמורידה) */
export function getUrl(k) { return DL + NATIVE_APPS[k].file; }

/* הקוד החד־פעמי (120 שניות בשרתון) — נמשך מראש, כדי שהניווט ירוץ מיד בלחיצה ולא אחרי בקשת רשת */
const CODE_FRESH = 80e3;
const pre = new Map();   // Map — לא אובייקט: המפתח מגיע גם מהכתובת (#hand=)
function signedIn(auth) { return !!(typeof window !== 'undefined' && window.SnbAcct && window.SnbAcct.hand && auth && auth.user && auth.user()); }
export function prime(k, auth) {
  if (!NATIVE_APPS[k] || !signedIn(auth)) return null;
  const e = pre.get(k);
  if (e && (e.p || Date.now() - e.at < CODE_FRESH)) return e.p;
  const r = { at: Date.now(), c: '', p: null };
  r.p = Promise.resolve().then(() => window.SnbAcct.hand(k))
    .then((j) => { r.c = j && j.s === 1 && typeof j.c === 'string' ? j.c : ''; }, () => {})
    .then(() => { r.p = null; });
  pre.set(k, r);
  return r.p;
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
/* פתיחה עם החשבון: בלי חשבון / תקלה — פותחים בלי קוד (האפליקציה לא מתנתקת מזה). לא נפתחה — דף ההסבר */
export async function launch(k, auth) {
  prime(k, auth);
  const e = pre.get(k);
  if (e && e.p) await Promise.race([e.p, wait(2500)]);
  const c = (e && e.c) || '';
  pre.delete(k);   // חד־פעמי
  const url = openUrl(k, c);
  const run = () => {
    let left = false;
    const gone = () => { if (document.visibilityState === 'hidden') left = true; };
    const blur = () => { left = true; };
    document.addEventListener('visibilitychange', gone);
    window.addEventListener('blur', blur);
    location.href = url;
    setTimeout(() => {
      document.removeEventListener('visibilitychange', gone);
      window.removeEventListener('blur', blur);
      if (!left && document.visibilityState === 'visible') nativeInfo(k, auth, null);
    }, 1600);
  };
  if (typeof afterBack === 'function') afterBack(run); else run();
}

const h = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

/* הפריטים לתפריט (createShell → items). ref מקבל את השורה — מעדכנים חץ / "הורדה" אחרי הזיהוי */
export function nativeItems(auth) {
  if (!isAndroid()) return [];
  return Object.keys(NATIVE_APPS).map((k) => {
    const A = NATIVE_APPS[k];
    return { icon: A.icon, cls: A.cls, title: A.name, sub: t(A.sub), on: () => tap(k, auth), ref: (row) => mark(row, k, auth) };
  });
}
async function mark(row, k, auth) {
  const set = await installed();
  if (row && set && set.has(NATIVE_APPS[k].pkg)) { prime(k, auth); row.addEventListener('pointerdown', () => prime(k, auth)); }
  if (!row || !set || set.has(NATIVE_APPS[k].pkg)) return;   // מותקנת / לא ידוע — החץ הרגיל
  const ch = row.querySelector('.row-link-chev');
  if (!ch) return;
  const pill = h('span', 'nat-get', t('natGet'));
  pill.setAttribute('aria-hidden', 'true');
  ch.replaceWith(pill);
  row.setAttribute('aria-label', NATIVE_APPS[k].name + ' — ' + t('natGet'));
}
async function tap(k, auth) {
  const set = await installed();
  if (set && set.has(NATIVE_APPS[k].pkg)) launch(k, auth);
  else nativeInfo(k, auth, set ? false : null);
}

/* ---------------------------------------------------------------- דף ההסבר (גיליון זכוכית מלמטה) */
let open = null;
export function nativeInfo(k, auth, known) {
  const A = NATIVE_APPS[k];
  if (!A || typeof document === 'undefined') return;
  if (open) open();
  const veil = h('div', 'nat-veil');
  const sh = h('div', 'nat-sheet');
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', A.name);
  const x = h('button', 'nat-x'); x.type = 'button'; x.innerHTML = I.x; x.setAttribute('aria-label', t('btnClose'));
  const hero = h('div', 'nat-hero');
  const ic = h('span', 'nat-ic ' + A.cls); ic.innerHTML = A.icon; ic.setAttribute('aria-hidden', 'true');
  hero.append(ic, h('h2', 'nat-name', A.name), h('p', 'nat-intro', t(A.intro)));
  const chips = h('div', 'nat-chips');
  for (const c of ['natChipAndroid', 'natChipFree', 'natChipUpd']) chips.append(h('span', 'nat-chip', t(c)));
  hero.append(chips);
  const list = h('ul', 'nat-feats');
  for (const [icon, tt, ss] of A.feats) {
    const li = h('li', 'nat-feat');
    const fi = h('span', 'nat-fic'); fi.innerHTML = icon; fi.setAttribute('aria-hidden', 'true');
    const tx = h('span', 'nat-ftx'); tx.append(h('b', '', t(tt)), h('span', '', t(ss)));
    li.append(fi, tx);
    list.append(li);
  }
  /* החשבון — אותו חשבון כמו Studio */
  const acc = h('div', 'nat-acc');
  const ai = h('span', 'nat-fic'); ai.innerHTML = I.user; ai.setAttribute('aria-hidden', 'true');
  const at = h('span', 'nat-ftx'); at.append(h('b', '', t('natAccT')), h('span', '', t('natAccS')));
  acc.append(ai, at);
  const go = h('button', 'nat-go'); go.type = 'button';
  const alt = h('button', 'nat-alt'); alt.type = 'button';
  const note = h('p', 'nat-note');
  const paint = (inst) => {
    go.textContent = inst ? t('natOpen') : t('natInstall');
    go.onclick = () => { close(); if (inst) launch(k, auth); else location.href = getUrl(k); };
    alt.hidden = !!inst;
    alt.textContent = t('natHave');
    alt.onclick = () => { close(); launch(k, auth); };
    note.textContent = inst ? '' : t('natNoteWeb');
    note.hidden = !!inst;
  };
  paint(known === true);
  if (known !== false) prime(k, auth);
  if (known == null) installed().then((s) => { if (s && s.has(A.pkg) && sh.isConnected) paint(true); });
  const body = h('div', 'nat-body');
  body.append(hero, list, acc);
  const foot = h('div', 'nat-foot');
  foot.append(go, alt, note);
  sh.append(x, body, foot);
  veil.append(sh);
  document.body.append(veil);
  requestAnimationFrame(() => veil.classList.add('on'));
  let closed = false;
  const rec = modalPush(() => close());
  function close() {
    if (closed) return;
    closed = true; open = null;
    modalDone(rec);
    document.removeEventListener('keydown', onKey, true);
    veil.classList.remove('on'); veil.classList.add('off');
    setTimeout(() => veil.remove(), 260);
  }
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  x.addEventListener('click', () => close());
  veil.addEventListener('click', (e) => { if (e.target === veil) close(); });
  open = close;
}

let hashWired = false;
/* ‎#natinfo=<k> (כתובת הגיבוי של ה־intent — האפליקציה לא מותקנת) ו־‎#hand=<k> (האפליקציה ביקשה להתחבר דרך Studio) */
export function nativeFromHash(auth, ready) {
  if (!hashWired && typeof window !== 'undefined') { hashWired = true; window.addEventListener('hashchange', () => { if (/[#&](natinfo|hand)=/.test(location.hash || '')) nativeFromHash(auth, ready); }); }
  const hs = String(location.hash || '');
  const m = /[#&](natinfo|hand)=(browser|dm)(?:&|$)/.exec(hs);
  if (m) {
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) {}
    if (m[1] === 'natinfo') { nativeInfo(m[2], auth, false); return; }
    try { sessionStorage.setItem(SS_HAND, m[2] + '|' + Date.now()); } catch (e) {}
  }
  /* ממתינה (גם אחרי הכניסה, שמרעננת את הדף): עד 10 דקות */
  let p = '';
  try { p = sessionStorage.getItem(SS_HAND) || ''; } catch (e) {}
  const [k, at] = p.split('|');
  if (!NATIVE_APPS[k] || !(Date.now() - (+at || 0) < 600e3)) { try { sessionStorage.removeItem(SS_HAND); } catch (e) {} return; }
  Promise.resolve(ready).then(() => {
    if (!(auth && auth.user && auth.user())) return;   // מסך הכניסה מוצג; אחרי הכניסה הדף נטען שוב ונגיע לכאן
    try { sessionStorage.removeItem(SS_HAND); } catch (e) {}
    askConfirm(t('natHandAsk').replace('{a}', NATIVE_APPS[k].name), () => launch(k, auth), { ok: t('natHandOk') });
  });
}

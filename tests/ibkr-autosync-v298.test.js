// v298: עדכון אוטומטי יומי מ־IBKR (מ־10/12/2026: 00:30 שעון ניו־יורק, 07:30 בישראל) + הסרת בחירת הטווח
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const store = {};
function elStub() { return { value: '', textContent: '', innerHTML: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, addEventListener() {}, appendChild() {}, dataset: {}, style: {}, setAttribute() {}, querySelectorAll: () => [], querySelector: () => null }; }
const els = {};
let confirms = 0;
const sandbox = {
  localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  document: { addEventListener() {}, getElementById: (id) => (els[id] || (els[id] = elStub())), querySelectorAll: () => [], querySelector: () => null, createElement: () => elStub() },
  window: {}, navigator: {}, location: { reload() {} }, AbortController, fetch: async () => { throw new Error('no fetch'); },
  setTimeout, clearTimeout, confirm: () => { confirms++; return true; }, console,
};
vm.createContext(sandbox);
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
vm.runInContext(app + '\n;globalThis.__t = { ibkrAutoTargetMs, ibkrAutoSyncDue, ibkrAutoLagging, ibkrSilentResult, IBKR_AUTO_TZ, IBKR_AUTO_HM, IBKR_AUTO_RETRY_MS, IBKR_LAG_RETRY_MS, IBKR_LAG_WINDOW_MS };', sandbox, { filename: 'app.js' });
const T = sandbox.__t;
const U = (s) => Date.parse(s);

// שעת היעד — 10/12/2026: 00:30 שעון ניו־יורק (הדוח היומי של IBKR מוכן בסביבות חצות שם); היה 14:00 בישראל
ok(T.IBKR_AUTO_TZ === 'America/New_York' && T.IBKR_AUTO_HM.join(':') === '0:30', 'שעת העדכון: 00:30 שעון ניו־יורק');
ok(T.ibkrAutoTargetMs(U('2026-12-10T05:00:00Z')) === U('2026-12-09T05:30:00Z'), 'חורף, 07:00 בישראל (00:00 בניו־יורק) → היעד האחרון = אתמול');
ok(T.ibkrAutoTargetMs(U('2026-12-10T05:31:00Z')) === U('2026-12-10T05:30:00Z'), 'חורף, 07:31 בישראל → היעד = היום 07:30 בישראל (05:30 UTC)');
ok(T.ibkrAutoTargetMs(U('2026-09-30T04:45:00Z')) === U('2026-09-30T04:30:00Z'), 'קיץ (EDT) → 04:30 UTC = 07:30 בישראל');
ok(T.ibkrAutoTargetMs(U('2026-03-20T04:45:00Z')) === U('2026-03-20T04:30:00Z'), 'אמצע מרץ: ארה"ב כבר בשעון קיץ וישראל עוד לא — 06:30 בישראל, אותו רגע בניו־יורק');
ok(T.ibkrAutoTargetMs(U('2026-12-10T23:30:00Z')) === U('2026-12-10T05:30:00Z'), 'אחרי חצות UTC אבל עדיין אותו יום בניו־יורק — אותו יעד');

// מתי מושכים
const now = U('2026-09-30T12:00:00Z'); // 15:00 בישראל
const target = U('2026-09-30T04:30:00Z');
const base = { token: 't', queryId: '1', data: { positions: [{}], trades: [{}], navPeriods: [], meta: {} } };
const cfg = (x) => Object.assign({}, base, x);
ok(T.ibkrAutoSyncDue(cfg({ lastSync: target - 3600e3 }), now) === true, 'הסנכרון האחרון לפני היעד של היום → מושכים');
ok(T.ibkrAutoSyncDue(cfg({ lastSync: target + 60e3 }), now) === false, 'כבר סונכרן אחרי היעד → לא');
ok(T.ibkrAutoSyncDue(cfg({ lastSync: 0, autoTry: target + 60e3 }), now) === false, 'ניסיון אחד לחלון — לא חוזרים מיד');
ok(T.ibkrAutoSyncDue(cfg({ lastSync: 0, autoTry: now - T.IBKR_AUTO_RETRY_MS - 1, autoRetry: true }), now + 60e3) === true, 'תקלה חולפת → ניסיון נוסף אחרי 3 שעות');
ok(T.ibkrAutoSyncDue(cfg({ lastSync: 0, autoTry: now - 3600e3, autoRetry: true }), now) === false, 'תקלה חולפת — לא לפני 3 שעות');
ok(T.ibkrAutoSyncDue(cfg({ lastSync: 0, token: '' }), now) === false, 'בלי token → לא');
ok(T.ibkrAutoSyncDue(cfg({ lastSync: 0, data: null }), now) === false, 'בלי נתונים שיובאו (משיכה ראשונה) → רק בלחיצה');
// לכל היותר 24 שעות בין עדכונים כשמשתמשים באפליקציה: פתיחה למחרת עם סנכרון מלפני היעד של אתמול → מושכים
ok(T.ibkrAutoSyncDue(cfg({ lastSync: U('2026-09-29T04:00:00Z') }), U('2026-09-30T03:00:00Z')) === true, 'לא נפתח אחרי היעד אתמול → הפתיחה הבאה משלימה');

// 10/12/2026: היום האחרון עוד לא הגיע (autoLag) — כל חצי שעה, עד 6 שעות אחרי היעד
const tW = U('2026-12-10T05:30:00Z'), tried = tW + 60e3;
const lag = (x) => cfg(Object.assign({ lastSync: tried, autoTry: tried, autoLag: true }, x));
ok(T.ibkrAutoSyncDue(lag(), tried + 10 * 60e3) === false, 'הדוח עוד לא פורסם — לא לפני חצי שעה');
ok(T.ibkrAutoSyncDue(lag(), tried + T.IBKR_LAG_RETRY_MS) === true, 'הדוח עוד לא פורסם — ניסיון נוסף אחרי חצי שעה (גם כשהייבוא "הצליח" עד היום הקודם)');
ok(T.ibkrAutoSyncDue(lag({ autoTry: tW + 5 * 3600e3 }), tW + T.IBKR_LAG_WINDOW_MS + 60e3) === false, 'אחרי 06:30 בניו־יורק — מפסיקים עד החלון של מחר');
ok(T.ibkrAutoSyncDue(lag({ autoTry: tW - 3600e3, lastSync: tW - 3600e3 }), tW + 60e3) === true, 'autoLag מחלון קודם — לא חוסם את החלון החדש');
ok(T.ibkrAutoSyncDue(lag({ autoOn: false }), tried + T.IBKR_LAG_RETRY_MS) === false, 'כבוי — גם בלי ניסיונות חוזרים');
// מתי הנתונים "מאחור": יום הסגירה בניו־יורק ב־10/12/2026 07:31 בישראל = 9/12 (רביעי)
const t0 = U('2026-12-10T05:31:00Z');
ok(T.ibkrAutoLagging('2026-12-08', t0) === true && T.ibkrAutoLagging('2026-12-09', t0) === false, 'עד 8/12 — חסר 9/12; עד 9/12 — מעודכן');
ok(T.ibkrAutoLagging('2026-12-04', U('2026-12-07T05:31:00Z')) === false, 'שני בבוקר עם נתונים עד שישי — מעודכן (סופ"ש)');
ok(T.ibkrAutoLagging('', t0) === false && T.ibkrAutoLagging(null, t0) === false, 'בלי תאריך — לא "מאחור"');
// החיווט: ניסיון חוזר הולך ישר ל־IBKR, וההחלטה נשמרת אחרי כל ריצה
ok(/silent && !\(opts && opts\.direct\) && plan\.lastTd < endYmd/.test(app) && /ibkrSyncImport\(\{ silent: true, acct: id, direct: lagRun \}\)/.test(app) && /autoLag: \(res === 'ok' \|\| res === 'uptodate' \|\| res === 'retry'\) && ibkrAutoLagging\(to, Date\.now\(\)\)/.test(app), 'ניסיון חוזר — ישר מ־IBKR, ו־autoLag נקבע אחרי כל ריצה');

// תוצאה שקטה
ok(T.ibkrSilentResult('ok') === 'ok', 'הצלחה → ok');
ok(T.ibkrSilentResult('fail', null, new Error('flex_1025')) === 'fail', 'נעילת טוקן → לא מנסים שוב היום');
ok(T.ibkrSilentResult('fail', null, new Error('fetch_failed')) === 'retry', 'רשת → ניסיון נוסף');
ok(T.ibkrSilentResult('fail', { latestChunkOk: false, _chunks: [{ ok: false, error: 'flex_1003' }] }) === 'retry', 'הדוח עוד לא פורסם → ניסיון נוסף');
ok(T.ibkrSilentResult('fail', { latestChunkOk: false, _throttled: true, _chunks: [] }) === 'fail', 'הגבלת קצב → לא היום');

// ממשק וחיווט
ok(!/id="ibkrRangeDetails"/.test(html), 'בחירת הטווח הוסרה מהכרטיס');
ok(/wireIbkrAutoSync\(\); \/\/ v298/.test(app) && /setInterval\(ibkrAutoSyncTick, 5 \* 60 \* 1000\)/.test(app) && /visibilitychange/.test(app), 'בדיקה בפתיחה, בחזרה לאפליקציה וכל 5 דקות');
// v312 (בקשת המשתמש): השורה "עדכון אוטומטי · כל יום ב־14:00" הוחלפה במתג אחד "סנכרון אוטומטי"
ok(/id="ibkrAutoSw" role="switch"/.test(app) && /ibkrAutoLbl: 'סנכרון אוטומטי'/.test(app) && /ibkrAutoLbl: 'Auto sync'/.test(app), 'בכרטיס: מתג "סנכרון אוטומטי"');
ok(/if \(silent && !String\(warnTxt \|\| ''\)\.trim\(\)\) \{ ibkrFinishImport\(ibkrStoreAcct\(id, rMergeData\(existing, incoming\)\), true, \{ acct: id \}\); return; \}/.test(app), 'עדכון שקט מייבא בלי חלון אישור (רק אזהרה שואלת)');
ok(/if \(silent && \(state\.ibkrSyncing \|\| isDemoMode\(\)\)\) return 'skip';/.test(app) && /if \(silent && !ibkrHasImportedData\(cfg\.data\)\) return 'skip';/.test(app), 'לא בזמן סנכרון ידני, לא בדמו, לא במשיכה ראשונה');
ok(/if \(silent\) return; \/\/ v298: עדכון שקט לא מחליף נתונים שמורים/.test(app), 'עדכון שקט לא מחליף מטמון שלא תואם לתיק');
console.log('# ' + n + ' בדיקות עברו');

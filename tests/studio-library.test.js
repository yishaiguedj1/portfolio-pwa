// ספריית הסרטונים ב־Drive שלך (17/11/2026, docs/studio-library-research.md): המניפסט (= translator/job.py lib_manifest),
// מה נשלח לשמירה (= normLibDx בשרתון), הלשונית בחוגה וההחלפה של "הסרטונים שלי".
// הרצה: node tests/studio-library.test.js
const fs = require('fs');
const path = require('path');
let n = 0;
function ok(c, name) { n++; if (!c) { console.error('FAIL - ' + name); process.exit(1); } console.log('ok - ' + name); }
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const R = 'R2_jLIBjobAAAAAAAAAAAAAA';

(async () => {
  global.document = { documentElement: { lang: 'he' } };
  global.t = (k) => k;
  const st = await import(path.join(root, 'studio.js'));
  const sj = read('studio.js'), py = read('translator/job.py'), srv = read('ibkr-proxy/lib/studio.js');

  /* ---------- 1. המניפסט ---------- */
  const man = { v: 1, job: 'jLIBjobAAAAAAAAAAAAAA', t: 'הרצאה', k: 'tr', fr: 'en', to: ['he'], d: 61.4, ch: [{ t: 0, n: 'פתיחה' }, { t: -3, n: 'רע' }, { t: 9, n: '' }], at: 5,
    f: [{ r: 'b', k: 'compact', n: 'a.mp4', id: 'driveFile12345', s: 9, md5: 'x' }, { r: 'z', k: 'srt', n: 'a.srt', id: 'driveFile67890', s: 1 }, { r: 'v', id: R + '_aaaaaaaaaaaa' }, { r: 'v', id: 'bad id' }] };
  const m = st.normLibMan(man);
  ok(m && m.job === man.job && m.t === 'הרצאה' && m.fr === 'en' && m.to.join() === 'he' && m.d === 61, 'normLibMan: השדות המוכרים');
  ok(m.ch.length === 1 && m.ch[0].n === 'פתיחה', 'normLibMan: פרק עם זמן שלילי / בלי שם — נזרק');
  ok(m.f.length === 2 && m.f[1].r === 'x' && !m.f.some((x) => x.id.startsWith('R2_')), 'normLibMan: רק קבצים ב־Drive; תפקיד לא מוכר → x');
  ok(st.normLibMan(Object.assign({}, man, { v: 2 })) === null && st.normLibMan(Object.assign({}, man, { f: [] })) === null && st.normLibMan(null) === null, 'normLibMan: גרסה אחרת / בלי קבצים — null');
  ok(/'v': 1, 'job': job, 't': /.test(py) && /'f': files/.test(py), 'המניפסט של העובד — אותם שדות');

  /* ---------- 2. מה נשלח לשמירה ---------- */
  const rec = { id: 'jLIBjobAAAAAAAAAAAAAA', spec: { name: 'Talk.mov', from: 'auto', to: ['he'], dur: 90.6, vi: 0, ka: 0 }, chap: [{ t: 12.4, title: 'פרק' }],
    srv: { fv: R + '_ffffffffffff', sx: 0, out: [{ id: R + '_aaaaaaaaaaaa', k: 'compact' }, { id: R + '_bbbbbbbbbbbb', k: 'cues' }, { id: 'driveFile12345', k: 'srt' }] } };
  const it = st.libItems(rec);
  ok(it.length === 3 && it[0].id === R + '_ffffffffffff' && /\.mov$/.test(it[0].n), 'libItems: המקור ראשון (בסיומת שלו), ואז התוצרים');
  ok(!it.some((x) => x.id === 'driveFile12345'), 'libItems: רק מה שב־R2 (השרתון מעתיק מ־R2)');
  ok(st.libItems(Object.assign({}, rec, { srv: Object.assign({}, rec.srv, { sx: 1 }) })).length === 2, 'libItems: המקור נמחק (sx) — בלעדיו');
  const mt = st.libMeta(rec);
  ok(mt.k === 'tr' && mt.fr === '' && mt.to.join() === 'he' && mt.d === 91 && mt.ch[0].t === 12 && mt.ch[0].n === 'פרק', 'libMeta: שפה "auto" לא נשלחת, פרקים בשניות שלמות');
  ok(/const LIB_MAX = 16/.test(srv) && /LIB_MAX = 16/.test(py) && /slice\(0, 16\)/.test(sj), 'עד 16 קבצים — בטלפון, בשרתון ובעובד');

  /* ---------- 2א. 5/12/2026: הניגון בספרייה — עותקי הקול ומידע הניגון (pl) ---------- */
  ok(!('pl' in mt), 'libMeta: מקור לא ארוז — בלי pl (הקובץ כמו שהוא)');
  const A1 = R + '_a1a1a1a1a1a1', A2 = R + '_a2a2a2a2a2a2';
  const rp = Object.assign({}, rec, { srv: Object.assign({}, rec.srv, { hl: [{ id: R + '_ffffffffffff' }], hla: [{ id: A1, c: 'opus', l: 'eng' }, { id: A2, c: 'opus', l: 'heb', d: 1 }] }) });
  const ip = st.libItems(rp);
  ok(ip.length === 5 && ip[0].id === R + '_ffffffffffff' && ip[1].id === A1 && ip[2].id === A2 && /studioLibRa 1\)\.mp4$/.test(ip[1].n), 'libItems: עותקי הקול מיד אחרי המקור, באותו סדר (לא נחתכים ב־16)');
  const mp = st.libMeta(rp);
  ok(JSON.stringify(mp.pl) === JSON.stringify({ a: [{ l: 'eng', d: 0 }, { l: 'heb', d: 1 }] }), 'libMeta: pl — שפה וברירת מחדל לכל עותק, בסדר של הקבצים');
  ok(JSON.stringify(st.libMeta(Object.assign({}, rp, { srv: Object.assign({}, rp.srv, { hla: null }) })).pl) === '{"a":[]}', 'libMeta: ארוז בלי עותקים — pl עם רשימה ריקה');
  ok(!('pl' in st.libMeta(Object.assign({}, rp, { spec: Object.assign({}, rp.spec, { edl: [1] }) }))) && st.libItems(Object.assign({}, rp, { spec: Object.assign({}, rp.spec, { edl: [1] }) })).length === 3, 'libMeta/libItems: עבודה עם עריכה (edl) — לא הקובץ של האיכויות');
  ok(!('pl' in st.libMeta(Object.assign({}, rp, { srv: Object.assign({}, rp.srv, { hl: [{ id: R + '_cccccccccccc' }] }) }))), 'libMeta: האיכויות של קובץ אחר — בלי pl');
  ok(JSON.stringify(st.normLibMan(Object.assign({}, man, { pl: { a: [{ l: 'heb', d: 1 }, { l: 'x y', d: 2 }] } })).pl) === JSON.stringify({ a: [{ l: 'heb', d: 1 }, { l: '', d: 0 }] }), 'normLibMan: pl מנורמל');
  ok(st.normLibMan(man).pl === null && st.normLibMan(Object.assign({}, man, { pl: { a: [{}, {}, {}, {}, {}] } })).pl === null && st.normLibMan(Object.assign({}, man, { pl: [1] })).pl === null, 'normLibMan: בלי pl / יותר מדי עותקים / לא אובייקט — null');
  const PP = await import(path.join(root, 'studioplay.js'));
  ok(st.LIB_A_MAX === PP.ALT_MAX && /^A_MAX = 4$/m.test(read('translator/ladder.py')) && /const LIB_A_MAX = 4;/.test(srv) && PP.ALT_MAX === 4, 'עד 4 עותקי קול — בטלפון, בנגן, בשרתון ובעובד');
  const SS = require(path.join(root, 'ibkr-proxy/lib/studio.js'));
  ok(JSON.stringify(SS.normLibMeta({ t: 'x', pl: { a: [{ l: 'heb', d: 1 }, { l: 'bad lang', d: 3 }] } }).pl) === JSON.stringify({ a: [{ l: 'heb', d: 1 }, { l: '', d: 0 }] }) &&
    !('pl' in SS.normLibMeta({ t: 'x', pl: { a: [1, 2, 3, 4, 5] } })) && !('pl' in SS.normLibMeta({ t: 'x', pl: 'z' })) && !('pl' in SS.normLibMeta({ t: 'x' })), 'השרתון: pl מנורמל כמו בטלפון (עד 4 עותקים)');
  ok(/function libPl\(p\)/.test(srv) && /\.\.\.\(libPl\(m\.pl\) \? \{ pl: libPl\(m\.pl\) \} : \{\}\)/.test(srv) && /out\['pl'\] = \{'a': /.test(py), 'pl עובר: הטלפון → השרתון (libPl) → המניפסט של העובד');
  const lpb = sj.slice(sj.indexOf('async function lpLoad'), sj.indexOf('function lpErr'));
  ok(/const ladder = src && \(m\.pl \|\| old\) \?/.test(lpb) && /const alt = ladder && m\.pl && aud\.length/.test(lpb) && /ladder, alt, pq: store\.settings\.pq/.test(lpb) && /cl\.then\(\(c\) => \{ if \(lp === me && me\.ctl && c\.length\) me\.ctl\.setCues\(c\)/.test(lpb) && !/await net\.driveJson/.test(lpb), 'נגן הספרייה: המקור הארוז בנגן המהיר, עותקי הקול, והכתוביות במקביל (לא לפני)');
  /* 6/12/2026: פריטים ישנים (בלי pl) — גם בנגן המהיר, ולשדרוג בשרת (libFix) */
  ok(/const old = !m\.pl && v && !lpWhy\.has\(v\.id\)/.test(lpb) && /onWhy: \(w\) => \{ if \(v\) \{ lpWhy\.set\(v\.id, w\); if \(!m\.pl\) libFixMaybe\(it\); \} \}/.test(lpb),
    'פריט ישן: ניסיון בנגן המהיר; לא ארוז — לקובץ, נזכר עד סוף ההפעלה ונשלח לשדרוג');
  ok(st.normLibMan(Object.assign({}, man, { px: 'gop' })).px === 'gop' && st.normLibMan(Object.assign({}, man, { px: 'Bad!' })).px === '' && st.normLibMan(man).px === '', 'normLibMan: px (למה אי אפשר לשדרג)');
  {
    const F = 'libFolderAAAAAAAAAA', mk = (id, ex) => ({ id, folder: F, m: Object.assign({ pl: null, px: '', f: [{ r: 'v', id: 'vid' + id }] }, ex) });
    const items = [mk('m1'), mk('m2', { pl: { a: [] } }), mk('m3', { px: 'gop' }), mk('m4', { f: [{ r: 's', id: 'x' }] }), Object.assign(mk('m5'), { folder: 'R2_bad' }), mk('m6')];
    ok(st.libFixPick(items, new Set(['m6'])).map((x) => x.id).join() === 'm1', 'libFixPick: רק בלי pl / px, עם מקור, תיקייה ב־Drive, ולא מה שכבר נשלח');
    ok(st.libFixPick(Array.from({ length: 40 }, (_, i) => mk('n' + i)), new Set()).length === 30 && /const LF_MAX = 30;   \/\/ = LIB_FIX_MAX/.test(sj) && /const LIB_FIX_MAX = 30;/.test(srv) && /^LF_MAX = 30 /m.test(py), 'עד 30 בכל שליחה — בטלפון, בשרתון ובעובד');
    ok(/libFixSend\(lb\.items\);/.test(sj) && /for \(const x of pick\) lfSent\.add\(x\.id\);\s+net\.api\('libFix', \{ it: pick\.map\(\(x\) => \(\{ f: x\.folder, m: x\.id \}\)\) \}\)\.catch/.test(sj), 'השליחה: אחרי טעינת הספרייה, פעם בהפעלה, בלי לחכות');
    const sc = require(path.join(root, 'ibkr-proxy/lib/appscope.js'));
    ok(JSON.stringify(sc.scopeFor('studio', 'libFix')) === '["studio"]', 'SCOPE: libFix — רק מ־Studio');
    ok(/if \(!hl && vid && !rec\.spec\.edl && rec\.srv\.lib && rec\.srv\.lib\.home && !lpWhy\.has\(vid\)\)/.test(sj) && (sj.match(/onWhy: whyOf\(rec\), ladder: src \? ladderOf\(rec\) : null,/g) || []).length === 3,
      'עבודה שעברה הביתה בלי איכויות — המקור ב־Drive בנגן המהיר, ולא ארוז — לקובץ עד סוף ההפעלה');
  }
  const plb = sj.slice(sj.indexOf('async function playLoad'), sj.indexOf('/* ---------------- שיתוף בקישור'));
  ok(/const cl = pre\.length \? null : cuesLoad\(co, so\)/.test(plb) && !/await net\.driveJson/.test(plb) && (plb.match(/cuesIn\(\)/g) || []).length === 2, 'נגן העבודה: הכתוביות במקביל לסרטון (בשני המסלולים)');

  const sn = read('studionet.js'), lbody = sn.slice(sn.indexOf('async function libList'), sn.indexOf('async function libThumbs'));
  ok(/e\.status !== 400/.test(lbody) && /qs\.delete\('orderBy'\)/.test(lbody) && /lb\.err = /.test(sj) && /'st-lib-errc'/.test(sj), 'הטעינה: 400 מ־Drive — ניסיון בלי orderBy, וקוד השגיאה על המסך');

  /* ---------- 3. הלשונית והחלפת "הסרטונים שלי" ---------- */
  ok(/const ST_SIB = \['ka', 'home', 'vi', 'job', 'lib', 'tower'\]/.test(sj) && /\{ k: 'lib', ico: ST_DIAL_ICO\.lib, lbl: T\('studioDialLib'\) \}/.test(sj), 'החוגה: ספרייה בין "העבודה" למגדל');
  ok(/x === 'litem' \? \['lib', null\]/.test(sj) && /if \(ch\.some\(\(x\) => x\.v === 'lib'\)\) return 'lib';/.test(sj), 'פריט בספרייה — תחת הלשונית');
  ok(/'rr', 'litem'\]/.test(sj) && /if \(ui\.view === 'litem'\) lpStop\(\);/.test(sj), 'פריט — בלי החלקה (נגן), והנגן נעצר ביציאה');
  ok(/label: T\('studioLibT'\), sub: T\('studioLibRowS'\), onClick: \(\) => go\('lib'\)/.test(sj) && !/onClick: \(\) => goVids\(''\)/.test(sj), 'ההגדרות: הספרייה במקום "הסרטונים שלי"');
  ok(/appProperties has \{ key='snbRole' and value='m' \}/.test(read('studionet.js')) && /prop='snbRole' if lib/.test(py), 'הרשימה = המניפסטים (snbRole=m) שהעובד כותב');
  /* ---------- 17/11/2026: Google דוחה את הסוד של לקוח ה־Drive בשרת (invalid_client) — התיקון למנהל ---------- */
  const PROD = { appId: '1:286578855160:web:abc', projectId: 'yishaiguedj1-c786e' };
  ok(st.gcClientUrl('286578855160-abc.apps.googleusercontent.com', PROD) === 'https://console.cloud.google.com/auth/clients/286578855160-abc.apps.googleusercontent.com?project=yishaiguedj1-c786e',
    'הקישור ללקוח במסוף — עם הפרויקט כשמספר הפרויקט במזהה הוא של Firebase שבדף');
  ok(st.gcClientUrl('111-abc.apps.googleusercontent.com', PROD) === 'https://console.cloud.google.com/auth/clients/111-abc.apps.googleusercontent.com' && st.gcClientUrl('', PROD) === 'https://console.cloud.google.com/auth/clients',
    'לקוח מפרויקט אחר — בלי פרויקט; בלי מזהה — רשימת הלקוחות');
  const fix = sj.slice(sj.indexOf('const lbFixable'), sj.indexOf('/* ---- פריט בספרייה'));
  ok(/ui\.api && ui\.api\.admin\) && \/invalid_client\|gd_http_401\//.test(fix) && /p\.append\(lbFixable\(\) \? lbFix\(\) : btn\('st-btn wide', T\('studioLibRetry'\)/.test(sj),
    'כרטיס התיקון — רק למנהל, רק כש־Google דחה את הלקוח; לאחרים "לנסות שוב"');
  ok(/inp\.type = 'password'/.test(fix) && /inp\.autocomplete = 'off'/.test(fix) && /net\.api\('gdSecret', \{ s \}\)/.test(fix) && /lbFx\.v = '';/.test(fix) && !/localStorage|sessionStorage/.test(fix),
    'הסוד — שדה סיסמה, נשלח פעם אחת לשרתון ונמחק מהזיכרון; לא נשמר בטלפון');
  ok(/j\.drive === 'ok'\) \{ flashSafe\(T\('studioLibFixOk'\)\); lb\.st = ''; lb\.err = ''; lbLoad\(\)/.test(fix) && /j\.drive === 'revoked' \|\| j\.drive === 'not_connected'\) \{[^}]*lb\.st = 'conn'/.test(fix),
    'אחרי השמירה: Drive עובד — הספרייה נטענת מחדש; ההרשאה בוטלה — כפתור החיבור');
  const srvS = read('ibkr-proxy/api/studio.js');
  ok(/if \(op === 'gdSecret'\) \{[\s\S]{0,400}if \(!isAdmin\(user\)\) return res\.status\(403\)/.test(srvS) && /body\.op === 'gdCheck'/.test(srvS), 'השרתון: gdSecret — מנהל בלבד; gdCheck — הבדיקה הציבורית');

  /* ---------- 18/11/2026: עריכה ישר מהרשת (⋯ ולחיצה ארוכה), מחיקה שמנתקת את העבודה, והמכסה ב־TB ---------- */
  ok(st.fmtSize(5124 * 1073741824) === '5TB' && st.fmtSize(466 * 1073741824) === '466GB' && st.fmtSize(1536 * 1073741824) === '1.5TB' && st.fmtSize(12 * 1099511627776) === '12TB',
    'המד: 5124GB → "5TB" (לא נקרא כמו 500GB), מתחת ל־TB — GB כמו קודם');
  const jA = { id: 'jAAAAAAAAAAAAAAAAAAAA', spec: { name: 'Talk.mp4', to: ['he'] }, up: { dx: { j: 'jDXdxDXdxDXdxDXdxDXdx' } } };
  const jB = { id: 'jBBBBBBBBBBBBBBBBBBBB', spec: { name: 'Other.mp4', to: ['he'] }, up: {} };
  ok(st.libOldJob({ job: 'jDXdxDXdxDXdxDXdxDXdx', name: 'x.mp4' }, [jB, jA]) === jA, 'קובץ ישן → העבודה לפי עבודת השמירה (snbJob)');
  const nb = st.shareVideoName(jB).replace(/\.mp4$/, '');
  ok(st.libOldJob({ job: '', name: nb + ' — זהה למקור.mp4' }, [jA, jB]) === jB && st.libOldJob({ job: '', name: nb + 'X — a.mp4' }, [jA, jB]) === null,
    'קובץ ישן בלי עבודת שמירה תואמת → לפי השם שנתנו לקובץ (רק התאמה מלאה של הבסיס)');
  ok(st.libOldJob({ name: 'x.mp4' }, null) === null, 'קובץ ישן: בלי עבודות — null');
  ok(/'nextPageToken,files\(' \+ VID_FIELDS \+ \(old \? ',appProperties' : ''\)/.test(sn) && /appProperties\.snbJob/.test(sn), 'הקבצים הישנים: מזהה עבודת השמירה מ־appProperties');
  ok(/menu: \(at\) => lbItemMenu\(at, x\)/.test(sj) && /menu: \(at\) => lbOldMenu\(at, x\)/.test(sj), 'הרשת: תפריט לכל פריט ולכל קובץ ישן');
  const card = sj.slice(sj.indexOf('function lbCard('), sj.indexOf('function lbMenu('));
  ok(/addEventListener\('contextmenu'/.test(card) && /e\.preventDefault\(\)/.test(card) && /'st-lc-more'/.test(card) && /aria-haspopup', 'menu'/.test(card) && !/btn\('st-lc'[^;]*\.append\([^;]*st-lc-more/.test(card),
    'הכרטיס: לחיצה ארוכה ו־⋯ (כפתור ליד הכרטיס, לא בתוכו)');
  const mnu = sj.slice(sj.indexOf('function lbMenu('), sj.indexOf('const lbDriveFolder'));
  ok(/'st-rs st-cm-veil'/.test(mnu) && /rsClose\(\)/.test(mnu) && /role', 'menu'/.test(mnu) && /role', 'menuitem'/.test(mnu) && /a\.danger && i/.test(mnu), 'התפריט: "חזור" ונגיעה בחוץ סוגרים (st-rs), תפקידי נגישות, קו לפני הפעולה ההרסנית');
  const im = sj.slice(sj.indexOf('function lbItemMenu('), sj.indexOf('export function libOldJob'));
  ok(/rec \? \{ k: 'job'/.test(im) && /go\('job', rec\.id\)/.test(im) && /k: 'del'[^}]*lbDel\(it\)[^}]*danger: true/.test(im), 'פריט: פתיחת העבודה (כשהיא קיימת), Drive, הסרה (אחרונה)');
  const del = sj.slice(sj.indexOf('function lbDel('), sj.indexOf('/* ---- "הוספה לספרייה"'));
  ok(/if \(ui\.view === 'litem'\) back\(\); else lbPaint\(\)/.test(del) && /net\.api\('libDrop', \{ job: m\.job, m: it\.id \}\)/.test(del) && /m\.job && !home/.test(del) && /studioLibDelQHome/.test(del),
    'מחיקה: מהרשת נשארים ברשת; העבודה מתנתקת (libDrop); עבודה שמנגנת מהקבצים — אזהרה');
  ok(st.bidiIso('A "b"') === '⁨A "b"⁩' && /bidiIso\(m\.t \|\| T\('studioUntitled'\)\)/.test(del) && /n: bidiIso\(fileTitle\(x\.name\)\)/.test(sj), 'חלון האישור: שם באנגלית מבודד (המירכאות לא קופצות)');
  const srvA = read('ibkr-proxy/api/studio.js');
  ok(/if \(op === 'libDrop'\) \{[\s\S]{0,700}if \(!lb \|\| lb\.home \|\| String\(lb\.m \|\| ''\) !== String\(body\.m \|\| ''\)\)[\s\S]{0,200}vlib: null/.test(srvA), 'השרתון: libDrop — רק המניפסט של העבודה, לא כשעברה הביתה');
  const appS = read('app.js');
  ok(['studioLibJob', 'studioLibDelQHome'].every((k) => (appS.match(new RegExp(k + ': "', 'g')) || []).length === 2), 'מחרוזות חדשות בעברית ובאנגלית');
  const cssS = read('studio.css');
  ok(/\.st-cm \{[^}]*position: fixed[^}]*backdrop-filter/.test(cssS) && /prefers-reduced-motion: reduce\) \{ \.st-cm \{ animation: none/.test(cssS) && /prefers-reduced-transparency: reduce\) \{ \.st-cm/.test(cssS) && /\.st-rs\.st-cm-veil \{[^}]*blur\(5px\)/.test(cssS),
    'העיצוב: זכוכית צפה, טשטוש עדין מאחור, בלי תנועה/שקיפות לפי הגדרות הנגישות');
  /* 18/11/2026: "שמירה לספרייה" — בראש דף הניתוח (ctx.libAct, לא בדף ששותף) ובכרטיס הראש של התרגום והקריוקי ליד "צפייה" */
  const viS = read('studiovi.js');
  ok(/el\.append\(hd\);\s*if \(ctx\.libAct\) el\.append\(ctx\.libAct\);/.test(viS) && /libAct: libBtn\(rec\)/.test(sj), 'דף הניתוח: "שמירה לספרייה" מיד מתחת לכותרת');
  ok(/const hacts = h\('div', 'st-hacts'\);[\s\S]{0,300}T\('studioPlWatch'\)[\s\S]{0,120}hacts\.append\(libBtn\(rec, true\)\);\s*hero\.append\(hacts\)/.test(sj) && !/function libRow\(/.test(sj), 'התרגום והקריוקי: "לספרייה" ליד "צפייה" בכרטיס הראש (במקום השורה ברשימה)');
  ok(/if \(st \+ ':' \+ pc === key\) return;/.test(sj) && /b\.disabled = true;/.test(sj) && /go\('litem', lv\.m\)/.test(sj), 'הכפתור: מצויר מחדש רק כשהמצב משתנה, כבוי בזמן השמירה, "בספרייה" פותח את הפריט');
  ok(['studioLibSave', 'studioLibRunS'].every((k) => (appS.match(new RegExp(k + ': "', 'g')) || []).length === 2) && !/studioLibAdd/.test(appS), 'מחרוזות הכפתור בעברית ובאנגלית, והישנות הוסרו');
  ok(/\.st-hacts > \.st-btn, \.st-hlib > \.st-btn \{ flex: 1 1 0/.test(cssS) && /\.st-hlib \{ display: contents; \}/.test(cssS), 'העיצוב: זוג כפתורים ברוחב שווה');
  // 18/11/2026: סמל התרגום (שני כרטיסים) — בחוגה, ב"עבודה חדשה" ובמגדל; וסוג העבודה בסמל על כל כרטיס בספרייה
  ok(/home: ICO_TR,/.test(sj) && /\n  trans: ICO_TR,/.test(sj) && /ico\(kaTab \? 'note' : viTab \? 'lect' : 'trans'\)/.test(sj) && /qbtn\('trans', T\('studioQaNew'\)/.test(sj), 'סמל התרגום: לשונית, עבודה חדשה, מגדל');
  ok(/const LIB_KIND_ICO = \{ tr: 'trans', ka: 'note', vi: 'lect' \};/.test(sj) && /if \(!o\.big && \(o\.state \|\| LIB_KIND_ICO\[o\.k\]\)\)/.test(sj) && /const tr = o\.k === 'tr' \|\| \(o\.k === 'vi' && o\.tv === 1\);/.test(sj) && /if \(tr\) tg\.append\(trIco\(o\.fr, o\.to, 'st-lp-k st-lp-tr'\)\)/.test(sj), 'הספרייה: סמל הסוג בתגית, תרגום (וניתוח שתורגם) — בועות עם האותיות, לא בדף הפריט');
  ok(/\.st-lp-k \{[^}]*inline-size: 18px/.test(cssS) && /\.st-lp-k\.st-lp-tr \{ inline-size: 24px/.test(cssS) && /\.st-lp-lang\.ic \{/.test(cssS), 'העיצוב: סמל 18px, בועות 24px, סמל לבד — עיגול');
  ok(st.langGlyph('en') === 'A' && st.langGlyph('he') === 'א' && st.langGlyph('zh') === '文' && st.langGlyph('pt-BR') === 'Ã' && st.langGlyph('xx') === 'X' && st.langGlyph('') === '', 'האות של כל שפה');
  ok(['SOURCE_LANGS', 'TARGET_LANGS'].every((k) => st[k].every((c) => st.LANG_GLYPH[c])), 'לכל שפת מקור ויעד יש אות');
  ok(st.normLibMan(Object.assign({}, man, { k: 'vi', tv: 1 })).tv === 1 && st.normLibMan(Object.assign({}, man, { tv: 1 })).tv === 0 && st.normLibMan(man).tv === 0, 'normLibMan: tv רק בניתוח');
  ok(st.libSrc('tr', '') === 'en' && st.libSrc('tr', 'ru') === 'ru' && st.libSrc('vi', '') === '' && st.libSrc('ka', '') === '' && /fr: libSrc\(m\.k, m\.fr\)/.test(sj)
    && /spec\.get\('from'\) not in \('auto', 'en', None\)/.test(py), 'תרגום ממקור אוטומטי = אנגלית — כל עוד העובד מתרגם רק מאנגלית (אחרת: לדווח את השפה שזוהתה)');
  ok(st.viTr({ vi: 1, vt: 1 }) && !st.viTr({ vi: 1 }) && !st.viTr({ vt: 1 }), 'viTr: ניתוח שגם תרגם');
  ok(/ch, \.\.\.\(m\.tv === 1 && m\.k === 'vi' \? \{ tv: 1 \} : \{\}\),/.test(srv) && /if m\.get\('tv'\) == 1:\n\s+out\['tv'\] = 1/.test(py), 'tv עובר בשרתון ובעובד');
  // 23/11/2026: פתיחה מיידית — תמונת מצב ב־IndexedDB, תמונות שלנו לתמיד, חימום במנוחה (רק המסך הראשון)
  {
    const s2 = read('studio.js');
    ok(/IDB_STORES = \[[^\]]*'lib'\]/.test(s2) && /idbOp\('lib', 'get', lbOwner\(\)\)/.test(s2) && /idbOp\('lib', 'put', lbOwner\(\)/.test(s2), 'תמונת המצב ב־IndexedDB, לפי החשבון');
    ok(/net\.libList\(\{ old: true \}\)[^\n]*lbSnapLoad\(\)\]\)/.test(s2) && /lb\.man\.set\(x\.id \+ ':' \+ x\.at, x\.m\)/.test(s2), 'מניפסט שלא השתנה — מתמונת המצב, בלי בקשה');
    const ld = s2.slice(s2.indexOf('async function lbLoad'), s2.indexOf('const LIB_KIND_ICO'));
    ok(ld.indexOf('net.libThumbs()') < ld.indexOf('await Promise.all'), 'הפוסטרים במקביל לרשימה, לא אחרי המניפסטים');
    ok(/!\/\^lib:\/\.test\(c\.key\)/.test(s2), 'התמונות של הספרייה לא נטענות כולן בפתיחת הסטודיו');
    ok(/idbOp\('thumbs', 'put', 'lib:' \+ f, u\)/.test(s2) && /grabFrame\(src, THUMB_WAIT\)/.test(s2), 'תמונה שלנו לתמיד: מהעבודה, ובלעדיה פריים אחד');
    ok(/lbCards\(\)\.slice\(0, LB_WARM\)/.test(s2) && /Date\.now\(\) - lb\.at > LB_SNAP_TTL\) lbLoad\(\)/.test(s2) && /connected\) lbWarmSoon\(\)/.test(s2), 'חימום: רק המסך הראשון, רשת רק כשתמונת המצב ישנה');
    ok(!/if \(!lb\.st\) \{ p\.append\(h\('div', 'st-empty st-empty-sm', T\('studioPlLoading'\)\)\)/.test(s2) && /lbSkel\(\)/.test(s2), 'בלי "טוען את הסרטון…" בספרייה — שלד');
  }
  /* ---------- 19/12/2026: לחיצה בחלון ההשלמה ברקע (srv.bg) — ההמתנה יושבת בשרת, לא במכשיר ---------- */
  {
    const s3 = read('studio.js');
    ok(/if \(rec\.srv && rec\.srv\.bg\) \{[\s\S]{0,200}net\.api\('libWait', \{ job: rec\.id, dx: \{ f: f\.id, n: f\.name, lib: 1, m: libMeta\(rec\), it, a: libAn\(rec\) \} \}\)/.test(s3),
      'libAdd: בזמן bg — תיקייה נוצרת, והבקשה נשמרת על העבודה בשרת (libWait), לא ב-localStorage של מכשיר אחד');
    ok(/if \(j\.job\) rec\.srv = normJob\(\{ id: rec\.id, srv: j\.job \}\)\.srv;\n      save\(\); uxAdd\(rec, 'o', 'dx'\); flashSafe\(T\('studioLibWait'\)\); dxKick\(\); return;/.test(s3),
      'libAdd: המצב מהשרת נקלט מיד, והמשתמש מקבל הודעה — בלי בקשה שתידחה');
    ok(/const libAn = \(rec\) => \(\{ b: fileTitle\(rec\.spec\.name\) \|\| 'video', w: T\('studioLibRa'\) \}\)/.test(s3),
      'libAn: תבנית השם לעותקי הקול — התרגום נשאר בטלפון, השרתון רק מרכיב (בלי הכפלת מחרוזות)');
    ok(/async function libGo\(rec, fid, fname\) \{[\s\S]{0,200}const it = libItems\(rec\);[\s\S]{0,260}m: libMeta\(rec\), it \}/.test(s3),
      'libGo: המסלול הרגיל (העבודה כבר נגמרה) — התוצרים והמניפסט נבנים ברגע השליחה');
    const tick = s3.slice(s3.indexOf('async function dxTick'), s3.indexOf('function dxRow'));
    ok(/const lqOpen = \(r\) => r\.srv && r\.srv\.lq && !r\.srv\.lq\.e && !r\.srv\.lib;/.test(tick)
      && /const qw = store\.jobs\.filter\(\(r\) => lqOpen\(r\) && !r\.srv\.lq\.j && !r\.srv\.bg && r\.srv\.state === 'done'\);/.test(tick),
      'dxTick: שואלים את העבודה רק אחרי שהעובד סיים — כל עוד bg דולק הרענון הרגיל מביא את המצב');
    ok(/if \(q && JOB_RE\.test\(String\(q\.j \|\| ''\)\)\) r\.up\.dx = \{ f: q\.f, n: q\.n, at: 0, j: q\.j, st: 'run'/.test(tick)
      && /else if \(!q && r\.srv\.lib\) \{ lb\.live = false; flashSafe\(T\('studioLibDone'\)\); \}/.test(tick),
      'dxTick: ההעתקה שהשרתון יצר נקלטת להצגת ההתקדמות, ואם היא כבר נגמרה — "נשמר בספרייה"');
    ok(/const wait = !!\(lq && !lq\.j && !lq\.e\);/.test(s3) && /if \(st === 'wait'\) b\.textContent = pair \? T\('studioLibWaitS'\) : T\('studioLibWaitB'\);/.test(s3)
      && /st === 'wait' \? libStop\(x\) : libAdd\(x\)/.test(s3),
      'הכפתור: "יתווסף כשהעיבוד יסתיים" מכל מכשיר, ונגיעה מבטלת (לא לוכד מי שבחר תיקייה לא נכונה)');
    ok(/\(lq && lq\.e\) \|\| \(d && d\.lib && d\.st === 'err'\) \? 'err'/.test(s3), 'הכפתור: סיבה מהשרת (lq.e) מוצגת ככישלון וחוזרים לנסות');
    ok(/async function libStop\(rec\) \{[\s\S]{0,400}net\.api\('libWait', \{ job: rec\.id, off: true \}\)/.test(s3)
      && /askConfirm\(T\('studioLibWaitQ'\), go, \{ ok: T\('studioLibWaitOff'\) \}\)/.test(s3), 'libStop: הביטול עובר דרך השרת, עם אישור');
    ok(/\(rec\.srv && rec\.srv\.lq && !rec\.srv\.lq\.e\) \|\| \(rec\.up\.dx && rec\.up\.dx\.lib && rec\.up\.dx\.st === 'run'\)\) return;/.test(s3),
      'לחיצה חוזרת בזמן ההמתנה לא שולחת שוב');
    ok(/lq: s\.lq && FID_RE\.test\(String\(s\.lq\.f \|\| ''\)\)/.test(s3) && /j: JOB_RE\.test\(String\(s\.lq\.j \|\| ''\)\) \? s\.lq\.j : ''/.test(s3),
      'normJob: srv.lq נקלט בצורה קשיחה (תיקייה, עבודת ההעתקה, סיבה)');
    ok(/case 'state': return T\('studioErrState'\);/.test(s3), 'errText: state — הודעה אמיתית במקום "משהו השתבש (state)"');
    ok(['studioLibWait', 'studioLibWaitB', 'studioLibWaitS', 'studioLibWaitQ', 'studioLibWaitOff', 'studioErrState'].every((k) => (appS.match(new RegExp(k + ': "', 'g')) || []).length === 2), 'המחרוזות החדשות בעברית ובאנגלית');
    /* השרתון: הבקשה נשמרת על העבודה, וההעתקה נוצרת לבד בדיווח הסיום — גם כשהסטודיו סגור */
    const api = read('ibkr-proxy/api/studio.js'), lib = read('ibkr-proxy/lib/studio.js');
    ok(/if \(op === 'libWait'\) \{/.test(api) && /if \(!\(job\.rdy && st === 'running'\)\) return res\.status\(409\)\.json\(\{ ok: false, error: 'state' \}\);/.test(api),
      'libWait: מתקבלת רק בחלון ההשלמה ברקע (rdy) — אחרת dxRun הרגיל');
    ok(/if \(job\.kind === 'tr' && job\.vlq && !job\.vlq\.j\) \{\n      if \(up\.state === 'done'\) await libQFire/.test(api)
      && /else if \(up\.state === 'failed' && !up\.rw\) await patchJob\(deps, id, \{ vlq: null/.test(api),
      'דיווח הסיום: השרתון יוצר את ההעתקה לבד; כישלון סופי מוריד את ההמתנה');
    ok(/const r = await queueApi\(deps, job\.uid, d, now\);/.test(api) && /if \(job\.vlq\) await patchJob\(deps, job\.id, \{ vlq: null, updated: now \}\)/.test(api),
      'libQFire: ההעתקה נכנסת לתור כמו "התחל", והעתקה ידנית מבטלת המתנה פתוחה');
    ok(/'hs', 'vlib', 'vlq', 'dsq'/.test(lib) && /lq: libQView\(job\.vlq\)/.test(lib), 'vlq נשמר כאובייקט ב־Firestore, ומגיע לטלפון מצונזר');
    ok((api.match(/\?fields=id,name,mimeType,trashed,capabilities\(canAddChildren\)/g) || []).length === 1,
      'בדיקת תיקיית היעד במקום אחד (dxFolder) — dxRun ו־libQFire משתמשים באותה בדיקה');
  }
  console.log(n + ' בדיקות עברו');
})().catch((e) => { console.error('✗', e); process.exit(1); });

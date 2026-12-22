/* Stateless IBKR Flex Web Service proxy.
   אין כאן שום סוד: הטוקן ומזהה השאילתה מגיעים בכל בקשה מהמשתמש.
   POST /api/flex-request   { token, queryId } -> { ok, referenceCode, statementUrl }
   GET  /api/flex-statement?token=..&code=.. [&to=YYYYMMDD]
        -> { ok, status: 'pending'|'ready', data? }  |  { ok:false, error }
*/

const IBKR_HOST = 'https://ndcdyn.interactivebrokers.com';
/* כל שרתי ה-Flex הידועים של IBKR, קשיחים בקוד.
   חשבונות אמריקאים יושבים על ndcdyn, אירופאים/בריטים על gdcdyn —
   טוקן מאזור אחד מקבל 403 מהשרת של האזור השני. */
const IBKR_HOSTS_LIST = [
  'https://ndcdyn.interactivebrokers.com',
  'https://gdcdyn.interactivebrokers.com',
];
const UA = ibkrUserAgent();

/* Hosts that IBKR itself may return in SendRequest <Url>. Strict allowlist —
   the client passes statementUrl back to us, so we never fetch an arbitrary host. */
const IBKR_HOSTS = new Set(['ndcdyn.interactivebrokers.com', 'gdcdyn.interactivebrokers.com']);
/* הנתיבים הרשמיים של Flex Web Service v3 (לפי IBKR והספרייה ibflex).
   שימו לב: הנתיב הישן /Universal/servlet/... מוחזר ממנו כיום תמיד 1001 —
   חובה להשתמש ב-/AccountManagement/FlexWebService. */
const FLEX_SEND_PATH = '/AccountManagement/FlexWebService/SendRequest';
const FLEX_GET_PATH = '/AccountManagement/FlexWebService/GetStatement';
/* IBKR דורש User-Agent מזוהה. ה-edge חוסם מחרוזות לא מוכרות (403) —
   לכן שולחים את הטכנולוגיה האמיתית (Node.js) כפי שהתיעוד מבקש. */
function ibkrUserAgent() {
  return 'Node.js/' + process.version.replace(/^v/, '');
}
function statementBaseFrom(url) {
  try {
    const u = new URL(String(url || '').trim());
    if (u.protocol !== 'https:') return null;
    if (!IBKR_HOSTS.has(u.hostname.toLowerCase())) return null;
    return u.origin;
  } catch {
    return null;
  }
}
/* מחזיר { base, path } מתוך statementUrl ש-IBKR החזיר — רק אם ההוסט והנתיב
   שייכים ל-Flex. אחרת null והקוד ישתמש בברירות המחדל הקשיחות. */
function statementEndpointFrom(url) {
  try {
    const u = new URL(String(url || '').trim());
    if (u.protocol !== 'https:') return null;
    if (!IBKR_HOSTS.has(u.hostname.toLowerCase())) return null;
    const p = u.pathname || '';
    if (!/^\/AccountManagement\/FlexWebService\/(GetStatement|SendRequest)/.test(p)) return null;
    return { base: u.origin, path: p };
  } catch {
    return null;
  }
}

/* ---------- CORS + שמירת גישה (אבטחה, 25/09/2026) ----------
   השרתון מקבל בקשות רק מהאפליקציה עצמה:
   1. Origin מאושר בלבד (האתר החי + localhost לבדיקות). בקשה בלי Origin
      (curl/סקריפט) או מאתר אחר → 403.
   2. אם הוגדר משתנה סביבה APP_KEY ב־Vercel — חובה כותרת X-App-Key זהה
      (Origin ניתן לזיוף מחוץ לדפדפן; המפתח לא). בלי APP_KEY — לא נבדק,
      כדי שהשרתון לא יישבר לפני שהמשתמש הגדיר אותו. */
const ALLOWED_ORIGINS = new Set(['https://yishaiguedj1.github.io']);
/* שלב 2 בסביבות (12/10/2026): סביבת הניסוי — staging.thesnowball.app ותצוגות מקדימות של Cloudflare Pages
   (thesnowball.pages.dev וכל <ענף>.thesnowball.pages.dev). עד שיש לה שרתון משלה היא פונה לזה: מקבלת מידע ציבורי
   (מחירים, היסטוריה, חיפוש) — ההתחברות שלה (פרויקט Firebase אחר) לא מאומתת כאן, ולכן שום נתון אישי לא נחשף לה.
   כתובות נוספות: SNB_EXTRA_ORIGINS (רשימה מופרדת בפסיקים, https בלבד).
   שלב 4 (13/10/2026): גם הכתובת של כל אפליקציה בניסוי — <אפליקציה>-staging.thesnowball.app. */
const STAGING_ORIGIN_RE = /^https:\/\/(((invest|academy|studio|account|admin)-)?staging\.thesnowball\.app|([a-z0-9-]{1,63}\.)?thesnowball\.pages\.dev)$/;
/* שלב 5 (14/10/2026): הייצור בכתובות של thesnowball.app — אותה רשימה סגורה של ה־session (APPS), כאן ובשרת שלנו וגם
   ב־Vercel (הגיבוי החם של האפליקציה כשהשרת שלנו לא עונה). השורש עצמו (thesnowball.app) רק מעביר ל־Invest */
const PROD_ORIGIN_RE = /^https:\/\/(invest|academy|studio|account|admin)\.thesnowball\.app$/;
function extraOrigins() {
  return String(process.env.SNB_EXTRA_ORIGINS || '').split(',').map((x) => x.trim()).filter((x) => /^https:\/\/[a-z0-9.-]+$/.test(x));
}
function originAllowed(origin) {
  const o = String(origin || '');
  if (ALLOWED_ORIGINS.has(o)) return true;
  if (PROD_ORIGIN_RE.test(o) || STAGING_ORIGIN_RE.test(o) || (o && extraOrigins().includes(o))) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(o);
}
function cors(res, origin) {
  if (origin && originAllowed(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-App-Key');
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/* מחזיר true אם הבקשה טופלה (נחסמה או preflight) — ה־endpoint צריך לעצור. */
function guard(req, res, max = 4096) {   // max: מנהל הספרייה (ס׳1) — עריכות של כמה ספרים עד 64KB, רק לפעולות המנהל
  const h = req.headers || {};
  const origin = h.origin || h.Origin || '';
  cors(res, origin);
  if (!originAllowed(origin)) {
    res.status(403).json({ ok: false, error: 'forbidden_origin' });
    return true;
  }
  if (req.method === 'OPTIONS') { res.status(204).end(); return true; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'POST only' }); return true; }
  /* שלב 7: הפעולה שייכת לאפליקציה — מקור או טוקן של אפליקציה אחרת נחסמים (lib/appscope.js) */
  let body0 = req.body;
  if (typeof body0 === 'string') { try { body0 = JSON.parse(body0); } catch (e) { body0 = null; } }
  const denied = require('./appscope').appDenied(req, body0);
  if (denied) { res.status(403).json({ ok: false, error: denied }); return true; }
  const need = process.env.APP_KEY;
  if (need && !safeEqual(h['x-app-key'] || h['X-App-Key'], need)) {
    res.status(401).json({ ok: false, error: 'bad_app_key' });
    return true;
  }
  let len = 0;
  try { len = typeof req.body === 'string' ? req.body.length : JSON.stringify(req.body || {}).length; } catch (e) { len = 1e9; }
  if (len > Math.min(65536, Math.max(4096, max | 0))) { res.status(413).json({ ok: false, error: 'too_large' }); return true; }
  return false;
}
/* פורמט קלט: token ספרות בלבד עד 64, queryId עד 12 ספרות, קוד דוח עד 32 אותיות/ספרות */
const TOKEN_RE = /^\d{6,64}$/;
const QUERY_RE = /^\d{1,12}$/;
const CODE_RE = /^[A-Za-z0-9]{1,32}$/;

/* ---------- simple per-IP rate limit (best effort on serverless) ---------- */
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > 20; // 20 בקשות לדקה ל-IP
}

/* ---------- minimal XML -> tree (Flex uses attributes, no mixed content) ---------- */
function decodeEntities(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

function parseXml(xml) {
  xml = xml.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '');
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const re = /<([^>]+)>/g;
  let m;
  while ((m = re.exec(xml))) {
    const raw = m[1].trim();
    if (!raw || raw.startsWith('!')) continue;
    if (raw[0] === '/') { // closing
      if (stack.length > 1) stack.pop();
      continue;
    }
    const selfClose = raw.endsWith('/');
    const body = selfClose ? raw.slice(0, -1).trim() : raw;
    const sp = body.search(/\s/);
    const tag = sp === -1 ? body : body.slice(0, sp);
    const attrs = {};
    const are = /([A-Za-z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
    let am;
    while ((am = are.exec(body))) attrs[am[1]] = decodeEntities(am[2]);
    const node = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClose) stack.push(node);
  }
  return root;
}

function findKids(node, tag) {
  const out = [];
  const walk = (n) => {
    for (const c of n.children || []) {
      if (c.tag === tag) out.push(c);
      walk(c);
    }
  };
  walk(node);
  return out;
}
function firstKid(node, tag) {
  const k = findKids(node, tag);
  return k.length ? k[0] : null;
}
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
/* Flex dateTime: "20240102;093000" or "2024-01-02;09:30:00" -> "2024-01-02" */
function flexDate(dt) {
  if (!dt) return '';
  const d = String(dt).split(';')[0].replace(/-/g, '');
  if (/^\d{8}$/.test(d)) return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8);
  return String(dt).split(';')[0];
}

/* 25/10/2026: שעת העסקה מ־dateTime של Flex ("20261023;093512", "2026-10-23;09:35:12",
   "2026-10-23, 09:35:12") → "09:35:12"; בלי שעה (רק תאריך) → ''. כמו ש־IBKR מדווח, בלי המרת אזור זמן. */
function flexTime(dt) {
  const m = /^[^;, T]+[;, T]+\s*(\d{1,2}):?(\d{2}):?(\d{2})?/.exec(String(dt || '').trim());
  if (!m) return '';
  const h = Number(m[1]), mi = Number(m[2]), se = Number(m[3] || 0);
  if (h > 23 || mi > 59 || se > 59) return '';
  const p = (v) => String(v).padStart(2, '0');
  return p(h) + ':' + p(mi) + ':' + p(se);
}

/* ---------- Flex statement -> clean JSON ---------- */
/* 03/11/2026: שאילתה של כמה חשבונות מחזירה כמה <FlexStatement>. עד עכשיו נקרא רק הראשון. חשבון אחד — בדיוק
   כמו קודם; כמה — כל אחד בנפרד ואז מיזוג (statementsMerge). */
function statementToJson(tree) {
  const sts = findKids(tree, 'FlexStatement');
  if (sts.length <= 1) return statementOne(sts[0] || { attrs: {}, children: [] });
  return statementsMerge(sts.map(statementOne));
}

/* מיזוג חשבונות: עסקאות/תנועות/פעולות — שרשור (עם מספר החשבון בכל עסקה, ל־FIFO נפרד); אחזקות ומזומן — סכום לפי
   סימבול/מטבע; NAV יומי — סכום, רק בימים שכל החשבונות דיווחו; ChangeInNAV — סכום לכל תקופה, ו־twr מקורב
   (mtm / (התחלה + חצי מהתזרים) — דיץ מתוקן), כי ה־TWR של כל חשבון לא מתחבר. */
function statementsMerge(list) {
  const tag = (arr, acct) => arr.map((t) => (t.account || !acct ? t : Object.assign({}, t, { account: acct })));
  const trades = [].concat(...list.map((x) => tag(x.trades, x.meta.accountId)));   // לפני ש־meta של הראשון משתנה
  const out = list[0];
  const ids = list.map((x) => x.meta.accountId).filter(Boolean);
  out.meta.accountId = ids.join(',');
  out.meta.accounts = list.length;
  out.meta.fromDate = list.map((x) => x.meta.fromDate).filter(Boolean).sort()[0] || out.meta.fromDate;
  out.meta.toDate = list.map((x) => x.meta.toDate).filter(Boolean).sort().pop() || out.meta.toDate;
  const fields = {};
  for (const x of list) for (const [k, v] of Object.entries(x.meta.fields || {})) fields[k] = [...new Set((fields[k] || []).concat(v))].sort();
  out.meta.fields = fields;
  out.trades = trades;
  out.cashTransactions = [].concat(...list.map((x) => x.cashTransactions));
  out.taxEvents = [].concat(...list.map((x) => x.taxEvents || []));
  const pos = new Map();
  for (const x of list) for (const p of x.positions) {
    const a = pos.get(p.symbol);
    if (!a) { pos.set(p.symbol, Object.assign({}, p)); continue; }
    for (const k of ['qty', 'marketValue', 'costBasis', 'unrealized']) a[k] = (isFinite(a[k]) ? a[k] : 0) + (isFinite(p[k]) ? p[k] : 0);
  }
  out.positions = [...pos.values()];
  const cash = new Map();
  for (const x of list) for (const c of x.cashBalances) {
    const k = c.currency + (c.base ? '|b' : '');
    const a = cash.get(k);
    if (a) a.balance += c.balance; else cash.set(k, Object.assign({}, c));
  }
  out.cashBalances = [...cash.values()];
  const days = new Map();
  for (const x of list) for (const d of x.navDaily) { const a = days.get(d.date) || { n: 0, total: 0 }; a.n++; a.total += d.total; days.set(d.date, a); }
  out.navDaily = [...days.entries()].filter(([, a]) => a.n === list.length).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, a]) => ({ date, total: a.total }));
  const per = new Map();
  for (const x of list) for (const r of x.navHistory) {
    const k = r.fromDate + '|' + r.toDate;
    const a = per.get(k);
    if (!a) { per.set(k, Object.assign({}, r, { n: 1 })); continue; }
    a.n++; a.startingValue += r.startingValue; a.endingValue += r.endingValue; a.mtm += r.mtm; a.flows += r.flows;
  }
  out.navHistory = [...per.values()].filter((r) => r.n === list.length).sort((a, b) => (a.fromDate < b.fromDate ? -1 : 1)).map((r) => {
    const base = r.startingValue + r.flows / 2;
    const o = Object.assign({}, r, { twr: base > 0 ? (r.mtm / base) * 100 : null });
    delete o.n;
    return o;
  });
  out.nav = navSummary(out.navHistory);
  return out;
}

/* סיכום NAV לתקופת הדוח מתוך שורות ChangeInNAV */
function navSummary(h) {
  if (h.length === 1) { const r = h[0]; return { startingValue: r.startingValue, endingValue: r.endingValue, twr: r.twr, mtm: r.mtm }; }
  if (!h.length) return null;
  let f = 1, twrOk = true, mtmSum = 0;
  for (const r of h) { if (r.twr === null || !isFinite(r.twr)) { twrOk = false; break; } f *= 1 + r.twr / 100; }
  for (const r of h) mtmSum += r.mtm || 0;
  return { startingValue: h[0].startingValue, endingValue: h[h.length - 1].endingValue, twr: twrOk ? (f - 1) * 100 : null, mtm: mtmSum };
}

function statementOne(st) {
  const a = st.attrs || {};
  const out = {
    meta: {
      accountId: a.accountId || '',
      fromDate: flexDate(a.fromDate),
      toDate: flexDate(a.toDate),
      baseCurrency: a.baseCurrency || 'USD',
    },
    trades: [],
    positions: [],
    cashTransactions: [],
    taxEvents: [],          // 02/11/2026 (מרכז המס, שלבים 7 ו־ח9): פעולות תאגידיות והעברות ניירות
    nav: null,
    cashBalances: [],
  };

  /* 02/11/2026 (מרכז המס, שלב 3): רק שורות ביצוע. שאילתה עם Closed Lots / סיכומים שולחת גם אותן כ־<Trade>,
     וכל עסקה הייתה נספרת פעמיים. יש EXECUTION → רק הן (וגם בלי levelOfDetail — נתונים ישנים);
     אין EXECUTION בכלל → כל מה שאינו CLOSED_LOT/סיכום (שאילתה ברמת ORDER). */
  const tradeEls = findKids(st, 'Trade');
  const lodOf = (t) => String((t.attrs || {}).levelOfDetail || '').toUpperCase();
  const hasExec = tradeEls.some((t) => lodOf(t) === 'EXECUTION');
  const keepTrade = (t) => { const l = lodOf(t); return !l || (hasExec ? l === 'EXECUTION' : !/LOT|SUMMARY/.test(l)); };
  /* שמות התכונות שהגיעו (רק שמות וערכי קטגוריה — לא ערכים אישיים): מרכז המס מציג אילו שדות חסרים בשאילתה */
  const names = (els) => { const n = new Set(); for (const e of els) for (const k of Object.keys(e.attrs || {})) if (/^[A-Za-z]{1,40}$/.test(k)) n.add(k); return [...n].sort().slice(0, 150); };
  const cats = (els, k) => [...new Set(els.map((e) => String((e.attrs || {})[k] || '')).filter((v) => /^[A-Z_]{1,20}$/.test(v)))].sort().slice(0, 20);
  const cashEls = findKids(st, 'CashTransaction');
  out.meta.fields = { Trade: names(tradeEls), CashTransaction: names(cashEls), lod: cats(tradeEls, 'levelOfDetail'), asset: cats(tradeEls, 'assetCategory') };
  for (const t of tradeEls) {
    if (!keepTrade(t)) continue;
    const x = t.attrs;
    out.trades.push({
      symbol: x.symbol || '',
      date: flexDate(x.dateTime || x.date || x.tradeDate),
      time: flexTime(x.dateTime),
      qty: num(x.quantity),
      price: num(x.tradePrice),
      proceeds: num(x.proceeds),
      commission: num(x.ibCommission),
      commissionCurrency: x.ibCommissionCurrency || '',
      taxes: num(x.taxes),
      netCash: num(x.netCash),
      realized: num(x.fifoPnlRealized),
      side: x.buySell || '',
      openClose: x.openCloseIndicator || '',
      exchange: x.exchange || '',
      tradeId: x.tradeID || x.transactionID || '',
      isin: x.isin || '',                       // 01/11/2026: מרכז המס — דוח 1325 ומד עיזבון (ריק אם לא בשאילתה)
      country: x.issuerCountryCode || '',
      currency: x.currency || '',
      fxToBase: num(x.fxRateToBase) || 1,
      // 02/11/2026 (שלב 3, תוספות בלבד; ריק אם השדה לא בשאילתה): סינון מט״ח, מכפיל, מפתח מנות, ביטולים, שיטת התאמה
      asset: x.assetCategory || '',
      subCategory: x.subCategory || '',
      multiplier: num(x.multiplier) || 1,
      conid: x.conid || '',
      account: x.accountId || '',
      tradeDate: flexDate(x.tradeDate),
      transactionType: x.transactionType || '',
      notes: x.notes || '',
      levelOfDetail: lodOf(t),
      origTradeId: x.origTradeID || '',
      tradeMoney: num(x.tradeMoney),
    });
  }
  // פוזיציות: מעדיפים SUMMARY לכל סימבול; לסימבול שאין לו SUMMARY מצרפים LOT-ים.
  // (LOT הוא פירוט כפול של אותה פוזיציה — לא סופרים פעמיים.)
  const posSums = new Map(), posLots = new Map();
  const pAdd = (a, b) => (isFinite(a) ? a : 0) + (isFinite(b) ? b : 0);
  for (const p of findKids(st, 'OpenPosition')) {
    const x = p.attrs;
    const lod = String(x.levelOfDetail || '').toUpperCase();
    const sym = String(x.symbol || '').trim();
    const qty = num(x.position);
    if (!sym || !isFinite(qty) || qty === 0) continue;
    const pos = {
      symbol: sym,
      asset: x.assetCategory || '',
      qty: qty,
      markPrice: num(x.markPrice),
      marketValue: num(x.positionValue),
      costBasis: num(x.costBasisMoney),
      unrealized: num(x.fifoPnlUnrealized),
      currency: x.currency || '',
      isin: x.isin || '',
      country: x.issuerCountryCode || '',
      fxToBase: num(x.fxRateToBase) || 1,
      levelOfDetail: lod || 'SUMMARY',
    };
    if (lod === 'LOT') {
      const a = posLots.get(sym);
      if (!a) posLots.set(sym, { ...pos, lots: 1 });
      else {
        a.qty = pAdd(a.qty, pos.qty);
        a.marketValue = pAdd(a.marketValue, pos.marketValue);
        a.costBasis = pAdd(a.costBasis, pos.costBasis);
        a.unrealized = pAdd(a.unrealized, pos.unrealized);
        a.lots++;
      }
    } else {
      // SUMMARY או levelOfDetail חסר (נתוני בדיקה ישנים) — מעדיפים
      posSums.set(sym, pos);
    }
  }
  for (const p of posSums.values()) out.positions.push(p);
  for (const [sym, a] of posLots) {
    if (posSums.has(sym) || a.qty === 0) continue;
    a.markPrice = a.qty ? a.marketValue / a.qty : NaN;
    out.positions.push(a);
  }
  for (const c of findKids(st, 'CashTransaction')) {
    const x = c.attrs;
    out.cashTransactions.push({
      date: flexDate(x.dateTime || x.date),
      amount: num(x.amount),
      currency: x.currency || '',
      fxToBase: num(x.fxRateToBase) || 1,
      type: x.type || '',
      description: x.description || '',      actionId: x.actionID || '',               // 02/11/2026: קיבוץ דיבידנד וניכוי שלו (שלב 5)
      /* 19/12/2026: השדה היה נזרק, והסימבול חולץ מהתיאור ב־regex שנכשל על שם עם רווח ("BRK B") —
         הדיבידנד לא שויך לחברה בלשונית העסקאות. symbol מגיע מ־Flex ואמין; הוא הגיבוי, לא ההפך. */
      symbol: x.symbol || '',
    });
  }
  /* Transfers: הפקדות/משיכות בין חשבונות (כולל INTERNAL) — נחשבות תזרים.
     direction=IN → סכום חיובי, OUT → שלילי.
     גיבוי: אם ה־direction לא אמין, בודקים את התיאור "TRANSFER FROM X TO Y". */
  for (const c of findKids(st, 'Transfer')) {
    const x = c.attrs;
    const amt = num(x.cashTransfer);
    if (!isFinite(amt) || amt === 0) continue;
    let dir = String(x.direction || '').toUpperCase();
    const acctId = String(x.accountId || '').toUpperCase();
    const desc = String(x.description || '').toUpperCase();
    // גיבוי מהתיאור: "TRANSFER FROM {accountId} TO ..." = OUT
    if (acctId && desc.includes('TRANSFER FROM ' + acctId + ' TO')) {
      dir = 'OUT';
    } else if (acctId && desc.includes(' TO ' + acctId)) {
      // "TRANSFER FROM X TO {accountId}" = IN (ברירת מחדל)
      if (dir !== 'OUT') dir = 'IN';
    }
    const signed = dir === 'OUT' ? -Math.abs(amt) : Math.abs(amt);
    out.cashTransactions.push({
      date: flexDate(x.dateTime || x.date),
      amount: signed,
      currency: x.currency || '',
      fxToBase: num(x.fxRateToBase) || 1,
      type: 'Transfer ' + (dir === 'OUT' ? 'OUT' : 'IN'),
      description: x.description || '',
    });
  }
  /* 02/11/2026 (מרכז המס): פעולות תאגידיות (k:'ca') והעברות ניירות (k:'tr', כמות בלי עלות — ח9). ריק אם המקטע
     לא בשאילתה. שמות התכונות לפי ibflex — לא אומתו מול XML אמיתי (docs/tax-il-research.md סעיף 3). */
  const caEls = findKids(st, 'CorporateAction');
  out.meta.fields.CorporateAction = names(caEls);
  for (const c of caEls) {
    const x = c.attrs;
    const lod = String(x.levelOfDetail || '').toUpperCase();
    if (lod && lod !== 'DETAIL') continue;
    out.taxEvents.push({
      k: 'ca', id: x.transactionID || '', actionId: x.actionID || '', type: x.type || '',
      symbol: x.symbol || '', conid: x.conid || '', date: flexDate(x.reportDate || x.dateTime || x.date),
      qty: num(x.quantity) || 0, proceeds: num(x.proceeds) || 0, currency: x.currency || '',
      asset: x.assetCategory || '', description: x.actionDescription || x.description || '',
    });
  }
  for (const c of findKids(st, 'Transfer')) {
    const x = c.attrs;
    const q = num(x.quantity);
    if (!isFinite(q) || q === 0 || /^CASH$/i.test(x.assetCategory || '')) continue;
    const out1 = String(x.direction || '').toUpperCase() === 'OUT';
    out.taxEvents.push({
      k: 'tr', id: x.transactionID || '', type: x.type || '', symbol: x.symbol || '', conid: x.conid || '',
      date: flexDate(x.dateTime || x.date), qty: out1 ? -Math.abs(q) : Math.abs(q), currency: x.currency || '', asset: x.assetCategory || '',
    });
  }
  /* ChangeInNAV: שורה אחת = סיכום תקופה; כמה שורות = פירוט יומי (Level=Detail).
     twr הוא אחוז (12.34 = 12.34%). בריבוי שורות מרכיבים TWR תקופתי. */
  out.navHistory = [];
  for (const el of findKids(st, 'ChangeInNAV')) {
    const x = el.attrs;
    out.navHistory.push({
      fromDate: flexDate(x.fromDate),
      toDate: flexDate(x.toDate),
      startingValue: num(x.startingValue),
      endingValue: num(x.endingValue),
      twr: x.twr !== undefined && x.twr !== '' ? num(x.twr) : null,
      mtm: num(x.mtm),
      // תזרימים חיצוניים בתקופה (הפקדות/משיכות/העברות) — בלעדיהם כל הפקדה
      // נספרת כ"רווח". אותם שדות ש־IBKR מנטרל בחישוב ה־TWR.
      flows: ['depositsWithdrawals', 'assetTransfers', 'internalCashTransfers', 'debitCardActivity', 'billPay']
        .reduce((a, k) => a + num(x[k]), 0),
    });
  }
  /* NAV יומי (סעיף Flex: "Net Asset Value (NAV) in Base") — שורה לכל יום
     דיווח. מאפשר תשואה לכל טווח (חודש/שנה/YTD) ולא רק לתקופות הדוח. */
  const navDay = new Map();
  for (const el of findKids(st, 'EquitySummaryByReportDateInBase')) {
    const x = el.attrs || {};
    const date = flexDate(x.reportDate || x.date);
    if (x.total === undefined || x.total === '') continue; // num() מחזיר 0 לחסר — לא NAV אמיתי
    if (/^\d{4}-\d{2}-\d{2}$/.test(date || '')) navDay.set(date, num(x.total));
  }
  out.navDaily = [...navDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, total]) => ({ date, total }));
  const ns = navSummary(out.navHistory);
  if (ns) out.nav = ns;
  // יתרות מזומן. ב־Flex המקטע Cash Report = שורות CashReportCurrency עם endingCash (לא cashBalance — 23/10/2026:
  // עד אז השם לא נמצא, והמזומן מ־IBKR אף פעם לא הגיע לאפליקציה), ושורת סיכום BASE_SUMMARY שלא סופרים.
  // המקור הראשון שיש בו שורות גובר (בלי לספור פעמיים). בלי Cash Report — המזומן מהיום האחרון ב־NAV in Base.
  for (const tag of ['CashReport', 'CashBalances', 'ForexBalances']) {
    if (out.cashBalances.length) break;
    for (const sec of findKids(st, tag)) {
      for (const c of sec.children || []) {
        const x = c.attrs || {};
        const cur = String(x.currency || x.curr || '').toUpperCase();
        if (!cur || cur === 'BASE_SUMMARY' || cur === 'BASE') continue;
        const pick = ['endingCash', 'endingSettledCash', 'cashBalance', 'cash', 'balance'].find((k) => x[k] !== undefined && x[k] !== '');
        if (pick) out.cashBalances.push({ currency: cur, balance: num(x[pick]) });
      }
    }
  }
  if (!out.cashBalances.length) {
    let last = null;
    for (const el of findKids(st, 'EquitySummaryByReportDateInBase')) {
      const x = el.attrs || {};
      const date = flexDate(x.reportDate || x.date);
      if (x.cash === undefined || x.cash === '' || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) continue;
      if (!last || date >= last.date) last = { date, cash: num(x.cash) };
    }
    if (last) out.cashBalances.push({ currency: out.meta.baseCurrency || 'USD', balance: last.cash, base: 1 });
  }
  return out;
}

/* ---------- IBKR calls ---------- */
/* קריאה ל־IBKR עם הגבלת זמן: אחרת Vercel הורג את הפונקציה אחרי maxDuration
   והאפליקציה מקבלת תשובה לא־JSON — ונראית "תקועה". */
async function ibkrGet(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || IBKR_CALL_BUDGET_MS);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    const text = await r.text();
    return { status: r.status, text };
  } finally { clearTimeout(timer); }
}

function errorXml(text) {
  // Flex returns <Status>Fail</Status> (SendRequest) or <Status>Error</Status>
  // with <ErrorCode>1018</ErrorCode><ErrorMessage>..</ErrorMessage>
  const mCode = text.match(/<ErrorCode>\s*(\d+)\s*<\/ErrorCode>/);
  const mMsg = text.match(/<ErrorMessage>\s*([^<]*)\s*<\/ErrorMessage>/);
  const mStatus = text.match(/<Status>\s*([^<]*)\s*<\/Status>/);
  if (mStatus && /fail|error/i.test(mStatus[1])) {
    return { code: mCode ? mCode[1] : '?', message: mMsg ? mMsg[1].trim() : 'Flex error' };
  }
  return null;
}

/* מנסה כל הוסט קשיח של IBKR לפי הסדר; הראשון עם HTTP 200 מנצח.
   תשובת 200 עם XML שגיאה היא תשובה סופית — לא מנסים הוסט נוסף.
   ההוסטים קשיחים בקוד, לעולם לא נגזרים מקלט משתמש. */
const IBKR_CALL_BUDGET_MS = 24000; // תקציב זמן כולל לכל ההוסטים — מתחת ל־maxDuration=30 של Vercel
async function ibkrGetMulti(path, firstHost, budgetMs) {
  const hosts = firstHost
    ? [firstHost, ...IBKR_HOSTS_LIST.filter((h) => h !== firstHost)]
    : [...IBKR_HOSTS_LIST];
  const deadline = Date.now() + (budgetMs || IBKR_CALL_BUDGET_MS);
  let last = { status: 0, text: '' };
  for (const host of hosts) {
    const left = deadline - Date.now();
    if (left < 2000) break; // לא מתחילים הוסט נוסף בלי זמן להשלים אותו
    try {
      const r = await ibkrGet(host + path, left);
      if (r.status === 200) return r;
      last = r;
    } catch (e) { last = { status: 0, text: '' }; }
  }
  return last;
}

module.exports = {
  flexTime,
  IBKR_HOST, IBKR_HOSTS, IBKR_HOSTS_LIST, FLEX_SEND_PATH, FLEX_GET_PATH, ibkrUserAgent,
  statementBaseFrom, statementEndpointFrom, cors, guard, originAllowed, STAGING_ORIGIN_RE, safeEqual, TOKEN_RE, QUERY_RE, CODE_RE, rateLimited, parseXml, findKids, firstKid,
  statementToJson, ibkrGet, ibkrGetMulti, errorXml, flexDate, num,
};

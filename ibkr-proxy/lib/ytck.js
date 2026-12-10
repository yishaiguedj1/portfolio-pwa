'use strict';
/* 25/10/2026 (בקשת המשתמש): הורדה מיוטיוב בשרת דרך חשבון יוטיוב ייעודי — עוגיות בפורמט Netscape (cookies.txt) שהמנהל
   מדביק במרכז הניהול. טהור: בדיקה וניקוי. נשמרות רק מוצפנות בכספת (studioVault/_ytck, ‏AAD משלהן), יוצאות רק לשרת
   התרגום (טוקן שרת), לא חוזרות לטלפון ולא נכנסות ליומנים. רק דומיינים של יוטיוב וגוגל — שום עוגייה אחרת לא נשמרת */
const IN_MAX = 256 * 1024;          // מה שמותר להדביק (ייצוא מלא של הדפדפן גדול יותר מהצורך)
const OUT_MAX = 64 * 1024;          // אחרי הסינון — רק יוטיוב וגוגל
const LINES_MAX = 400;
const DOM_RE = /^(?:[a-z0-9-]+\.)*(?:youtube\.com|google\.com)$/;
const NAME_RE = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/;
const VAL_RE = /^[\x21-\x7e]{0,4096}$/;       // בלי רווחים, טאבים ותווי בקרה
// בלי אחת מאלה זה לא חשבון מחובר (עוגיות אורח לא עוזרות מול "not a bot")
const AUTH = ['SAPISID', '__Secure-1PAPISID', '__Secure-3PAPISID', '__Secure-1PSID', '__Secure-3PSID', 'SID', 'LOGIN_INFO'];
const HEAD = '# Netscape HTTP Cookie File';

/* טקסט מהמנהל → { text, n, exp } או { error }. exp = התפוגה הקרובה מבין עוגיות החשבון (ms), 0 = עוגיית סשן */
function normCookies(raw) {
  const s = String(raw == null ? '' : raw);
  if (!s.trim()) return { error: 'empty' };
  if (s.length > IN_MAX) return { error: 'too_large' };
  const out = [], names = new Set();
  let exp = 0;
  for (let line of s.replace(/\r/g, '').split('\n')) {
    let pre = '';
    if (line.startsWith('#HttpOnly_')) { pre = '#HttpOnly_'; line = line.slice(10); }
    else if (!line.trim() || line.startsWith('#')) continue;
    const f = line.split('\t');
    if (f.length !== 7) continue;
    const [dom0, sub, path, sec, ex, name, val] = f;
    const dom = dom0.toLowerCase().replace(/^\./, '');
    if (!DOM_RE.test(dom) || !NAME_RE.test(name) || !VAL_RE.test(val)) continue;
    if (!/^(TRUE|FALSE)$/.test(sub) || !/^(TRUE|FALSE)$/.test(sec) || !/^\/[\x21-\x7e]{0,200}$/.test(path) || !/^\d{1,12}$/.test(ex)) continue;
    out.push(pre + dom0.toLowerCase() + '\t' + sub + '\t' + path + '\t' + sec + '\t' + ex + '\t' + name + '\t' + val);
    names.add(name);
    if (AUTH.includes(name) && +ex > 0) exp = exp ? Math.min(exp, +ex * 1000) : +ex * 1000;
    if (out.length > LINES_MAX) return { error: 'too_many' };
  }
  if (!out.length) return { error: 'no_cookies' };
  if (!AUTH.some((k) => names.has(k))) return { error: 'not_logged_in' };
  const text = HEAD + '\n' + out.join('\n') + '\n';
  if (text.length > OUT_MAX) return { error: 'too_large' };
  return { text, n: out.length, exp };
}

/* 10/12/2026 (בקשת המשתמש — "פתרון שלא יחזור"): יוטיוב חוסם לפי המוניטין של הכתובת, וכל כתובת של חוות שרתים (Hetzner,
   ענן, גם WARP) נחסמת; עוגיות ו־PO token רק דוחים את זה. היציאה הביתית = פרוקסי (ISP/ביתי) שרק התעבורה ליוטיוב עוברת דרכו.
   עד PX_MAX שורות לפי הסדר — בדיקת הבריאות בעובד בוחרת את הראשונה שעובדת. מקבלים scheme://user:pass@host:port, וגם
   host:port:user:pass ו־host:port (כמו שספקים מציגים) → http. בלי נתיב; מארח פנימי נדחה. נשמר רק מוצפן, כמו העוגיות */
const PX_MAX = 3, PX_LEN = 300;
const PX_SCHEMES = ['http:', 'https:', 'socks5:', 'socks5h:'];
function pxPrivate(h) {
  h = String(h || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || /\.(local|internal|localhost|lan|home)$/.test(h) || !/[.:]/.test(h)) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  return h.includes(':') && (h === '::' || h === '::1' || /^(fc|fd|fe8|fe9|fea|feb)/.test(h) || h.startsWith('::ffff:'));
}
function normProxy(raw) {
  const lines = String(raw == null ? '' : raw).replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(Boolean);
  if (!lines.length) return { error: 'px_empty' };
  if (lines.length > PX_MAX) return { error: 'px_many' };
  const list = [], hosts = [];
  for (let l of lines) {
    if (l.length > PX_LEN || /\s/.test(l)) return { error: 'px_fmt' };
    const f = l.split(':');
    if (!l.includes('://') && (f.length === 2 || f.length === 4) && /^\d{1,5}$/.test(f[1])) {
      l = 'http://' + (f.length === 4 ? encodeURIComponent(f[2]) + ':' + encodeURIComponent(f[3]) + '@' : '') + f[0] + ':' + f[1];
    }
    let u;
    try { u = new URL(l); } catch (e) { return { error: 'px_fmt' }; }
    const port = u.port || ((/:(\d{1,5})\/?$/.exec(l) || [])[1] || '');   // ‏:80 ב־http — URL מוחק פורט ברירת מחדל
    if (!PX_SCHEMES.includes(u.protocol) || !u.hostname || !port || !(u.pathname === '' || u.pathname === '/') || u.search || u.hash || pxPrivate(u.hostname)) return { error: 'px_fmt' };
    const host = u.hostname + ':' + port;
    list.push(u.protocol + '//' + (u.username ? u.username + (u.password ? ':' + u.password : '') + '@' : '') + host);
    hosts.push(host);
  }
  return { list, hosts };
}

/* מה שמותר לשרת לדווח אחרי שימוש: הצליח, או נחסם / החשבון לא מחובר / העוגיות פגו / הכתובת הביתית לא עונה */
const REP_CODES = ['blocked', 'login', 'ck', 'px'];
/* 10/12/2026: המסלול שעבד — w = המנהרה החינמית (WARP בעובד), p0–p2 = כתובת ביתית, d = ישיר (רק החשבון) */
const RT_RE = /^(w|p[0-2]|d)$/;
function normRep(r) {
  if (!r || typeof r !== 'object') return null;
  if (r.ok === true) return RT_RE.test(String(r.rt || '')) ? { ok: true, rt: String(r.rt) } : { ok: true };
  const c = String(r.code || '');
  return REP_CODES.includes(c) ? { ok: false, code: c } : null;
}

/* מצב החשבון בשרת (studioVault/_ytck) → מה שמרכז הניהול רואה. בלי העוגיות עצמן. שמות השדות y* — לא ck/sc/v, שכבר
   ב־JSON_FIELDS (חל לפי שם שדה על כל האוספים, CLAUDE.md סעיף 18): yk = העוגיות המוצפנות, yv = הגרסה, ya = מתי נשמרו,
   yn = כמה, ye = התפוגה, ys = מצב (ok/bad), yc = קוד החסימה, yt = מתי נחסם, yo = מתי עבד, yp = מתי חזרו מעודכנות, yb = חסימות ברצף.
   10/12/2026 — היציאה הביתית: yx = הכתובות המוצפנות, yxn = כמה, yxh = המארחים בלבד (host:port, בלי משתמש וסיסמה), yxa = מתי נשמרו.
   המצב (ys/yb/yo/yt) — של יוטיוב בשרת כולו (כתובת + חשבון), לא של כל אחד לחוד.
   10/12/2026 — המסלול החינמי: ywo = המנהל כיבה את WARP (בלי השדה — דלוק), yr = המסלול שעבד בבדיקה האחרונה (RT_RE) */
function ytView(d, now) {
  d = d || {};
  const ck = !!d.yk, px = d.yx ? +d.yxn || 1 : 0, w = !d.ywo, on = ck || !!px || w;
  return { on, w, rt: RT_RE.test(String(d.yr || '')) ? d.yr : '', ac: ck, px, ph: px ? String(d.yxh || '').split(' ').filter(Boolean).slice(0, PX_MAX) : [], pat: +d.yxa || 0,
    at: +d.ya || 0, n: +d.yn || 0, exp: +d.ye || 0, st: on ? (d.ys === 'bad' ? 'bad' : d.ys === 'ok' ? 'ok' : 'new') : 'off',
    sc: REP_CODES.includes(d.yc) ? d.yc : '', sat: +d.yt || 0, ok: +d.yo || 0, put: +d.yp || 0,
    soon: ck && +d.ye > 0 && +d.ye - (now || Date.now()) < 7 * 864e5 };
}
/* הטלפון: אפשר להוריד מיוטיוב לענן — יש כתובת ביתית או חשבון, ולא נחסם. 10/12/2026: או המסלול החינמי (WARP) — רק אחרי
   שבדיקת הבריאות של העובד הצליחה (ys 'ok'), כי בלי הגדרה של המנהל אין ראיה שהוא עובד */
const ytCloud = (d) => !!d && d.ys !== 'bad' && !!(d.yk || d.yx || (!d.ywo && d.ys === 'ok'));

module.exports = { normCookies, normProxy, normRep, ytView, ytCloud, REP_CODES, RT_RE, AUTH, IN_MAX, OUT_MAX, PX_MAX };

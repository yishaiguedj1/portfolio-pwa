/* האם הרווח המותאם מוציא את התגמול במניות (18/11/2026, בקשת המשתמש — "מכפיל באפט"; docs/buffett-pe.md).
   "רווח הרחוב" (Yahoo, האנליסטים) הוא הרווח המותאם של החברה כשהיא מפרסמת כזה. חלק מהחברות מוציאות ממנו את התגמול במניות
   (רוב חברות התוכנה), וחלק לא (תרופות, תעשייה, צריכה). ב־2026 חברות גדולות עברו לכלול אותו (NVDA מתחילת שנת הכספים 2027, INTU
   הודיעה שתעבור) — לכן לא מניחים לפי ענף, אלא קוראים את ההודעה לעיתונות של כל רבעון (8-K ‏Item 2.02 ← EX-99). מידע ציבורי של SEC בלבד.
   · classify(text) — {ex, fut, er, h}: ex — הרווח המותאם למניה בהודעה הזו מוציא את התגמול; fut — גם מעכשיו והלאה ("will no longer
     exclude" = לא); er — זו הודעת תוצאות (רווח מדולל + רבעון); h — סימני ההחלטה (לבדיקה)
   · pick(sub, now) — ה־8-K עם 2.02 מ־15 החודשים האחרונים, החדש קודם (עד MAX); מגישה 20-F/40-F — כל ה־6-K (עד MAX6, ‏B-014)
   · readOne(cik, k, getText) — index.json ← עד 2 נספחים (EX-99 קודם; בלי נספח — המסמך הראשי) ← classify. null = תקלת רשת (ינוסה שוב) */
'use strict';
const SECPR = require('./secpr');

const SV = 9;          // גרסת המסווג — שינוי בכללים = מספר חדש, וההודעות נקראות מחדש (2: המשפט כולו בעדות במילים, 19/11/2026;
                       // 3: שיעור המס ה־non-GAAP שהחברה מצהירה ‏(tr), הסכום בשורת התגמול בגישור ‏(sa) וסוף הרבעון ‏(qe), גל 1 של שיטת באפט;
                       //    וגם B-025 ו־B-026 ‏(SKIP_PRE), ‏B-027 (מדדי מנהלות השקעות ב־TGT) ו־tb — המס המותאם כולל את הטבת המס;
                       // 4: ‏B-034 עד B-036 — הטבת מס עודפת, "certain"/"portion of"/רכישה ‏(SKIP_PRE, ‏SKIP_REL), סכום חלקי ‏(pp), ‏"net loss" ב־TGT;
                       // 5: ‏B-037/B-038 — שורת גורם שינוי, מדד של התגמול עצמו, וחלק השילוב בטבלה ‏(PARTT);
                       // 6: גל 2 — שורות ארגון מחדש ורכישות ‏(rx), שורות תגמול נוספות ‏(so), הרווח המותאם למניה ‏(ae), ‏AFFO למניה ‏(af),
                       //    השפעת רווחי ההשקעות למניה ‏(ig), היחידות ‏(u) וסדר השנים ‏(yo); ‏AFFO ב־TGT;
                       // 7: בדיקת העומק r8 — ‏B-055 (ae: "gaap and non-gaap … $x and $y, respectively", "over adjusted eps of" אשתקד,
                       //    "excluding these items" — HSIC), ‏B-056 (af: שנתי/מתחילת השנה, basic), ‏B-057 ("non-cash compensation" בגישור),
                       //    ‏B-059 (na — האם יש בהודעה רווח מותאם בכלל);
                       // 8: בדיקת העומק r9 — ‏B-066: משפט עתידי ("will exclude", ‏HPQ) לא נספר כעדות לרבעון הנוכחי — fut בלבד;
                       // 9: בדיקת העומק r10 — ‏B-070: ‏ae של השנה ("… of $3.31 in the current year", ‏MGM) לא נספר כרבעון)
const MAX = 12;        // הודעות אחרונות — 12 רבעונים: "חוזר" = 3 מתוך 8, והממוצע על 12 (גל 2, ‏§13.6 במחקר; עד גל 1 — 6)
const DAYS = 1100;

const text = (h) => String(h).slice(0, 2e6).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
  .replace(/&#8217;|&#x2019;|&rsquo;/gi, "'").replace(/&#8211;|&#8212;|&#x2013;|&#x2014;|&mdash;|&ndash;/gi, '-').replace(/&amp;/g, '&')
  .replace(/&#\d+;|&#x[0-9a-f]+;|&\w+;/gi, ' ').replace(/\s+/g, ' ').toLowerCase();

// שורת התגמול. "excess" / "settlement of" / "incremental" — פריט מס או חד־פעמי (CAT, ‏WMT), לא התגמול השוטף
// B-057: ‏SBA Communications — "non-cash compensation" בגישור ל־AFFO. בתזרים (inCf) היא לא נספרת, כמו כל שם אחר
const SBC = /(?:stock|share|equity)[- ]?based(?: and deferred)? compensation|stock compensation|share-based payments?|equity compensation|non-cash compensation/g;
// "acquisition-related cash and share-based compensation costs" (Cardinal) — שורת רכישות, לא התגמול השוטף (§13.11: מטופל כחד־פעמי
// שחוזר, לא כאן); עד גרסה 3 נספרה כעדות, ו־Cardinal סומנה "מוציאה" אף שהרווח המותאם שלה כולל את התגמול הרגיל (B-025 בבדיקת
// העומק, docs/buffett-pe-audit.md: על 3,239 הודעות רק Cardinal מתהפכת). בלי "costs," — אצל Intel זו רשימה של פריטים נפרדים.
// שורת מס ומשפט מס — "income tax effect of share-based compensation", "the normalized tax benefit of share-based compensation"
// (Applied Materials, שכוללת את התגמול ברווח המותאם; B-026 — לפני גרסה 3 נספרו כעדות, ו־AMAT סומנה "מוציאה" ב־5 מתוך 5);
// "excess tax benefits ( etb ) associated with stock-based compensation" (Quest, ‏B-034). חלק מהתגמול — "certain share-based compensation
// expenses" (Comcast, ‏B-035: כ־60 מיליון ברבעון מתוך כ־200, בשורה אחת עם עלויות אחרות — אין סכום לנכות, והרחוב כולל את רוב התגמול).
// שורת גורם שינוי ב־EPS ("lower stock based compensation 0.04 0.04" — Con Edison, ‏B-037: זהה ב־GAAP ובמותאם, לא הוצאה שהוצאה).
// מדד של התגמול עצמו ("adjusted stock compensation (non-gaap)") והחלק של שילוב רכישה ("integration-related stock compensation
// expense") — Emerson, ‏B-038: הסכום של השילוב נקרא ב־PARTT
const SKIP_PRE = /(?:excess|lower|higher|increased|decreased|reduced|adjusted|integration[- ]related|settlement of|exercise of|incremental(?: non-cash)?|accelerated|one-time|(?:income )?tax (?:benefits?|effects?)(?:\s*\(\s*["“”']?[a-z]{2,5}["“”']?\s*\))? (?:of|from|on|related to|associated with)|certain(?: other)?|(?:a )?portion of(?: the)?|acquisition[- ]related(?: cash)?(?: and| &)?)\s*$/;
const SKIP_POST = /compensation awards? (?:with|using)|tax (?:benefit|deduction)|compensation(?: expenses?)? \((?:non-)?gaap\)/;
// "…compensation (expense) related to the X acquisition / separation / spin-off" — חלק מהתגמול, חד־פעמי (B-035; כמו B-025). על 110 תווים
// מהאזכור (SKIP_POST — על 60)
const SKIP_REL = /^[a-z -]{0,45}?(?:related to|associated with|in connection with) (?:the |our )?[a-z0-9&.' -]{0,40}?(?:acquisition|separation|spin|merger|ipo)\b/;
// המשך במילים (הערת שוליים או משפט, לא שורה בטבלה): PYPL "…compensation expense associated with restructuring", ‏WMT "…payment
// plans in anticipation…", ‏HON "…stock compensation expense, pension…", ‏UBER "…compensation expenses. 11". "net of tax" — שורה (TSLA)
const PROSE = /^(?:\s*expenses?)?\s*(?:associated|in anticipation|which|that|is|was|were|has|have|had|primarily|relates?|related to|of|for|from|plans?|as a percentage)\b|^[^\d(]{0,25}\.\s|^(?:\s*expenses?)?\s*,\s*(?!net of tax)[a-z]/;
// שורה עם מספרים מיד אחריה (ABNB: שורה בטבלת EBITDA — לא "תיאור במילים")
const NUMROW = /^(?:\s*expenses?\d?)?\s*(?:\(\d\)\s*)?(?:\$\s*)?(?:\(?\d|-\s|—)/;
// היעד של טבלת ההתאמה: השורה הראשונה מהסוגים האלה אחרי שורת התגמול
// גם בצורה "net income on non-gaap basis" (AVGO — כל שורה בטבלה: "<מדד> on gaap basis" … "<מדד> on non-gaap basis")
// "adjusted (non-gaap) net income" — הסוגריים באמצע (Ciena, ‏B-030).
// מנהלות השקעות (B-027): ‏"after-tax realized income" (Ares), ‏"distributable earnings" (Blackstone, ‏Carlyle, ‏TPG, ‏Blue Owl) — הרווח
// למניה שעליו הרחוב בנוי. ‏"fee-related earnings" — לא רווח לבעלים, אבל ה־DE וה־RI נבנים ממנו (Blue Owl: הגישור מהרווח לפני מס
// ל־FRE, ואחריו ל־DE, יותר מ־1,500 תווים אחרי שורת התגמול) — מה שהוצא ממנו הוצא גם מהם. "\b" — לא "unrealized income"
const TGT = /\b(?:after-tax |adjusted )?(?:realized income|distributable earnings|fee[- ]related earnings)|\baffo\b|adjusted funds from operations|(?:non-gaap|adjusted|core|cash)\s+(?:\((?:non-gaap|adjusted)\)\s+)?(?:diluted\s+)?(?:net income|net \(loss\) income|net loss|net earnings|earnings per (?:diluted )?share|eps|(?:diluted )?(?:net )?(?:income|earnings|profit) per (?:diluted |common )?share|net income per (?:diluted )?share|net income attributable)|(?:net income|net earnings|(?:diluted )?(?:net )?(?:income|earnings) per (?:diluted |common )?share)(?: - diluted)? on (?:a )?non-gaap basis/;
const OTHER = /(?:non-gaap|adjusted)\s+(?:\((?:non-gaap|adjusted)\)\s+)?(?:operating (?:income|expenses?|margin|profit)|gross (?:profit|margin)|ebitda|ebit\b|free cash flow|segment)|segment (?:profit|operating income)|ebitda|operating activities|cash flows? from|effective (?:income )?tax rate|tax rate|(?:gross (?:margin|profit)|operating (?:income|expenses?|margin)|research and development|selling, general and administrative(?: expenses?)?|cost of (?:revenue|products|sales|goods sold)|provision for income taxes) on (?:a )?non-gaap basis/;
// דוח תזרים המזומנים (MSFT, ‏DIS) מול טבלת התאמה — מה הופיע אחרון לפני השורה
const CF = /operating activities|cash provided by|cash flows? (?:from|provided)|net cash/g;
const REC = /reconcil|non-gaap|adjusted|as reported|\bgaap\b/g;
// "no longer exclude" / "does not exclude" (NVDA); עם "will" לפני — רק מכאן והלאה (INTU)
/* B-066 (HPQ, ‏24/11/2026): ‏"Effective starting the first quarter of fiscal year 2027, HP will exclude stock-based compensation expense…" —
   מדיניות עתידית. אזכור במשפט כזה לא מעיד על הרבעון הנוכחי (ex ‏0), רק fut ‏1 — אלא אם יש גם שורה בטבלת ההתאמה של הרבעון (E).
   ‏"will no longer exclude" (INTU) — לא כאן (NEG) */
const FUTP = /\bwill (?:begin (?:to )?|start (?:to )?|also )?exclud/;
const NEG = /(?:no longer|not|n't)\s+(?:\w+\s+){0,3}exclud\w*\s+(?:\w+\s+){0,6}?(?:stock|share|equity)[- ]?based/g;
const ER_Q = /(?:three|thirteen|twelve|fourteen|sixteen|six|nine) (?:months|weeks) ended|quarter ended|(?:first|second|third|fourth)[- ]quarter|\bq[1-4]\b/;

const lastOf = (s, re) => { let m, i = -1; re.lastIndex = 0; while ((m = re.exec(s))) i = m.index; return i; };

/* שיעור המס ה־non-GAAP שהחברה מצהירה (τ_ng, ‏docs/buffett-method-research.md §6.4, §13.1, §13.13). הרווח המותאם של הרחוב מחושב בשיעור
   הזה, ולכן הניכוי של התגמול אחרי מס — באותו שיעור. הנוסחים שנמצאו בהודעות (נבדק על 22 חברות, 19/11/2026):
   ServiceNow ‏"non-gaap tax rate of 21% for the three…"; Salesforce ‏"long-term projected tax rate of 20.5%"; Palantir ‏"long-term annual
   effective tax rate of 23.0%"; Adobe ‏"non-gaap effective income tax rate (*) 18.0 %"; Cardinal ו־Uber בטבלה ‏"non-gaap effective tax rate
   18.5% 21.9%"; Flex ‏"adjusted income tax rate 21%*"; NVIDIA ‏"non-gaap effective tax rate for the third quarter was 17.0%"; Qualcomm
   ‏"fixed estimated non-gaap tax rate of 12.5%". "tax rates to be between" (רבים, תחזית לשנה) — לא. הצהרה בתוך תחזית ("expect",
   ‏"outlook") — רק כשאין אחרת. מחזיר שבר (0.21) או null */
const TR = /(?:non-gaap|adjusted|long-term(?: projected| annual)?)(?: estimated| fixed)?(?: effective)?(?: income)? tax rate(?: (?:of|was|is|for (?:the )?(?:[a-z]+ )?(?:quarter|period|year)(?: [a-z0-9,]+){0,4}? was))?\s*(?:\(\S{1,3}\)\s*)?:?\s*(?:approximately |~\s*)?(\d{1,2}(?:\.\d{1,2})?)\s?%/g;
const GUIDE = /expect|outlook|guidance|anticipat|forecast|will be|for (?:the )?(?:full )?(?:fiscal )?(?:year|fy) 20\d\d/;
/* המס של המדד המותאם כבר כולל את הטבת המס על התגמול (מנהלות השקעות): "our methodology uses the tax benefits from certain expenses
   that are not included in these non-gaap metrics, such as equity-based compensation" (Ares), ‏"income taxes on adjusted earnings includes
   the benefit of tax deductions arising from equity-based compensation" (KKR), ‏"reflects the benefit of deductions … on certain expense
   items that are excluded from the underlying calculation of distributable earnings, such as equity-based compensation" (Carlyle, ‏TPG),
   ‏"reflect the benefit of tax deductions that are excluded when calculating distributable earnings (e.g., equity-based compensation" (Blue
   Owl). הרחוב = לפני התגמול, אחרי המס הנמוך שהוא יצר — ולכן הניכוי לפני מס (τ = 0), אחרת המגן נספר פעמיים */
const TB = /(?:uses?|includes?|reflects?) the (?:tax )?benefits? (?:of|from) (?:certain )?(?:tax )?(?:deductions?|expenses?)[^.]{0,200}?(?:such as|e\.g\.,?|including|arising from)\s*(?:stock|share|equity)[- ]?based compensation/;
/* בסיס המניות של המדד למניה, מהמשפט "<מדד> of $X billion ($Y/share)" (Blackstone: ‏$1.7 מיליארד, ‏$1.32 — ‏1.29 מיליארד מניות;
   Blue Owl: "$385.5 million, or $0.24 per adjusted share"). במבנה Up-C התגמול בגישור הוא של כל החברה, כולל בעלי היחידות, והמדד למניה
   מחולק על כולם — לא על מניות Class A שב־XBRL (Blue Owl: ‏699 מיליון מול כ־1.6 מיליארד). הלקוח משתמש בו רק כשהוא גדול מה־XBRL */
const NS = /(?:distributable earnings|\bde\b|(?:after-tax )?realized income|\bri\b|adjusted net income|\bani\b)(?:\s*\(\s*(?:de|ri|ani)\s*\))?(?: attributable to [a-z.,' ]{1,60}?)?(?: of| was| were)\s*\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*(million|billion)(?:,?\s*or\s*|\s*\(\s*)\$\s?(\d+\.\d+)\s*(?:\/|per\s)\s*(?:adj(?:usted)?\.?\s*|common\s*|class a\s*)?share/;
function nShares(t) {
  const m = NS.exec(t);
  if (!m) return null;
  const v = +m[1].replace(/,/g, '') * (m[2] === 'billion' ? 1e9 : 1e6), y = +m[3];
  return y > 0 ? Math.round(v / y / 1e5) * 1e5 : null;
}
function taxRate(t) {
  let m, first = null, fg = null;
  TR.lastIndex = 0;
  while ((m = TR.exec(t))) {
    const v = Math.round(+m[1] * 100) / 1e4;
    if (!(v >= 0.05 && v <= 0.4)) continue;
    const bk = t.slice(Math.max(0, m.index - 160), m.index); // רק המשפט שלו — לא תחזית שבמשפט הקודם
    if (!GUIDE.test(bk.slice(bk.lastIndexOf('. ') + 1))) { first = v; break; }
    if (fg == null) fg = v;
  }
  return first != null ? first : fg != null ? fg : impliedRate(t);
}
/* בלי הצהרה במילים — השיעור המשתמע מטבלת הגישור: ההפרשה למס ה־non-GAAP ÷ (הרווח הנקי ה־non-GAAP + ההפרשה). Broadcom: "provision for
   income taxes on non-gaap basis $ 3,118" ו־"net income on non-gaap basis $ 16,372" → ‏16.0%. אומת מול Flex, שגם מצהירה (21%): המשתמע
   20.9%–21.1% בחמש ההודעות. רק שורות בטבלה (מספר מיד אחרי התווית), באותה טבלה (עד 3,000 תווים) */
// "non-gaap tax provision on adjusted income before income taxes 76,919 … adjusted (non-gaap) net income $ 307,674" (Ciena — 20.0%)
const PL = /(?:non-gaap|adjusted) (?:provision for income taxes|income tax (?:expense|provision)|provision for taxes|income taxes)|provision for income taxes on (?:a )?non-gaap basis|non-gaap tax provision(?: on [a-z ]{0,50}?income taxes)?/g;
const NL = /(?:non-gaap|adjusted)(?: \((?:non-gaap|adjusted)\))? net (?:income|earnings)(?! per| attributable to non)(?: attributable to [a-z.,' ]{0,40}?)?|net income on (?:a )?non-gaap basis/g;
const NV = /^\s*(?:\(\w{1,2}\)\s*)*(?:\$\s*)?(\(?)((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\)?/;
function rowsOf(t, re) {
  const out = [];
  let m;
  re.lastIndex = 0;
  while ((m = re.exec(t)) && out.length < 20) { const v = NV.exec(t.slice(m.index + m[0].length, m.index + m[0].length + 30)); if (v) out.push({ i: m.index, v: (v[1] ? -1 : 1) * +v[2].replace(/,/g, '') }); }
  return out;
}
function impliedRate(t) {
  const N = rowsOf(t, NL);
  for (const p of rowsOf(t, PL)) {
    const n = N.find((x) => Math.abs(x.i - p.i) < 3000 && x.v > 0);
    if (n && p.v > 0) { const r = p.v / (n.v + p.v); if (r >= 0.05 && r <= 0.4) return Math.round(r * 1000) / 1000; }
  }
  return null;
}
/* סוף הרבעון שההודעה מדווחת עליו — התאריך הראשון אחרי "three months ended" / "quarter ended" (qe, ‏YYYY-MM-DD). הלקוח מצמיד הודעה
   לרבעון לפיו: Marvell הגישה ב־2/11/2026 הודעת מיזוג (Item 2.02 — הכנסות מקדימות לרבעון שהסתיים ב־31/10), ארוכה מהודעת התוצאות
   של הרבעון הקודם ו־93 יום אחרי סופו — עד גרסה 3 היא נבחרה כהודעה של הרבעון שהסתיים ב־1/8, וקבעה "כולל" */
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
// התאריך המאוחר ביותר שעדיין לפני ההגשה (עד 150 יום): לא "השנה שהסתיימה" הקודמת (APA), לא רבעון התחזית (Salesforce)
const QE = /(?:(?:three|thirteen|twelve|fourteen|sixteen|six|nine) (?:months|weeks)|quarter|(?:fiscal )?year|period) ended,?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d\d)/g;
const QE6 = /(?:three|thirteen|fourteen|sixteen) (?:months|weeks) ended(?: (?:six|nine|twelve|twenty-six|thirty-nine|fifty-two) (?:months|weeks) ended)?,?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?(?:\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?)?\s+(20\d\d)/g;
function qEnd(t, filed) {
  let m, best = null;
  const hi = filed || '9999', lo = filed ? new Date(Date.parse(filed) - 150 * 864e5).toISOString().slice(0, 10) : '0000';
  QE.lastIndex = 0;
  while ((m = QE.exec(t))) { const d = m[3] + '-' + String(MON[m[1]]).padStart(2, '0') + '-' + m[2].padStart(2, '0'); if (d < hi && d >= lo && (!best || d > best)) best = d; }
  return best;
}
/* הסכום בשורת התגמול בטבלת הגישור (§13.11): המספר הראשון אחרי התווית = העמודה של הרבעון. גולמי — במיליונים, באלפים או למניה;
   הלקוח מתאים את הסדר מול ה־XBRL של אותו רבעון (bufCalc). nt — השורה "net of tax" (כבר אחרי מס) */
// עד 8 מספרים מהשורה (5 רבעונים ושני מצטברים — Blackstone, ‏Carlyle, ‏Apollo): העמודה של הרבעון היא לרוב הראשונה, אבל לא תמיד — Intuit מציגה את רבעוני השנה זה לצד זה (543 521 485 … ‏1,549),
// והרבעון השלישי הוא השלישי. הלקוח בוחר את הקרוב ל־XBRL של אותו רבעון. "‎-related charges" (Palo Alto, ‏Snowflake), הערות שוליים "(2)(3)"
// "- time based 63,287" / "- other 90,715" (KKR, ‏Blue Owl — כמה שורות תגמול, הראשונה היא הרגילה). לא פיצול לפי פונקציה
// ("-research and development", Ciena) — שורה אחת היא רק חלק מהתגמול, והסכום נלקח מה־XBRL
const ROWP = /^(?:\s*(?:[-–]\s+(?!(?:cost|research|sales|selling|marketing|general|products?|services?|technology|operations|r&d)\b)[a-z][a-z -]{0,40}?(?=\s+\(?\$?\s*\d)|expenses?|costs?|-?\s*related (?:charges?|expenses?|costs?)|\(\w{1,2}\)|\d(?=\s)|,?\s*net of (?:income )?tax(?:es)?|\(?after[- ]tax\)?|[-–:*]))*/;
const NUM = /^\s*(?:\$\s*)?(\(?)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*\)?(?!\s*%)|^\s*(?:\$\s*)?[-–—](?=\s)/;
function rowVals(after) {
  let s = after.slice(0, 220).replace(ROWP, ''), m;
  const out = [];
  while (out.length < 8 && (m = NUM.exec(s))) { if (m[2]) out.push(+m[2].replace(/,/g, '')); s = s.slice(m[0].length); }
  return out;
}
// טבלת תחזית (Salesforce: "q3 fy27 gaap diluted net income per share range … stock-based compensation expense $ 1.29") — לא הרבעון שדווח
const GUIDE_T = /guidance|outlook|\brange\b|expect|forecast/g, ENDED = /(?:months|weeks|quarter|year) ended/g;

/* "total adjustments related to income from operations … adjusted (non-gaap) net income" (Ciena, ‏B-030): גישור הרווח הנקי לוקח את סך
   ההתאמות של הרווח התפעולי — כולל התגמול שבגישור ההוצאות. רק כשהשורה בתוך גישור הרווח הנקי: עד 400 תווים לפניה "gaap net income" או
   "income before income taxes" בלי יעד אחר אחריו, ועד 600 תווים אחריה רווח נקי מותאם לפני כל יעד אחר */
const CARRY = /total (?:non-gaap )?adjustments (?:related )?to (?:income from operations|operating (?:income|loss|expenses?))/g;
function carried(t) {
  let m;
  CARRY.lastIndex = 0;
  while ((m = CARRY.exec(t))) {
    const bk = t.slice(Math.max(0, m.index - 400), m.index), h = Math.max(lastOf(bk, /gaap net (?:income|earnings)|income before (?:provision for )?income taxes/g), -1);
    if (h < 0 || OTHER.test(bk.slice(h))) continue;
    const fw = t.slice(m.index + m[0].length, m.index + m[0].length + 600), a = fw.search(TGT), b = fw.search(OTHER);
    if (a >= 0 && (b < 0 || a < b)) return true;
  }
  return false;
}
/* חלק מהתגמול, עם הסכום (Comcast, ‏B-035): "net income attributable to comcast corporation includes $61 million, $46 million net of tax,
   related to certain share-based compensation expenses" — הרחוב מוציא רק אותו. בלי עדות מלאה (E/P): מוציא, והסכום (בדולרים, לפני מס)
   בשדה pp. סכום מעורב ("$123 million … of other adjustments, which includes … certain share-based compensation") — לא */
const PART = /includes? \$\s?(\d{1,3}(?:,\d{3})*(?:\.\d+)?)\s*(million|billion)(?:,\s*\$\s?\(?[\d.,]+\)?\s*(?:million|billion)\s*net of tax,?)?\s*(?:related to|of|for)\s*certain (?:stock|share|equity)[- ]based compensation/;
// אותו דבר בשורת טבלה (Emerson, ‏B-038): "integration-related stock compensation expense 9 1 4" — הרבעון הנוכחי לפי סדר השנים בכותרת
// ("2025 2026" — האחרון; ‏"2026 2025" — הראשון; הערת שוליים באמצע לא משנה), והיחידות מ־"in millions/thousands" לפני הטבלה
const PARTT = /(?:integration|acquisition)[- ]related (?:stock|share|equity)[- ]?(?:based )?compensation(?: expenses?)?((?:\s+\(?\$?\s*\d{1,3}(?:,\d{3})*(?:\.\d+)?\)?){1,4})(?=\s+[a-z])/g;
function partT(t) {
  let m;
  PARTT.lastIndex = 0;
  while ((m = PARTT.exec(t))) {
    const v = (m[1].match(/\d{1,3}(?:,\d{3})*(?:\.\d+)?/g) || []).map((x) => +x.replace(/,/g, ''));
    const bk = t.slice(Math.max(0, m.index - 300), m.index), yy = [...bk.matchAll(/\b(20\d\d) (20\d\d)\b/g)].pop();
    const un = [...t.slice(Math.max(0, m.index - 4000), m.index).matchAll(/\bin (millions|thousands|billions)\b/g)].pop();
    if (!yy || !un || !v.length) continue;
    const x = +yy[1] < +yy[2] ? v[v.length - 1] : v[0];
    if (x > 0) return [x * (un[1] === 'millions' ? 1e6 : un[1] === 'thousands' ? 1e3 : 1e9)];
  }
  return null;
}
/* ---------- גל 2 של שיטת באפט (§13.6, ‏§13.7, ‏§13.14 ו־§14א במחקר; docs/buffett-pe.md §2ב) ---------- */
// שורה בטבלה: מספרים עם מקף כאפס (כדי שהעמודות יישארו במקומן — "impairment of assets - - - 30"), סוגריים — שלילי
const CELL = /^\s*(?:\(\d\)\s*)*(?:\$\s*)?(?:(\(?)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*\)?(?!\s*%)|([-–—])(?=\s|$))/;
function cells(s, max) {
  const out = [];
  let m;
  while (out.length < (max || 8) && (m = CELL.exec(s))) { out.push(m[3] ? 0 : (m[1] ? -1 : 1) * +m[2].replace(/,/g, '')); s = s.slice(m[0].length); }
  return out;
}
// היחידות של הטבלה: "in millions" / "(dollars in thousands" — האחרון עד 6,000 תווים לפני השורה. 0 — לא ידוע
function unitsAt(t, i) {
  const u = [...t.slice(Math.max(0, i - 6000), i).matchAll(/\bin (millions|thousands|billions)\b|\((millions|thousands)\)/g)].pop();
  const w = u && (u[1] || u[2]);
  return w === 'millions' ? 1e6 : w === 'thousands' ? 1e3 : w === 'billions' ? 1e9 : 0;
}
// סדר השנים בכותרת שלפני השורה: 1 — מהחדש לישן (הרבעון הנוכחי בעמודה הראשונה), ‏-1 — מהישן לחדש, 0 — לא ידוע
function yearOrder(t, i) {
  const yy = [...t.slice(Math.max(0, i - 1500), i).matchAll(/\b(20\d\d) (20\d\d)\b/g)].pop();
  return !yy || yy[1] === yy[2] ? 0 : +yy[1] > +yy[2] ? 1 : -1;
}
/* שורות ארגון מחדש ועלויות רכישה בגישור לרווח המותאם (rx): [[סוג (1 ארגון מחדש, 2 רכישה), ...ערכים גולמיים]]. רק שורות שהיעד שלהן
   רווח נקי או רווח למניה מותאם (TGT לפני OTHER, לא בתזרים ולא בטבלת תחזית), ורק מהטבלה הראשונה כזו (אותו יעד). לא הפחתה של נכסים
   שנרכשו — באפט לא מוריד אותה (§6.6) — ולא שורת מס, תשלום או רווח */
const RA = /(?:restructuring|severance|workforce (?:reduction|realignment)|reorganization|transformation|acquisition|business combination|merger|integration|transaction|separation)[a-z ,&/-]{0,70}?(?:costs?|charges?|expenses?|items)(?:,? net)?(?: \(\d\))*(?=\s*(?:\(\d\)\s*)*(?:\$\s*)?(?:\(?\d|[-–—]\s))/g;
const RA_NOT = /amorti[sz]ation|non-operating|tax|payments?|gains?\b|proceeds|cash flows?|revenue|fair value|contingent consideration/;
function raRows(t) {
  const out = [], seen = new Set();
  let m, tg = -1, at = -1;
  RA.lastIndex = 0;
  while ((m = RA.exec(t)) && out.length < 6) {
    const lab = m[0], i = m.index;
    if (RA_NOT.test(lab) || RA_NOT.test(t.slice(Math.max(0, i - 25), i))) continue;
    const back = t.slice(Math.max(0, i - 1500), i);
    if (lastOf(back, CF) > lastOf(back, REC)) continue;
    const b6 = t.slice(Math.max(0, i - 600), i), g = lastOf(b6, GUIDE_T);
    if (g >= 0 && g > lastOf(b6, ENDED)) continue;
    const j = i + lab.length, v = cells(t.slice(j, j + 200));
    if (!v.length || v.every((x) => x === 0)) continue;
    const after = t.slice(j, j + 1500), a = after.search(TGT), b = after.search(OTHER);
    if (!(a >= 0 && (b < 0 || a < b))) continue;
    if (tg < 0) { tg = j + a; at = i; } else if (j + a !== tg) continue;
    const key = lab.replace(/\s*\(\d\)/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([/restructur|severance|workforce|reorganiz|transformation/.test(lab) ? 1 : 2, ...v]);
  }
  return out.length ? { rx: out, u: unitsAt(t, at), yo: yearOrder(t, at) } : null;
}
/* שורות תגמול נוספות באותה טבלה, אחרי השורה הרגילה (so): "equity-based compensation - market condition 88,437 …" (KKR),
   "- acquisition-related 80,652 …" / "- business combination grants 20,935 …" (Blue Owl). כל תגמול במניות הוא שכר (1998); מנוכות רק כשהן
   חוזרות (3 מתוך 8 רבעונים — אצל הלקוח), כמו ארגון מחדש */
const SO = /(?:stock|share|equity)[- ]?based compensation\s*[-–]\s*(?!time[- ]based|other\b|regular|related\b)([a-z][a-z -]{2,40}?)((?:\s+\(?\$?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\)?|\s+[-–—](?=\s)){2,8})/g;
function soRows(t, from) {
  const out = [];
  let m;
  SO.lastIndex = Math.max(0, from - 10);
  while ((m = SO.exec(t)) && out.length < 4) {
    if (m.index > from + 1500) break;
    const v = cells(m[2]);
    // לא השורה הרגילה עצמה, ולא שורה למניה (Palo Alto: "share-based compensation - … 0.64 0.52" בטבלת הרווח למניה)
    if (m.index !== from && v.some((x) => x > 0) && !v.every((x) => x === 0 || x % 1 !== 0)) out.push(v);
  }
  return out.length ? out : null;
}
/* הרווח המותאם למניה של הרבעון (ae) — "בדיקת הרחוב מול ההנהלה": כל הופעה של "non-gaap/adjusted … eps / per share … $x.xx" שאינה
   תחזית או טווח; הערך השכיח (הכותרת והטבלה חוזרות על הרבעון הנוכחי; השנה הקודמת מופיעה פעם אחת). null — אין */
const AE = /(?:diluted )?(?:non-gaap|adjusted|core)(?: \((?:non-gaap|adjusted)\))?(?: diluted)?(?: net)?(?: income| earnings)?(?: per (?:diluted |common )?share| eps)(?: attributable to [a-z.,' ]{1,40}?)?(?:,? ?-? ?\(?diluted\)?)?(?:\s*\(\d\))*\s*(?:(?:of|was|were|totaled)\s*|(?:increased|decreased|grew|rose|declined|fell) (?:\d+(?:\.\d+)?% )?to\s*)\$\s?(\(?)\s?(\d{1,3}\.\d{2})\)?(?!\s*(?:to|-|–)\s*\$?\d)(?!\s*(?:million|billion))/g;
// מנהלות השקעות: המדד שעליו הרחוב בנוי, למניה מותאמת ("ani per adjusted share $ 1.41" — KKR; ‏"distributable earnings per adjusted share" —
// Blue Owl). לא "fee-related earnings" (מדד ביניים)
const AE2 = /(?:\bani\b|\bde\b|distributable earnings|adjusted net income|(?:after-tax )?realized income|\bri\b)(?: attributable to [a-z.,' ]{1,40}?)? per (?:adjusted |diluted )?(?:class a )?(?:common )?share(?: of class a common stock)?(?:\s*\(\d\))*\s*(?:of|was|were|totaled|(?:increased|decreased|grew|rose|declined|fell) (?:\d+(?:\.\d+)?% )?to)\s*\$\s?(\(?)\s?(\d{1,3}\.\d{2})\)?(?!\s*(?:to|-|–)\s*\$?\d)/g;
// B-059: האם יש בהודעה רווח מותאם כלשהו (non-gaap / adjusted / core / ani / de / ffo). בלי — הרחוב של הרבעון = GAAP, לא Yahoo
const NA = /non-gaap|non gaap|adjusted (?:diluted )?(?:net )?(?:income|earnings|eps)|core (?:net )?(?:income|earnings|eps)|\bani\b|distributable earnings|\baffo\b|\bffo\b/;
const AF = [
  /(?:\baffo\b|adjusted funds from operations)(?:\s*\(\s*affo\s*\))?(?: attributable to [a-z.,'/ ]{1,60}?)?(?:\s*\(\d\))*(?: per (?:diluted )?(?:common )?share(?: and unit)?(?:,? ?-? ?diluted)?| per diluted share)(?:\s*\(\d\))*\s*(?:(?:of|was|:)\s*|(?:increased|decreased|grew|rose|declined|fell) (?:\d+(?:\.\d+)?% )?to\s*)?\$\s?(\(?)\s?(\d{1,3}\.\d{2})\)?(?!\s*(?:to|-|–)\s*\$?\d)(?!\d|\s*(?:million|billion))/g,
  /(?:\baffo\b|adjusted funds from operations)(?:\s*\(\s*affo\s*\))?\s*(?:increased|decreased|grew|rose|declined|fell|was)(?: [\d.]+%)?(?: to)?\s*\$\s?(\(?)\s?(\d{1,3}\.\d{2})\)? per (?:diluted )?(?:common )?share/g];
const NOGUIDE = /guidance|outlook|\brange\b|expect|forecast|at least|full[- ]year|fiscal (?:year )?20\d\d|for (?:the )?(?:year|fy)|20\d\d (?:outlook|guidance)/;
/* B-055/B-056 (בדיקת העומק r8): כל הופעה — חלון לפני (bk, ‏70 תווים) ואחרי. "gaap and non-gaap diluted eps of $0.80 and $0.87, respectively"
   (ANET, ‏EBAY, ‏BDX — "grew to $1.72 and $3.96", ‏ON — "gaap diluted earnings per share and non-gaap … $0.45 and $0.64") — המספר השני.
   "increased 9% over adjusted eps of $3.03 for the fourth quarter of fiscal 2025" (ACN) — של אשתקד, לא נספר. "excluding these items,
   non-gaap diluted eps was $1.37" (HSIC — בלי רווח השערוך) — קודם לכל השאר */
const PAIR_B = /\bgaap\b[a-z -]{0,45}\band\s+$/, PAIR_A = /^\s*and \$\s?(\(?)\s?(\d{1,3}\.\d{2})\)?/, PRIOR_B = /(?:\bover|compared (?:to|with)|versus|\bvs\.?|\bfrom)\s+$/;
const EXCL_B = /excluding (?:these|those|the|such|this) (?:items?|gains?|amounts?)[a-z ,]{0,20}$/;
// ‏AFFO: שנתי, מתחילת השנה או basic — לא הרבעון (INVH ‏"fy 2025 … affo per share increased 1.8% to $1.63", ‏EQIX ‏"basic affo per share")
const AF_SKIP = /\bfy\b|full[- ]year|year ended|twelve months|for the year|\bytd\b|year[- ]to[- ]date|\bbasic\s+$/;
/* B-070 (בדיקת העומק r10, 4/12/2026): הערך של השנה, כשהמילים אחריו ("adjusted eps of $3.31 in the current year" — MGM, הודעת רבעון 4
   2025; הרבעון עצמו, ‏$1.60, כתוב "adjusted diluted earnings per share (“adjusted eps”) of" ולא נתפס) — לא הרבעון. בלי זה 3.31 החליף את
   הרחוב של הרבעון (1.60) */
const YR_A = /^\s*(?:\(\d\)\s*)?(?:in|for) (?:the )?(?:current |full |fiscal |prior |trailing )?(?:year|twelve months|fiscal 20\d\d|20\d\d)\b(?! quarter| period)/;
function modeOf(t, res, af) {
  const cnt = new Map();
  let pri = null;
  for (const re of res) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(t))) {
      // תחזית — רק בתוך המשפט ("…to $8.10. adjusted eps (2) $ 2.09" — המשפט הקודם לא נספר)
      const bk = t.slice(Math.max(0, m.index - 70), m.index), dot = bk.lastIndexOf('. '), sen = bk.slice(dot + 1);
      if (NOGUIDE.test(sen + m[0])) continue;
      if (af ? AF_SKIP.test(sen) || /\bbasic\b/.test(m[0]) : PRIOR_B.test(bk)) continue;
      if (YR_A.test(t.slice(m.index + m[0].length, m.index + m[0].length + 40))) continue;
      let v = (m[1] ? -1 : 1) * +m[2];
      if (!af) {
        const pa = PAIR_A.exec(t.slice(m.index + m[0].length, m.index + m[0].length + 30));
        if (PAIR_B.test(bk) && pa) v = (pa[1] ? -1 : 1) * +pa[2];
        if (pri == null && EXCL_B.test(bk.slice(-60).replace(/[, ]+$/, ''))) pri = v;
      }
      cnt.set(v, (cnt.get(v) || 0) + 1);
    }
  }
  if (pri != null) return pri;
  let best = null, bn = 0;
  for (const [v, n] of cnt) if (n > bn) { best = v; bn = n; }
  return best;
}
/* השפעת רווחי ההשקעות על הרווח למניה (ig, עם סימן: רווח +) — כשהחברה מפרסמת אותה: "the net effect of the gain on equity securities of
   $99.0 billion increased … diluted net income per common share by $21.9 billion, $77.1 billion, and $6.26, respectively" (Alphabet).
   באפט: רווחי השקעות אינם רווח העסק (2017, ‏2018 ואילך; §6.7, ‏§13.14) */
const IG = /net effect of (?:the )?(gain|loss|gains|losses) on (?:[a-z ]{0,30}?)(?:equity securities|investments)(?:(?!\.\s).){0,260}?(increased|decreased)(?:(?!\.\s).){0,200}?per (?:diluted |common )*share(?:(?!\.\s).){0,80}?\$\s?(\d{1,3}\.\d{2})(?!\s*(?:million|billion))(?:,? respectively)?/;
function invGain(t) {
  const m = IG.exec(t);
  if (!m || NOGUIDE.test(t.slice(Math.max(0, m.index - 60), m.index))) return null;
  return (m[2] === 'increased' ? 1 : -1) * +m[3];
}
/* ---------- B-014 (בדיקת העומק r9, ‏§2ו.2): מגישות 20-F/40-F (ARM, ‏CHKP) — אין 10-Q ואין XBRL רבעוני; הרבעון נבנה מההודעה ב־6-K ----------
   g6 = [רווח GAAP מדולל למניה, המניות המדוללות של הרבעון, התגמול של הרבעון בדולרים] (כל אחד null כשלא נמצא). רק בהודעה מ־6-K */
// רווח GAAP מדולל למניה: "gaap fully diluted earnings per share ( eps ) was $0.12" (ARM), ‏"diluted gaap earnings per share $ 1.82" (CHKP),
// ובדוח הרווח: "net income (loss) per share attributable to ordinary shareholders basic $ 0.12 … diluted $ 0.12" / ‏"diluted earnings per share $ 1.82"
const GE = [
  /(?:diluted gaap (?:net )?(?:earnings|income)(?: \(loss\))? per (?:ordinary |common )?share|gaap (?:fully )?diluted (?:net )?(?:(?:earnings|income)(?: \(loss\))? )?(?:per (?:ordinary |common )?share|eps)(?: \(\s*eps\s*\))?)(?: (?:was|were|of))?\s*\$\s?(\(?)\s?(\d{1,3}\.\d{2})\)?/g,
  /(?:net (?:income|earnings)(?: \(loss\))? per (?:ordinary |common )?share(?: attributable to [a-z ]{1,40}?)?(?:\s+basic(?:\s+\$?\s?\(?\d{1,3}\.\d{2}\s?\)?){1,6})?\s+(?:-\s*)?diluted|diluted (?:net )?(?:earnings|income)(?: \(loss\))? per (?:ordinary |common )?share)\s*:?\s*\$\s?(\(?)\s?(\d{1,3}\.\d{2})\)?/g];
// המניות המדוללות: "number of shares used in computing diluted earnings per share 101.9" (CHKP), ‏"weighted average ordinary shares outstanding basic 1,069 … diluted 1,079" (ARM)
const GS = /(?:shares used in (?:computing|calculating|the calculation of) (?:gaap )?diluted (?:gaap )?(?:net )?(?:earnings|income)(?: \(loss\))? per (?:ordinary |common )?share|weighted[- ]average (?:number of )?(?:ordinary |common )?shares(?: outstanding)?(?:\s+(?:-\s*)?basic(?:\s+\(?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\)?){1,6})?\s+(?:-\s*)?diluted)\s*:?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)/g;
const NOTGAAP = /non-gaap|non gaap|adjusted|core/;
// הערך השכיח של הרבעון: הכותרת, דוח הרווח והגישור חוזרים על הרבעון הנוכחי; תחזית ושנה קודמת — לא נספרות. שוויון — הראשון
function mode6(t, res, conv) {
  const cnt = new Map();
  for (const re of res) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(t))) {
      const bk = t.slice(Math.max(0, m.index - 70), m.index), sen = bk.slice(bk.lastIndexOf('. ') + 1);
      if (NOGUIDE.test(sen + m[0]) || PRIOR_B.test(bk) || NOTGAAP.test(bk.slice(-25) + m[0])) continue;
      const v = conv(m, t);
      if (v == null) continue;
      const c = cnt.get(v);
      cnt.set(v, c ? { n: c.n + 1, i: c.i } : { n: 1, i: m.index });
    }
  }
  let best = null, b = null;
  for (const [v, c] of cnt) if (!b || c.n > b.n || (c.n === b.n && c.i < b.i)) { best = v; b = c; }
  return best;
}
// יחידות המניות: "(in millions, except per share amounts)" — במיליונים; ‏"(in thousands, except share and per share data)" — כמו שהן
function shUnits(t, i) {
  const u = [...t.slice(Math.max(0, i - 6000), i).matchAll(/\bin (millions|thousands|billions)\b([^)]{0,60})/g)].pop();
  if (!u) return 0;
  if (/except (?:for )?(?:number of |the )?shares?\b/.test(u[2])) return 1;
  return u[1] === 'millions' ? 1e6 : u[1] === 'thousands' ? 1e3 : 1e9;
}
/* התגמול בגישור בעמודות (ARM): "gaap results | acquisition-related expenses | share-based compensation cost (equity settled) | … | non-gaap
   results", ושורת הרווח הנקי "$130 $12 $377 $48 $20 $(21) $566". העמודה של התגמול — זו שקרובה (עד 10%) לתגמול של הרבעון בדוח התזרים
   (ref, הערך הראשון בשורה). רק בטבלה של שלושה חודשים, ורק כשהשורה מתאזנת (GAAP + ההתאמות = המותאם) */
const NIROW = /net (?:income|earnings)(?: \(loss\))?(?: attributable to [a-z ]{1,40}?)?(?=\s+\$)/g;
function colSbc(t, ref) {
  if (!(ref > 0)) return null;
  NIROW.lastIndex = 0;
  let m;
  while ((m = NIROW.exec(t))) {
    const bk = t.slice(Math.max(0, m.index - 3000), m.index), mo = [...bk.matchAll(/\b(three|six|nine|twelve|thirteen|fourteen|sixteen) (?:months|weeks) ended/g)].pop();
    if (!mo || !/three|thirteen|fourteen|sixteen/.test(mo[1]) || !/non-gaap results|non-gaap/.test(bk.slice(mo.index))) continue;
    SBC.lastIndex = 0;
    if (!SBC.test(bk.slice(mo.index))) continue;
    const v = cells(t.slice(m.index + m[0].length, m.index + m[0].length + 200), 12);
    if (v.length < 4) continue;
    const adj = v.slice(1, -1), sum = v[0] + adj.reduce((a, b) => a + b, 0);
    if (Math.abs(sum - v[v.length - 1]) > 0.01 * Math.abs(v[v.length - 1]) + 1.5) continue;
    let best = null;
    for (const x of adj) if (x > 0 && Math.abs(x / ref - 1) <= 0.1 && (best == null || Math.abs(x - ref) < Math.abs(best - ref))) best = x;
    return best != null ? { v: best, i: m.index } : null;
  }
  return null;
}
function g6Of(t, c, sbcCf) {
  const eps = mode6(t, GE, (m) => (m[1] ? -1 : 1) * +m[2]);
  const sh = mode6(t, [GS], (m, s) => { const u = shUnits(s, m.index), v = +m[1].replace(/,/g, '') * u; return u && v >= 1e6 ? v : null; });
  let sbc = null, sa = c.sa, col = null;
  if (c.ex && !c.pp) {
    if (Array.isArray(sa) && sa.length && !c.nt) {
      const u = unitsAt(t, c.saAt), yo = yearOrder(t, c.saAt), v0 = yo === -1 && sa.length % 2 === 0 ? sa[1] : sa[0];
      if (u && v0 > 0) sbc = v0 * u;
    } else if (!Array.isArray(sa) && (col = colSbc(t, sbcCf))) {
      const u = unitsAt(t, col.i);
      if (u) { sbc = col.v * u; sa = [col.v]; }
    }
  }
  return { g6: eps == null && sh == null && sbc == null ? null : [eps, sh, sbc], sa };
}

function classify(raw, filed, f6) {
  const t = raw && raw.length && /</.test(raw.slice(0, 2000)) ? text(raw) : String(raw || '').toLowerCase().replace(/\s+/g, ' ');
  // הודעת תוצאות: רבעון + רווח למניה (MRK ו־XOM לא כותבות "diluted")
  const er = ER_Q.test(t) && /diluted|earnings per (?:common )?share|\beps\b/.test(t) && /net (?:income|earnings|loss)|earnings per share|per share/.test(t);
  let nowNeg = false, futNeg = false, futPos = false, m;
  NEG.lastIndex = 0;
  while ((m = NEG.exec(t))) { if (/will\s+$/.test(t.slice(Math.max(0, m.index - 8), m.index))) futNeg = true; else nowNeg = true; }
  const hits = [];
  let sa = null, nt = 0, saAt = -1, sbcCf = null;
  SBC.lastIndex = 0;
  while ((m = SBC.exec(t)) && hits.length < 200) {
    const i = m.index, pre = t.slice(Math.max(0, i - 40), i), post = t.slice(i, i + 60);
    if (SKIP_PRE.test(pre) || SKIP_POST.test(post) || SKIP_REL.test(t.slice(i, i + 110))) { hits.push('x'); continue; }
    // B-066: המשפט של האזכור (מנקודה לנקודה) מתאר מדיניות עתידית
    { const bk = t.slice(Math.max(0, i - 700), i), d0 = bk.lastIndexOf('. '), fw = t.slice(i, i + 300), d1 = fw.indexOf('. ');
      if (d0 >= 0 && FUTP.test(bk.slice(d0 + 1) + (d1 >= 0 ? fw.slice(0, d1) : fw))) { hits.push('f'); futPos = true; continue; } }
    const back = t.slice(Math.max(0, i - 1500), i), inCf = lastOf(back, CF) > lastOf(back, REC);
    // B-014: התגמול של הרבעון בדוח התזרים (הערך הראשון) — הבקרה לעמודה בגישור בעמודות (colSbc), רק ב־6-K
    if (f6 && inCf && sbcCf == null) { const v = rowVals(t.slice(i + m[0].length, i + m[0].length + 200)); if (v.length) sbcCf = v[0]; }
    const after = t.slice(i + m[0].length, i + m[0].length + 1500), a = after.search(TGT), b = after.search(OTHER), prose = PROSE.test(after.slice(0, 60)), row = NUMROW.test(after.slice(0, 40));
    if (!prose && !inCf && a >= 0 && (b < 0 || a < b)) {
      hits.push('E');
      // הסכום — מהשורה הראשונה בגישור שיש בה מספר (לא כפול: השורה הבאה היא לרוב של תקופה אחרת או של תחזית)
      if (sa == null) {
        const b6 = t.slice(Math.max(0, i - 600), i), g = lastOf(b6, GUIDE_T);
        const v = g >= 0 && g > lastOf(b6, ENDED) ? [] : rowVals(after).filter((x) => x > 0);
        if (v.length) { sa = v; saAt = i; nt = /^[^0-9]{0,30}(?:net of (?:income )?tax|after[- ]tax)/.test(after) ? 1 : 0; }
      }
      continue;
    }
    // במילים: "non-GAAP net income / results / measures … exclude … stock-based compensation" — באותו משפט, לא על EBITDA בלבד (UBER, ‏IBM).
    // המשפט כולו: בלי תחילת משפט בטווח — לא נספר (APP 4Q25: הגדרה ארוכה של Adjusted EBITDA, שהחיתוך שלה השאיר רק "net income adjusted … excluding")
    const b700 = t.slice(Math.max(0, i - 700), i), dot = b700.lastIndexOf('. '), s = dot >= 0 ? b700.slice(dot + 1) : '';
    if (!row && s && /non-gaap|adjusted/.test(s) && /exclud/.test(s) && !/ebitda|number of shares|share count|weighted[- ]average shares/.test(s) && /net income|per share|\beps\b|earnings|results|measures|guidance/.test(s)) { hits.push('P'); continue; }
    // גישור בשרשרת (Ciena): התגמול בגישור ההוצאות התפעוליות, והסך שלהן עובר לגישור הרווח הנקי — ראו CARRY
    const mo = !prose && !inCf && b >= 0 && (a < 0 || b < a) ? after.slice(b).match(OTHER) : null;
    hits.push(mo && /operating (?:income|expenses?|profit)|gross (?:profit|margin)/.test(mo[0]) && !/ebitda|segment|cash|tax/.test(mo[0]) ? 'o' : inCf ? 'c' : '-');
  }
  const carry = hits.includes('o') && carried(t);
  const full = hits.some((h) => h === 'E' || h === 'P') || carry, p1 = !full && !nowNeg ? PART.exec(t) : null;
  const pt = !full && !nowNeg && !p1 ? partT(t) : null, pm = p1 || pt;
  if (p1) { sa = [+p1[1].replace(/,/g, '') * (p1[2] === 'billion' ? 1e9 : 1e6)]; nt = 0; } else if (pt) { sa = pt; nt = 0; }
  const ex = !nowNeg && (full || !!pm);
  const ra = raRows(t), so = ex && saAt >= 0 && !pm ? soRows(t, saAt) : null;
  const out = { rx: ra ? ra.rx : null, u: ra ? ra.u : 0, yo: ra ? ra.yo : 0, so, ae: modeOf(t, [AE, AE2]), af: modeOf(t, AF, true), ig: invGain(t), na: NA.test(t) ? 1 : 0,
    ex, fut: ex ? !futNeg : futPos, er, n: t.length, h: (nowNeg ? 'N' : futNeg ? 'F' : '') + hits.join('').slice(0, 40), tr: taxRate(t), pp: pm ? 1 : 0, tb: ex && TB.test(t) ? 1 : 0, ns: ex ? nShares(t) : null, sa: ex ? sa : null, nt: ex && sa != null ? nt : 0, qe: qEnd(t, filed), k: hits.length };
  if (f6) {
    /* 6-K: הודעת תוצאות רק עם סוף רבעון, רווח מותאם כלשהו (na) ורווח GAAP למניה — ARM מגישה ב־6-K גם את דוח הביניים (בלי non-GAAP,
       ומזכיר את התגמול פי 5 מההודעה) ואת הדוח השנתי; בלי הכלל הזה sbcRel היה בוחר בהם */
    const g = g6Of(t, { ex, pp: pm ? 1 : 0, sa: out.sa, nt: out.nt, saAt }, sbcCf);
    out.g6 = g.g6;
    if (ex && g.sa) out.sa = g.sa;
    // סוף הרבעון בכותרת של שתי תקופות: "three months ended nine months ended september 30, september 30, 2025 2024" (CHKP)
    if (!out.qe) { QE6.lastIndex = 0; const q = QE6.exec(t); if (q) { const d = q[3] + '-' + String(MON[q[1]]).padStart(2, '0') + '-' + q[2].padStart(2, '0'); if (!filed || (d < filed && Date.parse(filed) - Date.parse(d) <= 150 * 864e5)) out.qe = d; } }
    // דוחות כספיים מתויגים (התצוגה של ה־XBRL: "http://fasb.org/us-gaap/…" — CHKP ‏2/12/2025, תשעה חודשים) — לא הודעה לעיתונות
    out.er = er && !!out.qe && out.na === 1 && !!g.g6 && g.g6[0] != null && !/fasb\.org\/us-gaap/.test(t);
  }
  return out;
}

/* B-014: מגישה 20-F/40-F (הדוח השנתי האחרון) — ההודעות ב־6-K, בלי סימון Item. ‏6-K מכיל גם דוחות ביניים, הודעות על אסיפות ורכישות —
   כולם נקראים (המסווג מסמן רק הודעת תוצאות), ולכן עד MAX6 (ARM ‏18 ו־CHKP ‏17 ב־15 חודשים — 4 עד 6 רבעונים) */
const MAX6 = 30;
const fpi = (r) => { for (let i = 0; i < r.form.length; i++) { if (/^(?:20-F|40-F)$/.test(r.form[i])) return true; if (/^10-K$/.test(r.form[i])) return false; } return false; };
function pick(sub, now) {
  const r = sub && sub.filings && sub.filings.recent;
  if (!r || !r.form) return [];
  const lim = new Date((now || Date.now()) - DAYS * 864e5).toISOString().slice(0, 10), out = [], f6 = fpi(r), mx = f6 ? MAX6 : MAX;
  for (let i = 0; i < r.form.length && out.length < mx; i++) {
    if (r.filingDate[i] < lim) continue;
    if (f6 && r.form[i] === '6-K') { out.push({ acc: r.accessionNumber[i], filed: r.filingDate[i], doc: r.primaryDocument[i], f6: 1 }); continue; }
    if (!/^8-K/.test(r.form[i]) || !/2\.02/.test(r.items[i] || '')) continue;
    out.push({ acc: r.accessionNumber[i], filed: r.filingDate[i], doc: r.primaryDocument[i] });
  }
  return out;
}

async function readOne(cik, k, getText) {
  const base = 'https://www.sec.gov/Archives/edgar/data/' + (+cik) + '/' + k.acc.replace(/-/g, '') + '/';
  let idx;
  try { idx = JSON.parse(await getText(base + 'index.json')); } catch (e) { return /http_404/.test(String(e && e.message)) ? { filed: k.filed, er: false, ex: false, fut: false, h: '404', sv: SV } : null; }
  let names = SECPR.exhibits(idx, k.doc).slice(0, 2);
  if (!names.length && k.doc) names = [k.doc];
  let t = '';
  for (const nm of names) {
    try { t += ' ' + text(await getText(base + nm)); } catch (e) { if (!/http_404/.test(String(e && e.message))) return null; }
  }
  const c = classify(t, k.filed, k.f6);
  return { filed: k.filed, er: c.er, ex: c.ex, fut: c.fut, n: c.n, h: c.h, tr: c.tr, pp: c.pp, tb: c.tb, ns: c.ns, sa: c.sa, nt: c.nt, qe: c.qe, k: c.k, rx: c.rx, u: c.u, yo: c.yo, so: c.so, ae: c.ae, af: c.af, ig: c.ig, na: c.na,
    g6: k.f6 ? c.g6 || null : undefined, sv: SV };
}

/* לתשובה: [[תאריך הגשה, ex, fut, אורך, tr, sa, nt, qe, k — כמה אזכורים של התגמול, tb, ns, pp, rx, u, yo, so, ae, af, ig (גל 2, r[12..18]), na (r[19]),
   g6 (B-014, r[20] — רק בהודעה מ־6-K)], …] — רק הודעות תוצאות, מהישנה לחדשה. כמה הודעות לאותו רבעון (הודעה מקדימה,
   עדכון תחזית) — הלקוח בוחר את הארוכה, ההודעה המלאה. רשומה מגרסת מסווג קודמת — נשלחת עד שעבודת הרקע קוראת אותה מחדש (fillSx),
   כדי שהחלפת גרסה לא תשאיר את כל החברות בלי מדיניות לכמה שעות (בלי tr ו־sa — null) */
const forClient = (sx) => Object.values(sx || {}).filter((r) => r && r.er && r.sv > 0).sort((a, b) => (a.filed < b.filed ? -1 : 1))
  .map((r) => [r.filed, r.ex ? 1 : 0, r.fut ? 1 : 0, r.n || 0, r.tr > 0 ? r.tr : null, Array.isArray(r.sa) && r.sa.length ? r.sa : null, r.nt ? 1 : 0, r.qe || null, r.k || 0, r.tb ? 1 : 0, r.ns > 0 ? r.ns : null, r.pp ? 1 : 0,
    r.rx || null, r.u || 0, r.yo || 0, r.so || null, r.ae != null ? r.ae : null, r.af != null ? r.af : null, r.ig != null ? r.ig : null, r.na != null ? r.na : null,
    ...(Array.isArray(r.g6) ? [r.g6] : [])]);

module.exports = { classify, pick, readOne, forClient, text, SV, MAX, MAX6 };

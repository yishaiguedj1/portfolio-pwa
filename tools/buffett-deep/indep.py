#!/usr/bin/env python3
"""בדיקת העומק של מכפיל באפט — המימוש העצמאי (שכבה 3, docs/buffett-pe-audit.md).

נכתב מההגדרה ב־docs/buffett-pe.md בלבד, בלי שורת קוד משותפת עם analysis.js: שפה אחרת, מבנה אחר. קורא את אותם צילומים של
השרתון (snap/<SYM>.json — הקלט הגולמי, לפני prep) ומחשב לכל חברה: 4 הרבעונים, רחוב, GAAP, תגמול אחרי מס, המדיניות לכל רבעון,
הניכוי, רווח באפט, הצפוי, וארבעת המכפילים. ההשוואה ל־model.js (הפלט של analysis.js) — compare.py.

ההגדרה (docs/buffett-pe.md §1–2, §5):
- 4 הרבעונים האחרונים ברשימת הרבעונים של החברה, רצופים (75–105 או 110–120 יום ביניהם), והאחרון = סוף "עכשיו" (±5 ימים).
  "עכשיו" = 12 החודשים האחרונים כשהרבעון האחרון אחרי סוף השנה האחרונה ו־4 הרבעונים רצופים; אחרת — סוף השנה האחרונה.
- רחוב = epsActual של Yahoo לרבעון (התאמה ±20 יום). GAAP = EPS מדולל של הרבעון. תגמול אחרי מס = SBC × (1−t) ÷ מניות הרבעון.
- t = מס ÷ רווח לפני מס של 12 החודשים, חסום ל־[0.10, 0.35]; רווח לפני מס לא חיובי או חסר → 0.21.
- המדיניות לרבעון שהסתיים ב־e: ההודעות (sbcX) שהוגשו 1–100 יום אחרי e — הארוכה קובעת; אין — הקרובה ל־e+45.
- הניכוי: pol=0 → 0; הסדרה של Yahoo = GAAP ב־3 מ־4 (|רחוב−GAAP| ≤ max(0.02, 2%)) → 0; pol=1 → כל התגמול; לא ידוע →
  clamp(רחוב−GAAP, 0, תגמול).
- null: מטבע מחיר ≠ מטבע דוחות; פחות מ־4 רבעונים; חסר רחוב/GAAP/מניות; יחס רחוב/GAAP מעל 8 (או מתחת ל־1/8) בסימנים זהים.
- הצפוי: הבסיס = מחיר Yahoo ÷ fpe (אחרת ממוצע +1y). שיעור התגמול = SBC ÷ הכנסות של 12 החודשים; התגמול הצפוי = שיעור × הכנסות
  +1y (אחרת הכנסות 12 החודשים); החלק = הניכוי ÷ התגמול אחרי מס ברבעונים שבהם pol≠0 (אין כאלה: 1 אם fut, אחרת 0); fut=false
  בהודעה האחרונה → 0; מחולק במניות הרבעון האחרון.
- המכפילים על המחיר החי; המכפיל הצפוי של Yahoo עובר למחיר החי דרך אותו בסיס (יחס בין חצי לפי 2).
שימוש: python3 tools/buffett-deep/indep.py <snap-dir> <out.jsonl> [--px 1.05]
"""
import json
import re
import math
import os
import sys
from datetime import date

DAY = 1.0


def d(s):
    y, m, dd = (int(x) for x in s[:10].split('-'))
    # יום שלא קיים בחודש (המסווג: ‏MNST ‏"2025-06-31", ‏B-060) — מתגלגל קדימה, כמו Date.parse
    return date.fromordinal(date(y, m, 1).toordinal() + dd - 1)


def days(a, b):
    return (d(b) - d(a)).days


def fin(x):
    return x is not None and isinstance(x, (int, float)) and math.isfinite(x)


def consecutive(qs):
    for a, b in zip(qs, qs[1:]):
        g = days(a, b)
        if not (75 <= g <= 105 or 110 <= g <= 120):
            return False
    return True


def ttm(snap, key, qi):
    """12 החודשים עד הרבעון qi: הערך המחושב בשרתון (T) כשקיים, אחרת סכום 4 רבעונים רצופים."""
    T = snap.get('T') or {}
    if T.get(key) is not None:
        return T[key]
    Q = (snap.get('Q') or {}).get(key) or []
    if qi < 3:
        return None
    vals = Q[qi - 3:qi + 1]
    if len(vals) < 4 or any(v is None for v in vals):
        return None
    if not consecutive(snap['q'][qi - 3:qi + 1]):
        return None
    return sum(vals)


def med(xs):
    s = sorted(xs)
    n = len(s)
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2


def in_win(r, e):
    """ההודעה שייכת לרבעון: הוגשה 1–100 יום אחרי סופו, ואין בה סוף רבעון אחר (r[7] רחוק מ־e ביותר מ־10 ימים)."""
    qe = f_(r, 7)
    return 0 < days(e, r[0]) <= 100 and not (qe and abs(days(qe, e)) > 10)


def rel_of(sbcx, e):
    """איזו הודעה שייכת לרבעון (§2א, "איזו הודעה שייכת לרבעון"): מהחלון — הכי הרבה אזכורים (r[8]), בשוויון הארוכה (r[3]);
    אין בחלון — הקרובה ל־e+45."""
    if not sbcx:
        return None
    win = [r for r in sbcx if in_win(r, e)]
    if win:
        best = win[0]
        for r in win[1:]:
            if ((f_(r, 8) or 0), (f_(r, 3) or 0)) > ((f_(best, 8) or 0), (f_(best, 3) or 0)):
                best = r
        return best
    tgt = d(e).toordinal() + 45
    best = sbcx[0]
    for r in sbcx[1:]:
        if abs(d(r[0]).toordinal() - tgt) < abs(d(best[0]).toordinal() - tgt):
            best = r
    return best


def own_rel(sbcx, e):
    """ההודעה של הרבעון עצמו בלבד (גל 2: "רק הודעה של הרבעון עצמו") — כמו rel_of, בלי הנפילה ל־45 יום."""
    r = rel_of(sbcx, e)
    return r if r is not None and in_win(r, e) else None


def f_(r, k):
    return r[k] if r is not None and len(r) > k else None


TAU_LO, TAU_HI = 0.10, 0.30


def tau_ok(x):
    return fin(x) and TAU_LO <= x <= TAU_HI


def tr_val(x):
    """השיעור בהודעה — שבר או אחוז (מנורמל לשבר)."""
    if not fin(x):
        return None
    return x / 100 if x > 1 else x


def xbrl_sbc(snap, i):
    """הסכום מה־XBRL לרבעון i, כשאין שורה (§2א): Allocated (אלא אם קטן מחצי מהתזרים) → תזרים → APIC → Q.sbc."""
    e = snap['q'][i]
    bx = (snap.get('bx') or {}).get(e) or []
    al, cf, ap = (bx + [None] * 3)[:3]
    if fin(al) and al > 0 and not (fin(cf) and cf > 0 and al < 0.5 * cf):
        return al, 'al'
    if fin(cf) and cf > 0:
        return cf, 'cf'
    if fin(ap) and ap > 0:
        return ap, 'ap'
    q = (snap.get('Q') or {}).get('sbc') or []
    v = q[i] if i < len(q) else None
    return (v, 'q') if fin(v) and v > 0 else (0.0, None)


def ref_of(snap, j):
    """ה־XBRL שמולו נבחרים העמודה וסדר הגודל: הגדול מבין Allocated והתזרים; בלי רשומת bx לרבעון — Q.sbc."""
    if j < 0:
        return 0.0
    bx = (snap.get('bx') or {}).get(snap['q'][j])
    if bx:
        return max([v for v in bx[:2] if fin(v) and v > 0] or [0.0])
    q = ((snap.get('Q') or {}).get('sbc') or [None] * (j + 1))[j]
    return q if fin(q) and q > 0 else 0.0


def near(a, b, tol):
    return a > 0 and b > 0 and abs(a / b - 1) <= tol


def col_of(snap, sbcx, i, rel, vs):
    """העמודה של הרבעון בשורה של כמה רבעונים (§2א, sbcCol): הערך, או None כשהמבנה לא קובע."""
    prev = rel_of(sbcx, snap['q'][i - 1]) if i > 0 else None
    pv = [v for v in prev[5] if v > 0] if prev is not None and prev[0] != rel[0] and isinstance(f_(prev, 5), list) else None
    # 1. תזוזה מול השורה של הרבעון הקודם — 5 רבעונים בשורה, לפחות 3 מ־4 זהים (0.5%), ברוב
    if pv and len(vs) >= 5 and len(pv) >= 5:
        old = sum(1 for j in range(4) if near(vs[j], pv[j + 1], 0.005))
        new = sum(1 for j in range(4) if near(vs[j + 1], pv[j], 0.005))
        if old >= 3 and old > new:
            return vs[4]
        if new >= 3 and new > old:
            return vs[0]
    # 2. עמודת מצטבר: סכום של 2–4 עמודות רצופות לפניה
    dec = any(v != int(v) for v in vs)
    r0, r1 = ref_of(snap, i), ref_of(snap, i - 1) if i > 0 else 0.0
    for k in range(2, len(vs)):
        for j in range(k - 1, 0, -1):
            for n in range(2, min(4, j + 1) + 1):
                a = j - n + 1
                if abs(vs[k] - sum(vs[a:j + 1])) > 0.002 * vs[k] + (0.15 if dec else 0):
                    continue
                if (a == 0 and j == k - 1) or not (r0 > 0 and r1 > 0):
                    return vs[j]
                g = math.log(r0 / r1)
                e_old = abs(math.log(vs[j] / vs[j - 1]) - g)
                e_new = abs(math.log(vs[a] / vs[a + 1]) - g)
                return vs[a] if e_new < e_old else vs[j]
    return None


def sbc_amt(snap, sbcx, i, rel, t):
    """הסכום לרבעון (§2א, sbcAmt): {v, s, ci, m, n} — s: pp (חלקי), pr (השורה בגישור), al/cf/ap/q (XBRL)."""
    sh = ((snap.get('Q') or {}).get('sh') or [None] * (i + 1))[i]
    vs0 = f_(rel, 5)
    if rel is not None and f_(rel, 11) and isinstance(vs0, list) and vs0 and vs0[0] > 0:
        return {'v': float(vs0[0]), 's': 'pp'}
    ref = ref_of(snap, i)
    if rel is not None and isinstance(vs0, list) and ref > 0:
        allv = [v for v in vs0 if v > 0]
        vs = list(allv)
        one = col_of(snap, sbcx, i, rel, vs)
        if one is not None:
            vs = [one]
        nt = bool(f_(rel, 6))

        def fit(v0, R):
            for m in (1e6, 1e3, 1.0, sh if v0 != int(v0) and fin(sh) and sh > 0 else 0):
                if not m:
                    continue
                mm = m / (1 - t) if nt else m   # "net of tax" — מחזירים לפני מס; הניכוי מכפיל שוב ב־(1−τ)
                v = v0 * mm
                if 0.4 <= v / R <= 1.6:
                    return v, mm
            return None
        pick = None
        r4 = ref_of(snap, i - 4) if i >= 4 else 0.0
        fa = fit(vs[0], ref) if vs else None
        fb = fit(vs[1], ref) if len(vs) > 1 else None
        # 3. שנה קודמת ראשונה: הראשונה = ה־XBRL של לפני שנה (1%), השנייה = הרבעון (1%), והראשונה לא = הרבעון
        if fa and fb and r4 > 0 and abs(fa[0] / r4 - 1) <= 0.01 and abs(fb[0] / ref - 1) <= 0.01 and abs(fa[0] / ref - 1) > 0.01:
            pick = (fb, vs[1])
        else:
            for v0 in vs:
                ft = fit(v0, ref)
                if ft:
                    pick = (ft, v0)
                    break
        if pick:
            (v, mm), c = pick
            return {'v': v, 's': 'pr', 'ci': allv.index(c), 'm': mm, 'n': len(vs0)}
    # B-058 (§2ד.1, וההבהרות ב־§2ה): "מוציא" ואין שום תגמול ב־XBRL — הסכום מהשורה בגישור (כפי שהודפסה): העמודה הראשונה, או השנייה
    # כשהשנים מהישן לחדש (r[14] ‏−1) ומספר העמודות זוגי; סדר הגודל — היחידות שבטבלה (r[13]) או מיליונים/אלפים/יחידות, ובכל מקרה רק
    # כשהתגמול 0.1%–30% מההכנסות של הרבעון
    bxi = (snap.get('bx') or {}).get(snap['q'][i]) or []
    no_ap = not (len(bxi) > 2 and fin(bxi[2]) and bxi[2] > 0)      # "אין שום תג": גם לא APIC
    if rel is not None and rel[1] and not ref > 0 and no_ap and isinstance(vs0, list) and vs0:
        ix = 1 if f_(rel, 14) == -1 and len(vs0) % 2 == 0 else 0
        c = vs0[ix] if ix < len(vs0) else None
        u = f_(rel, 13)
        rev = ((snap.get('Q') or {}).get('rev') or [None] * (i + 1))[i]
        if fin(c) and c > 0 and fin(rev) and rev > 0:
            for m in ([u] if fin(u) and u else [1e6, 1e3, 1.0]):
                mm = m / (1 - t) if f_(rel, 6) else m
                if 0.001 <= c * mm / rev <= 0.30:
                    return {'v': c * mm, 's': 'pr', 'ci': ix, 'm': mm, 'n': len(vs0)}
    v, src = xbrl_sbc(snap, i)
    return {'v': v, 's': src}


def row_val(snap, i, rel, am, row):
    """ערך של שורה נוספת באותה הודעה (ארגון מחדש / תגמול נוסף) ברבעון i, בדולרים (§2ב, "העמודה וסדר הגודל")."""
    sh = ((snap.get('Q') or {}).get('sh') or [None] * (i + 1))[i]
    same = am is not None and am.get('ci') is not None and am['ci'] >= 0 and am.get('n') == len(row)
    ix = am['ci'] if same else (1 if f_(rel, 14) == -1 and len(row) % 2 == 0 else 0)
    if ix >= len(row) or row[ix] is None:
        return None
    x = row[ix]
    if same:
        return x * am['m']
    nz = [v for v in row if v != 0]
    u = f_(rel, 13) or 0
    if not u and any(v != int(v) for v in nz):
        return x * sh if all(v != int(v) and abs(v) < 20 for v in nz) and fin(sh) and sh > 0 else None
    m = u or (am['m'] if am is not None and not f_(rel, 6) and am.get('m') in (1e6, 1e3, 1.0) else 0)
    return x * m if m else None


def ra_q(snap, sbcx, j):
    """ארגון מחדש ורכישות ברבעון j (לפני מס). None — אין הודעה של הרבעון או שאין סדר גודל."""
    e = snap['q'][j]
    rel = rel_of(sbcx, e)
    if rel is None or not in_win(rel, e):
        return None
    rx = f_(rel, 12)
    if not isinstance(rx, list):
        return 0.0
    am = sbc_amt(snap, sbcx, j, rel, 0.21)
    tot, anyv = 0.0, False
    for row in rx:
        v = row_val(snap, j, rel, am if am['s'] == 'pr' else None, row[1:])
        if v is not None:
            tot += v
            anyv = True
    return tot if anyv else None


def so_q(snap, j, rel, am):
    """שורות תגמול נוספות ברבעון — רק באותה פריסה כמו שורת התגמול."""
    so = f_(rel, 15)
    if not isinstance(so, list) or am['s'] != 'pr' or am.get('ci') is None:
        return 0.0
    tot = 0.0
    for row in so:
        if len(row) == am['n']:
            v = row_val(snap, j, rel, am, row)
            if v is not None and v > 0:
                tot += v
    return tot


def wave2(snap, sbcx, L):
    """"חוזר" = חיובי ב־3 לפחות מ־8 הרבעונים האחרונים (שיש להם ערך); ארגון מחדש — ממוצע 12 הרבעונים שיש להם הודעה."""
    qs = snap['q']
    ra, so = [], []
    for j in range(max(0, L - 11), L + 1):
        v = ra_q(snap, sbcx, j)
        if v is not None:
            ra.append((j, v))
        rel = rel_of(sbcx, qs[j])
        if rel is not None and in_win(rel, qs[j]):
            so.append((j, so_q(snap, j, rel, sbc_amt(snap, sbcx, j, rel, 0.21))))
    rec = lambda a: sum(1 for j, v in a if j > L - 8 and v > 0) >= 3
    avg = max(0.0, sum(v for _, v in ra) / len(ra)) if ra else 0.0
    return {'avg': avg, 'ra_rec': rec(ra) and avg > 0, 'so_rec': rec(so)}


def x_tau(snap, annual, L, fy):
    """שיעור ה־XBRL: מס ÷ רווח לפני מס, 12 חודשים ואחר כך השנה האחרונה — רק בתחום."""
    A = snap.get('A') or {}
    p = t = None
    # B-065 (§2ו.1): בלי שורת רווח לפני מס — רווח נקי + מס
    def pt(v, ni, tx):
        return v if fin(v) else (ni + tx if fin(ni) and fin(tx) else None)
    last = lambda k: (A.get(k) or [None])[-1]
    if annual:
        p, t = pt(last('pretax'), last('ni'), last('tax')), last('tax')
    else:
        p, t = pt(ttm(snap, 'pretax', L), ttm(snap, 'ni', L), ttm(snap, 'tax', L)), ttm(snap, 'tax', L)
    # השנה האחרונה — רק כשאין 12 חודשים (רווח לפני מס לא חיובי או מס חסר), לא כשהשיעור מחוץ לתחום
    if not (fin(p) and p > 0 and fin(t)) and fy:
        p, t = pt(last('pretax'), last('ni'), last('tax')), last('tax')
    return t / p if fin(p) and p > 0 and fin(t) and tau_ok(t / p) else None


def mega(snap, L):
    """מענק חריג (§2ו.4): 16 רבעונים רצופים, לכל אחד הגדול מבין Allocated והתזרים (ואחרת Q.sbc). 4 האחרונים ≥ פי 5 מהממוצע
    השנתי של 12 שלפניהם → היחס בין ממוצע 12 האחרונים (סכום ÷ 3) לבין 4 האחרונים. None — אין מענק חריג."""
    if L < 15 or not consecutive(snap['q'][L - 15:L + 1]):
        return None
    Qs = (snap.get('Q') or {}).get('sbc') or []
    a = []
    for j in range(L - 15, L + 1):
        bx = (snap.get('bx') or {}).get(snap['q'][j]) or []
        v = max([x for x in bx[:2] if fin(x) and x > 0] or [0.0])
        if not v > 0:
            v = Qs[j] if j < len(Qs) and fin(Qs[j]) and Qs[j] > 0 else 0.0
        if not v > 0:
            return None
        a.append(v)
    s4, p3 = sum(a[12:]), sum(a[:12]) / 3
    return {'k': sum(a[4:]) / 3 / s4, 'full': s4, 'avg': sum(a[4:]) / 3} if p3 > 0 and s4 >= 5 * p3 else None


def tau_of(snap, sbcx, rel, e, xt):
    """שרשרת המס לרבעון (§2א, bufTau): ריט → tb → ההודעה (או הקרובה עד 400 יום) → XBRL → 21%."""
    if snap.get('_reit'):
        return 0.0, 'reit'
    at = d(e).toordinal() + 45
    dist = lambda r: abs(d(r[0]).toordinal() - at)
    if f_(rel, 9) or any(f_(r, 9) and dist(r) <= 400 for r in sbcx):
        return 0.0, 'tb'
    x = tr_val(f_(rel, 4))
    if tau_ok(x):
        return x, 'pr'
    near = sorted((r for r in sbcx if tau_ok(tr_val(f_(r, 4))) and dist(r) <= 400), key=dist)
    if near:
        return tr_val(near[0][4]), 'pr'
    if xt is not None:
        return xt, 'x'
    return 0.21, 'd'


SPLITS = (2, 3, 4, 5, 10, 20)


def nep(snap, out, annual, L):
    """גל 4 — מכפיל באפט נורמלי (§2ד): שולי הרווח לפני מס המנורמלים × הכנסות 12 החודשים × (1−τ) ÷ מניות."""
    if out.get('reit'):
        return {'why': 'reit'}
    A = snap.get('A') or {}
    fy = snap.get('fy') or []
    bxf = (snap.get('bx') or {}).get('fy') or []
    yrs = []
    for k, e in list(enumerate(fy))[-7:]:   # 7 השנים האחרונות, ומהן אלה שיש להן הכנסות ורווח לפני מס
        rev = (A.get('rev') or [None] * len(fy))[k] if A.get('rev') else None
        pt = (A.get('pretax') or [None] * len(fy))[k] if A.get('pretax') else None
        if not fin(pt):
            ni = (A.get('ni') or [None] * len(fy))[k] if A.get('ni') else None
            tx = (A.get('tax') or [None] * len(fy))[k] if A.get('tax') else None
            pt = ni + tx if fin(ni) and fin(tx) else None
        if not (fin(rev) and rev > 0 and fin(pt)):
            continue
        row = next((x for x in bxf if abs(days(x[0], e)) <= 5), None) or []
        row = row + [None] * (5 - len(row))
        amz = row[1] if fin(row[1]) and row[1] > 0 else 0.0
        # רווחי השקעות: ני"ע הוניים, אחר כך שלא מומשו (Amazon/Rivian), אחר כך השקעות בכלל
        ig = next((v for v in (row[2], row[4], row[3]) if fin(v)), 0.0)
        yrs.append((e, (pt - ig + amz) / rev))
    if len(yrs) < 5:
        return {'why': 'young', 'n': len(yrs)}
    ms = [m for _, m in yrs]
    m7 = med(ms)
    if not m7 > 0:
        return {'why': 'neg', 'm': m7}  # החציון השלילי — לתצוגה בגיליון (§2ה)
    cyc = False
    for k, m in enumerate(ms):
        pk = max(ms[:k]) if k else None
        if m <= 0 or (pk is not None and pk > 0 and m < 0.75 * pk and pk - m >= 0.02):
            cyc = True
    last3 = ms[-3:]
    tr = not cyc and all(m >= m7 for m in last3)
    m = med(last3) if tr else m7
    rev12 = (A.get('rev') or [None])[-1] if annual else ttm(snap, 'rev', L)
    sh = snap['Q']['sh'][L]
    if not (fin(rev12) and rev12 > 0 and fin(sh) and sh > 0):
        return None
    return {'eps': m * rev12 * (1 - out['tl']) / sh, 'm': m, 'm7': m7, 'tr': tr}


def k6_snap(snap):
    """B-014 (§2ו.2) — מגישת 20-F/40-F: אין 4 רבעונים ב־XBRL, ולכן הרבעונים מההודעות ב־6-K (r[20] = [GAAP מדולל למניה, מניות
    מדוללות, תגמול בדולרים]). מימוש עצמאי מההגדרה: 4 הרבעונים האחרונים של Yahoo; לכל אחד — ההודעה של הרבעון עצמו (rel_of בחלון)
    עם r[20] ורווח GAAP; המניות מההודעה, ואם אין או שהיחס למדוללות של השנה האחרונה מחוץ ל־0.5–2 — השנתיות; "מוציא" בלי סכום —
    אין; ההודעה האחרונה עם r[20] לא יותר מ־10 ימים אחרי הרבעון האחרון של Yahoo. τ — מההודעה, אחרת 21% (בלי הדוחות). None — אין."""
    sbcx = snap.get('sbcX') or []
    if not any(isinstance(f_(r, 20), list) for r in sbcx):
        return None
    hs = sorted((h for h in (snap.get('hist') or []) if h and h.get('q') and fin(h.get('a'))), key=lambda h: h['q'])[-4:]
    if len(hs) < 4:
        return None
    qs = [h['q'] for h in hs]
    qe = sorted(f_(r, 7) for r in sbcx if isinstance(f_(r, 20), list) and f_(r, 7))
    if not qe or days(qs[3], qe[-1]) > 10:
        return None
    sha = [v for v in ((snap.get('A') or {}).get('sh') or []) if fin(v) and v > 0]
    sha = sha[-1] if sha else None
    eps, sh, sbc = [], [], []
    for e in qs:
        r = own_rel(sbcx, e)
        g6 = f_(r, 20)
        if not isinstance(g6, list) or not fin(g6[0]):
            return None
        s1 = g6[1] if fin(g6[1]) and g6[1] > 0 and not (sha and not 0.5 <= g6[1] / sha <= 2) else sha
        if not (fin(s1) and s1 > 0) or (r[1] and not (fin(g6[2]) and g6[2] > 0)):
            return None
        eps.append(g6[0])
        sh.append(s1)
        sbc.append(g6[2] if fin(g6[2]) and g6[2] > 0 else None)
    if not consecutive(qs):
        return None
    fy = snap.get('fy') or []
    if not fy or not qs[3] > fy[-1]:
        return None
    v = dict(snap)
    v.update({'q': qs, 'Q': {'eps': eps, 'sh': sh, 'sbc': sbc}, 'bx': None, 'T': None, '_k6': True})
    return v


def compute(snap, pxk=None):
    if not snap.get('_k6'):
        out = compute0(snap, pxk)
        if out.get('why') in ('q<4', 'no-period', 'last-q-not-now', 'q-gap'):
            v = k6_snap(snap)
            if v is not None:
                o6 = compute0(v, pxk)
                o6['k6'] = True
                # האריח "מכפיל" (רגיל) — מהחברה עצמה (השנה האחרונה), לא מהרבעונים שנבנו
                if 'tiles' in o6:
                    o6['tiles']['pe'] = out.get('tiles', {}).get('pe') if 'tiles' in out else pe_annual(snap, o6.get('px'))
                return o6
        return out
    return compute0(snap, pxk)


def pe_annual(snap, px):
    e = ((snap.get('A') or {}).get('eps') or [None])[-1]
    return px / e if fin(px) and fin(e) and e > 0 else None


def compute0(snap, pxk=None):
    sym = snap.get('sym')
    out = {'sym': sym}
    # ריט: SIC 6798 או שם הענף (R.E.I.T / REIT)
    snap['_reit'] = str(snap.get('sic') or '') == '6798' or bool(re.search(r'R\.E\.I\.T|REIT', snap.get('ind') or '', re.I))
    # מטבע: מחיר בדולרים בארה"ב / שקלים בת"א, מול מטבע הדוחות
    px_cur = 'ILS' if sym.endswith('.TA') else 'USD'
    if (snap.get('cur') or 'USD') != px_cur:
        out['why'] = 'fx'
        return out
    qs = snap.get('q') or []
    Q = snap.get('Q') or {}
    fy = snap.get('fy') or []
    if len(qs) < 4:
        out['why'] = 'q<4'
        return out
    L = len(qs) - 1
    # "עכשיו"
    if fy and qs[L] > fy[-1] and consecutive(qs[L - 3:]):
        now_end, annual = qs[L], False
    elif fy:
        now_end, annual = fy[-1], True   # "עכשיו" = השנה האחרונה — הערכים השנתיים
    else:
        out['why'] = 'no-period'
        return out
    if abs(days(qs[L], now_end)) > 5:
        out['why'] = 'last-q-not-now'
        return out
    if not consecutive(qs[L - 3:]):
        out['why'] = 'q-gap'
        return out
    xt = None if snap.get('_k6') else x_tau(snap, annual, L, fy)
    hist = [h for h in (snap.get('hist') or []) if h and h.get('q') and fin(h.get('a'))]
    sbcx = snap.get('sbcX') or []
    # ריט על AFFO — רק כשההודעות נקראו בגרסה 6 של המסווג (יש בהן שדות גל 2)
    reit = snap['_reit'] and any(len(r) > 12 for r in sbcx)
    col = lambda k: (Q.get(k) or [None] * len(qs))
    w2 = wave2(snap, sbcx, L)
    rows = []
    for i in range(L - 3, L + 1):
        e = qs[i]
        hq = next((h for h in hist if abs(days(h['q'], e)) <= 20), None)
        g, sh = col('eps')[i], col('sh')[i]
        rel = rel_of(sbcx, e)
        own = rel is not None and in_win(rel, e)
        if reit and not (own and f_(rel, 17) is not None):
            out['why'] = 'reit-affo:' + e
            return out
        if hq is None and not reit:
            out['why'] = 'no-hist:' + e
            return out
        if not fin(g):
            out['why'] = 'no-gaap:' + e
            return out
        if not (fin(sh) and sh > 0):
            out['why'] = 'no-sh:' + e
            return out
        t, ts = tau_of(snap, sbcx, rel, e, xt)
        am = sbc_amt(snap, sbcx, i, rel, t)
        so = so_q(snap, i, rel, am) if w2['so_rec'] and own else 0.0
        v = am['v'] + so
        ns = f_(rel, 10)
        D = ns if fin(ns) and 1.15 * sh < ns < 4 * sh else sh
        bx = (snap.get('bx') or {}).get(e) or []
        amz = bx[3] if len(bx) > 3 and fin(bx[3]) and bx[3] > 0 else 0.0
        y = hq['a'] if hq else None
        st, rep, aex = (f_(rel, 17), 'af', False) if reit else (y, None, False)
        if not reit:
            # הרחוב מול ההנהלה (ae)
            ae = f_(rel, 16) if own else None
            if ae is not None and abs(st - ae) > max(0.03, 0.03 * abs(ae)):
                rt = ae / st if st else 0
                if st * ae > 0 and 0.4 <= rt <= 2.5 and not any(abs(rt / k - 1) < 0.02 or abs(rt * k - 1) < 0.02 for k in SPLITS):
                    st, rep = ae, 'ae'
                else:
                    aex = True
            # רווחי השקעות (ig): הרחוב קרוב ל־GAAP לפחות כמו ל־GAAP בלעדיהם → GAAP − ig
            ig = f_(rel, 18) if own else None
            if ig is not None and ig != 0 and rep is None and abs(st - g) <= abs(st - (g - ig)):
                st, rep = g - ig, 'ig'
            # B-059 (§2ד.1): בהודעה של הרבעון אין רווח מותאם (r[19] ‏na = 0) — הרחוב = GAAP; Yahoo רק לסימון.
            # הבהרה (לא במפרט): רק כשלא הוחלף כבר (ae/ig), ורק כשהפער מ־GAAP מעל 0.005 — אחרת אין מה להחליף
            if own and rep is None and len(rel) > 19 and rel[19] == 0 and abs(st - g) > 0.005:
                st, rep = g, 'g'
        rows.append({'i': i, 'e': e, 'y': y, 's': st, 'rep': rep, 'aex': aex, 'g': g, 'ae': f_(rel, 16) if own else None, 'sh': sh, 'D': D, 'amt': v, 'as': am['s'],
                     't': t, 'ts': ts, 'sb': v * (1 - t) / D, 'pre': v / D, 'so': so * (1 - t) / D, 'ra': w2['avg'] * (1 - t) / D,
                     'rx': own and isinstance(f_(rel, 12), list), 'pol': (1 if rel[1] else 0) if rel is not None else None,
                     'amz': amz * (1 - 0.21) / sh})
    # ההחלפה בהנהלה — הכל או כלום
    if any(r['aex'] for r in rows) and any(r['rep'] == 'ae' for r in rows):
        for r in rows:
            if r['rep'] == 'ae':
                r['s'], r['rep'] = r['y'], None
    ygaap = not reit and sum(1 for r in rows if abs(r['s'] - r['g']) <= max(0.02, 0.02 * abs(r['s']))) >= 3
    eqg = lambda r: not reit and abs(r['s'] - r['g']) <= max(0.005, 0.005 * abs(r['s']))
    # סדרה מעורבת: בדיוק שני רבעונים = GAAP, ובאחר החברה מוציאה — אין אריח
    if not ygaap and sum(1 for r in rows if eqg(r)) == 2 and any(r['pol'] == 1 and not eqg(r) for r in rows):
        out['why'] = 'mixed-street'
        return out
    ra_on = w2['ra_rec'] and any(r['rx'] for r in rows)
    ra_tot = 0.0
    mg = mega(snap, L)
    mk = mg['k'] if mg else 1.0
    for r in rows:
        # §2ו.3: רבעון־רבעון — yGaap רק לסימון
        # B-068 (החלטת המשתמש 12/12): הרחוב = המספר של ההנהלה (ae, עד חצי סנט) והיא מוציאה את התגמול — מנכים גם כשהוא שווה ל־GAAP
        adj = not eqg(r) or (r['pol'] == 1 and fin(r['ae']) and abs(r['s'] - r['ae']) <= 0.005)
        r['ded'] = r['sb'] * mk if r['pol'] == 1 and adj else 0.0
        r['raD'] = r['ra'] if ra_on and adj else 0.0
        ra_tot += r['raD']
    if all(r['pol'] is None for r in rows) and any(not eqg(r) for r in rows):
        # בלי הודעות: הפער של 12 החודשים פחות ההפחתה מרכישות, עד התגמול אחרי מס — כסכום (§2, 13.5)
        cap = sum(r['sb'] for r in rows)
        tot = min(max(sum(r['s'] - r['g'] - r['amz'] for r in rows), 0.0), cap * mk)
        for r in rows:
            r['ded'] = tot * r['sb'] / cap if cap > 0 else 0.0
    st = sum(r['s'] for r in rows)
    g = sum(r['g'] for r in rows)
    if not reit and st * g > 0 and abs(st) > 0.05 and abs(g) > 0.05 and (abs(st / g) > 8 or abs(st / g) < 0.125):
        out['why'] = 'units'
        return out
    ded = sum(r['ded'] for r in rows)
    pols = [r['pol'] for r in rows]
    p1, p0 = pols.count(1), pols.count(0)
    out.update({'t': rows[-1]['t'], 'tl': rows[-1]['t'], 'yGaap': ygaap, 'st': st, 'g': g, 'ded': ded, 'ra': ra_tot, 'eps': st - ded - ra_tot,
                'pol': 'mix' if p1 and p0 else 'ex' if p1 else 'in' if p0 else '?', 'rows': rows, 'reit': reit})
    out['f'] = nep(snap, out, annual, L)
    f = out['f'] if out['f'] and fin(out['f'].get('eps')) else None
    # המחיר והמכפילים
    py = snap.get('price')
    fpe_y = snap.get('fpe')
    fe = py / fpe_y if fin(py) and py > 0 and fin(fpe_y) and fpe_y > 0 else None
    px = py * pxk if pxk and fin(py) else py
    fpe = fpe_y
    if pxk and fe and fin(py) and py > 0 and 0.5 < px / py < 2:
        fpe = px / fe
    eps12 = (snap.get('A') or {}).get('eps', [None])[-1] if annual else ttm(snap, 'eps', L)
    out['px'] = px
    out['tiles'] = {
        'pe': px / eps12 if fin(px) and fin(eps12) and eps12 > 0 else None,
        'fpe': fpe if fin(fpe) and fpe > 0 else None,
        'bpe': px / out['eps'] if fin(px) and out['eps'] > 0 else None,
        'bfpe': px / f['eps'] if f and fin(px) and f['eps'] > 0 else None,
    }
    return out


def main():
    if len(sys.argv) < 3:
        print('שימוש: indep.py <snap-dir> <out.jsonl> [--px k]')
        sys.exit(2)
    src, dst = sys.argv[1], sys.argv[2]
    pxk = float(sys.argv[sys.argv.index('--px') + 1]) if '--px' in sys.argv else None
    n = 0
    with open(dst, 'w') as fo:
        for fn in sorted(os.listdir(src)):
            if fn.startswith('_') or not fn.endswith('.json'):
                continue
            with open(os.path.join(src, fn)) as fi:
                snap = json.load(fi)
            if not snap.get('ok'):
                continue
            fo.write(json.dumps(compute(snap, pxk)) + '\n')
            n += 1
    print('חברות:', n)


if __name__ == '__main__':
    main()

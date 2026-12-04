"""בדיקת העומק של מכפיל באפט — גל 4: המכפיל הנורמלי (`nepCalc`, ‏docs/buffett-pe.md §2ד) מול ה־10-K ב־companyfacts.

לכל חברה, לכל אחת מ־7 השנים הפיסקליות האחרונות בצילום:
  - הקלט של המערכת (הצילום: A.rev, ‏A.pretax — או ni+tax, ‏bx.fy: הפחתה ורווחי השקעות) מול העובדה השנתית ב־companyfacts
    (טופס 10-K/10-K/A/20-F/40-F, משך 350–380 יום, סוף התקופה ±5 ימים; מהתגיות ברשימה משלנו — הראשונה שיש לה עובדה לשנה,
    ההגשה האחרונה). פסיקה: V2 עד 0.5%; ‏DIFF מעל; ‏NOSRC — אין עובדה.
  - מימוש עצמאי של המפרט (§2ד, לא מהקוד): שוליים = (רווח לפני מס − רווחי השקעות + הפחתה) ÷ הכנסות, ‏≥5 שנים, חציון,
    מחזור (שנת הפסד, או ירידה של יותר מרבע מתחת לשיא שקדם לה וגם ≥2 נקודות אחוז), ‏tr = בלי מחזור וכל 3 האחרונות ≥ החציון →
    חציון 3 האחרונות; ‏NEP = שוליים × הכנסות 12 החודשים × (1−τ) ÷ מניות. ההכנסות של 12 החודשים, ‏τ והמניות — מהמערכת
    (נבדקים בגלים 1–3), כדי לבודד את מה שחדש בגל 4: השוליים, ההתאמות וזיהוי המחזור.
שימוש: BD_DIR=<dir> python3 -I tools/buffett-deep/nepcheck.py <snap-dir> <m.jsonl> <out.tsv>
הפלט (מספרים ציבוריים) — מחוץ לריפו."""
import json
import os
import statistics
import sys
from collections import Counter
from datetime import date

BD = os.environ.get('BD_DIR', '.')
CACHE = os.environ.get('BD_CACHE', os.path.join(BD, 'cache'))
FORMS = {'10-K', '10-K/A', '20-F', '20-F/A', '40-F', '10-KT'}
# רשימות משלנו (לא של השרתון): הכנסות — הכוללת קודם; רווח לפני מס — שתי הצורות; התאמות
REV = ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'RevenuesNetOfInterestExpense', 'SalesRevenueNet',
       'RevenueFromContractWithCustomerIncludingAssessedTax', 'RegulatedAndUnregulatedOperatingRevenue', 'SalesRevenueGoodsNet',
       'RegulatedOperatingRevenue', 'OperatingLeaseLeaseIncome', 'SalesRevenueServicesNet', 'Revenue']
PRETAX = ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest',
          'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments',
          'ProfitLossBeforeTax']   # לא ‏...Domestic — רק החלק המקומי (ORCL)
NI = ['IncomeLossFromContinuingOperationsIncludingPortionAttributableToNoncontrollingInterest', 'IncomeLossFromContinuingOperations', 'ProfitLoss', 'NetIncomeLoss', 'ProfitLossAttributableToOwnersOfParent']   # רווח לפני מס = כולל זכויות המיעוט, מפעילות נמשכת (NI, ‏ALL 2021)
TAX = ['IncomeTaxExpenseBenefit', 'IncomeTaxExpenseContinuingOperations']
AM = ['AmortizationOfIntangibleAssets']
IG = ['EquitySecuritiesFvNiGainLoss', 'EquitySecuritiesFvNiUnrealizedGainLoss', 'GainLossOnInvestments']


def d(s):
    return date.fromisoformat(s[:10])


PREV_CIK = {2115436: 34088}   # ישות קודמת (XOM) — כמו ב־xbrl.py


def facts(cik, _prev=True):
    f = os.path.join(CACHE, 'data.sec.gov', 'api', 'xbrl', 'companyfacts', 'CIK%010d.json' % int(cik))
    if not os.path.exists(f):
        return None
    j = json.load(open(f))
    out = {}
    pc = PREV_CIK.get(int(cik)) if _prev else None
    if pc:
        for tg, L in (facts(pc, False) or {}).items():
            out.setdefault(tg, []).extend(L)
    for tax in ('us-gaap', 'ifrs-full'):
        for tg, v in (j.get('facts', {}).get(tax) or {}).items():
            for u, L in (v.get('units') or {}).items():
                if '/' in u:
                    continue
                out.setdefault(tg, []).extend(L)
    return out


def annual(F, tags, end, one=True):
    """הערך השנתי מהתגית הראשונה ברשימה שיש לה עובדה לשנה (או — one=False — מכל התגיות, לפי הסדר)"""
    e = d(end)
    for tg in tags:
        best = None
        for x in F.get(tg, []):
            if x.get('form') not in FORMS or not x.get('start'):
                continue
            s, en = d(x['start']), d(x['end'])
            if abs((en - e).days) > 5 or not 350 <= (en - s).days <= 380:
                continue
            if best is None or x.get('filed', '') > best.get('filed', ''):
                best = x
        if best is not None:
            return float(best['val']), tg
    return None, None


def vintages(F, tg, end):
    """כל הערכים השנתיים של תגית לשנה, מהחדש לישן: [(ערך, הוגש)]"""
    e, out = d(end), []
    for x in F.get(tg, []) if tg else []:
        if x.get('form') in FORMS and x.get('start') and abs((d(x['end']) - e).days) <= 5 and 350 <= (d(x['end']) - d(x['start'])).days <= 380:
            out.append((float(x['val']), x.get('filed', '')))
    return sorted(out, key=lambda z: z[1], reverse=True)


def stale(F, tg, end, sv):
    """הערך של המערכת = הצגה ישנה של אותה תגית, ובהגשה האחרונה הערך שונה (הצגה מחדש — MMM ‏2022 אחרי Solventum)"""
    V = vintages(F, tg, end)
    if not V or sv is None or rel(V[0][0], sv) <= 0.005:
        return None
    old = [z for z in V[1:] if rel(z[0], sv) <= 0.005]
    return (V[0][0], V[0][1], old[0][1]) if old else None


def rel(a, b):
    if a is None or b is None:
        return None
    if a == b:
        return 0.0
    return abs(a - b) / max(abs(a), abs(b), 1.0)


def nep(yrs, rev, t, sh):
    """המפרט, §2ד — מימוש עצמאי"""
    if len(yrs) < 5:
        return {'why': 'young'}
    m7 = statistics.median([m for _, m in yrs])
    if not m7 > 0:
        return {'why': 'neg'}
    cyc, pk = False, None
    for _, m in yrs:
        if m <= 0 or (pk is not None and pk > 0 and m < 0.75 * pk and pk - m >= 0.02):
            cyc = True
        pk = m if pk is None else max(pk, m)
    l3 = [m for _, m in yrs[-3:]]
    tr = (not cyc) and all(m >= m7 for m in l3)
    m = statistics.median(l3) if tr else m7
    if not (rev and rev > 0 and sh and sh > 0 and t is not None and t < 1):
        return None
    return {'eps': m * rev * (1 - t) / sh, 'm': m, 'm7': m7, 'tr': tr, 'cyc': cyc}


def main():
    snapd, mf, out = sys.argv[1], sys.argv[2], sys.argv[3]
    M = {}
    for l in open(mf):
        if l.strip():
            r = json.loads(l)
            M[r.get('sym')] = r
    rows, summ = [], []
    for sym, r in sorted(M.items()):
        b = r.get('buf') or {}
        f = b.get('f')
        if not f:
            continue
        sp = os.path.join(snapd, sym + '.json')
        if not os.path.exists(sp):
            continue
        s = json.load(open(sp))
        F = facts(s.get('cik') or 0) or {}
        A, fy = s.get('A') or {}, s.get('fy') or []
        bxf = (s.get('bx') or {}).get('fy') or []
        yrs, ok_in = [], True
        for k, end in list(enumerate(fy))[-7:]:
            g = lambda key: (A.get(key) or [None] * len(fy))[k] if k < len(A.get(key) or []) else None  # noqa: E731
            rv, pt = g('rev'), g('pretax')
            if pt is None and g('ni') is not None and g('tax') is not None:
                pt = g('ni') + g('tax')
            row = next((x for x in bxf if abs((d(x[0]) - d(end)).days) <= 5), None) or [None] * 5
            am_s = row[1] if row[1] and row[1] > 0 else 0
            ig_s = next((row[i] for i in (2, 4, 3) if row[i] is not None), 0) or 0
            # המקור
            # נאמנות הקלט: כל חלופה סבירה מהמקור — התגית שהמערכת מדווחת (`tags`), כל תגית ברשימה שלנו, ובלי שורת רווח לפני
            # מס — רווח נקי (כל אחת מהגרסאות: מפעילות נמשכת, כולל זכויות מיעוט, לבעלי המניות) + מס. הקרובה לערך של המערכת נבחרת;
            # תגית אחרת מזו שהמערכת מדווחת = `alt:` — זו בחירה, לא פער. בלי ערך של המערכת — הראשונה ברשימה
            tg_s = s.get('tags') or {}

            def cands(lst, own):
                out = []
                for tg in ([own] if own else []) + [x for x in lst if x != own]:
                    v_, _ = annual(F, [tg], end)
                    if v_ is not None:
                        out.append((v_, tg if tg == own else 'alt:' + tg))
                return out

            def best(cs, sv):
                if not cs:
                    return None, None
                if sv is None:
                    return cs[0]
                return min(cs, key=lambda c: rel(sv, c[0]))
            xr, rtg = best(cands(REV, tg_s.get('rev')), rv)
            pc = cands(PRETAX, tg_s.get('pretax'))
            t_, _ = annual(F, TAX, end)
            if t_ is not None:
                for n_, ntg in cands(NI, None):
                    pc.append((n_ + t_, 'ni+tax:' + ntg.replace('alt:', '')))
            xp, ptg = best(pc, pt)
            xa, _ = annual(F, AM, end)
            xg = None
            for tg in IG:
                xg, _ = annual(F, [tg], end)
                if xg is not None:
                    break
            for comp, sv, xv in (('rev', rv, xr), ('pretax', pt, xp), ('am', am_s, xa if xa and xa > 0 else 0 if xa is not None else None),
                                 ('ig', ig_s, xg if xg is not None else (0 if F else None))):
                rr = rel(sv, xv)
                v = 'NOSRC' if xv is None else 'V2' if rr is not None and rr <= 0.005 else 'DIFF'
                stl = stale(F, tg_s.get(comp), end, sv) if comp in ('rev', 'pretax') else None
                if stl:
                    v, xv, rr = 'STALE', stl[0], rel(sv, stl[0])
                    ok_in = False
                    if comp == 'pretax':
                        xp = stl[0]          # המימוש העצמאי — על ההצגה האחרונה (באותו בציר כמו ההכנסות)
                    else:
                        xr = stl[0]
                if comp in ('rev', 'pretax') and v == 'DIFF':
                    ok_in = False
                rows.append((sym, end, comp, sv, xv, '' if rr is None else '%.4f' % rr, v, rtg if comp == 'rev' else ptg if comp == 'pretax' else ''))
            if xr and xr > 0 and xp is not None:
                xa0 = xa if xa and xa > 0 else 0
                yrs.append((end, (xp - (xg or 0) + xa0) / xr))
        D = (s.get('Q') or {}).get('sh') or []
        sh = D[-1] if D else None
        ind = nep(yrs, f.get('rev') or (r.get('ttm') or {}).get('rev'), f.get('t') if f.get('t') is not None else b.get('tl'), sh)
        se, ie = f.get('eps'), (ind or {}).get('eps')
        if f.get('why') == 'reit':
            ind = {'why': 'reit'}       # ריט — אין נורמלי לפי המפרט (הבסיס AFFO); נבדק שהמערכת סימנה ריט
        if se is None and ind and 'why' in ind:
            v = 'V2' if f.get('why') == ind['why'] else 'DIFF'
        else:
            rr = rel(se, ie)
            v = 'V2' if rr is not None and rr <= 0.01 else 'DIFF'
        summ.append((sym, 'nep', se, ie, f.get('m'), (ind or {}).get('m'), f.get('tr'), (ind or {}).get('tr'), (ind or {}).get('cyc'), v, 'in-ok' if ok_in else 'in-diff'))
    with open(out, 'w') as fo:
        fo.write('sym\tend\tcomp\tsys\tsrc\trel\tverdict\ttag\n')
        for x in rows:
            fo.write('\t'.join('' if y is None else str(y) for y in x) + '\n')
    with open(out.replace('.tsv', '') + '.nep.tsv', 'w') as fo:
        fo.write('sym\tcomp\teps_sys\teps_src\tm_sys\tm_src\ttr_sys\ttr_src\tcyc_src\tverdict\tinputs\n')
        for x in summ:
            fo.write('\t'.join('' if y is None else str(y) for y in x) + '\n')
    print('קלט:', dict(Counter((x[2], x[6]) for x in rows)))
    print('נורמלי:', dict(Counter((x[9], x[10]) for x in summ)))


if __name__ == '__main__':
    main()

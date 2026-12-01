"""בדיקת העומק של מכפיל באפט (גל 3, r9) — המחיר שבמכנה של ארבעת האריחים מול Webull.

המחיר של המערכת (`px` — co.price, ו־`pxY` — המחיר של Yahoo) מ־m<N>.jsonl מול הסגירה האחרונה של Webull (נרות יומיים,
בלי התאמה — rt=0) ביום המסחר של הצילום. מקור בלי מפתח, אותה גישה כמו tools/chart-deep/sources.py (קצב 1.2 שניות).
פסיקה: V2 עד 0.5%; מעל — DIFF (סיבה אפשרית: הצילום באמצע המסחר, מחיר חי של השרתון, מטבע זר).
שימוש: python3 -I tools/buffett-deep/pxcheck.py <m.jsonl> <work-dir> <out.tsv> [--day 2026-11-30]
הפלט (מחירים ציבוריים) — מחוץ לריפו."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'chart-deep'))
import sources  # noqa: E402


def main():
    mf, wd, out = sys.argv[1], sys.argv[2], sys.argv[3]
    day = sys.argv[sys.argv.index('--day') + 1] if '--day' in sys.argv else None
    rows = [json.loads(l) for l in open(mf) if l.strip()]
    res, n = [], 0
    for r in rows:
        sym, px = r.get('sym'), r.get('px') or r.get('pxY')
        if not sym or not px or r.get('fx'):
            continue
        try:
            tid = sources.wb_id(wd, sym)
            bars = sources.webull(tid, '1d', 0, pages=1) if tid else []
        except Exception as e:  # noqa: BLE001
            res.append((sym, px, '', '', 'ERR', str(e)[:60]))
            continue
        if not bars:
            res.append((sym, px, '', '', 'NOSRC', 'no-ticker' if not tid else 'no-bars'))
            continue
        pick = bars[0]
        if day:
            want = sources.day_t(day)
            hit = [b for b in bars if b[0] == want]
            pick = hit[0] if hit else bars[0]
        c = pick[4]   # [t, o, h, l, c, v]
        d = px / c - 1 if c else None
        v = 'V2' if d is not None and abs(d) <= 0.005 else 'DIFF'
        res.append((sym, px, c, '%.4f' % d if d is not None else '', v, ''))
        n += 1
    with open(out, 'w') as f:
        f.write('sym\tpx\twebull\tdiff\tverdict\tnote\n')
        for x in res:
            f.write('\t'.join(str(y) for y in x) + '\n')
    from collections import Counter
    print('נבדקו:', n, dict(Counter(x[4] for x in res)))


if __name__ == '__main__':
    main()

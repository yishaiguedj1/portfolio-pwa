"""05/12/2026 (בדיקת העומק, גל 2 — המלצות 8, 9, 10, 14): ארבעה דגלי ניסוי (xf), כבויים כברירת מחדל.
lng1 — השהיה עד 1 שנ׳ · fxs — תיקון רך · nvf — בלי תיקון הצופה · qc195 — הבקרה ליעד 19.5 עם fix_ok."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import job  # noqa: E402
import pipeline as P  # noqa: E402
import xflags  # noqa: E402
from vt.config import timing_rules  # noqa: E402
from vt.timing import time_cues  # noqa: E402
from vt.util import FrameGrid  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_pipeline as TP  # noqa: E402 — מודול, לא מחלקות
msg = TP.msg

W2 = ('lng1', 'fxs', 'nvf', 'qc195')


class Keys(unittest.TestCase):
    def test_flags_known_and_off(self):
        for k in W2:
            self.assertIn(k, xflags.XF_KEYS)
            self.assertNotIn(k, xflags.XF_DEFAULT, 'נכנס כבוי — מופעל רק אחרי המדידה (§6)')
            self.assertFalse(k.startswith('v'), 'v… = דגלי הניתוח במרכז הניהול')


class Base(unittest.TestCase):
    setUp, tearDown, engine = TP.FlowTests.setUp, TP.FlowTests.tearDown, TP.FlowTests.engine

    def flag(self, *xf):
        self.ctx.st['spec']['xf'] = list(xf)

    def batch(self, lines):
        (self.pd / 'tr' / 'batch_001.he.txt').write_text(''.join(f'#{k} {v}\n' for k, v in lines.items()), encoding='utf-8')


class Fxs(Base):
    """המלצה 9: hdg לא למתקן, cps/cur לא לפני הבנייה, "לשקול" רק בסבב הראשון, FIX_TASK בלי "מחזירים אותה במילה אחת\""""
    SOFT = {'1': ['[hdg] במקור הסתייגות (I think) — לשקול'], '2': ['[cps] 52 תווים מול תקציב 40 (קצב קריאה) — לשקול קיצור'],
            '4': ['[q] במקור שאלה — לשקול']}

    def run_fix(self, fname='fixes.txt'):
        self.batch({'1': 'אחת', '2': 'שתיים', '3': 'שלוש', '4': 'ארבע'})
        calls = []
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: calls.append(kw['messages'][0]['content']) or msg('#3 עדיין')))
        pl.check = lambda stage='': ({'3': ['[brk] שבירה שבורה']}, dict(self.SOFT), 1)   # "חייב" שלא נפתר — שני סבבים
        pl.fix_round(fname, 'X', 'tl' if fname == 'fixes.txt' else 'rv')
        return calls

    def test_pure(self):
        self.assertEqual(P.fix_skip('fixes.txt', False), P.FIX_SKIP)
        self.assertEqual(P.fix_skip('fixes.txt', True), P.FIX_SKIP | {'hdg', 'cps', 'cur'})
        self.assertEqual(P.fix_skip('fixes_zfinal.txt', True), P.FIX_SKIP | {'hdg'}, 'אחרי הבנייה cps נשאר')
        self.assertIn(P._FIX_HDG, P.FIX_TASK, 'הנוסח שהדגל מוריד קיים ב־FIX_TASK')

    def test_off_unchanged(self):
        c = self.run_fix()
        self.assertEqual(len(c), 2)
        for x in c:
            for k in ('#1 [', '#2 [', '#3 [', '#4 ['):
                self.assertIn(k, x, 'בלי הדגל — כמו עד היום: "לשקול" בכל סבב')
        self.assertIn(P._FIX_HDG, c[0])

    def test_on(self):
        self.flag('fxs')
        c = self.run_fix()
        self.assertEqual(len(c), 2)
        self.assertNotIn('#1 [', c[0], 'hdg — לא למתקן')
        self.assertNotIn('#2 [', c[0], 'cps — לא לפני הבנייה')
        self.assertIn('#4 [לשקול', c[0])
        self.assertIn('#3 [חייב', c[1])
        self.assertNotIn('#4 [', c[1], '"לשקול" רק בסבב הראשון')
        self.assertNotIn(P._FIX_HDG, c[0])

    def test_on_zfinal_keeps_cps(self):
        self.flag('fxs')
        c = self.run_fix('fixes_zfinal.txt')
        self.assertIn('#2 [לשקול', c[0])
        self.assertNotIn('#1 [', c[0])


class Nvf(Base):
    """המלצה 10: הצופה מסמן, אבל בלי תיקון אוטומטי (VF) — נשאר לבדיקה שלך ולא נכנס ל־changed/keep"""

    def run_viewer(self):
        n = 12
        self.batch({str(i): f'כתובית מספר {i}' for i in range(1, n + 1)})
        (self.pd / 'cues.en.json').write_text(json.dumps([{'id': i, 'en': f'line {i}', 'spk': 'S1'} for i in range(1, n + 1)]), encoding='utf-8')
        calls = []

        def h(kw):
            p = kw['messages'][0]['content']
            calls.append(p)
            return msg('#5 כתובית מספר 5 עם הסבר') if p.startswith(P.VF_TASK[:30]) else msg('#5 r לא ברור מה הבדיחה')
        vw = P.Pipeline(self.ctx, self.J, self.engine(h)).viewer()
        return vw, calls

    def test_off_fixes(self):
        vw, calls = self.run_viewer()
        self.assertEqual(len(calls), 2)
        self.assertEqual(vw['fixed'], ['5'])

    def test_on_flags_only(self):
        self.flag('nvf')
        vw, calls = self.run_viewer()
        self.assertEqual(len(calls), 1, 'רק הצופה, בלי VF')
        self.assertEqual(vw, {'fixed': [], 'left': {'5': 'לא ברור מה הבדיחה'}})
        self.assertEqual((self.pd / 'tr' / 'fixes_rview.txt').read_text(encoding='utf-8'), '')


class Qc195(Base):
    """המלצה 14: יעד 19.5 (רק לחזור מתחת לשגיאה), קבלה דרך fix_ok ולא מתחת ל־85% מהיעד"""
    qc_files = TP.FixStages2510.qc_files

    def run_qc(self, answer):
        (self.pd / 'tr' / 'batch_001.he.txt').write_text('#1 שלום וברוכים הבאים לתוכנית\n#2 תודה\n#3 נטפליקס\n', encoding='utf-8')
        self.qc_files(['- #1 `00:00:01`: קצב קריאה 24.0 תווים/שנ׳ — לקצר את הטקסט'], [{'id': 1, 'start': 1.0, 'end': 2.5, 'cps_merged': [1, 2]}])
        seen = []
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: seen.append(kw['messages'][0]['content']) or msg(answer)))
        return pl.qc_round(), seen, pl

    def test_pure(self):
        self.assertTrue(P.qc_ok('שלום וברוכים הבאים לתוכנית תודה', 'שלום וברוכים הבאים לתוכנית', 29))
        self.assertFalse(P.qc_ok('שלום וברוכים הבאים לתוכנית תודה', 'ברוכים הבאים', 29), 'מתחת ל־85% מהיעד')
        self.assertFalse(P.qc_ok('שלום וברוכים הבאים', 'שלום וברוכים|הבאים', 10), "רק '|' — לא קיצור")
        self.assertFalse(P.qc_ok('יש 20 אנשים כאן היום בבית', 'יש אנשים כאן היום', 10, 'There are 20 people'), 'מספר שנעלם')

    def test_off_unchanged(self):
        st, seen, pl = self.run_qc('#1 ברוכים הבאים')
        self.assertIn('#1 ≤25 ', seen[0])
        self.assertNotIn(P.QC_KEEP, seen[0])
        self.assertEqual(st['qcf'], 1)

    def test_on_target_and_floor(self):
        self.flag('qc195')
        st, seen, pl = self.run_qc('#1 ברוכים הבאים')
        self.assertIn('#1 ≤29 ', seen[0], '19.5 × 1.5')
        self.assertIn(P.QC_KEEP, seen[0])
        self.assertEqual(st['qcf'], 0, 'קיצור עמוק מדי — נזרק')
        self.assertFalse((self.pd / 'tr' / 'fixes_zqc.txt').exists())

    def test_on_accepts_close_to_target(self):
        self.flag('qc195')
        st, _seen, pl = self.run_qc('#1 שלום וברוכים הבאים לתוכנית')
        self.assertEqual(st['qcf'], 1)
        self.assertEqual(pl.current()['1'], 'שלום וברוכים הבאים לתוכנית')


class Lng1(unittest.TestCase):
    """המלצה 8: linger_s 1.0 ב־project.json לפני plan/retime/tr-merge — התזמון והתקציב מאותו ערך"""

    def setUp(self):
        import tempfile
        self.d = Path(tempfile.mkdtemp())
        (self.d / 'project.json').write_text(json.dumps({'settings': {'style': 'bold'}}), encoding='utf-8')

    def tearDown(self):
        import shutil
        shutil.rmtree(self.d, ignore_errors=True)

    def ctx(self, xf):
        return type('C', (), {'pdir': self.d, 'st': {'spec': {'xf': xf}}})()

    def timing(self):
        return (json.loads((self.d / 'project.json').read_text(encoding='utf-8'))['settings'].get('timing') or {})

    def test_off_untouched(self):
        job.xf_timing(self.ctx([]), ['plan', 'job'])
        self.assertEqual(self.timing(), {})

    def test_on(self):
        job.xf_timing(self.ctx(['lng1']), ['ingest', 'job'])
        self.assertEqual(self.timing(), {}, 'רק בפקודות שמתזמנות או מתקצבות')
        for cmd in ('plan', 'retime', 'tr-merge', 'import-subs'):
            self.assertIn(cmd, job.XF_TIMING_CMDS)
        job.xf_timing(self.ctx(['lng1']), ['plan', 'job'])
        self.assertEqual(self.timing(), {'linger_s': 1.0})
        self.assertEqual(timing_rules(self.timing()).linger_s, 1.0)
        self.assertIn('xf_timing(ctx, args)', Path(job.__file__).read_text(encoding='utf-8'))

    def test_timing_until_next(self):
        g = FrameGrid(25.0)

        def run(lg, nxt):
            cues = [{'speech_s': 0.0, 'speech_e': 1.0, 'chars': 10}, {'speech_s': nxt, 'speech_e': nxt + 1, 'chars': 10}]
            return time_cues(cues, g, [], timing_rules({'linger_s': lg}))[0]['end']
        self.assertAlmostEqual(run(0.5, 5.0), 37 / 25, places=2)                       # 12 פריימים של השהיה (0.5 שנ׳ ברשת)
        self.assertAlmostEqual(run(1.0, 5.0), 2.0, places=2, msg='עד שנייה אחרי סוף הדיבור')
        self.assertAlmostEqual(run(1.0, 1.6), 1.6 - 1 / 25 - 2 / 25, places=2, msg='ועד הבאה פחות 2 פריימים (והקדמה של פריים)')


if __name__ == '__main__':
    unittest.main()

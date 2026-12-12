"""6/12/2026 — מנהל המשאבים (גל 3 של מנהל העבודות, docs/studio-scheduler-research.md 4.1, 4.3–4.5, 4.7).

הספר (שריונות, תור, backfill, בלם, אסימוני מעבד), השרת והלקוח על Unix socket, האסימון בתוך vt (vt/rmc.py), הלמידה לפי
פקודה, השילוב בעבודה (job.rm_vt — שריון, המתנה עם דיווח, ניסיון חוזר, תקרה וירטואלית) ובסוכן (N = 8, קבלה לפי בסיס).
שער האיכות (סעיף 4א, סוג א): אותן פקודות עם אותם ארגומנטים, באותו סדר — עם המנהל ובלעדיו (גם בזרימה המלאה של העובד).

הרצה: python3 -m unittest tests.test_rm   (מתוך translator/)
"""
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import job  # noqa: E402
import rm as RM  # noqa: E402


def wait_for(cond, t=5.0):
    end = time.time() + t
    while time.time() < end:
        if cond():
            return True
        time.sleep(0.02)
    return False


class LedgerTest(unittest.TestCase):
    def lg(self, cap=10000, ratio=0.0, cpu=1):
        self.now = [1000.0]
        self.ratio = [ratio]
        return RM.Ledger(lambda: cap, lambda: self.ratio[0], cpu, now=lambda: self.now[0])

    def test_order_cap_and_free(self):
        L = self.lg()
        L.mem_req('a', 6000)
        L.mem_req('b', 6000)                     # לא נכנס — מחכה
        self.assertIsNone(L.mem_pos('a'))
        self.assertEqual(L.mem_pos('b'), 1)
        self.assertFalse(L.mem_free('a'), 'שחרור רגיל — לא בלם')
        self.assertIsNone(L.mem_pos('b'), 'התפנה — הבא נכנס')
        self.assertEqual(L.held(), 6000)

    def test_backfill_then_aging(self):
        L = self.lg()
        L.mem_req('a', 6000)
        L.mem_req('big', 6000)
        L.mem_req('small', 3000)
        self.assertIsNone(L.mem_pos('small'), 'backfill: הקטנה נכנסת לחור מאחורי הגדולה')
        L.mem_free('small')
        self.now[0] += RM.BF_MAX_S + 1                # הגדולה חיכתה מספיק — אף אחד לא עוקף אותה
        L.mem_req('small2', 3000)
        self.assertEqual(L.mem_pos('small2'), 2)

    def test_alone_bigger_than_cap(self):
        L = self.lg(cap=4000)
        L.mem_req('x', 9000)
        self.assertIsNone(L.mem_pos('x'), 'שריון גדול מהתקרה לא מחכה לנצח כשאף אחד לא מחזיק')

    def test_brake_blocks_new_grants(self):
        L = self.lg(ratio=0.9)
        L.mem_req('a', 1000)
        self.assertIsNone(L.mem_pos('a'), 'לבד — נכנס גם בלחץ')
        L.mem_req('b', 1000)
        self.assertEqual(L.mem_pos('b'), 1, 'מעל 85% — לא נותנים שריון נוסף')
        self.ratio[0] = 0.5
        L.brake(kill=lambda p: None)
        self.assertIsNone(L.mem_pos('b'), 'ירד מתחת לסף — נכנס')

    def test_brake_kills_youngest(self):
        L = self.lg()
        killed = []
        L.mem_req('old', 3000)
        L.mem_pid('old', 111)
        self.now[0] += 5
        L.mem_req('young', 3000)
        L.mem_pid('young', 222)
        self.assertEqual(L.brake(kill=killed.append), 0, 'מתחת ל־92% — כלום')
        self.ratio[0] = 0.95
        self.assertEqual(L.brake(kill=killed.append), 222)
        self.assertEqual(killed, [222], 'הצעיר — הכי מעט עבודה הולכת לאיבוד')
        self.assertNotIn('young', L.mem)
        self.assertTrue(L.mem_free('young'), 'השחרור מספר שזה היה בלם')
        self.assertEqual(L.brake(kill=killed.append), 0, 'שלב אחד לבד — לא עוצרים (וגם לא בתוך 30 שנ׳)')

    def test_cpu_round_robin_and_drop(self):
        L = self.lg(cpu=1)
        L.cpu_req('a')
        L.cpu_req('b')
        L.cpu_req('c')
        self.assertEqual(L.cpu, ['a'])
        L.cpu_free('a')
        L.cpu_req('a')                               # מבקש שוב — לסוף התור (סבב)
        self.assertEqual((L.cpu, L.cq), (['b'], ['c', 'a']))
        L.drop('b')                                  # התהליך מת — האסימון חוזר
        self.assertEqual(L.cpu, ['c'])

    def test_need_learning(self):
        rows = []
        self.assertEqual(RM.need_mb('align', 3600, rows), round((4600 + 2 * 60) * 1.15))
        rows = [['align', 3600, 3000, 0]] * 3        # 3 מדידות נמוכות — יורד עד 80% מה־prior
        self.assertEqual(RM.need_mb('align', 0, rows), round(4600 * 0.8 * 1.15))
        rows = [['render', 600, 9000, 0]]            # גבוה מה־prior — מיד
        self.assertEqual(RM.need_mb('render', 600, rows), round(9000 * 1.15))
        self.assertEqual(RM.need_mb('zzz', 0, []), round(4600 * 1.15), 'פקודה שלא נמדדה — שמרני')


class StatsTest(unittest.TestCase):
    """12/12/2026 (ההדלקה בשרת): Ledger.stats — מה שבודקים אחרי SNB_RM=on, במסך השרת (hb.rm)."""

    def test_waits_runs_and_brake(self):
        now, ratio = [1000.0], [0.0]
        L = RM.Ledger(lambda: 10000, lambda: ratio[0], 1, now=lambda: now[0])
        L.mem_req('a', 6000)
        L.mem_req('b', 6000)
        now[0] += 120
        L.mem_free('a')                                  # b חיכה 2 דק׳
        L.note_run('align', 6000, 4800, 15000, 18000)
        L.note_run('asr', 4000, 3000, 9000, 12000, bad=True)
        ratio[0] = 0.88
        L.brake(kill=lambda pid: None)
        L.brake(kill=lambda pid: None)                   # אותו אירוע — נספר פעם אחת
        ratio[0] = 0.5
        L.brake(kill=lambda pid: None)
        ratio[0] = 0.86
        L.brake(kill=lambda pid: None)
        v = L.stats()
        self.assertEqual((v['h'], v['w'], v['hn']), (1, 0, 2))
        self.assertEqual((v['wn'], v['wx'], v['wa']), (1, 120, 120), 'רק מי שחיכה ≥5 שנ׳')
        self.assertEqual((v['n'], v['bd']), (2, 1))
        self.assertEqual((v['pr'], v['prk']), (80, 'align'))
        self.assertEqual((v['pv'], v['pvk']), (83, 'align'))
        self.assertTrue(all(isinstance(x, (int, str)) for x in v.values()), 'מספרים וקודים בלבד')

    def test_server_notes_run_with_as(self):
        d = tempfile.mkdtemp(prefix='rms')
        lg = RM.Ledger(lambda: 10000, lambda: 0.0, 1)
        srv = RM.Server(Path(d) / 'rm.sock', lg, need=lambda k, du: 100, note=lambda *a: None).start()
        self.addCleanup(srv.close)
        c = RM.Client(Path(d) / 'rm.sock')
        c.mem('align', 60, mb=5000)
        c.free(rss=4000, vp=12000, asl=15000)
        c.close()
        v = lg.stats()
        self.assertEqual((v['n'], v['pr'], v['pv'], v['bd']), (1, 80, 80, 0))

    def test_agent_hb(self):
        import agent as A
        orig = A._rm
        self.addCleanup(setattr, A, '_rm', orig)
        A._rm = None
        self.assertNotIn('rm', A.host_info(), 'כבוי — בלי השדה (כמו היום)')
        A._rm = RM.Ledger(lambda: 10000, lambda: 0.0, 1)
        w = Path(tempfile.mkdtemp(prefix='rmw'))
        (w / 'p1').mkdir()
        (w / 'p2').mkdir()
        (w / 'p1' / 'asr.part.json').write_text('{}')
        (w / 'p2' / 'asr.part.json').write_text('{}')
        os.utime(w / 'p1' / 'asr.part.json', (time.time() - 7200, time.time() - 7200))
        with mock.patch.object(A.J, 'VT_WORK', w):
            v = A.host_info()['rm']
        self.assertEqual((v['h'], v['sm'], v['ps']), (0, 8, 1), 'רק קובץ שלא השתנה שעה נספר')


class FairTest(unittest.TestCase):
    """12/12/2026 (גל 4, §4.6): SNB_RM_FAIR — סבב בין משתמשים בשריון, SRPT עם aging; כבוי = FIFO כמו בגל 3."""

    def lg(self, fair=True, cap=10000):
        self.now = [1000.0]
        return RM.Ledger(lambda: cap, lambda: 0.0, 1, now=lambda: self.now[0], fair=fair)

    def order(self, L):
        return [x['cid'] for x in L.queue()]

    def test_off_is_fifo(self):
        L = self.lg(fair=False)
        L.mem_req('hold', 10000, 'align', u='aaaaaaaaaa', du=3600)
        for c, u, du in (('a1', 'aaaaaaaaaa', 600), ('a2', 'aaaaaaaaaa', 600), ('b1', 'bbbbbbbbbb', 60)):
            L.mem_req(c, 5000, 'asr', u=u, du=du)
        self.assertEqual(self.order(L), ['a1', 'a2', 'b1'])
        self.assertEqual(L.view()['fr'], 0)

    def test_round_robin_and_srpt(self):
        L = self.lg()
        L.mem_req('hold', 10000, 'align', u='aaaaaaaaaa', du=3600)      # A מחזיק שלב כבד
        L.mem_req('a1', 5000, 'asr', u='aaaaaaaaaa', du=600)
        L.mem_req('a2', 5000, 'render', u='aaaaaaaaaa', du=600)         # צריבה — הכי קרוב לסוף
        L.mem_req('b1', 5000, 'asr', u='bbbbbbbbbb', du=16200)          # 270 דק׳ — אבל ל־B אין כלום רץ
        self.assertEqual(self.order(L), ['b1', 'a2', 'a1'], 'B קודם (פחות שלבים כבדים); אצל A — הצריבה לפני התמלול')
        self.assertEqual(L.mem_pos('b1'), 1, 'המקום בתור (לטלפון) — לפי הסדר ההוגן')
        L.mem_free('hold')
        self.assertIsNone(L.mem_pos('b1'), 'התפנה — B נכנס ראשון, לא a1 שנכנס לפניו')
        self.assertEqual(L.view()['fr'], 1)

    def test_front_and_aging(self):
        L = self.lg()
        L.mem_req('hold', 10000, 'align', u='cccccccccc', du=60)
        L.mem_req('long', 5000, 'asr', u='aaaaaaaaaa', du=16200)
        self.now[0] += 30 * 60
        L.mem_req('short', 5000, 'asr', u='aaaaaaaaaa', du=60)
        self.assertEqual(self.order(L), ['short', 'long'], 'קצרה חדשה לפני ארוכה שחיכתה 30 דק׳')
        self.now[0] += 31 * 60                                           # הארוכה חיכתה יותר משעה — לפני כולם
        self.assertEqual(self.order(L), ['long', 'short'])
        L.mem_req('again', 5000, 'align', u='bbbbbbbbbb', du=16200, front=True)
        self.assertEqual(self.order(L)[0], 'again', 'מי שנעצר בבלם / חרג — ראשון')

    def test_server_passes_user(self):
        d = tempfile.mkdtemp(prefix='rmf')
        lg = RM.Ledger(lambda: 10000, lambda: 0.0, 1, fair=True)
        srv = RM.Server(Path(d) / 'rm.sock', lg, need=lambda k, du: 100, note=lambda *a: None).start()
        self.addCleanup(srv.close)
        c = RM.Client(Path(d) / 'rm.sock')
        c.mem('asr', 60, mb=100, u='abcdef0123')
        with lg.cv:
            self.assertEqual([v['u'] for v in lg.mem.values()], ['abcdef0123'])
        c.free(rss=50)
        c2 = RM.Client(Path(d) / 'rm.sock')
        c2.mem('asr', 60, mb=100, u='../../etc')                       # לא hash — נשמר ריק
        with lg.cv:
            self.assertEqual([v['u'] for v in lg.mem.values()], [''])
        c.close()
        c2.close()

    def test_flag_and_job_env(self):
        with mock.patch.dict(os.environ, {'SNB_RM_FAIR': 'on'}):
            self.assertTrue(RM.fair_on())
        with mock.patch.dict(os.environ, {'SNB_RM_FAIR': ''}):
            self.assertFalse(RM.fair_on())
        src = (HERE / 'job.py').read_text(encoding='utf-8')
        self.assertIn("u=os.environ.get('SNB_UH', '')", src)
        ag = (HERE / 'agent.py').read_text(encoding='utf-8')
        self.assertIn("env['SNB_UH'] = self.jb['uh']", ag)
        self.assertIn("fair=RM.fair_on()", ag)


class SockBase(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp(prefix='rm')
        self.path = Path(self.d) / 'rm.sock'
        self.notes = []
        self.lg = RM.Ledger(lambda: 10000, lambda: 0.0, 1)
        self.srv = RM.Server(self.path, self.lg, need=lambda k, du: 100, note=lambda *a: self.notes.append(a)).start()
        self.addCleanup(self.srv.close)


class ServerTest(SockBase):
    def test_mem_wait_and_free(self):
        a = RM.Client(self.path)
        self.assertEqual(a.mem('align', 60, mb=8000), 8000)
        got, seen = {}, []
        b = RM.Client(self.path)
        t = threading.Thread(target=lambda: got.setdefault('mb', b.mem('asr', 60, mb=5000, on_wait=lambda q, h: seen.append((q, h)))))
        t.start()
        self.assertTrue(wait_for(lambda: seen), 'מקבל את המקום בתור')
        self.assertEqual(seen[0], (1, 1))
        self.assertFalse(a.free(rss=7000, vp=20000))
        t.join(5)
        self.assertEqual(got['mb'], 5000)
        self.assertEqual(self.notes, [('align', 60, 7000, 20000)], 'הלמידה — רק מה שהצליח')
        self.assertEqual(RM.status(self.path)['h'], 1)
        b.free(rss=1, bad=True)
        self.assertEqual(len(self.notes), 1, 'שלב שנכשל לא מלמד')

    def test_dead_waiter_leaves_queue(self):
        a = RM.Client(self.path)
        a.mem('align', 0, mb=9000)
        b = RM.Client(self.path)
        b._send({'op': 'mem', 'k': 'asr', 'du': 0, 'mb': 9000})
        self.assertTrue(wait_for(lambda: self.lg.view()['w'] == 1))
        b.close()                                      # מת בזמן שחיכה
        self.assertTrue(wait_for(lambda: self.lg.view()['w'] == 0, 6), 'לא נשאר בראש התור וחוסם')
        a.close()
        self.assertTrue(wait_for(lambda: self.lg.view()['h'] == 0), 'החיבור נסגר — השריון חוזר')

    def test_no_server_means_no_wait(self):
        c = RM.Client(Path(self.d) / 'nope.sock')
        self.assertFalse(c.ok)
        self.assertEqual(c.mem('align', 0), 0)
        self.assertEqual(RM.status(Path(self.d) / 'nope.sock'), {})

    def test_vt_token_serializes_processes(self):
        """vt/rmc: שני תהליכים — החלק של השני רץ רק אחרי שהראשון החזיר את האסימון (סבב)."""
        prog = ('import sys, time; sys.path.insert(0, %r)\n'
                'from vt.rmc import cpu\n'
                'with cpu():\n'
                '    print("in", time.time(), flush=True); time.sleep(0.4); print("out", time.time(), flush=True)\n') % str(HERE)
        env = dict(os.environ, SNB_RM_SOCK=str(self.path))
        ps = [subprocess.Popen([sys.executable, '-c', prog], env=env, stdout=subprocess.PIPE, text=True) for _ in range(2)]
        outs = [p.communicate(timeout=20)[0].split() for p in ps]
        spans = sorted((float(o[1]), float(o[3])) for o in outs)
        self.assertGreaterEqual(spans[1][0], spans[0][1] - 0.01, 'לא חופפים — אסימון אחד')
        self.assertEqual(self.lg.view()['c'], 0)

    def test_vt_token_without_manager(self):
        prog = ('import sys; sys.path.insert(0, %r)\nfrom vt.rmc import cpu\nwith cpu():\n    with cpu():\n        print("ok")\n') % str(HERE)
        env = {k: v for k, v in os.environ.items() if k != 'SNB_RM_SOCK'}
        r = subprocess.run([sys.executable, '-c', prog], env=env, capture_output=True, text=True, timeout=20)
        self.assertEqual(r.stdout.strip(), 'ok')


class JobRmTest(SockBase):
    """job.rm_vt — השריון סביב פקודה כבדה. _vt מדומה: רושם את הארגומנטים והסביבה."""

    def setUp(self):
        super().setUp()
        self.calls, self.mode = [], []
        self.orig = (job._vt, job.HEAVY_DIR)
        job.HEAVY_DIR = Path(self.d) / 'heavy'

        def fake(ctx, args, stage, lo, hi, t0, rmh=None):
            self.calls.append((list(args), dict((rmh or {}).get('env') or {}), (rmh or {}).get('mb')))
            m = self.mode.pop(0) if self.mode else 'ok'
            if rmh and m in ('pre', 'oom'):
                rmh['pre'], rmh['oom'] = m == 'pre', m == 'oom'
                rmh['c'].free(bad=True)
                raise job.StepError('נהרג', 'worker_oom')
            if rmh:
                rmh['c'].free(rss=50)
            return ['done']
        job._vt = fake
        self.reports = []
        self.ctx = SimpleNamespace(st={'job': 'jAbc_' + 'x' * 16, 'spec': {'dur': 600}}, pdir=Path(self.d),
                                   report=lambda *a, **k: self.reports.append(dict(job._RW['v'] or {})))
        p = mock.patch.dict(os.environ, {'SNB_RM_SOCK': str(self.path), 'SNB_SLOT': '3'})
        p.start()
        self.addCleanup(p.stop)

    def tearDown(self):
        job._vt, job.HEAVY_DIR = self.orig

    def test_same_commands_with_and_without(self):
        """סוג א: אותן פקודות, אותם ארגומנטים ובאותו סדר; קלה — בלי שריון בכלל."""
        seq = [['asr', 'p', '--engine', 'parakeet'], ['plan', 'p'], ['align', 'p'], ['render', 'p', '--x']]
        for a in seq:
            job.vt(self.ctx, a)
        with mock.patch.dict(os.environ, {'SNB_RM_SOCK': ''}):
            for a in seq:
                job.vt(self.ctx, a)
        self.assertEqual([c[0] for c in self.calls[:4]], [c[0] for c in self.calls[4:]])
        self.assertEqual([c[2] for c in self.calls[:4]], [100, None, 100, 100], 'שריון רק לכבדות')
        self.assertEqual(self.calls[0][1], {'MALLOC_ARENA_MAX': '2'})
        self.assertEqual(self.lg.view()['h'], 0, 'הכל שוחרר')

    def test_waits_and_reports(self):
        hold = RM.Client(self.path)
        hold.mem('render', 0, mb=10000)
        done = {}
        t = threading.Thread(target=lambda: done.setdefault('r', job.vt(self.ctx, ['align', 'p'], stage='al', lo=0.1)))
        t.start()
        self.assertTrue(wait_for(lambda: any(r.get('w') == 'q' for r in self.reports)), 'הטלפון יודע שהיא מחכה לתורה')
        self.assertEqual([r for r in self.reports if r][0], {'w': 'q', 'k': 'al', 'q': 1, 'h': 1})
        self.assertFalse(self.calls, 'לא רצה לפני השריון')
        hold.free()
        t.join(5)
        self.assertEqual(done['r'], ['done'])
        self.assertIsNone(job._RW['v'], 'אחרי השלב — אין "מחכה"')

    def test_retry_preempt_then_oom(self):
        self.mode = ['pre', 'oom', 'ok']
        self.assertEqual(job.vt(self.ctx, ['align', 'p']), ['done'])
        self.assertEqual(len(self.calls), 3)
        self.assertEqual([c[0] for c in self.calls], [['align', 'p']] * 3, 'אותה פקודה בדיוק')
        self.assertNotIn('SNB_ALIGN_ARENA', self.calls[1][1], 'אחרי בלם — אותו מצב')
        self.assertEqual(self.calls[2][1].get('SNB_ALIGN_ARENA'), 'off', 'אחרי חריגה — מצב חיסכון (אותו פלט)')
        self.assertEqual(self.calls[2][2], 200, 'ושריון כפול')

    def test_retry_limit(self):
        self.mode = ['oom', 'oom', 'oom']
        with self.assertRaises(SystemExit):
            job.vt(self.ctx, ['align', 'p'])
        self.assertEqual(len(self.calls), 1 + job.RM_RETRY)

    def test_plain_failure_not_retried(self):
        def boom(ctx, args, stage, lo, hi, t0, rmh=None):
            self.calls.append(args)
            rmh['pre'], rmh['oom'] = rmh['c'].free(bad=True), False
            raise SystemExit('✗ vt align נכשל (קוד 1).')
        job._vt = boom
        with self.assertRaises(SystemExit):
            job.vt(self.ctx, ['align', 'p'])
        self.assertEqual(len(self.calls), 1, 'שגיאה רגילה — לא ניסיון חוזר')


class RealVtTest(SockBase):
    """_vt האמיתי מול תהליך: התקרה הווירטואלית (שכבה 2) נקבעת, ה־pid מגיע למנהל, והשיא נמדד."""

    def test_rlimit_and_measure(self):
        d = Path(self.d)
        fake = d / 'vtpy'
        log = d / 'lim.log'
        fake.write_text('#!/usr/bin/env python3\nimport resource, os\n'
                        'open(%r, "a").write("%%d %%s\\n" %% (resource.getrlimit(resource.RLIMIT_AS)[0] // 1048576, os.environ.get("MALLOC_ARENA_MAX")))\n'
                        'b = bytearray(6000 * 1048576)\n' % str(log))
        fake.chmod(0o755)
        ctx = SimpleNamespace(st={'job': 'jAbc_' + 'y' * 16}, pdir=d, report=lambda *a, **k: None, event=lambda *a, **k: None)
        with mock.patch.object(job, 'VT_PY', str(fake)), mock.patch.object(job, 'RM_AS_MIN_MB', 64), \
                mock.patch.object(job, 'note_timing', lambda *a, **k: None), \
                mock.patch.dict(os.environ, {'SNB_RM_SOCK': str(self.path), 'SNB_RM_AS': '4'}):
            with mock.patch.object(self.srv, 'need', lambda k, du: 300):
                with self.assertRaises(SystemExit):   # MemoryError → קוד 1 → "חריגה": שני ניסיונות חוזרים ואז נכשל
                    job.vt(ctx, ['align', 'p'])
        self.assertEqual(log.read_text().split('\n')[:3], ['1200 2', '2400 2', '4800 2'],
                         'תקרה = השריון × 4; MemoryError → שוב עם שריון כפול, לכל היותר פעמיים')
        self.assertTrue(self.notes == [], 'שלב שנכשל לא מלמד')
        self.assertEqual(self.lg.view()['h'], 0)

    def test_rlimit_applies(self):
        p = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(3)'])
        try:
            with mock.patch.object(job, 'RM_AS_MIN_MB', 64), mock.patch.dict(os.environ, {'SNB_RM_AS': '3'}):
                self.assertEqual(job.rm_limit(p.pid, 1000), 3000)
            import resource
            self.assertEqual(resource.prlimit(p.pid, resource.RLIMIT_AS)[0], 3000 * 1048576)
            with mock.patch.dict(os.environ, {'SNB_RM_AS': 'off'}):
                self.assertEqual(job.rm_limit(p.pid, 1000), 0)
        finally:
            p.kill()
            p.wait()


class AgentRmTest(unittest.TestCase):
    def setUp(self):
        import agent
        self.A = agent
        self.d = tempfile.mkdtemp(prefix='rma')
        self.orig = (agent._rm, agent.J.STATE)

    def tearDown(self):
        self.A._rm, self.A.J.STATE = self.orig
        os.environ.pop(RM.SOCK_ENV, None)

    def test_off_is_today(self):
        A = self.A
        with mock.patch.dict(os.environ, {'SNB_RM': 'off', 'SNB_SLOTS': '9'}):
            self.assertIsNone(A.rm_start())
            self.assertEqual(A.slots_max(), 4, 'בלי המנהל — עד 4 כמו היום')

    def test_on_starts_and_admits_by_base(self):
        A = self.A
        A.J.STATE = Path(self.d) / 'job.json'
        with mock.patch.dict(os.environ, {'SNB_RM': 'on', 'SNB_SLOTS': ''}), mock.patch.object(A, 'mem_limit_mb', lambda: 30000), \
                mock.patch.object(A, '_meminfo', lambda: {'MemAvailable': 20000 * 1024}), mock.patch.object(RM, 'used_ratio', lambda lim, mi=None: 0.3):
            lg = A.rm_start()
            self.assertIsNotNone(lg)
            self.assertEqual(os.environ[RM.SOCK_ENV], str(Path(self.d) / 'rm.sock'))
            self.assertEqual(A.slots_max(), 8)
            fit = A.mem_fit({})
            self.assertEqual((fit['a'], fit['b'], fit['ka'], fit['ha']), (RM.BASE_MB, 0, RM.BASE_MB, RM.BASE_MB), 'לשרתון: כל עבודה = בסיס')
            self.assertGreater(fit['mb'], RM.BASE_MB)
            c = RM.Client()
            c.mem('align', 0, mb=int(A.rm_cap(30000, 1)))          # שריון שתופס את כל המקום — אין מקום לבסיס של עוד עבודה
            self.assertEqual(A.mem_fit({1: None})['mb'], 0)
            c.close()
        with mock.patch.object(A, 'mem_limit_mb', lambda: 30000), mock.patch.object(RM, 'used_ratio', lambda lim, mi=None: 0.9), \
                mock.patch.object(A, '_meminfo', lambda: {'MemAvailable': 20000 * 1024}):
            fit = A.mem_fit({})
            self.assertEqual((fit['mb'], fit.get('ps')), (0, 1), 'הזיכרון בפועל מעל 85% — לא מכניסים')


class WorkerFlowGate(unittest.TestCase):
    """שער האיכות מקצה לקצה: הזרימה המלאה של העובד (test_worker) עם מנהל משאבים חי ובלעדיו — אותן פקודות vt באותו סדר
    ואותם ארגומנטים, ואותן קריאות לשרתון."""

    def run_flow(self, with_rm):
        from tests import test_worker as TW
        t = TW.TestWorker('test_flow')
        t.setUp()
        try:
            env = {}
            srv = None
            if with_rm:
                path = t.tmp / 'rm.sock'
                srv = RM.Server(path, RM.Ledger(lambda: 50000, lambda: 0.0, 1), need=lambda k, du: 100, note=lambda *a: None).start()
                env = {'SNB_RM_SOCK': str(path)}
            outs = []
            for a in (('run', '--job', TW.JOB, '--key', TW.KEY, '--server', t.base, '--drive-api', t.base + '/drive/v3'),
                      ('prepare',), ('align',), ('finish',)):
                code, out = t.job(*a, env=env)
                self.assertEqual(code, 0, out)
                outs.append(out)
            out = '\n'.join(outs)
            log = (t.tmp / 'vt.log').read_text().replace(str(t.tmp), '<T>')
            reps = [{k: v for k, v in x.items() if k not in ('usage', 'trace', 'lx')} for x in t.fake.reports]
            if srv:
                self.assertEqual(srv.lg.view()['h'], 0)
                srv.close()
            return log, out, reps
        finally:
            t.tearDown()

    maxDiff = None

    def test_same_vt_sequence(self):
        a, _, ra = self.run_flow(False)
        b, out, rb = self.run_flow(True)
        # שורה שמתחילה בנתיב = תהליך רקע מקבילי (ציר הזמן בסיום) — הסדר שלו מול render תלוי בתזמון גם בלי המנהל
        main = lambda x: [ln for ln in x.splitlines() if not ln.startswith('<T>')]   # noqa: E731
        self.assertEqual(main(a), main(b), 'אותן פקודות vt, אותם ארגומנטים, אותו סדר')
        self.assertEqual(sorted(a.splitlines()), sorted(b.splitlines()), 'ואותו אוסף בדיוק')
        self.assertIn('align', a)
        self.assertEqual([sorted(x) for x in ra], [sorted(x) for x in rb], 'אותם דיווחים לשרתון (בלי rw — עבודה לבד לא מחכה)')
        self.assertIn('מנהל המשאבים: שריון', out, 'המנהל באמת היה בדרך')



class AsrPartCache(unittest.TestCase):
    """שכבה 5: תמלול שנעצר באמצע ממשיך מהמנה האחרונה — והפלט זהה בבייט לתמלול רצוף (סוג א/ב: אותו חישוב בדיוק)."""

    def setUp(self):
        import numpy as np
        self.np = np
        rng = np.random.default_rng(7)
        self.audio = rng.standard_normal(16000 * 200).astype(np.float32) * 0.1
        self.calls = [0]
        self.fail_at = [None]
        test = self

        class R:
            def __init__(self, x):
                k = float(np.abs(x).sum()) % 1.0
                self.tokens = [' a', 'b', ' c%d' % int(k * 1000), '.']
                self.timestamps = [0.1, 0.2 + k / 10, 0.5, 0.6]
                self.logprobs = [-0.1, -0.2, -k, -0.01]

        class Model:
            def with_timestamps(self):
                return self

            def recognize(self, xs, sample_rate=16000):
                test.calls[0] += 1
                if test.fail_at[0] is not None and test.calls[0] >= test.fail_at[0]:
                    raise MemoryError('fake')
                return [R(x) for x in xs] if isinstance(xs, list) else R(xs)

        class Vad:
            def segment_batch(self, x, lens, sr, **kw):
                n = int(lens[0])
                yield [(a, min(n, a + 16000 * 15)) for a in range(0, n, 16000 * 17)]

        fake = SimpleNamespace(load_model=lambda *a, **k: Model(), load_vad=lambda *a, **k: Vad())
        p = mock.patch.dict(sys.modules, {'onnx_asr': fake})
        p.start()
        self.addCleanup(p.stop)
        import vt.wav
        q = mock.patch.object(vt.wav, 'load', lambda path: (self.audio, 16000))
        q.start()
        self.addCleanup(q.stop)
        self.d = Path(tempfile.mkdtemp(prefix='asrc'))
        from vt import asr_parakeet as AP
        e = mock.patch.object(AP._WordCache, 'EVERY', 0.0)   # כל מנה נכתבת (בייצור — לכל היותר פעם ב־15 שנ׳)
        e.start()
        self.addCleanup(e.stop)

    def test_resume_identical(self):
        from vt import asr_parakeet as AP
        full = json.dumps(AP.transcribe('x.wav'), sort_keys=True)
        n_full = self.calls[0]
        part = self.d / 'asr.part.json'
        self.calls[0], self.fail_at[0] = 0, 4
        with self.assertRaises(MemoryError):
            AP.transcribe('x.wav', cache=str(part))
        kept = len(json.loads(part.read_text())['r'])
        self.assertGreaterEqual(kept, 2, 'המנות שכבר תומללו נשמרו')
        self.calls[0], self.fail_at[0] = 0, None
        got = json.dumps(AP.transcribe('x.wav', cache=str(part)), sort_keys=True)
        self.assertEqual(got, full, 'זהה בבייט לתמלול רצוף')
        self.assertEqual(self.calls[0], n_full - kept, 'המנות שהצליחו לא תומללו שוב')
        self.assertFalse(part.exists(), 'נמחק בסיום — לא נכנס לנקודת השמירה')

    def test_other_audio_not_reused(self):
        from vt import asr_parakeet as AP
        part = self.d / 'asr.part.json'
        self.fail_at[0] = 3
        with self.assertRaises(MemoryError):
            AP.transcribe('x.wav', cache=str(part))
        self.audio = self.audio * 0.5                    # קול אחר (הסרטון הצטרף) — המפתח שונה
        self.calls[0], self.fail_at[0] = 0, None
        a = AP.transcribe('x.wav', cache=str(part))
        self.calls[0] = 0
        b = AP.transcribe('x.wav')
        self.assertEqual(json.dumps(a, sort_keys=True), json.dumps(b, sort_keys=True))


if __name__ == '__main__':
    unittest.main()

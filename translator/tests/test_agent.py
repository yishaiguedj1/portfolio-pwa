"""הסוכן של השרת (agent.py) — מול שרתון מדומה בלבד: משיכה עם טוקן השרת, בלי פורט פתוח, ניקוי אחרי כל עבודה.

הרצה: python3 -m unittest tests.test_agent   (מתוך translator/)
"""
import json
import time
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent.parent
WTOK = 'w' * 40 + '_-1'
JOB = 'jAbCdEfGhIjKlMnOpQrS-'
KEY = 'K' * 40 + '_-9'


class Fake:
    def __init__(self):
        self.polls, self.reports, self.auth, self.next_job, self.fail, self.hb = 0, [], [], None, 0, []
        fake = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, st, obj):
                b = json.dumps(obj).encode()
                self.send_response(st)
                self.send_header('Content-Length', str(len(b)))
                self.end_headers()
                self.wfile.write(b)

            def do_GET(self):
                if self.path.startswith('/drive/v3/about') and self.headers.get('Authorization') == 'Bearer ya29.T':
                    return self._send(200, {'user': {'emailAddress': 'x@example.com'}})
                return self._send(404, {})

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
                if body.get('op') == 'poll':
                    fake.polls += 1
                    fake.hb.append(body.get('hb'))
                    fake.auth.append(self.headers.get('Authorization'))
                    if fake.fail:
                        fake.fail -= 1
                        return self._send(503, {'ok': False})
                    if self.headers.get('Authorization') != 'Bearer ' + WTOK:
                        return self._send(401, {'ok': False, 'error': 'auth'})
                    jb, fake.next_job = fake.next_job, None
                    return self._send(200, {'ok': True, 'job': jb})
                if body.get('job') != JOB or body.get('key') != KEY:
                    return self._send(403, {'ok': False, 'error': 'bad_key', 'stop': True})
                if body['op'] == 'claim':
                    return self._send(200, {'ok': True, 'job': {'kind': 'ping'}, 'drive': {'token': 'ya29.T'}})
                if body['op'] == 'report':
                    fake.reports.append(body)
                    return self._send(200, {'ok': True})
                return self._send(400, {'ok': False})

        self.srv = ThreadingHTTPServer(('127.0.0.1', 0), H)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    @property
    def url(self):
        return 'http://127.0.0.1:%d' % self.port


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.fake = Fake()
        self.tmp = Path(tempfile.mkdtemp())
        self.env = dict(os.environ, SNB_SERVER=self.fake.url, SNB_WORKER_TOKEN=WTOK, SNB_DRIVE_API=self.fake.url + '/drive/v3',
                        VT_WORK=str(self.tmp / 'work'), SNB_STATE=str(self.tmp / 'state'), HOME=str(self.tmp / 'home'),
                        SNB_POLL_S='0.1')
        (self.tmp / 'home').mkdir()

    def tearDown(self):
        self.fake.srv.shutdown()
        self.fake.srv.server_close()

    def agent(self, *extra, env=None):
        return subprocess.run([sys.executable, str(HERE / 'agent.py'), '--once', *extra], env=env or self.env,
                              capture_output=True, text=True, timeout=60)

    def test_idle_poll_uses_server_token(self):
        r = self.agent()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.fake.polls, 1)
        self.assertEqual(self.fake.auth, ['Bearer ' + WTOK])
        self.assertNotIn(WTOK, r.stdout + r.stderr, 'הטוקן לא מודפס לעולם')
        hb = self.fake.hb[0]
        self.assertEqual(hb['busy'], '')
        self.assertTrue(0 <= hb['disk'] <= 100 and hb['free'] >= 0 and 'mem' in hb, 'דופק: דיסק, זיכרון — מספרים בלבד')
        self.assertEqual(set(hb) - {'v', 'busy', 'disk', 'free', 'load', 'mem', 'up', 'iso', 'iw', 'al', 'ev', 'cpu', 'nj', 'js', 'mx', 'vi', 'vx', 'lb', 'mm', 'mp'}, set(), 'בלי שום שדה מעבר למספרים, לגרסה ולקודים הקבועים')
        mm = hb.get('mm') or {}                     # 18/11/2026: מודל הזיכרון — מסלולים מקטלוג, מספרים וקודי שלב בלבד
        self.assertTrue(set(mm) <= {'tr', 'ka', 'vi', 'vh', 'rr', 'tt', 'pk'} and all(isinstance(v, int) for k, x in mm.items() if k != 'pk' for v in x)
                        and all(isinstance(x[1], int) and isinstance(x[2], int) and len(x) == 4 for x in mm.get('pk', [])), 'mm: מספרים וקודים בלבד')
        self.assertEqual(hb.get('vi'), 1, '9/11/2026: יכולת קבועה — העובד מריץ ניתוח סרטונים (שומר הלקיחה בשרתון)')
        self.assertEqual([k for _, k in hb['ev']], ['up'], 'ת7: יומן השרת — "הסוכן עלה" נשלח כבר בפנייה הראשונה')
        self.assertTrue(all(isinstance(t, int) and t > 1.6e9 for t, _ in hb['ev']))
        self.assertIn(hb['al'], ('o', 't'), 'שלב 4.1: מנוע היישור — קוד קבוע (בלי גרפים בבדיקה = torch)')
        self.assertIn(hb['iso'], ('g', 'r'), 'ת2: בידוד הקופסה — קוד קבוע')
        self.assertTrue(hb.get('iw', 'mem') in ('mem', 'missing', 'selftest', 'manual'))

    def test_runs_job_and_cleans_everything(self):
        work = self.tmp / 'work'
        (work / 'old-project').mkdir(parents=True)
        (work / 'old-project' / 'video.mp4').write_bytes(b'x' * 1000)      # שארית מהפעלה שנקטעה
        self.fake.next_job = {'id': JOB, 'key': KEY, 'kind': 'ping'}
        r = self.agent()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue(any(x.get('done') and x.get('checks') == {'drive': True} for x in self.fake.reports), 'העבודה רצה, Drive נגיש, ודווחה')
        self.assertEqual(list(work.iterdir()), [], 'אחרי העבודה לא נשאר כלום — גם לא .busy')
        self.assertFalse((self.tmp / 'state' / 'job.json').exists(), 'מפתח העבודה נמחק מהדיסק')
        self.assertNotIn(KEY, r.stdout + r.stderr)

    def test_bad_job_shape_ignored(self):
        self.fake.next_job = {'id': '../../etc', 'key': KEY}
        r = self.agent()
        self.assertEqual(r.returncode, 0)
        self.assertEqual(self.fake.reports, [])

    def test_server_error_backs_off(self):
        self.fake.fail = 1
        r = self.agent()
        self.assertEqual(r.returncode, 0)
        self.assertIn('השרתון לא זמין (http_503)', r.stdout)

    def test_reports_job_cut_by_restart(self):
        """14/10/2026: הסוכן עולה ומוצא עבודה שרצה (.busy + קובץ המצב) — השרת הופעל מחדש באמצע. מדווח worker_lost
        (השרתון: תקלה חולפת → "המשך" אוטומטי), ואז מנקה. בלי זה העבודה נשארה "רצה" עד שעתיים."""
        work, state = self.tmp / 'work', self.tmp / 'state'
        work.mkdir(parents=True)
        state.mkdir(parents=True)
        (work / '.busy').write_text(JOB)
        (state / 'job.json').write_text(json.dumps({'job': JOB, 'key': KEY, 'server': self.fake.url,
                                                    'drive_api': self.fake.url + '/drive/v3'}))
        r = self.agent()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        lost = [x for x in self.fake.reports if x.get('err') == 'worker_lost']
        self.assertEqual(len(lost), 1, r.stdout + r.stderr)
        self.assertTrue(lost[0].get('fail'))
        self.assertFalse((state / 'job.json').exists(), 'אחרי הדיווח — הניקוי הרגיל')
        self.assertFalse((work / '.busy').exists(), '20/10/2026: .busy שנשאר מעבודה שנקטעה נמחק — אחרת המעדכן לא מחליף גרסה לעולם')
        self.assertIn('lost', [k for _, k in self.fake.hb[0]['ev']], 'יומן השרת: "עבודה נקטעה"')
        self.assertNotIn(KEY, r.stdout + r.stderr)

    def test_no_report_without_busy(self):
        state = self.tmp / 'state'
        state.mkdir(parents=True)
        (state / 'job.json').write_text(json.dumps({'job': JOB, 'key': KEY, 'server': self.fake.url, 'drive_api': self.fake.url + '/drive/v3'}))
        r = self.agent()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual([x for x in self.fake.reports if x.get('err') == 'worker_lost'], [], 'בלי .busy — לא עבודה שנקטעה')

    def test_stale_busy_removed_on_start(self):
        # 20/10/2026: .busy בלי קובץ מצב (העבודה כבר נמחקה / בוטלה) — בעלייה אף עבודה לא רצה, אז הוא שארית
        work = self.tmp / 'work'
        work.mkdir(parents=True)
        (work / '.busy').write_text(JOB)
        r = self.agent()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertFalse((work / '.busy').exists())
        self.assertEqual(self.fake.hb[0]['busy'], '', 'הדופק: לא עסוק')

    def test_refuses_foreign_server_and_bad_token(self):
        r = self.agent(env=dict(self.env, SNB_SERVER='https://evil.example.com'))
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(self.fake.polls, 0)
        r = self.agent(env=dict(self.env, SNB_WORKER_TOKEN='short'))
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(self.fake.polls, 0)


class OrphanUnit(unittest.TestCase):
    """14/10/2026: עבודה שחרגה מהזמן — נעצרת כל קבוצת התהליכים שלה (vt, ffmpeg), לא רק job.py."""

    def test_timeout_kills_grandchildren(self):
        sys.path.insert(0, str(HERE))
        import agent
        tmp = Path(tempfile.mkdtemp())
        pidf = tmp / 'gc.pid'
        (tmp / 'job.py').write_text(
            'import subprocess, sys, time\n'
            'p = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])\n'
            'open(%r, "w").write(str(p.pid))\n'
            'time.sleep(60)\n' % str(pidf))
        saved = agent.HERE
        agent.HERE = tmp
        self.addCleanup(setattr, agent, 'HERE', saved)
        rc = agent.run_child([], 2)
        self.assertEqual(rc, 124)
        gc = int(pidf.read_text())
        import time
        for _ in range(50):
            try:
                os.kill(gc, 0)
            except ProcessLookupError:
                break
            try:                                   # זומבי (נכד שהורה מת — אצל init) עדיין "קיים"; לבדוק את המצב
                if Path('/proc/%d/stat' % gc).read_text().split()[2] == 'Z':
                    break
            except OSError:
                break
            time.sleep(0.1)
        else:
            self.fail('הנכד (vt) עוד רץ אחרי שהעבודה חרגה מהזמן')


class EventLogUnit(unittest.TestCase):
    """ת7: יומן השרת — קודים קבועים, רצף של אותה תקלה לא ממלא את היומן, עד 12 אירועים."""

    def setUp(self):
        sys.path.insert(0, str(HERE))
        import agent
        self.A = agent
        agent._events.clear()

    def test_end_codes(self):
        e = self.A.end_code
        self.assertEqual([e(0), e(1), e(2), e(124), e(137), e(-9), e(3), e(4)], ['done', 'fail', 'stop', 'timeout', 'oom', 'oom', 'park', 'crash'])

    def test_repeated_net_collapses(self):
        for _ in range(5):
            self.A.ev('net')
        self.A.ev('up')
        self.A.ev('net')
        self.assertEqual([k for _, k in self.A.ev_list()], ['net', 'up', 'net'])
        for _ in range(20):
            self.A.ev('job')
        self.assertEqual(len(self.A.ev_list()), 12)


class HandleUnit(unittest.TestCase):
    """handle(): עבודת תרגום = run ואז auto; חריגת זמן = דיווח כשל; הניקוי קורה תמיד."""

    def test_crash_code(self):
        sys.path.insert(0, str(HERE))
        import agent
        # 0 = הצליח, 1 = כבר דיווח, 2 = "עצור" — בלי דיווח; כל השאר = דיווח (אחרת העבודה "רצה" עד STALE_MS)
        self.assertEqual([agent.crash_code(rc) for rc in (0, 1, 2, 3)], ['', '', '', ''], '3 = חזרה לתור (מחכה לסרטון) — דווח כבר')
        self.assertEqual(agent.crash_code(124), 'job_timeout')
        self.assertEqual(agent.crash_code(137), 'worker_oom', 'SIGKILL של מנהל הזיכרון')
        self.assertEqual(agent.crash_code(-9), 'worker_oom')
        self.assertEqual(agent.crash_code(-11), 'worker_crash')
        self.assertEqual(agent.crash_code(4), 'worker_crash')

    def test_tr_runs_auto_and_cleanup_on_crash(self):
        tmp = Path(tempfile.mkdtemp())
        saved = {k: os.environ.get(k) for k in ('VT_WORK', 'SNB_STATE')}
        os.environ['VT_WORK'] = str(tmp / 'w')
        os.environ['SNB_STATE'] = str(tmp / 's')
        sys.path.insert(0, str(HERE))
        import importlib
        import job
        import agent
        importlib.reload(job)
        importlib.reload(agent)
        calls = []

        def child(args, timeout):
            calls.append(args[0])
            self.assertTrue(agent.BUSY.exists(), 'בזמן עבודה — קובץ busy (המעדכן לא מחליף גרסה)')
            (job.VT_WORK / 'proj').mkdir(parents=True, exist_ok=True)
            (job.VT_WORK / 'proj' / 'a.mp4').write_bytes(b'v')
            job.LADDER_DIR.mkdir(parents=True, exist_ok=True)              # איכויות הצפייה — בתיקיית העבודה
            (job.LADDER_DIR / 'top.mp4').write_bytes(b'v')
            (job.STATE.parent / 'ladder').mkdir(parents=True, exist_ok=True)   # שארית מגרסה קודמת ב־/state
            if args[0] == 'auto':
                raise RuntimeError('crash')
            return 0
        agent.run_child = child

        def restore():                          # קודם הסביבה, ואז טעינה מחדש — כך שאר הבדיקות רואות את הנתיבים הרגילים
            for k, v in saved.items():
                os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
            importlib.reload(job)
            importlib.reload(agent)
        self.addCleanup(restore)
        with self.assertRaises(RuntimeError):
            agent.handle({'id': JOB, 'key': KEY, 'kind': 'tr'}, job.SERVER)
        self.assertEqual(calls, ['run', 'auto'])
        self.assertEqual(list(job.VT_WORK.iterdir()), [], 'גם בקריסה — הסרטון נמחק')
        self.assertFalse((job.STATE.parent / 'ladder').exists(), 'שארית האיכויות ב־/state (tmpfs של 16MB) נמחקת')
        self.assertTrue(str(job.LADDER_DIR).startswith(str(job.VT_WORK)), 'האיכויות בדיסק העבודה, לא ב־/state (תקלה 10/10)')


    def test_every_job_kind_runs_auto(self):
        """22/10/2026 (באג חמור): מאז שהשרתון שולח את הסוג — הפקה מחדש (rr) וגיליון AI (ai) נלקחו ולא הורצו.
        job.py auto מפנה כל סוג; רק בדיקת חיבור (ping) בלי auto. AUTO_KINDS = WORKER_KINDS של השרתון בלי ping"""
        sys.path.insert(0, str(HERE))
        import re as _re
        import agent
        src = (HERE.parent / 'ibkr-proxy' / 'lib' / 'studio.js').read_text(encoding='utf-8')
        wk = _re.findall(r"'(\w+)'", _re.search(r'const WORKER_KINDS = \[([^\]]*)\]', src).group(1))
        self.assertEqual(set(agent.AUTO_KINDS), set(wk) - {'ping'})
        for kind, want in (('rr', ['run', 'auto']), ('ai', ['run', 'auto']), ('ping', ['run']), (None, ['run', 'auto'])):
            calls = []
            orig = agent.run_child
            agent.run_child = lambda args, timeout, c=calls: (c.append(args[0]), 0)[1]
            try:
                jb = {'id': JOB, 'key': KEY}
                if kind:
                    jb['kind'] = kind
                agent.handle(jb, agent.J.SERVER)
            finally:
                agent.run_child = orig
            self.assertEqual(calls, want, kind)


if __name__ == '__main__':
    unittest.main()


class BootPollUnit(unittest.TestCase):
    """20/10/2026: הפנייה הראשונה אחרי העלייה (boot) — השרתון מסמן worker_lost לעבודה שנקטעה אצל השרת הזה.
    רק ב־poll, ורק עד התשובה התקינה הראשונה (תקלת רשת — boot נשלח שוב בפעם הבאה)."""

    def test_boot_only_first_ok_poll(self):
        sys.path.insert(0, str(HERE))
        import agent
        sent = []
        answers = [(200, {'ok': True, 'job': None}), (503, {}), (200, {'ok': True, 'job': None}), (200, {'ok': True, 'job': None})]

        def fake_http(method, url, body, headers=None, timeout=None):
            sent.append(dict(body))
            st, j = answers.pop(0)
            return st, j, {}
        saved_http, saved_boot = agent.J.http, agent._boot
        agent.J.http, agent._boot = fake_http, True
        self.addCleanup(setattr, agent.J, 'http', saved_http)
        self.addCleanup(setattr, agent, '_boot', saved_boot)
        agent.poll('https://x', 't', 'beat', 'j' + 'a' * 20)   # דופק — בלי boot
        agent.poll('https://x', 't')                           # 503 — עוד לא "עלינו", ישלח שוב
        agent.poll('https://x', 't')                           # התשובה התקינה הראשונה
        agent.poll('https://x', 't')
        self.assertEqual([b.get('boot') for b in sent], [None, True, True, None])



class ViGateHbUnit(unittest.TestCase):
    """10/11/2026: הניתוח עם Claude סגור (SNB_VI_LIVE כבוי) — הדופק מדווח vx, והשרתון דוחה ניתוח לא יבש ביצירה,
    לפני שהטלפון מעלה את הסרטון. התנאי = analyze.live_ok."""

    def test_vx_follows_live_gate(self):
        sys.path.insert(0, str(HERE))
        import agent
        import analyze
        saved = os.environ.get('SNB_VI_LIVE')
        try:
            for val in (None, '0', '1'):
                if val is None:
                    os.environ.pop('SNB_VI_LIVE', None)
                else:
                    os.environ['SNB_VI_LIVE'] = val
                hb = agent.host_info()
                self.assertEqual(hb.get('vi'), 1)
                self.assertEqual(hb.get('vx') == 1, not analyze.live_ok(), val)
        finally:
            if saved is None:
                os.environ.pop('SNB_VI_LIVE', None)
            else:
                os.environ['SNB_VI_LIVE'] = saved


class DiskLowUnit(unittest.TestCase):
    """26/10/2026: פחות מ־DISK_MIN_GB פנויים — בקשת עבודה הופכת לדופק בלבד (hb.dl), וחוזרת כשיש מקום."""

    def test_no_new_job_when_disk_low(self):
        sys.path.insert(0, str(HERE))
        import agent
        sent = []

        def fake_http(method, url, body, headers=None, timeout=None):
            sent.append(dict(body))
            return 200, {'ok': True, 'job': None}, {}
        free = {'gb': 3.0}
        real = agent.shutil.disk_usage

        def fake_du(p):
            return type('U', (), {'total': 150e9, 'used': 150e9 - free['gb'] * 1e9, 'free': free['gb'] * 1e9})()
        saved = (agent.J.http, agent.DISK_MIN_GB, agent._boot)
        agent.J.http, agent.DISK_MIN_GB, agent._boot = fake_http, 8.0, False
        agent.shutil.disk_usage = fake_du
        self.addCleanup(setattr, agent.shutil, 'disk_usage', real)
        self.addCleanup(lambda: (setattr(agent.J, 'http', saved[0]), setattr(agent, 'DISK_MIN_GB', saved[1]), setattr(agent, '_boot', saved[2])))
        r = agent.poll('https://x', 't')
        self.assertEqual(sent[-1]['op'], 'beat')
        self.assertEqual(sent[-1]['hb'].get('dl'), 1)
        self.assertTrue(r.get('disk'))
        free['gb'] = 30.0
        agent.poll('https://x', 't')
        self.assertEqual(sent[-1]['op'], 'poll')
        self.assertNotIn('dl', sent[-1]['hb'])
        agent.DISK_MIN_GB = 0                     # כבוי
        free['gb'] = 1.0
        agent.poll('https://x', 't')
        self.assertEqual(sent[-1]['op'], 'poll')

JOB2 = 'jZyXwVuTsRqPoNmLkJiH-'
KEY2 = 'Q' * 40 + '_-8'


class SlotsFake(Fake):
    """שתי עבודות בתור; הלקיחה של הראשונה איטית (8 שנ׳) — כך הבקשה השנייה מגיעה כשהראשונה עוד רצה"""
    def __init__(self):
        super().__init__()
        self.queue = [{'id': JOB, 'key': KEY, 'kind': 'ping', 'dur': 600}, {'id': JOB2, 'key': KEY2, 'kind': 'ping', 'dur': 300}]
        self.bodies, self.claims = [], {}
        fake = self
        keys = {JOB: KEY, JOB2: KEY2}

        class H(self.srv.RequestHandlerClass):
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
                if body.get('op') == 'poll':
                    fake.polls += 1
                    fake.bodies.append(body)
                    jb = fake.queue.pop(0) if fake.queue else None
                    return self._send(200, {'ok': True, 'job': jb})
                if keys.get(body.get('job')) != body.get('key'):
                    return self._send(403, {'ok': False, 'error': 'bad_key', 'stop': True})
                if body['op'] == 'claim':
                    fake.claims[body['job']] = time.time()
                    if body['job'] == JOB:
                        time.sleep(8)
                    return self._send(200, {'ok': True, 'job': {'kind': 'ping'}, 'drive': {'token': 'ya29.T'}})
                if body['op'] == 'report':
                    fake.reports.append(body)
                    return self._send(200, {'ok': True})
                return self._send(400, {'ok': False})
        self.srv.RequestHandlerClass = H


class SlotsTests(unittest.TestCase):
    """21/10/2026: כמה עבודות במקביל — כל אחת בתהליך ובתיקיות משלה, והבקשה לעוד עבודה כוללת כמה זיכרון פנוי"""

    def test_two_jobs_in_parallel(self):
        fake = SlotsFake()
        tmp = Path(tempfile.mkdtemp())
        (tmp / 'home').mkdir()
        env = dict(os.environ, SNB_SERVER=fake.url, SNB_WORKER_TOKEN=WTOK, SNB_DRIVE_API=fake.url + '/drive/v3',
                   VT_WORK=str(tmp / 'work'), SNB_STATE=str(tmp / 'state'), HOME=str(tmp / 'home'), SNB_POLL_S='0.2',
                   SNB_SLOTS='2', SNB_STOP_AFTER='2', SNB_MEM_DB=str(tmp / 'cache' / 'mem.json'))
        try:
            r = subprocess.run([sys.executable, str(HERE / 'agent.py')], env=env, capture_output=True, text=True, timeout=90)
        finally:
            fake.srv.shutdown()
            fake.srv.server_close()
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 0, out)
        done = {x.get('job') for x in fake.reports if x.get('done')}
        self.assertEqual(done, {JOB, JOB2}, 'שתי העבודות רצו ודווחו')
        self.assertLess(fake.claims[JOB2] - fake.claims[JOB], 8, 'השנייה נלקחה בזמן שהראשונה עוד רצה — במקביל, לא בתור')
        fits = [b.get('fit') for b in fake.bodies if b.get('fit')]
        self.assertTrue(fits, 'הבקשה לעוד עבודה (כשאחת רצה) כוללת כמה זיכרון פנוי')
        f = fits[0]
        self.assertTrue(all(isinstance(f[k], (int, float)) for k in ('mb', 'a', 'b', 'ra', 'rb', 'ai')), f)
        self.assertTrue(any((b.get('hb') or {}).get('nj') == 1 for b in fake.bodies), 'הדופק: כמה עבודות רצות')
        self.assertTrue(all(isinstance((b.get('hb') or {}).get('cpu'), int) for b in fake.bodies), 'הדופק: הליבות המותרות')
        self.assertEqual(list((tmp / 'work').iterdir()), [], 'אחרי שתי העבודות לא נשאר כלום — גם לא תיקיות המשבצות')
        self.assertFalse(any((tmp / 'state').glob('s*')), 'מצב העבודות (כולל המפתחות) נמחק')
        self.assertNotIn(KEY, out)
        self.assertNotIn(KEY2, out)
        self.assertIn('שיא זיכרון', out, 'השיא של כל עבודה נמדד')
        self.assertFalse((tmp / 'cache' / 'mem.json').exists(), 'בדיקת חיבור לא נכנסת למאגר השיאים (רק תרגום / הפקה / AI)')


class MemUnit(unittest.TestCase):
    # 5/12/2026: הבדיקות כאן — המודל של דור 1 (הקול כולו בזיכרון, SNB_WAV_LAZY=off). דור 2 — MemGen2 למטה
    def setUp(self):
        sys.path.insert(0, str(HERE))
        import agent
        self.A = agent
        p = mock.patch.dict(os.environ, {'SNB_WAV_LAZY': 'off'})
        p.start()
        self.addCleanup(p.stop)

    def test_need_and_learning(self):
        A = self.A
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            base = A.mem_need('tr', 3600)
            self.assertEqual(base, round((4600 + 22 * 60) * 1.1), 'לפני מדידות — ה־prior × מרווח')
            A.mem_note('tr', 600, 9000)                   # שיא גבוה מה־prior — המודל עולה
            self.assertGreater(A.mem_need('tr', 3600), base)
            A.mem_note('tr', 600, 100)                    # שיא נמוך — לא מוריד מתחת ל־prior (שמרני)
            self.assertEqual(A.mem_model('tr')[0], round(9000 - 22 * 10))
            self.assertEqual(A.mem_need('ai', 0), round(700 * 1.1))

    def test_learning_lowers_after_enough_samples(self):
        # 05/11/2026: מ־3 מדידות — המודל יורד לקראת השיא שנמדד, אבל לא מתחת ל־80% מה־prior; שיא גבוה תמיד מעלה
        A = self.A
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            A.mem_note('tr', 4800, 5300)
            A.mem_note('tr', 4800, 5200)
            self.assertEqual(A.mem_model('tr')[0], 4600, 'פחות מ־3 מדידות — עוד ה־prior')
            A.mem_note('tr', 600, 3900)
            self.assertEqual(A.mem_model('tr')[0], round(4600 * 0.8), 'הרצפה: 80% מה־prior')
            self.assertLess(A.mem_need('tr', 3600) * 3, 17800, '3 עבודות של שעה נכנסות בייצור של CX53 היום')
            A.mem_note('tr', 600, 4400)                   # 4400 - 220 = 4180 — מעל הרצפה
            self.assertEqual(A.mem_model('tr')[0], 4180)
            A.mem_note('tr', 600, 9000)
            self.assertEqual(A.mem_model('tr')[0], round(9000 - 22 * 10), 'שיא גבוה — המודל עולה מיד')
            self.assertEqual(A.mem_model('rr')[0], 2200, 'סוג אחר — לא מושפע')

    def test_paths_learn_apart(self):
        # 18/11/2026: קריוקי וניתוח בעברית — מודל משלהם; שיר כבד לא מנפח את השריון של כל תרגום אחריו
        A = self.A
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            A.mem_note('ka', 240, 9500, 'tr')
            self.assertEqual(A.mem_model('tr')[0], 4600, 'תרגום לא מושפע מקריוקי')
            self.assertEqual(A.mem_model('ka')[0], round(9500 - 22 * 4))
            A.mem_note('vh', 2700, 9800, 'al')
            self.assertEqual(A.mem_model('vi')[0], 4600, 'ניתוח באנגלית לא מושפע מניתוח בעברית')
            self.assertEqual(A.mem_need('vx', 2700), A.mem_need('vh', 2700), 'אוטומטי — הגבוה מבין השניים')
            A.mem_note('vx', 600, 100, 'BAD stage!')
            raw = json.loads(A.MEM_DB.read_text())
            self.assertEqual(raw[-1], ['vh', 600, 100, ''], 'אוטומטי נלמד כעברית; שלב לא תקין — ריק')
            self.assertEqual(raw[0], ['ka', 240, 9500, 'tr'])

    def test_old_samples_split(self):
        # מדידות מלפני הפיצול (3 שדות): "תרגום" קצר → קריוקי, ארוך → תרגום; "ניתוח" → שני המסלולים
        A = self.A
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            A.MEM_DB.write_text(json.dumps([['tr', 300, 9900], ['tr', 3600, 5000], ['vi', 2700, 9800], ['rr', 600, 1000],
                                            ['tr', 'x', 1], ['zz', 1, 1], ['tr', 1, 1, 5]]))
            self.assertEqual(A.mem_model('tr')[0], 4600, 'השיא הכבד הקצר עבר לקריוקי — תרגום חוזר ל־prior')
            self.assertEqual(A.mem_model('ka')[0], round(9900 - 22 * 5))
            self.assertEqual(A.mem_model('vi')[0], A.mem_model('vh')[0])
            self.assertEqual(A.mem_model('vh')[0], round(9800 - 22 * 45))
            # המקרה מהטלפון: תרגום של 25 דק׳ ליד ניתוח בעברית — צריך ~5.7GB, לא 11
            self.assertEqual(A.mem_need('tr', 1500), round((4600 + 22 * 25) * 1.1))
            A.mem_note('tr', 1500, 4000, 'al')
            raw = json.loads(A.MEM_DB.read_text())
            self.assertEqual(len(raw), 5, 'הישנות נשמרות כמו שהן (בלי שכפול), לא תקינות נזרקות')
            self.assertEqual(raw[0], ['tr', 300, 9900])

    def test_mem_kind(self):
        A = self.A
        self.assertEqual(A.mem_kind({'kind': 'tr', 'mk': 'ka'}), 'ka')
        self.assertEqual(A.mem_kind({'kind': 'tr', 'mk': 'vh'}), 'tr', 'mk שלא מתאים לסוג — נזרק')
        self.assertEqual(A.mem_kind({'kind': 'tr', 'vi': 1, 'mk': 'vx'}), 'vx')
        self.assertEqual(A.mem_kind({'kind': 'tr', 'vi': 1, 'vo': 1, 'mk': 'vh'}), 'ai', '"אמת שוב" — קל, בלי קשר לשפה')
        self.assertEqual(A.mem_kind({'kind': 'rr', 'mk': 'ka'}), 'rr')

    def test_view_and_fit_fields(self):
        A = self.A
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            A.MEM_DB.write_text(json.dumps([['tr', 300, 9900]]))
            A.mem_note('vh', 2700, 9800, 'al')
            v = A.mem_view()
            self.assertEqual(sorted(k for k in v if k != 'pk'), sorted(A.MEM_VIEW))
            self.assertEqual(v['ka'][1], 1)
            self.assertEqual(v['tr'], [round((4600 + 22 * 60) * 1.1), 0])
            self.assertEqual(v['pk'], [['tr', 5, 9900, ''], ['vh', 45, 9800, 'al']])
            from unittest import mock
            with mock.patch.object(A, 'mem_limit_mb', return_value=23808), mock.patch.object(A, 'mem_pressure', return_value=0.0), \
                    mock.patch.object(A, '_meminfo', return_value={}), mock.patch.object(A, 'perf_dmax', return_value=None):
                f = A.mem_fit({})
            self.assertEqual((f['ka'], f['ks']), (round((9900 - 110) * 1.1), round(22 * 1.1, 1)))
            self.assertEqual((f['ha'], f['hs']), (round((9800 - 990) * 1.1), round(22 * 1.1, 1)))
            self.assertEqual(f['a'], round(4600 * 1.1))

    def test_peak_stage(self):
        A = self.A
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            sl = A.Slot(1, {'id': 'j' + 'a' * 20, 'kind': 'tr', 'mk': 'ka', 'dur': 240})
            self.assertEqual((sl.kind, sl.mk), ('tr', 'ka'))
            sl.state = Path(d)
            sl.p = mock.Mock(pid=1)
            sl.p.poll.return_value = None
            for rss, st in ((3000, 'tr'), (7000, 'al'), (5000, 'bn')):
                (Path(d) / 'prog.json').write_text(json.dumps({'st': st}))
                with mock.patch.object(A, 'tree_rss_mb', return_value=rss):
                    sl.sample({})
            self.assertEqual((sl.peak, sl.pst), (7000, 'al'), 'השלב של השיא — לא של הדגימה האחרונה')

    def test_tail_releases_reservation(self):
        """18/11/2026: בזנב (lt ב־prog.json) העבודה שומרת רק את השיא הצפוי של מה שנשאר — או את מה שהיא תופסת ×1.1 אם יותר —
        ולא את השיא שכבר עבר. ערך משובש לא נכנס, ובלי lt — כמו קודם."""
        A = self.A
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            sl = A.Slot(1, {'id': 'j' + 'a' * 20, 'kind': 'tr', 'mk': 'vi', 'dur': 2700})
            sl.state = Path(d)
            sl.p = mock.Mock(pid=1)
            sl.p.poll.return_value = None

            def at(rss, prog):
                (Path(d) / 'prog.json').write_text(json.dumps(prog))
                with mock.patch.object(A, 'tree_rss_mb', return_value=rss):
                    sl.sample({})
                return sl.reserved()
            full = max(sl.need, 8000 * A.MEM_MARGIN)
            self.assertEqual(at(8000, {'st': 'al'}), full, 'לפני הזנב — השיא הצפוי')
            self.assertEqual(at(120, {'st': 'rv', 'lt': True}), full, 'bool אינו מספר')
            self.assertEqual(at(120, {'st': 'rv', 'lt': A.MEM_TAIL_MAX}), full, 'מחוץ לטווח — לא נכנס')
            self.assertEqual(at(120, {'st': 'rv', 'lt': 'x'}), full)
            self.assertEqual(at(120, {'st': 'rv', 'lt': 1600}), 1600, 'בזנב — השיא של מה שנשאר')
            self.assertEqual(at(2000, {'st': 'bn', 'lt': 1600}), 2000 * A.MEM_MARGIN, 'תופסת יותר מהזנב — מה שהיא תופסת ×1.1')
            self.assertEqual(sl.peak, 8000, 'השיא נשמר ללמידה (mem_note) — רק ההזמנה משתחררת')
            sl.need, sl.peak, sl.lt, sl.rss = 900, 0, 1600, 100
            self.assertEqual(sl.reserved(), 900, 'לעולם לא יותר מבלי זנב')

    def test_job_mem_tail_in_prog(self):
        """job.mem_tail כותב lt ל־prog.json מיד, ו־mirror_prog (כל עדכון שלב) שומר אותו."""
        sys.path.insert(0, str(HERE))
        import job
        from unittest import mock
        self.addCleanup(job._MEM_TAIL.__setitem__, 'mb', 0)
        with tempfile.TemporaryDirectory() as d, mock.patch.object(job, 'STATE', Path(d) / 'job.json'):
            pf = Path(d) / 'prog.json'
            job.mirror_prog('al', 0.5)
            self.assertNotIn('lt', json.loads(pf.read_text()), 'בלי זנב — אין lt')
            job.mem_tail(1600)
            self.assertEqual(json.loads(pf.read_text()).get('lt'), 1600)
            self.assertEqual(json.loads(pf.read_text()).get('st'), 'al', 'השאר נשמר')
            job.mirror_prog('rv', 0.1)
            self.assertEqual(json.loads(pf.read_text()).get('lt'), 1600, 'עדכון שלב לא מוחק את הזנב')
            job.mem_tail('x')
            self.assertEqual(job._MEM_TAIL['mb'], 1600, 'ערך משובש — בלי שינוי')

    def test_tail_model_and_learning(self):
        """4/12/2026 (גל 1 של מנהל העבודות): המודל של הזנב — רק לתרגום (מסלול tr), "קבוע,לדקה" עם המרווח; נלמד מ־mem_note('tt')
        בלי לגעת במודל של העבודה כולה; SNB_TAIL=off מכבה (השריון המלא, כמו עד היום)."""
        A = self.A
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            self.assertEqual(A.tail_model('tr'), '%d,%s' % (round(3400 * 1.1), round(6 * 1.1, 1)))
            for mk in ('ka', 'vi', 'vh', 'rr', 'ai', 'lb'):
                self.assertEqual(A.tail_model(mk), '', mk)
            with mock.patch.dict(os.environ, {'SNB_TAIL': 'off'}):
                self.assertEqual(A.tail_model('tr'), '')
            A.mem_note('tt', 3600, 5000, 'bn')
            self.assertEqual(A.mem_model('tt')[0], round(5000 - 6 * 60), 'שיא גבוה מה־prior — המודל עולה')
            self.assertEqual(A.mem_model('tr'), (4600, 22), 'הזנב לא נוגע במודל של העבודה כולה')
            v = A.mem_view()
            self.assertEqual(v['tt'][1], 1)
            self.assertEqual(v['pk'][-1], ['tt', 60, 5000, 'bn'])

    def test_mem_db_keeps_more(self):
        A = self.A
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            for i in range(100):
                A.mem_note('tr', 600, 5000 + i)
            self.assertEqual(len(A._mem_raw()), A.MEM_DB_N)
            self.assertEqual(A._mem_raw()[-1][2], 5099)

    def test_tail_peak_and_env(self):
        """השיא בזנב (tpk) נמדד רק אחרי lt — היישור שלפניו לא נכנס; המודל של הזנב עובר לעבודה ב־SNB_TT, רק לתרגום."""
        A = self.A
        from unittest import mock
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            sl = A.Slot(1, {'id': 'j' + 'a' * 20, 'kind': 'tr', 'dur': 3600})
            sl.state = Path(d)
            sl.p = mock.Mock(pid=1)
            sl.p.poll.return_value = None
            for rss, prog in ((9000, {'st': 'al'}), (800, {'st': 'tl', 'lt': 4136}), (3100, {'st': 'bn', 'lt': 4136}),
                              (900, {'st': 'sv', 'lt': 4136})):
                (Path(d) / 'prog.json').write_text(json.dumps(prog))
                with mock.patch.object(A, 'tree_rss_mb', return_value=rss):
                    sl.sample({})
            self.assertEqual((sl.peak, sl.tpk, sl.tst), (9000, 3100, 'bn'), 'השיא של היישור לא נכנס לזנב')
            for jb, want in (({'id': 'j' + 'b' * 20, 'kind': 'tr', 'dur': 60}, True),
                             ({'id': 'j' + 'c' * 20, 'kind': 'tr', 'mk': 'ka', 'dur': 60}, False),
                             ({'id': 'j' + 'd' * 20, 'kind': 'rr', 'dur': 60}, False)):
                s2 = A.Slot(2, jb)
                s2.state, s2.work = Path(d) / 's', Path(d) / 'w'
                with mock.patch.object(A.subprocess, 'Popen') as po, mock.patch.dict(os.environ, {'SNB_TT': ''}):
                    os.environ.pop('SNB_TT')
                    s2.start('https://x', 't')
                self.assertEqual('SNB_TT' in po.call_args.kwargs['env'], want, jb.get('mk') or jb['kind'])

    def test_job_tr_tail(self):
        """4/12/2026 (גל 1): job.tr_tail — הזנב לפי המודל מהסוכן (SNB_TT) והאורך; בלי מודל ומעל 1080p30 — בלי זנב."""
        sys.path.insert(0, str(HERE))
        import job
        from types import SimpleNamespace
        from unittest import mock
        self.addCleanup(job._MEM_TAIL.__setitem__, 'mb', 0)
        with tempfile.TemporaryDirectory() as d, mock.patch.object(job, 'STATE', Path(d) / 'job.json'):
            pd = Path(d) / 'p'
            pd.mkdir()
            ctx = SimpleNamespace(pdir=pd, st={'spec': {'dur': 1800}})
            md = {'duration': 3600, 'video': {'width': 1920, 'height': 1080, 'fps_float': 30}}
            (pd / 'media.json').write_text(json.dumps(md))
            with mock.patch.dict(os.environ, {'SNB_TT': ''}):
                self.assertEqual(job.tr_tail(ctx), 0, 'בלי מודל מהסוכן — בלי זנב')
            self.assertFalse((Path(d) / 'prog.json').exists())
            with mock.patch.dict(os.environ, {'SNB_TT': '3740,6.6'}):
                self.assertEqual(job.tr_tail_mb(ctx), round(3740 + 6.6 * 60))
                md['video'].update(width=3840, height=2160)
                (pd / 'media.json').write_text(json.dumps(md))
                self.assertEqual(job.tr_tail_mb(ctx), 0, 'מעל 1080p30 — עוד לא נמדד: השריון המלא')
                (pd / 'media.json').write_text(json.dumps({'duration': 'x'}))
                want = round(3740 + 6.6 * 30)
                self.assertEqual(job.tr_tail_mb(ctx), want, 'בלי וידאו ואורך — האורך מה־spec')
                self.assertEqual(job.tr_tail(ctx), want)
                self.assertEqual(json.loads((Path(d) / 'prog.json').read_text()).get('lt'), want)
            for bad in ('x', '3740', '3740,6.6,1', '-1,2', '99,1'):
                with mock.patch.dict(os.environ, {'SNB_TT': bad}):
                    self.assertEqual(job.tr_tail_mb(ctx), 0, bad)

    def test_poll_passes_mk(self):
        A = self.A
        ans = {'ok': True, 'job': {'id': 'j' + 'b' * 20, 'key': 'k' * 43, 'kind': 'tr', 'mk': 'ka', 'dur': 240}}
        saved = A.J.http
        A.J.http = lambda *a, **k: (200, ans, {})
        self.addCleanup(setattr, A.J, 'http', saved)
        self.assertEqual(A.poll('https://x', 't')['job'].get('mk'), 'ka')
        ans['job']['mk'] = '<x>'
        self.assertNotIn('mk', A.poll('https://x', 't')['job'])

    def test_hb_slot_ids(self):
        """21/11/2026: במצב משבצות הדופק נושא nj (גם 0) ו־js — מזהי העבודות שבאמת אצלו (השרתון משחרר "רצה" שאינה ברשימה)."""
        A = self.A
        old_mode, old_slots = A._slot_mode, dict(A._slots)
        try:
            A._slot_mode = True
            A._slots.clear()
            hb = A.host_info()
            self.assertEqual((hb.get('nj'), hb.get('js')), (0, []), 'פנוי — nj 0, js ריק')
            class S:
                id = 'j' + 'a' * 20
            A._slots[1] = S()
            hb = A.host_info()
            self.assertEqual((hb.get('nj'), hb.get('js')), (1, ['j' + 'a' * 20]))
            A._slot_mode = False
            A._slots.clear()
            self.assertNotIn('js', A.host_info(), 'מצב יחיד — בלי js (העבודה רצה בלי משבצת)')
        finally:
            A._slot_mode = old_mode
            A._slots.clear()
            A._slots.update(old_slots)

    def test_slots_by_cpu(self):
        A = self.A
        old = os.environ.pop('SNB_SLOTS', None)
        try:
            self.assertEqual(A.slots_max(), max(1, min(4, A.cpus_allowed() // 4)))
            os.environ['SNB_SLOTS'] = '9'
            self.assertEqual(A.slots_max(), 4, 'לכל היותר 4')
        finally:
            os.environ.pop('SNB_SLOTS', None)
            if old is not None:
                os.environ['SNB_SLOTS'] = old


class MemGen2(unittest.TestCase):
    """5/12/2026 (גל 2 של מנהל העבודות): הקול לפי חלק — שיפוע 8 לתרגום; מדידה נרשמת עם הדור; ישנה מנוכה בשיפוע הישן."""
    def setUp(self):
        sys.path.insert(0, str(HERE))
        import agent
        self.A = agent
        p = mock.patch.dict(os.environ, {'SNB_WAV_LAZY': ''})
        p.start()
        self.addCleanup(p.stop)

    def test_slope_and_gen(self):
        A = self.A
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            self.assertEqual(A.mem_gen(), 2)
            self.assertEqual(A.mem_model('tr'), (4600, 8))
            self.assertEqual(A.mem_need('tr', 3600), round((4600 + 8 * 60) * 1.1))
            for k in ('ka', 'vi', 'vh', 'tt', 'rr'):           # לא נמדדו בגל 2 — כמו קודם
                self.assertEqual(A.mem_model(k), A.MEM_PRIOR[k], k)
            A.mem_note('tr', 3600, 5000, 'al')
            self.assertEqual(json.loads(A.MEM_DB.read_text())[-1], ['tr', 3600, 5000, 'al', 2])
            self.assertEqual(A.mem_model('tr')[0], 4600, 'מתחת ל־prior — לא מוריד לפני 3 מדידות')

    def test_old_long_sample_not_inflating(self):
        """עבודה ארוכה מלפני גל 2 (שיא 9444 ב־270 דק׳) — מנוכה בשיפוע 22, לא ב־8 (אחרת הקבוע היה קופץ ל־7300)."""
        A = self.A
        old = [['tr', 270 * 60, 9444]]
        self.assertEqual(A.mem_model('tr', old), (4600, 8))
        self.assertEqual(A.mem_model('tr', [['tr', 270 * 60, 9444, 2]])[0], 9444 - 8 * 270)
        with tempfile.TemporaryDirectory() as d:
            A.MEM_DB = Path(d) / 'm.json'
            A.MEM_DB.write_text(json.dumps([['tr', 16200, 9444, 'al'], ['tr', 16200, 4485, 'al', 2], ['tr', 1, 2, '', True]]))
            self.assertEqual(A.mem_samples(), [['tr', 16200, 9444], ['tr', 16200, 4485, 2]], 'דור לא תקין — נזרק')
            self.assertEqual(A.mem_view()['pk'][-1], ['tr', 270, 4485, 'al'])

    def test_off_flag_back_to_gen1(self):
        A = self.A
        with mock.patch.dict(os.environ, {'SNB_WAV_LAZY': 'off'}):
            self.assertEqual(A.mem_gen(), 1)
            self.assertEqual(A.mem_model('tr', []), (4600, 22))

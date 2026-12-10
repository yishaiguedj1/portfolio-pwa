"""25/10/2026: יוטיוב בשרת דרך חשבון ייעודי — העובד. fetchurl.YtCookies (רק ליוטיוב, עותק פרטי לכל הרצה, החזרה של
העוגיות המעודכנות רק באותה גרסה, דיווח הצלחה/חסימה) ו־agent.yt_sync (משיכה רק כשהגרסה השתנתה, 0600, מחיקה כשהוסר,
put ודיווח). בלי רשת ובלי yt-dlp. הרצה: python3 -m unittest tests.test_ytck (מתוך translator/)"""
import json
import os
import stat
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetchurl as F  # noqa: E402

CK = '# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t1800000000\tSAPISID\taaa\n'


class YtCookiesTest(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        (self.d / 'ck.txt').write_text(CK)
        (self.d / 'ck.v').write_text('7')
        os.environ['SNB_YT_COOKIES'] = str(self.d / 'ck.txt')

    def tearDown(self):
        os.environ.pop('SNB_YT_COOKIES', None)

    def test_yt_host(self):
        for u in ('https://www.youtube.com/watch?v=x', 'https://youtu.be/x', 'https://m.youtube.com/x', 'https://www.youtube-nocookie.com/embed/x'):
            self.assertTrue(F.yt_host(u), u)
        for u in ('https://vimeo.com/1', 'https://evil-youtube.com/x', 'https://youtube.com.evil.net/x', '', 'not a url'):
            self.assertFalse(F.yt_host(u), u)

    def test_only_youtube(self):
        y = F.YtCookies('https://vimeo.com/1')
        self.assertEqual(y.args, [])
        y.done(True)
        self.assertFalse((self.d / 'ck.rep').exists())

    def test_private_copy_and_writeback(self):
        y = F.YtCookies('https://youtu.be/abc')
        self.assertEqual(y.args[0], '--cookies')
        tmp = y.args[1]
        self.assertNotEqual(tmp, str(self.d / 'ck.txt'))
        self.assertEqual(stat.S_IMODE(os.stat(tmp).st_mode), 0o600)
        Path(tmp).write_text(CK.replace('aaa', 'rotated'))      # yt-dlp כותב את העוגיות בחזרה
        y.done(True)
        self.assertIn('rotated', (self.d / 'ck.txt').read_text())
        self.assertTrue((self.d / 'ck.dirty').exists())
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text()), {'ok': True, 'code': '', 'v': 7, 'rt': 'd'})
        self.assertFalse(os.path.exists(tmp))

    def test_new_version_wins(self):
        y = F.YtCookies('https://youtu.be/abc')
        Path(y.args[1]).write_text(CK.replace('aaa', 'stale'))
        (self.d / 'ck.v').write_text('8')                     # המנהל הדביק עוגיות חדשות בזמן ההורדה
        y.done(True)
        self.assertNotIn('stale', (self.d / 'ck.txt').read_text())
        self.assertFalse((self.d / 'ck.dirty').exists())

    def test_report_block(self):
        y = F.YtCookies('https://youtu.be/abc')
        y.done(False, "ERROR: [youtube] abc: Sign in to confirm you're not a bot")
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text())['code'], 'blocked')
        y = F.YtCookies('https://youtu.be/abc')
        y.done(False, 'WARNING: The provided YouTube account cookies are no longer valid')
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text())['code'], 'ck')
        (self.d / 'ck.rep').unlink()
        y = F.YtCookies('https://youtu.be/abc')
        y.done(False, 'ERROR: Video unavailable')            # לא קשור לחשבון — לא מדווחים
        self.assertFalse((self.d / 'ck.rep').exists())
        # 4/12/2026: האתגר של יוטיוב לא נפתר (yt-dlp ישן) → 403 — זה לא החשבון שנחסם
        y = F.YtCookies('https://youtu.be/abc')
        y.done(False, 'WARNING: [youtube] abc: n challenge solving failed\nERROR: unable to download video data: HTTP Error 403: Forbidden')
        self.assertFalse((self.d / 'ck.rep').exists())

    def test_probe_uses_cookies_only_for_youtube(self):
        seen = []

        class R:
            returncode = 1
            stdout = ''
            stderr = 'ERROR: Sign in to confirm you are not a bot'

        def run(cmd, **kw):
            seen.append(cmd)
            return R()
        with self.assertRaises(ValueError):
            F.probe('https://youtu.be/abc', run=run)
        with self.assertRaises(ValueError):
            F.probe('https://vimeo.com/1', run=run)
        self.assertIn('--cookies', seen[0])
        self.assertNotIn('--sleep-interval', seen[0])       # בבדיקה אין הורדה
        self.assertNotIn('--cookies', seen[1])
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text())['code'], 'blocked')
        self.assertEqual([p.name for p in self.d.iterdir() if p.name.startswith('.ck.')], [])   # אין עותקים יתומים


class YtProxyTest(unittest.TestCase):
    """10/12/2026: היציאה הביתית — ‎--proxy‎ רק ליוטיוב, גם בלי חשבון; px.sel; קוד px כשהפרוקסי לא עונה; בדיקת הבריאות
    בוחרת את הראשונה שעובדת ומדווחת"""
    PX = 'http://u:p@1.2.3.4:8080\nhttp://u:p@5.6.7.8:8080\n'

    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        (self.d / 'ck.v').write_text('7')
        (self.d / 'px.txt').write_text(self.PX)
        os.environ['SNB_YT_COOKIES'] = str(self.d / 'ck.txt')     # בלי חשבון — רק יציאה ביתית

    def tearDown(self):
        os.environ.pop('SNB_YT_COOKIES', None)

    def test_proxy_only_youtube(self):
        y = F.YtCookies('https://youtu.be/abc')
        self.assertEqual(y.args, ['--proxy', 'http://u:p@1.2.3.4:8080'])
        self.assertIn('--sleep-interval', y.slow)
        self.assertEqual(F.YtCookies('https://vimeo.com/1').args, [])
        (self.d / 'px.sel').write_text('p1')
        self.assertEqual(F.YtCookies('https://youtu.be/abc').args[1], 'http://u:p@5.6.7.8:8080')
        (self.d / 'px.sel').write_text('p9')                          # מפתח שכבר לא ברשימה — חוזרים לראשונה
        self.assertEqual(F.YtCookies('https://youtu.be/abc').args[1], 'http://u:p@1.2.3.4:8080')
        self.assertEqual(F.YtCookies('https://youtu.be/abc', rt='p1').args[1], 'http://u:p@5.6.7.8:8080')
        self.assertEqual(F.YtCookies('https://youtu.be/abc', rt='').args, [])     # ישיר — בלי יציאה ובלי חשבון
        (self.d / 'px.txt').write_text('ftp://x:21\nnot a url\n')    # שורות פסולות לא נכנסות
        self.assertEqual(F.YtCookies('https://youtu.be/abc').args, [])

    def test_with_cookies(self):
        (self.d / 'ck.txt').write_text(CK)
        y = F.YtCookies('https://youtu.be/abc')
        self.assertEqual((y.args[0], y.args[2], y.args[3]), ('--cookies', '--proxy', 'http://u:p@1.2.3.4:8080'))
        y.done(True)
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text())['ok'], True)

    def test_report_codes(self):
        y = F.YtCookies('https://youtu.be/abc')
        y.done(False, 'ERROR: Unable to download webpage: (\'Unable to connect to proxy\', OSError(\'Tunnel connection failed: 407 Proxy Authentication Required\'))')
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text())['code'], 'px')
        y = F.YtCookies('https://youtu.be/abc')
        y.done(False, "ERROR: [youtube] abc: Sign in to confirm you're not a bot")
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text())['code'], 'blocked')
        (self.d / 'ck.rep').unlink()
        y = F.YtCookies('https://youtu.be/abc')
        y.done(False, 'ERROR: x', report=False)
        self.assertFalse((self.d / 'ck.rep').exists())

    def test_probe_and_download_commands(self):
        seen = []

        class R:
            returncode, stdout, stderr = 1, '', 'ERROR: Video unavailable'

        def run(cmd, **kw):
            seen.append(cmd)
            return R()
        with self.assertRaises(ValueError):
            F.probe('https://youtu.be/abc', run=run)
        self.assertIn('--proxy', seen[0])
        self.assertNotIn('--sleep-interval', seen[0])

    def canary_run(self, ok_for):
        calls = []

        def run(cmd, **kw):
            calls.append(cmd)
            px = cmd[cmd.index('--proxy') + 1] if '--proxy' in cmd else ''
            out = cmd[cmd.index('-o') + 1]

            class R:
                pass
            r = R()
            r.stdout = ''
            if px in ok_for:
                Path(out.replace('%(ext)s', 'webm')).write_bytes(b'x' * 5000)
                r.returncode, r.stderr = 0, ''
            else:
                r.returncode, r.stderr = 1, "ERROR: [youtube] jNQXAC9IVRw: Sign in to confirm you're not a bot"
            return r
        return calls, run

    def test_canary_picks_first_working(self):
        calls, run = self.canary_run({'http://u:p@5.6.7.8:8080'})
        r = F.yt_canary(run=run)
        self.assertEqual((r['ok'], r['rt'], len(calls)), (True, 'p1', 2))
        self.assertEqual((self.d / 'px.sel').read_text(), 'p1')
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text()), {'ok': True, 'code': '', 'v': 7, 'rt': 'p1'})
        self.assertTrue(all(F.CANARY_URL == c[-1] for c in calls))
        self.assertEqual([p.name for p in self.d.iterdir() if p.name.startswith('.')], [])   # בלי שאריות

    def test_canary_all_blocked(self):
        calls, run = self.canary_run(set())
        r = F.yt_canary(run=run)
        self.assertEqual((r['ok'], r['error'], len(calls)), (False, 'blocked', 2))
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text())['code'], 'blocked')

    def test_canary_cookies_only_and_off(self):
        (self.d / 'px.txt').unlink()
        calls, run = self.canary_run({''})
        self.assertEqual(F.yt_canary(run=run), {'ok': False, 'error': 'off'})   # בלי חשבון ובלי כתובת — אין מה לבדוק
        (self.d / 'ck.txt').write_text(CK)
        r = F.yt_canary(run=run)
        self.assertEqual((r['ok'], r['rt'], r['n']), (True, 'd', 0))
        self.assertIn('--cookies', calls[-1])


class PotTest(unittest.TestCase):
    """25/10/2026: PO token (bgutil, script-deno) — רק ליוטיוב, ורק כשהסקריפט בתמונה"""
    def setUp(self):
        self.h = Path(tempfile.mkdtemp())
        os.environ['SNB_POT_HOME'] = str(self.h)

    def tearDown(self):
        os.environ.pop('SNB_POT_HOME', None)

    def test_only_when_installed(self):
        self.assertEqual(F.pot_args('https://youtu.be/x'), [])            # בלי הסקריפט — yt-dlp ממשיך בלעדיו
        (self.h / 'src').mkdir()
        (self.h / 'src' / 'generate_once.ts').write_text('')
        self.assertEqual(F.pot_args('https://www.youtube.com/watch?v=x'), ['--extractor-args', 'youtubepot-bgutilscript:server_home=' + str(self.h)])
        self.assertEqual(F.pot_args('https://vimeo.com/1'), [])

    def test_in_probe_command(self):
        (self.h / 'src').mkdir()
        (self.h / 'src' / 'generate_once.ts').write_text('')
        seen = []

        class R:
            returncode, stdout, stderr = 1, '', 'ERROR: x'

        def run(cmd, **kw):
            seen.append(cmd)
            return R()
        for u in ('https://youtu.be/abc', 'https://vimeo.com/1'):
            with self.assertRaises(ValueError):
                F.probe(u, run=run)
        self.assertIn('youtubepot-bgutilscript:server_home=' + str(self.h), seen[0])
        self.assertFalse(any('bgutil' in x for x in seen[1]))


class AgentSyncTest(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp()) / 'yt'
        os.environ['SNB_YT_DIR'] = str(self.d)
        import importlib
        import agent
        self.A = importlib.reload(agent)
        self.calls = []

    def tearDown(self):
        os.environ.pop('SNB_YT_DIR', None)

    def http(self, reply):
        def f(method, url, body, headers=None, timeout=0):
            self.calls.append(body)
            return 200, reply(body), {}
        return f

    def test_fetch_store_clear(self):
        v = self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 5, 'ck': CK}))
        self.assertEqual(v, 5)
        self.assertEqual((self.d / 'ck.txt').read_text(), CK)
        self.assertEqual(stat.S_IMODE(os.stat(self.d / 'ck.txt').st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(os.stat(self.d).st_mode), 0o700)
        self.assertEqual(self.calls[-1], {'op': 'ytCk', 'v': 0})
        v = self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 5, 'same': True}))
        self.assertEqual((v, self.calls[-1]['v']), (5, 5))
        # דיווח + העוגיות שעודכנו
        (self.d / 'ck.rep').write_text(json.dumps({'ok': False, 'code': 'blocked', 'v': 5}))
        (self.d / 'ck.txt').write_text(CK.replace('aaa', 'rot'))
        (self.d / 'ck.dirty').touch()
        self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 5, 'same': True}))
        self.assertEqual(self.calls[-1]['rep'], {'ok': False, 'code': 'blocked'})
        self.assertIn('rot', self.calls[-1]['put'])
        self.assertFalse((self.d / 'ck.rep').exists() or (self.d / 'ck.dirty').exists())
        # הוסר במרכז הניהול — הגרסה נשמרת (10/12/2026: המסלול החינמי מדווח גם בלי חשבון)
        v = self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 9}))
        self.assertEqual(v, 9)
        self.assertFalse((self.d / 'ck.txt').exists())
        self.assertEqual((self.d / 'ck.v').read_text(), '9')

    def test_server_error_keeps_state(self):
        self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 5, 'ck': CK}))
        (self.d / 'ck.rep').write_text(json.dumps({'ok': True, 'v': 5}))

        def bad(method, url, body, headers=None, timeout=0):
            return 503, {}, {}
        self.assertEqual(self.A.yt_sync('https://api', 'tok', http=bad), 5)
        self.assertTrue((self.d / 'ck.rep').exists() and (self.d / 'ck.txt').exists())   # ננסה שוב בסבב הבא

    def test_proxy_sync(self):
        # 10/12/2026: כתובת ביתית בלי חשבון — px.txt (0600), px.sel מתאפס; הוסרה → נמחקת
        v = self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 6, 'st': '', 'px': ['http://u:p@1.2.3.4:8080', 'rm -rf /']}))
        self.assertEqual(v, 6)
        self.assertEqual((self.d / 'px.txt').read_text(), 'http://u:p@1.2.3.4:8080\n')
        self.assertEqual(stat.S_IMODE(os.stat(self.d / 'px.txt').st_mode), 0o600)
        self.assertFalse((self.d / 'ck.txt').exists())
        (self.d / 'ck.rep').write_text(json.dumps({'ok': False, 'code': 'px', 'v': 6}))
        self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 6, 'same': True, 'st': 'bad'}))
        self.assertEqual(self.calls[-1]['rep'], {'ok': False, 'code': 'px'})
        self.assertEqual((self.A._yt['st'], self.A._yt['fail']), ('bad', True))
        v = self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 8, 'st': ''}))
        self.assertEqual(v, 8)
        self.assertFalse((self.d / 'px.txt').exists())

    def test_canary_due(self):
        A = self.A
        A._yt.update(st='', fail=False, cf=False)
        k = (5, 100.0)
        self.assertFalse(A.yt_due(False, k, None, 0, 1e9))               # אין מה לבדוק
        self.assertTrue(A.yt_due(True, k, (4, 100.0), 1e9, 1e9))         # גרסה חדשה — מיד
        self.assertTrue(A.yt_due(True, k, (5, 50.0), 1e9, 1e9))          # המנהרה נרשמה מחדש — מיד
        self.assertFalse(A.yt_due(True, k, k, 1e9, 1e9 + 3600))          # עובד — כל 6 שעות
        self.assertTrue(A.yt_due(True, k, k, 1e9, 1e9 + 6 * 3600))
        A._yt['st'] = 'bad'
        self.assertTrue(A.yt_due(True, k, k, 1e9, 1e9 + 1800))           # נחסם — כל חצי שעה
        A._yt.update(st='', fail=True)
        self.assertTrue(A.yt_due(True, k, k, 1e9, 1e9 + 60))             # עבודה דיווחה כשל — מיד (עוברים לכתובת הבאה)
        A._yt.update(fail=False, cf=False)

    def test_warp_flag_and_report(self):
        # 10/12/2026: w בכל תשובה; דיווח עם גרסה 0 (בלי שום הגדרה בשרתון) נשלח, עם המסלול
        self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 0, 'same': True, 'st': '', 'w': 1}))
        self.assertTrue(self.A._yt['w'])
        self.d.mkdir(parents=True, exist_ok=True)
        (self.d / 'ck.rep').write_text(json.dumps({'ok': True, 'code': '', 'v': 0, 'rt': 'w'}))
        self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 0, 'same': True, 'st': 'ok'}))
        self.assertEqual(self.calls[-1]['rep'], {'ok': True, 'rt': 'w'})
        self.assertFalse(self.A._yt['w'])                                 # שרתון בלי השדה — כבוי

    def test_check_rotates_warp(self):
        # בדיקה מלאה נכשלה דרך המנהרה → המצב הבא, ובדיקה רק דרכה; הצליחה → good()
        A = self.A
        seen = []

        class W:
            n, ok = 0, 0

            def rotate(self):
                self.n += 1
                return self.n <= 2

            def good(self):
                self.ok += 1
        w = W()

        def run(cmd, **kw):
            seen.append(cmd[2:])

            class R:
                returncode = 0
                stdout = json.dumps({'ok': len(seen) == 3, 'rt': 'w'} if len(seen) == 3 else {'ok': False, 'error': 'blocked'}) + '\n'
            return R()
        out = A.yt_check(w, True, run=run)
        self.assertEqual((out['ok'], out['rt'], w.n, w.ok), (True, 'w', 2, 1))
        self.assertEqual(seen, [['yt-canary'], ['yt-canary', 'w'], ['yt-canary', 'w']])
        seen.clear()
        w2 = W()
        A.yt_check(w2, False, run=run)                                  # המנהרה לא עלתה — לא מסובבים
        self.assertEqual((len(seen), w2.n), (1, 0))

    def test_rejects_non_cookie_text(self):
        self.A.yt_sync('https://api', 'tok', http=self.http(lambda b: {'ok': True, 'v': 5, 'ck': 'rm -rf /'}))
        self.assertFalse((self.d / 'ck.txt').exists())


if __name__ == '__main__':
    unittest.main()

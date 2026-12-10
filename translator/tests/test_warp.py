"""10/12/2026: המסלול החינמי ליוטיוב בשרת (warp.py) — הפרופיל, הקונפיגורציה של wireproxy, בדיקת היציאה, הרישום (0600,
בלי להדפיס את הפלט), ההרמה רק אחרי בדיקה, החלפת המצב ורישום מחדש; ו־fetchurl: המנהרה ראשונה, נבחרת לפי מפתח,
בדיקה רק דרכה לא מדווחת כשל. בלי רשת, בלי wgcf ובלי wireproxy אמיתיים. הרצה: python3 -m unittest tests.test_warp"""
import json
import os
import stat
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fetchurl as F  # noqa: E402
import warp as W  # noqa: E402

PRIV, PUB = 'k' * 43 + '=', 'P' * 43 + '='
PROFILE = ('[Interface]\nPrivateKey = %s\nAddress = 172.16.0.2/32, 2606:4700:110:8a36::2/128\nDNS = 1.1.1.1\nMTU = 1280\n\n'
           '[Peer]\nPublicKey = %s\nAllowedIPs = 0.0.0.0/0, ::/0\nEndpoint = engage.cloudflareclient.com:2408\n') % (PRIV, PUB)


class ProfileTest(unittest.TestCase):
    def test_parse(self):
        p = W.parse_profile(PROFILE)
        self.assertEqual(p, {'priv': PRIV, 'pub': PUB, 'ep': 'engage.cloudflareclient.com:2408', 'v4': '172.16.0.2/32',
                             'v6': '2606:4700:110:8a36::2/128'})
        for bad in ('', PROFILE.replace(PRIV, 'short='), PROFILE.replace('172.16.0.2/32, ', ''),
                    PROFILE.replace('engage.cloudflareclient.com:2408', 'x y:1'),
                    PROFILE.replace(PUB, PUB + '\nPostUp = rm -rf /')):
            if bad == PROFILE.replace(PUB, PUB + '\nPostUp = rm -rf /'):
                self.assertNotIn('rm', W.config(W.parse_profile(bad), '6'))    # שדה לא מוכר לא עובר לקונפיגורציה
            else:
                self.assertIsNone(W.parse_profile(bad))

    def test_config(self):
        p = W.parse_profile(PROFILE)
        c6, c4 = W.config(p, '6', 40080), W.config(p, '4', 40080, k=1)
        self.assertIn('ResolveStrategy = ipv6', c6)
        self.assertIn('ResolveStrategy = ipv4', c4)
        self.assertIn('[http]\nBindAddress = 127.0.0.1:40080\n', c6)              # רק בתוך הקונטיינר
        self.assertIn('Endpoint = engage.cloudflareclient.com:2408', c6)
        self.assertIn('Endpoint = engage.cloudflareclient.com:500', c4)            # פורט חלופי של WARP
        self.assertNotIn('0.0.0.0:', c6.split('[http]')[1])

    def test_trace(self):
        self.assertEqual(W.parse_trace('fl=1\nip=2a09:bac1::1\nwarp=on\n'), '6')
        self.assertEqual(W.parse_trace('ip=104.28.1.1\nwarp=plus\n'), '4')
        self.assertEqual(W.parse_trace('ip=5.6.7.8\nwarp=off\n'), '')                # לא דרך WARP — לא נחשב
        self.assertEqual(W.parse_trace('<html>'), '')


class FakeP:
    pid = 4242

    def __init__(self):
        self.rc = None

    def poll(self):
        return self.rc

    def terminate(self):
        self.rc = 0

    def wait(self, timeout=None):
        return 0

    def kill(self):
        self.rc = -9


class WarpTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp()) / 'yt'
        self.bin = Path(tempfile.mkdtemp())
        for b in ('wgcf', 'wireproxy'):
            (self.bin / b).write_text('')
        self._bin, W.BIN = W.BIN, self.bin
        self.t = [1000.0]
        self.runs, self.pops, self.logs = [], [], []
        self.reg_ok = True
        self.fam = {'6': '6', '4': '4'}          # מה cdn-cgi/trace מחזיר בכל מצב

    def tearDown(self):
        W.BIN = self._bin

    def wg_run(self, cmd, **kw):
        self.runs.append(cmd)

        class R:
            returncode = 0 if self.reg_ok else 1
            stdout = 'Device ID: abc\nAccess token: SECRET-TOKEN\n'
            stderr = ''
        if self.reg_ok and 'generate' in cmd:
            Path(cmd[cmd.index('--profile') + 1]).write_text(PROFILE)
        if self.reg_ok and 'register' in cmd:
            Path(cmd[cmd.index('--config') + 1]).write_text('access_token = "SECRET-TOKEN"\n')
        return R()

    def wg_popen(self, cmd, **kw):
        self.pops.append(cmd)
        self.p = FakeP()
        return self.p

    def make(self):
        w = W.Warp(self.root, run=self.wg_run, popen=self.wg_popen, trace=lambda u: self.fam.get(self.cur(), ''),
                   sleep=lambda s: None, now=lambda: self.t[0], log=lambda *a, **k: self.logs.append(a[0]))
        return w

    def cur(self):
        try:
            return 'ipv6' in (self.root / 'warp' / 'wp.conf').read_text() and '6' or '4'
        except OSError:
            return ''

    def test_tick_registers_and_starts(self):
        w = self.make()
        self.assertTrue(w.tick(True))
        self.assertEqual(stat.S_IMODE(os.stat(self.root / 'warp').st_mode), 0o700)
        for f in ('wgcf-account.toml', 'wgcf-profile.conf', 'wp.conf'):
            self.assertEqual(stat.S_IMODE(os.stat(self.root / 'warp' / f).st_mode), 0o600, f)
        self.assertEqual((self.root / 'warp.url').read_text(), 'http://127.0.0.1:%d\n' % W.PORT)
        self.assertIn('--accept-tos', self.runs[0])
        self.assertEqual(self.pops[0][1:3], ['-s', '-c'])
        self.assertFalse(any('SECRET' in x or PRIV in x for x in self.logs))        # הפלט של wgcf והמפתח לא מודפסים
        self.assertTrue(w.tick(True))                                                # כבר עלתה — בלי רישום נוסף
        self.assertEqual((len(self.runs), len(self.pops)), (2, 1))
        self.p.rc = 1                                                                # התהליך נפל
        self.assertTrue(w.tick(True))
        self.assertEqual((len(self.runs), len(self.pops)), (2, 2))
        self.assertFalse(w.tick(False))                                              # המנהל כיבה
        self.assertFalse((self.root / 'warp.url').exists())
        self.assertEqual(self.p.rc, 0)

    def test_no_url_until_trace(self):
        self.fam = {'6': '', '4': ''}                                                # המנהרה לא עונה
        w = self.make()
        self.assertFalse(w.tick(True))
        self.assertFalse((self.root / 'warp.url').exists())
        self.assertEqual(w.k, 1)                                                     # בפעם הבאה — פורט אחר
        self.fam = {'6': '4'}                                                        # יצאה במשפחה הלא נכונה
        self.assertFalse(w.tick(True))
        self.assertFalse((self.root / 'warp.url').exists())

    def test_rotate_then_reregister(self):
        w = self.make()
        w.tick(True)
        self.assertTrue(w.rotate())                                                  # 6 נחסם → 4
        self.assertEqual((w.mode, (self.root / 'warp' / 'mode').read_text()), ('4', '4'))
        self.assertFalse(w.rotate())                                                 # שניהם נוסו, הרישום טרי — לא נרשמים
        self.assertEqual(sum('register' in c for c in self.runs), 1)
        self.t[0] += W.REREG_S
        self.assertTrue(w.rotate())                                                  # עבר הזמן → זהות חדשה, חוזרים ל־6
        self.assertEqual((sum('register' in c for c in self.runs), w.mode), (2, '6'))
        w.good()
        self.assertEqual(w.tried, set())
        self.assertEqual(W.Warp(self.root).mode, '6')                                # המצב נשמר בין הפעלות

    def test_register_failure_backoff(self):
        self.reg_ok = False
        w = self.make()
        self.assertFalse(w.tick(True))
        self.assertFalse(w.tick(True))
        self.assertEqual(sum('register' in c for c in self.runs), 1)                 # לא מנסים שוב לפני REG_FAIL_S
        self.t[0] += W.REG_FAIL_S
        self.reg_ok = True
        self.assertTrue(w.tick(True))

    def test_no_tools(self):
        for b in ('wgcf', 'wireproxy'):
            (self.bin / b).unlink()
        w = self.make()
        self.assertFalse(w.tick(True))
        self.assertEqual((self.runs, self.pops), ([], []))


class RoutesTest(unittest.TestCase):
    """fetchurl: המנהרה ראשונה (חינם), אחריה הכתובות הביתיות; הנבחר לפי מפתח; רק כתובת מקומית נחשבת מנהרה"""

    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        os.environ['SNB_YT_COOKIES'] = str(self.d / 'ck.txt')

    def tearDown(self):
        os.environ.pop('SNB_YT_COOKIES', None)

    def test_routes(self):
        self.assertEqual(F.yt_routes(str(self.d)), ([], ''))
        self.assertEqual(F.YtCookies('https://youtu.be/abc').args, [])                # בלי כלום — כלום
        (self.d / 'warp.url').write_text('http://127.0.0.1:40080\n')
        self.assertEqual(F.YtCookies('https://youtu.be/abc').args, ['--proxy', 'http://127.0.0.1:40080'])  # גם בלי ck.v
        self.assertEqual(F.YtCookies('https://vimeo.com/1').args, [])
        (self.d / 'ck.v').write_text('7')
        (self.d / 'ck.txt').write_text('# Netscape HTTP Cookie File\n')
        self.assertEqual(F.YtCookies('https://youtu.be/abc').args, ['--proxy', 'http://127.0.0.1:40080'])  # דרך המנהרה — בלי עוגיות
        self.assertEqual(F.YtCookies('https://youtu.be/abc', rt='').args[0], '--cookies')                  # ישיר — עם החשבון
        for f in ('ck.v', 'ck.txt'):
            (self.d / f).unlink()
        (self.d / 'px.txt').write_text('http://u:p@1.2.3.4:8080\n')
        r, sel = F.yt_routes(str(self.d))
        self.assertEqual(([k for k, _ in r], sel), (['w', 'p0'], 'w'))
        (self.d / 'px.sel').write_text('p0')
        self.assertEqual(F.yt_routes(str(self.d))[1], 'p0')
        (self.d / 'warp.url').write_text('http://evil.example.com:1\n')              # לא מקומי — לא נחשב מנהרה
        self.assertEqual([k for k, _ in F.yt_routes(str(self.d))[0]], ['p0'])
        (self.d / 'warp.url').unlink()
        (self.d / 'px.sel').write_text('w')                                         # המנהרה ירדה — הראשונה שיש
        self.assertEqual(F.yt_routes(str(self.d))[1], 'p0')

    def canary(self, ok_for):
        calls = []

        def run(cmd, **kw):
            calls.append(cmd)
            px = cmd[cmd.index('--proxy') + 1] if '--proxy' in cmd else ''
            out = cmd[cmd.index('-o') + 1]

            class R:
                stdout = ''
            r = R()
            if px in ok_for:
                Path(out.replace('%(ext)s', 'webm')).write_bytes(b'x' * 5000)
                r.returncode, r.stderr = 0, ''
            else:
                r.returncode, r.stderr = 1, "ERROR: [youtube] jNQXAC9IVRw: Sign in to confirm you're not a bot"
            return r
        return calls, run

    def test_canary_warp_first_and_only(self):
        (self.d / 'warp.url').write_text('http://127.0.0.1:40080\n')
        (self.d / 'px.txt').write_text('http://u:p@1.2.3.4:8080\n')
        calls, run = self.canary({'http://127.0.0.1:40080'})
        r = F.yt_canary(run=run)
        self.assertEqual((r['ok'], r['rt'], len(calls)), (True, 'w', 1))            # המנהרה ראשונה — והבית לא נוגע במכסה
        self.assertEqual((self.d / 'px.sel').read_text(), 'w')
        self.assertEqual(json.loads((self.d / 'ck.rep').read_text()), {'ok': True, 'code': '', 'v': 0, 'rt': 'w'})
        calls, run = self.canary({'http://u:p@1.2.3.4:8080'})                       # המנהרה נחסמה — הבית נבחר
        r = F.yt_canary(run=run)
        self.assertEqual((r['rt'], len(calls)), ('p0', 2))
        (self.d / 'ck.rep').unlink()
        calls, run = self.canary(set())
        r = F.yt_canary(run=run, only='w')                                          # בדיקה רק דרך המנהרה, נכשלה
        self.assertEqual((r['ok'], len(calls)), (False, 1))
        self.assertFalse((self.d / 'ck.rep').exists())                               # לא דורסת את ההצלחה של הבית
        self.assertEqual((self.d / 'px.sel').read_text(), 'p0')
        calls, run = self.canary({'http://127.0.0.1:40080'})
        self.assertEqual(F.yt_canary(run=run, only='w')['rt'], 'w')
        self.assertEqual((self.d / 'px.sel').read_text(), 'w')                       # חזרה למסלול החינמי
        (self.d / 'warp.url').unlink()
        self.assertEqual(F.yt_canary(run=run, only='w'), {'ok': False, 'error': 'off'})


if __name__ == '__main__':
    unittest.main()

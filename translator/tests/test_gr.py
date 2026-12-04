"""1/12/2026 (בקשת המשתמש — "הסרטון חסום במדינה של השרת שלנו"): gr = הסרטון עובר דרך Studio לאנדרואיד. העובד לא מוריד
מהקישור, מחכה לקבצים מהטלפון (וחוזר לתור — Park), מחבר את הווידאו (בלי קול) לקול ב־ffmpeg בלי קידוד, מעלה ורושם במקומו,
ומוחק את הווידאו בלי הקול. קטע שבחרת (pick.sec) — נחתך כאן רק בקבצים שהגיעו שלמים מהטלפון. R2 והשרתון מדומים; ffmpeg אמיתי."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

TMP = tempfile.mkdtemp()
os.environ['VT_WORK'] = TMP
os.environ['SNB_STATE'] = os.path.join(TMP, 'state', 'job.json')
os.environ['SNB_POLL'] = '0.01'
os.environ['SNB_LEARNREF'] = 'off'

import job as J  # noqa: E402
import fetchurl as F  # noqa: E402

FF = shutil.which('ffmpeg') and shutil.which('ffprobe')
VO = 'R2_jAAAA_' + 'g' * 12
AU = 'R2_jAAAA_' + 'a' * 12


def media(dst, kind, sec=4):
    """קובץ זעיר אמיתי: וידאו בלי קול (mp4) / קול בלבד (m4a)."""
    src = ['-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=10:duration=%d' % sec] if kind == 'v' else \
          ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=%d' % sec]
    enc = ['-c:v', 'libx264', '-g', '10', '-pix_fmt', 'yuv420p'] if kind == 'v' else ['-c:a', 'aac']
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + src + enc + [str(dst)], check=True)


def streams(p):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'csv=p=0', str(p)],
                         capture_output=True, text=True, check=True).stdout.split()
    return sorted(x for x in out if x in ('video', 'audio')), max(float(x) for x in out if x.replace('.', '').isdigit())


class FakeClient:
    def __init__(self, st):
        self.st, self.calls, self.srv = st, [], {}

    def call(self, op, **kw):
        self.calls.append((op, kw))
        if op == 'srcFile':
            self.srv[kw['which']] = {'id': kw['id'], 'name': 'x', 'size': 1}
            return {'ok': True}
        if op == 'claim':
            return {'ok': True, 'job': {'files': dict(self.st.get('files') or {}, **self.srv), 'folder': 'R2_jAAAA'}}
        return {'ok': True}


class FakeCtx:
    def __init__(self, st):
        self.st = st
        self.c = FakeClient(st)
        self.reports = []

    name = 'jgr'

    def report(self, st=None, p=None, msg=None, force=False, **extra):
        self.reports.append((st, p, msg, extra))

    def refresh(self):
        return {}

    def event(self, c, k, ok=False):
        pass


def spec(sec=None):
    pick = {'v': '399', 'a': '251', 'h': 1080}
    if sec:
        pick['sec'] = sec
    return {'src': 'url', 'url': 'https://youtu.be/abc', 'name': 'Django: Coffin', 'eng': 'api', 'gr': 1, 'vc': 1, 'pick': pick}


class Gr(unittest.TestCase):
    def setUp(self):
        self.saved = (F.download, J.put_output, J.save_state, J.fetch_input, J.drive_delete)
        self.dl, self.ups, self.dels = [], [], []
        F.download = lambda *a, **kw: self.dl.append(a) or (_ for _ in ()).throw(AssertionError('לא מורידים מהשרת ב־gr'))

        def put_output(ctx, path, name, kind, mime, on_progress=None, prop='snbOut', replace=''):
            self.ups.append((name, mime, prop, Path(path)))
            self.up_streams = streams(path) if FF else None
            return 'R2_jAAAA_' + 'm' * 12
        J.put_output = put_output
        J.save_state = lambda st: None
        J.fetch_input = lambda ctx, fid, dest, size, on_progress=None: None   # הקבצים כבר במקום (הוכנו בבדיקה)
        J.drive_delete = lambda ctx, fid: self.dels.append(fid)
        J._URL_BG.update(t=None, err=None)

    def tearDown(self):
        F.download, J.put_output, J.save_state, J.fetch_input, J.drive_delete = self.saved

    def ctx(self, files=None, sec=None):
        return FakeCtx({'spec': spec(sec), 'files': files or {}, 'kind': 'tr'})

    def test_no_server_download_and_park(self):
        c = self.ctx()
        J.url_fetch(c)
        self.assertEqual(self.dl, [], 'gr — לא מורידים מהקישור בשרת (חסום במדינה)')
        self.assertTrue(J.gr_mode(c) and J.can_park(c), 'מחכים לטלפון — העבודה יכולה לחזור לתור')
        c.st['spec'].pop('gr')
        self.assertFalse(J.gr_mode(c) or J.can_park(c), 'קישור רגיל — כמו קודם')

    def test_raw_names(self):
        self.assertTrue(J.gr_raw({'name': 'Django.gr.mp4'}) and J.gr_raw({'name': 'Django.gr.audio.webm'}))
        self.assertFalse(J.gr_raw({'name': 'Django.mkv'}) or J.gr_raw({'name': 'Django.audio.m4a'}) or J.gr_raw({}) or J.gr_raw(None))

    def test_wait_message(self):
        c = self.ctx()
        c.st['files'] = {}
        os.environ['SNB_PARK_AFTER'] = '0.001'
        try:
            with self.assertRaises(J.Park):
                J.wait_video(c, 'al', 'x')
        finally:
            os.environ.pop('SNB_PARK_AFTER', None)
        self.assertTrue(any(r[2] == 'מחכה שהסרטון יעבור מהטלפון' and r[3].get('wv') for r in c.reports), 'ההודעה — מהטלפון, והשעון עוצר (wv)')

    @unittest.skipUnless(FF, 'ffmpeg')
    def test_mux(self):
        vo = J.VT_WORK / '_in' / 'jgr.gr.mp4'
        vo.parent.mkdir(parents=True, exist_ok=True)
        media(vo, 'v')
        a = {'id': AU, 'name': 'Django.gr.audio.m4a', 'size': 1}
        media(J.VT_WORK / '_in' / 'jgr.audio.m4a', 'a')
        c = self.ctx({'a': a, 'v': {'id': VO, 'name': 'Django.gr.mp4', 'size': vo.stat().st_size}})
        v = J.wait_video(c, 'rv', 'x')
        self.assertEqual(v['id'], 'R2_jAAAA_' + 'm' * 12)
        self.assertEqual(self.ups[0][:3], ('Django  Coffin.mkv', 'video/x-matroska', 'snbSrc'))
        self.assertEqual(self.up_streams[0], ['audio', 'video'], 'הסרטון שעלה — וידאו וקול')
        self.assertIn(('srcFile', {'which': 'v', 'id': v['id']}), c.c.calls)
        self.assertEqual(self.dels, [VO], 'הווידאו בלי הקול נמחק אחרי הרישום')
        self.assertEqual(c.st['files']['v']['id'], v['id'])
        self.assertTrue(J.in_path(c, v, 'v').exists() and not vo.exists(), 'המחובר במקום ש־fetch_input מחפש; הזמני נמחק')
        self.assertTrue(any(r[2] == 'מחברים את הקול לסרטון' and r[0] == 'rv' for r in c.reports))

    @unittest.skipUnless(FF, 'ffmpeg')
    def test_mux_section(self):
        """קטע 1–3 שנ׳: הווידאו והקול השלמים מהטלפון נחתכים בחיבור; הקול לתמלול — gr_cut."""
        vo = J.VT_WORK / '_in' / 'jgr.gr.mp4'
        vo.parent.mkdir(parents=True, exist_ok=True)
        media(vo, 'v', 6)
        a = {'id': AU, 'name': 'Django.gr.audio.m4a', 'size': 1}
        ap = J.VT_WORK / '_in' / 'jgr.audio.m4a'
        media(ap, 'a', 6)
        c = self.ctx({'a': a, 'v': {'id': VO, 'name': 'Django.gr.mp4', 'size': 1}}, sec=[1, 3])
        J.wait_video(c, 'rv', 'x')
        self.assertLess(self.up_streams[1], 3.5, 'רק הקטע שבחרת')
        cut = J.gr_cut(c, a, ap)
        self.assertNotEqual(cut, ap)
        self.assertLess(streams(cut)[1], 2.6)
        srv_a = {'id': AU, 'name': 'Django.audio.m4a'}            # מה שהשרת הוריד — כבר חתוך: לא חותכים שוב
        self.assertEqual(J.gr_cut(c, srv_a, ap), ap)
        self.assertEqual(J.gr_seek(c, srv_a), [])

    def test_mux_needs_audio(self):
        c = self.ctx({'v': {'id': VO, 'name': 'Django.gr.mp4', 'size': 1}})
        with self.assertRaises(J.StepError) as e:
            J.gr_mux(c, c.st['files']['v'], 'rv')
        self.assertEqual(e.exception.err, 'gr_mux')

    def test_prefetch_skips_raw(self):
        import threading
        c = self.ctx({'v': {'id': VO, 'name': 'Django.gr.mp4', 'size': 1}})
        saved = J.QuietCtx
        J.QuietCtx = lambda st: c
        stop = threading.Event()
        t = threading.Thread(target=lambda: setattr(self, 'pre', J.video_prefetch(c, stop)))
        t.start()
        t.join(0.2)
        stop.set()
        t.join(2)
        J.QuietCtx = saved
        self.assertIsNone(self.pre, 'וידאו בלי קול — הרקע לא מוריד אותו (wait_video מחבר קודם)')


if __name__ == '__main__':
    unittest.main()

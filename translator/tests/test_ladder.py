"""איכויות צפייה (ladder.py): החלטה מי נארז, הפקודות, האינדקס והקודקים — ועם ffmpeg אמיתי (אם יש): המקור הארוז זהה
בבייטים לזרמים המקוריים, האיכויות הנמוכות עם מפתחות באותם רגעים, והאינדקס מכסה את כל הקובץ."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import ladder as L  # noqa: E402

FF = shutil.which('ffmpeg') and shutil.which('ffprobe')


def sm(**kw):
    base = {'nv': 1, 'na': 1, 'other': [], 'v': 'h264', 'a': 'aac', 'w': 1920, 'h': 1080, 'dur': 600.0, 'gop': 2.0}
    base.update(kw)
    return base


class TestPlan(unittest.TestCase):
    # 17/11/2026: האיכויות הנמוכות כבויות כברירת מחדל — הבדיקות של המסלול שלהן רצות עם הדגל
    @classmethod
    def setUpClass(cls):
        os.environ['SNB_LADDER_LOW'] = 'on'

    @classmethod
    def tearDownClass(cls):
        os.environ.pop('SNB_LADDER_LOW', None)

    def test_plan(self):
        p = L.plan(sm())
        self.assertTrue(p['ok'])
        self.assertEqual([r[0] for r in p['rungs']], [720, 480, 360, 240, 144], 'רק מתחת למקור')
        self.assertEqual([r[0] for r in L.plan(sm(w=3840, h=2160))['rungs']], [1440, 1080, 720, 480, 360, 240, 144])
        self.assertEqual(L.plan(sm(w=1080, h=1920))['short'], 1080, 'אנכי — לפי הצלע הקצרה (לפי ת־נגן)')
        self.assertEqual(L.plan(sm(w=1280, h=720))['rungs'][0][0], 480)
        for kw, why in ((dict(na=L.A_MAX + 1), 'streams'), (dict(other=['?']), 'streams'), (dict(nv=0), 'streams'),
                        (dict(v='prores'), 'vcodec'), (dict(a='pcm_s16le'), 'acodec'), (dict(gop=30.0), 'gop'),
                        (dict(gop=0.0), 'gop'), (dict(w=176, h=144), 'small')):
            self.assertEqual(L.plan(sm(**kw))['why'], why, kw)
        self.assertTrue(L.plan(sm(na=0, a=''))['ok'], 'בלי קול — בסדר')
        p = L.plan(sm(other=['subtitle', 'attachment']))
        self.assertTrue(p['ok'] and p['side'], '1/11/2026: כתוביות/גופנים בתוך הקובץ — לקובץ צד, והאיכויות נבנות')
        self.assertFalse(L.plan(sm())['side'])
        self.assertEqual(L.plan(sm(), edl=True)['why'], 'edl', 'חיתוך לפני התרגום — הנגן מנגן את הצריבה')
        for why in ('streams', 'vcodec', 'acodec', 'gop', 'small', 'edl', 'alt'):
            self.assertIn(why, L.WHY)

    def test_plan_alt(self):
        # 22/10/2026: קול שהטלפון לא תמיד מנגן — נארז כמו שהוא + עותק Opus לנגן (לא נדרס)
        for a in ('ac3', 'eac3', 'dts', 'truehd', 'alac'):
            p = L.plan(sm(a=a))
            self.assertTrue(p['ok'] and p['alt'], a)
        for a in ('aac', 'opus', 'mp3', 'flac'):
            self.assertFalse(L.plan(sm(a=a))['alt'], a + ' — הדפדפן מנגן בעצמו, בלי עותק')
        self.assertFalse(L.plan(sm(na=0, a=''))['alt'])
        c = L.remux_cmd('in.mkv', 'top.mp4', sm(a='eac3'))
        self.assertEqual(c[c.index('-c') + 1], 'copy', 'הקול המקורי מועתק כמו שהוא')
        self.assertIn('delay_moov', c[c.index('-movflags') + 1], 'בלי delay_moov ffmpeg לא כותב E-AC3 ל־MP4 מקוטע')
        self.assertNotIn('delay_moov', ' '.join(L.remux_cmd('in.mp4', 'top.mp4', sm())), 'קול רגיל — בלי שינוי')
        self.assertEqual([L.alt_layout(c) for c in (1, 2, 6, 8, 3)], [('mono', 64), ('stereo', 128), ('5.1', 320), ('7.1', 448), ('5.1', 320)])
        a = L.alt_cmd('top.mp4', 'alt.mp4', sm(a='eac3', ch=6))
        self.assertEqual((a[a.index('-c:a') + 1], a[a.index('-af') + 1], a[a.index('-mapping_family') + 1]),
                         ('libopus', 'aresample=async=1:min_hard_comp=0.02:first_pts=0,aformat=channel_layouts=5.1', '1'))
        self.assertNotIn('-mapping_family', L.alt_cmd('top.mp4', 'alt.mp4', sm(a='ac3', ch=2)))
        self.assertIn('-vn', a)
        # 5/12/2026: העותק מהקובץ הארוז (ההשהיה נשמרת) + הסימון לנגן — אחרי ‎-map_metadata -1 (אחרת נמחק)
        self.assertEqual(a[a.index('-i') + 1], 'top.mp4')
        self.assertEqual(a[a.index('-metadata:s:a:0') + 1], 'handler_name=snb-sync1')
        self.assertLess(a.index('-map_metadata'), a.index('-metadata:s:a:0'))
        with open(os.path.join(os.path.dirname(__file__), '..', '..', 'studioplay.js'), encoding='utf-8') as f:
            js = f.read()
        self.assertIn("ALT_SYNC = '%s'" % L.ALT_SYNC, js, 'אותו סימון בעובד ובנגן')

    def test_summarize_rotation(self):
        info = {'streams': [{'codec_type': 'video', 'codec_name': 'hevc', 'width': 1920, 'height': 1080,
                             'side_data_list': [{'rotation': -90}]},
                            {'codec_type': 'video', 'codec_name': 'mjpeg', 'disposition': {'attached_pic': 1}},
                            {'codec_type': 'audio', 'codec_name': 'aac'}, {'codec_type': 'data', 'codec_name': 'bin_data'}],
                'format': {'duration': '61.5'}}
        s = L.summarize(info, 2.0)
        self.assertEqual((s['nv'], s['na'], s['other'], s['w'], s['h'], s['dur']), (1, 1, [], 1080, 1920, 61.5),
                         'סיבוב 90° = אנכי; תמונת כריכה ורצועת נתונים לא נחשבות')

    def test_max_gap(self):
        csv = '0.0,K__\n0.5,___\n2.0,K__\n9.0,___\n10.0,K__\n11.0,___\n'
        self.assertEqual(L.max_gap(csv), 8.0)
        self.assertEqual(L.max_gap(csv, dur=30.0), 20.0, 'עד סוף הסרטון')
        self.assertEqual(L.max_gap(''), 0.0)

    def test_cmds(self):
        c = L.remux_cmd('in.mov', 'top.mp4', sm(v='hevc'))
        self.assertIn('-c', c)
        self.assertEqual(c[c.index('-c') + 1], 'copy', 'בלי קידוד')
        self.assertIn('hvc1', c)
        self.assertIn(L.MOVFLAGS, c)
        self.assertNotIn('-map 0:a:0', ' '.join(L.remux_cmd('in.mp4', 'o.mp4', sm(na=0))))
        rungs = L.plan(sm())['rungs']
        lc = L.low_cmd('in.mp4', '/o', rungs, True)
        self.assertEqual(lc.count('-i'), 1, 'פענוח אחד לכל האיכויות')
        self.assertEqual(lc.count('libx264'), len(rungs))
        self.assertEqual(lc.count('source'), len(rungs), 'מפתחות באותם רגעים של המקור — מעבר חלק')
        self.assertTrue(all(isinstance(x, str) for x in lc), 'רשימת ארגומנטים, בלי shell')
        self.assertIn('/o/r144.mp4', lc)


@unittest.skipUnless(FF, 'אין ffmpeg')
class TestBuild(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        os.environ['SNB_LADDER_LOW'] = 'on'
        cls.tmp = Path(tempfile.mkdtemp())
        cls.src = cls.tmp / 'src.mp4'
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25', '-f', 'lavfi',
                            '-i', 'sine=frequency=440', '-t', '8', '-c:v', 'libx264', '-g', '50', '-pix_fmt', 'yuv420p',
                            '-c:a', 'aac', str(cls.src)], capture_output=True)
        cls.ok = r.returncode == 0
        cls.res = L.build(cls.src, cls.tmp / 'out', log=lambda m: None) if cls.ok else None

    @classmethod
    def tearDownClass(cls):
        os.environ.pop('SNB_LADDER_LOW', None)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def md5(self, p, sel):
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-map', '0:' + sel, '-c', 'copy', '-f', 'md5', '-'], capture_output=True, text=True)
        return r.stdout.strip()

    def test_build(self):
        if not self.ok:
            self.skipTest('ffmpeg בלי libx264')
        r = self.res
        self.assertTrue(r['ok'], r)
        top = Path(r['top']['f'])
        self.assertEqual(self.md5(top, 'v:0'), self.md5(self.src, 'v:0'), 'הווידאו במקור הארוז זהה בבייטים')
        self.assertEqual(self.md5(top, 'a:0'), self.md5(self.src, 'a:0'), 'וגם הקול')
        self.assertLess(abs(top.stat().st_size - self.src.stat().st_size), self.src.stat().st_size * 0.02, 'בערך באותו גודל — לא עותק נוסף')
        self.assertEqual(r['top']['c'].split(',')[0][:7], 'avc1.64')
        self.assertTrue(r['top']['c'].endswith('mp4a.40.2'))
        self.assertEqual([x['h'] for x in r['rungs']], [480, 360, 240, 144])
        self.assertEqual([x['w'] for x in r['rungs']], [854, 640, 426, 256])
        tops = 0
        for f in [top] + [Path(x['f']) for x in r['rungs']]:
            b = L.head(f)
            init_end, segs = L.sidx_index(b)
            self.assertGreater(init_end, 0)
            self.assertEqual(segs[0][0] + sum(x[1] for x in segs) <= f.stat().st_size, True)
            self.assertAlmostEqual(sum(x[2] for x in segs), 8.0, delta=0.1, msg='האינדקס מכסה את כל הסרטון')
            self.assertEqual([round(x[2], 2) for x in segs], [2.0] * 4, 'קטעים לפי המפתחות של המקור (כל 2 שנ׳) — בכל האיכויות')
            tops += 1
        self.assertEqual(tops, 5)
        low = sum(Path(x['f']).stat().st_size for x in r['rungs'])
        self.assertLess(low, top.stat().st_size, 'כל האיכויות הנמוכות יחד — פחות מהמקור')
        for x in [r['top']] + r['rungs']:
            self.assertGreaterEqual(x['bw'], x['abw'])

    def test_alt_audio(self):
        # 22/10/2026: מקור עם E-AC3 5.1 — המקור הארוז שומר את הקול בבייטים, ולצידו עותק Opus עם אותם 6 ערוצים ואותו אורך
        if not self.ok:
            self.skipTest('ffmpeg בלי libx264')
        src = self.tmp / 'eac3.mkv'
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(self.src), '-f', 'lavfi', '-i', 'sine=frequency=330:d=8,aformat=channel_layouts=5.1(side)',
                            '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'eac3', str(src)], capture_output=True)
        if r.returncode:
            self.skipTest('ffmpeg בלי מקודד eac3')
        res = L.build(src, self.tmp / 'out4', log=lambda m: None)
        self.assertTrue(res['ok'], res)
        top = Path(res['top']['f'])
        self.assertEqual(self.md5(top, 'a:0'), self.md5(src, 'a:0'), 'הקול המקורי (E-AC3) נשאר בבייטים — לא נדרס')
        self.assertTrue(res['top']['c'].endswith(',ec-3'), res['top']['c'])
        alt = res['alt']
        self.assertEqual((alt['c'], alt['ch']), ('opus', 6))
        pr = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,channels:format=duration', '-of', 'json', alt['f']],
                            capture_output=True, text=True)
        import json as _j
        j = _j.loads(pr.stdout)
        self.assertEqual([(x['codec_type'], x['codec_name'], x['channels']) for x in j['streams']], [('audio', 'opus', 6)], 'קול בלבד, 5.1')
        self.assertAlmostEqual(float(j['format']['duration']), 8.0, delta=0.1)
        self.assertTrue(L.sidx_index(L.head(alt['f'])), 'עם אינדקס — הנגן בונה ממנו רשימת קטעים')
        self.assertLess(Path(alt['f']).stat().st_size, top.stat().st_size / 3)

    def test_alt_sync(self):
        # 5/12/2026: קול שמתחיל 0.25 שנ׳ אחרי הווידאו (E-AC3 → עותק Opus) — העותק נבנה מהקובץ הארוז ושומר את ההשהיה.
        # עותק מהמקור (לפני התיקון) איבד אותה: הצפצוף בעותק הגיע 0.25 שנ׳ לפני הצפצוף בקובץ הארוז
        if not self.ok:
            self.skipTest('ffmpeg בלי libx264')
        src = self.tmp / 'delay.mkv'
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(self.src), '-itsoffset', '0.25', '-f', 'lavfi', '-i',
                            "aevalsrc='if(between(t,1,1.3),sin(2*PI*440*t),0)':d=6:s=48000",
                            '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'eac3', str(src)], capture_output=True)
        if r.returncode:
            self.skipTest('ffmpeg בלי מקודד eac3')
        res = L.build(src, self.tmp / 'out6', log=lambda m: None)
        self.assertTrue(res['ok'], res)

        def onset(p):   # הדגימה הראשונה של הצפצוף, בשניות על הציר של הקובץ (0 = תחילת הקובץ, עם ההשהיות)
            raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-map', '0:a:0', '-af', 'aresample=async=1:min_hard_comp=0.001:first_pts=0',
                                  '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], capture_output=True).stdout
            import array
            a = array.array('h', raw[:len(raw) // 2 * 2])
            return next((i for i, x in enumerate(a) if abs(x) > 3000), -1) / 8000.0
        t_top, t_alt = onset(res['top']['f']), onset(res['alt']['f'])
        self.assertGreater(t_top, 1.2, 'ההשהיה נשמרה בקובץ הארוז')
        self.assertAlmostEqual(t_alt, t_top, delta=0.015)
        tag = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream_tags=handler_name', '-of', 'csv=p=0', res['alt']['f']],
                             capture_output=True, text=True).stdout.strip()
        self.assertEqual(tag, L.ALT_SYNC, 'הסימון לנגן: העותק כבר מסונכרן')

    def test_multi_audio(self):
        # 23/10/2026: שתי רצועות קול (AAC אנגלית + E-AC3 עברית, ברירת המחדל) — כולן נשארות במקור בבייטים, ועותק Opus לכל אחת
        if not self.ok:
            self.skipTest('ffmpeg בלי libx264')
        src = self.tmp / 'multi.mkv'
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(self.src), '-f', 'lavfi', '-i', 'sine=frequency=440:d=8',
                            '-f', 'lavfi', '-i', 'sine=frequency=330:d=8,aformat=channel_layouts=5.1(side)',
                            '-map', '0:v', '-map', '1:a', '-map', '2:a', '-c:v', 'copy', '-c:a:0', 'aac', '-c:a:1', 'eac3',
                            '-metadata:s:a:0', 'language=eng', '-metadata:s:a:1', 'language=heb',
                            '-disposition:a:0', '0', '-disposition:a:1', 'default', str(src)], capture_output=True)
        if r.returncode:
            self.skipTest('ffmpeg בלי מקודד eac3')
        sm = L.probe(src)
        self.assertEqual([(t['c'], t['ch'], t['l'], t['d']) for t in sm['as']], [('aac', 1, 'eng', 0), ('eac3', 6, 'heb', 1)])
        self.assertTrue(L.plan(sm)['alt'], 'כמה רצועות = תמיד עותקים (גם כשהראשונה AAC)')
        res = L.build(src, self.tmp / 'out5', log=lambda m: None)
        self.assertTrue(res['ok'], res)
        top = Path(res['top']['f'])
        for i in (0, 1):
            self.assertEqual(self.md5(top, 'a:%d' % i), self.md5(src, 'a:%d' % i), 'רצועה %d נשארה בבייטים' % i)
        alts = res['alts']
        self.assertEqual([(a['c'], a['ch'], a.get('l'), a.get('d')) for a in alts], [('opus', 1, 'eng', None), ('opus', 6, 'heb', 1)])
        for a in alts:
            self.assertTrue(L.sidx_index(L.head(a['f'])))
        self.assertEqual(res['alt']['f'], alts[0]['f'])

    def test_too_many_audio(self):
        sm = {'nv': 1, 'na': L.A_MAX + 1, 'other': [], 'v': 'h264', 'a': 'aac', 'ch': 2, 'as': [{'c': 'aac', 'ch': 2, 'l': '', 'd': 0}] * (L.A_MAX + 1),
              'w': 1920, 'h': 1080, 'dur': 10, 'gop': 2}
        self.assertEqual(L.plan(sm)['why'], 'streams')
        sm2 = dict(sm, na=2, **{'as': [{'c': 'aac', 'ch': 2, 'l': '', 'd': 0}, {'c': 'pcm_s16le', 'ch': 2, 'l': '', 'd': 0}]})
        self.assertEqual(L.plan(sm2)['why'], 'acodec', 'קודק לא נתמך באחת הרצועות — לא נוגעים')
        old = {k: v for k, v in sm.items() if k != 'as'}
        old['na'] = 1
        self.assertTrue(L.plan(old)['ok'], 'תקציר ישן בלי as — רצועה אחת')

    def test_gate_after_top(self):
        # 22/10/2026 (אפשרות א׳): המקור נארז מיד, והנמוכות מתקודדות רק אחרי השער (סוף הצריבה)
        if not self.ok:
            self.skipTest('ffmpeg בלי libx264')
        out = self.tmp / 'out3'
        seen = {}

        def gate():
            seen['top'] = (out / 'top.mp4').exists()
            seen['low'] = sorted(p.name for p in out.glob('r*.mp4'))
        r = L.build(self.src, out, log=lambda m: None, gate=gate)
        self.assertTrue(r['ok'], r)
        self.assertEqual(seen, {'top': True, 'low': []}, 'בשער: המקור הארוז קיים, ואף איכות נמוכה עוד לא')
        self.assertEqual(len(r['rungs']), 4)

    def test_side_streams(self):
        # 1/11/2026: כתוביות בתוך הקובץ — יוצאות לקובץ צד (בלי המרה), והמקור נארז עם איכויות
        mkv = self.tmp / 'sub.mkv'
        srt = self.tmp / 's.srt'
        srt.write_text('1\n00:00:00,000 --> 00:00:01,000\nhi\n')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(self.src), '-i', str(srt), '-map', '0', '-map', '1', '-c', 'copy',
                        '-c:s', 'srt', str(mkv)], capture_output=True)
        r = L.build(mkv, self.tmp / 'out2', log=lambda m: None)
        self.assertTrue(r['ok'], r)
        self.assertTrue(Path(r['side']).exists() and L.side_count(r['side']) == 1, 'הכתוביות בקובץ הצד')
        j = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(self.tmp / 'out2' / 'top.mp4')],
                                      capture_output=True, text=True).stdout)
        self.assertEqual(sorted(x['codec_type'] for x in j['streams']), ['audio', 'video'], 'המקור הארוז — בלי הכתוביות')

    def test_not_eligible_untouched(self):
        sm2 = L.summarize({'streams': [{'codec_type': 'video', 'codec_name': 'h264', 'width': 1920, 'height': 1080},
                                       {'codec_type': 'audio', 'codec_name': 'aac'}, {'codec_type': 'weird'}]}, 2.0)
        self.assertEqual(L.plan(sm2)['why'], 'streams', 'זרם לא מוכר — לא נוגעים במקור')


if __name__ == '__main__':
    unittest.main()


class OriginalOnly(unittest.TestCase):
    """17/11/2026 (החלטת המשתמש): ברירת המחדל = רק האיכות המקורית — המקור נארז, בלי קידוד של נמוכות ובלי המתנה לצריבה"""
    def test_plan_default(self):
        os.environ.pop('SNB_LADDER_LOW', None)
        p = L.plan(sm())
        self.assertTrue(p['ok'])
        self.assertEqual(p['rungs'], [], 'בלי איכויות נמוכות')
        self.assertTrue(L.plan(sm(w=640, h=360))['ok'], 'גם מקור קטן נארז (אין נמוכות שחסרות)')
        self.assertEqual(L.plan(sm(w=176, h=144))['why'], 'small')
        self.assertTrue(L.plan(sm(a='eac3'))['alt'], 'עותק הקול לנגן נשאר')

    @unittest.skipUnless(FF, 'אין ffmpeg')   # בונה סרטון אמיתי — כמו TestBuild
    def test_build_default(self):
        os.environ.pop('SNB_LADDER_LOW', None)
        tmp = Path(tempfile.mkdtemp())
        try:
            src = tmp / 'src.mp4'
            r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25', '-f', 'lavfi',
                                '-i', 'sine=frequency=440', '-t', '4', '-c:v', 'libx264', '-g', '50', '-pix_fmt', 'yuv420p',
                                '-c:a', 'aac', str(src)], capture_output=True)
            if r.returncode != 0:
                self.skipTest('ffmpeg בלי libx264')
            called = []
            res = L.build(src, tmp / 'out', log=lambda m: None, gate=lambda: called.append(1))
            self.assertTrue(res['ok'], res)
            self.assertEqual(res['rungs'], [])
            self.assertTrue(Path(res['top']['f']).exists())
            self.assertEqual(sorted(p.name for p in (tmp / 'out').glob('r*.mp4')), [], 'אף קובץ איכות נמוכה')
            self.assertEqual(called, [], 'אין קידוד — לא מחכים לצריבה')
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class Boost(unittest.TestCase):
    """16/10/2026: finish מחכה רק לאיכויות — הן עוברות מ־SCHED_IDLE לעדיפות רגילה (כל התהליכונים בקבוצה, גם ילדים).
    בלי הרשאות זה מותר רק כש־RLIMIT_NICE ≥ 20 (compose: ulimits nice 20) — בלי זה: 0, בלי שגיאה."""

    def spawn(self, d, nice_rl):
        import resource
        def pre():
            if nice_rl:
                resource.setrlimit(resource.RLIMIT_NICE, (nice_rl, nice_rl))
        code = ('import os,subprocess,time\n'
                'os.nice(15)\n'
                'os.sched_setscheduler(0, os.SCHED_IDLE, os.sched_param(0))\n'
                'c = subprocess.Popen(["sleep", "30"])\n'          # ילד יורש SCHED_IDLE — כמו ffmpeg
                'open(os.environ["OUT"], "w").write(str(c.pid))\n'
                'time.sleep(30)\n')
        p = subprocess.Popen([sys.executable, '-c', code], start_new_session=True, preexec_fn=pre,
                             env=dict(os.environ, OUT=str(d / 'child')))
        (d / 'pid').write_text(str(p.pid))
        import time
        for _ in range(200):
            if (d / 'child').exists() and (d / 'child').read_text():
                break
            time.sleep(0.05)
        return p, int((d / 'child').read_text())

    def run_case(self, nice_rl):
        import job as J
        d = Path(tempfile.mkdtemp())
        old = J.LADDER_DIR
        J.LADDER_DIR = d
        p = None
        try:
            p, child = self.spawn(d, nice_rl)
            self.assertEqual(os.sched_getscheduler(child), os.SCHED_IDLE)
            n = J.ladder_boost()
            return n, os.sched_getscheduler(p.pid), os.sched_getscheduler(child), os.getpriority(os.PRIO_PROCESS, child)
        finally:
            if p:
                os.killpg(p.pid, 9)
                p.wait()
            J.LADDER_DIR = old
            shutil.rmtree(d, ignore_errors=True)

    @unittest.skipUnless(hasattr(os, 'SCHED_IDLE') and sys.platform.startswith('linux'), 'לינוקס בלבד')
    def test_boost_whole_group(self):
        import resource
        hard = resource.getrlimit(resource.RLIMIT_NICE)[1]
        ran = False
        if hard == resource.RLIM_INFINITY or hard >= 20:
            # כמו בקונטיינר (ulimits nice 20). הכלל בליבה: יציאה מ־SCHED_IDLE מותרת כש־can_nice(nice הנוכחי) — 20−15 ≤ 20
            n, a, b, nice = self.run_case(20)
            self.assertGreaterEqual(n, 2)
            self.assertEqual((a, b), (os.SCHED_OTHER, os.SCHED_OTHER), 'התהליך הראשי וגם ffmpeg שכבר רץ')
            self.assertEqual(nice, 15, 'nice לא יורד — רק יוצאים מ־SCHED_IDLE')
            ran = True
        if os.geteuid() != 0:
            n, a, b, _ = self.run_case(0)                      # שרת ישן — בלי ההרשאה: כלום, בלי שגיאה
            self.assertEqual((n, a, b), (0, os.SCHED_IDLE, os.SCHED_IDLE))
            ran = True
        if not ran:
            self.skipTest('root בלי אפשרות להגדיר RLIMIT_NICE — אין מה להוכיח כאן')

    def test_boost_nothing(self):
        import job as J
        d = Path(tempfile.mkdtemp())
        old = J.LADDER_DIR
        try:
            J.LADDER_DIR = d
            self.assertEqual(J.ladder_boost(), 0, 'אין pid — כלום')
            (d / 'pid').write_text('99999999')
            self.assertEqual(J.ladder_boost(), 0, 'אין קבוצה כזו — כלום, בלי שגיאה')
        finally:
            J.LADDER_DIR = old
            shutil.rmtree(d, ignore_errors=True)


class Pause(unittest.TestCase):
    """28/10/2026: האיכויות מתחילות בזמן הביקורת ומושהות בצריבה (SIGSTOP לכל הקבוצה, גם ffmpeg); ladder_stop עוצר גם מושהית."""

    @unittest.skipUnless(sys.platform.startswith('linux'), 'לינוקס בלבד')
    def test_pause_resume_stop(self):
        import time
        import job as J
        d = Path(tempfile.mkdtemp())
        old = J.LADDER_DIR
        J.LADDER_DIR = d
        code = ('import os,subprocess,time\n'
                'c = subprocess.Popen(["sleep", "30"])\n'
                'open(os.environ["OUT"], "w").write(str(c.pid))\n'
                'time.sleep(30)\n')
        p = subprocess.Popen([sys.executable, '-c', code], start_new_session=True, env=dict(os.environ, OUT=str(d / 'child')))
        try:
            (d / 'pid').write_text(str(p.pid))
            for _ in range(200):
                if (d / 'child').exists() and (d / 'child').read_text():
                    break
                time.sleep(0.05)
            child = int((d / 'child').read_text())
            state = lambda pid: Path('/proc/%d/stat' % pid).read_text().rsplit(')', 1)[1].split()[0]
            self.assertTrue(J.ladder_pause(True))
            time.sleep(0.2)
            self.assertEqual((state(p.pid), state(child)), ('T', 'T'), 'כל הקבוצה מושהית — גם הילד (ffmpeg)')
            self.assertTrue(J.ladder_running(), 'מושהית = עדיין רצה (finish מחכה לה)')
            self.assertTrue(J.ladder_pause(False))
            time.sleep(0.2)
            self.assertNotEqual(state(child), 'T')
            J.ladder_pause(True)
            J.ladder_stop()
            p.wait(timeout=5)                    # SIGTERM לא נתקע על תהליך מושהה
        finally:
            if p.poll() is None:
                os.killpg(p.pid, 9)
                p.wait()
            J.LADDER_DIR = old
            shutil.rmtree(d, ignore_errors=True)

    def test_no_ladder(self):
        import job as J
        d = Path(tempfile.mkdtemp())
        old = J.LADDER_DIR
        try:
            J.LADDER_DIR = d
            self.assertFalse(J.ladder_pause(True))
        finally:
            J.LADDER_DIR = old
            shutil.rmtree(d, ignore_errors=True)

    def test_wired(self):
        src = (Path(__file__).resolve().parents[1] / 'job.py').read_text(encoding='utf-8')
        i = src.index("paused = ladder_pause(True)")
        self.assertLess(i, src.index("vt(ctx, ['render', ctx.name] + flags"), 'משהים לפני הצריבה')
        pl = (Path(__file__).resolve().parents[1] / 'pipeline.py').read_text(encoding='utf-8')
        self.assertLess(pl.index('J.ladder_go()'), pl.rindex('fixed, left = pl.review()'), 'משחררים לפני הביקורת')

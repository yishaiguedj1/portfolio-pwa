"""6/12/2026: שדרוג פריטי ספרייה ישנים לנגן המהיר (job.lib_fix, עבודת dx עם fix) — מול Drive מדומה וקבצים אמיתיים של
ffmpeg: פריט ארוז ותקין — רק המניפסט (בלי הורדה); לא ארוז — אריזה והחלפה באותו מזהה (md5); מפתח רחוק — קידוד מחדש;
כמה רצועות קול — עותקים אחרי המקור ו־pl; אי אפשר — px; md5 לא תואם — בלי שאריות. = normLibFix בשרתון (lf_items)."""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import job  # noqa: E402
import ladder as LD  # noqa: E402

FF = bool(shutil.which('ffmpeg') and shutil.which('ffprobe'))
FOLD, MAN, VID = 'libFolderAAAAAAAAAA', 'libManifestAAAAAAAA', 'libVideoAAAAAAAAAAA'


class FakeCtx:
    def __init__(self, st):
        self.st, self.reports, self.name = st, [], 'jLFjobAAAAAAAAAAAAAAA'

    def report(self, st=None, p=None, msg=None, force=False, **extra):
        self.reports.append(dict(extra, st=st, p=p, msg=msg))


class Drive:
    """Drive מדומה: מזהה → בתים. bad — מזהים שה־md5 שלהם "לא תואם" בהעלאה"""
    def __init__(self):
        self.files, self.n, self.down, self.deleted, self.bad = {}, 0, [], [], set()

    def download(self, ctx, fid, dest, size, on_progress=None):
        self.down.append(fid)
        Path(dest).parent.mkdir(parents=True, exist_ok=True)
        Path(dest).write_bytes(self.files[fid])
        return dest

    def head(self, ctx, fid, n):
        return self.files[fid][:n]

    def upload(self, ctx, path, name, kind, mime, on_progress=None, prop='snbOut', replace='', parent='', app=None, info=None):
        b = Path(path).read_bytes()
        fid = replace or 'up%02dAAAAAAAAAAAAAAA' % self.n
        self.n += 1
        self.files[fid] = b
        if info is not None:
            info['md5'] = '0' * 32 if kind in self.bad else hashlib.md5(b).hexdigest()
        return fid

    def delete(self, ctx, fid):
        self.deleted.append(fid)
        self.files.pop(fid, None)


def ff(*a):
    subprocess.run(['ffmpeg', '-v', 'error', '-y'] + [str(x) for x in a], check=True)


@unittest.skipUnless(FF, 'בלי ffmpeg')
class LibFix(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp())
        t = cls.tmp
        try:
            ff('-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25:d=6', '-f', 'lavfi', '-i', 'sine=d=6', '-c:v', 'libx264', '-g', '50',
               '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-movflags', '+faststart', t / 'plain.mp4')
        except subprocess.CalledProcessError:
            raise unittest.SkipTest('ffmpeg בלי libx264')
        ff('-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25:d=24', '-f', 'lavfi', '-i', 'sine=d=24', '-c:v', 'libx264', '-g', '250',
           '-keyint_min', '250', '-sc_threshold', '0', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', t / 'far.mp4')
        ff('-i', t / 'plain.mp4', '-c', 'copy', '-movflags', LD.MOVFLAGS, '-f', 'mp4', t / 'packed.mp4')
        ff('-i', t / 'plain.mp4', '-f', 'lavfi', '-i', 'sine=frequency=880:d=6', '-map', '0:v', '-map', '0:a', '-map', '1:a', '-c:v', 'copy',
           '-c:a', 'aac', '-metadata:s:a:0', 'language=eng', '-metadata:s:a:1', 'language=heb', '-disposition:a:1', 'default',
           '-disposition:a:0', '0', '-shortest', '-movflags', LD.MOVFLAGS, '-f', 'mp4', t / 'two.mp4')
        ff('-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25:d=4', '-c:v', 'mpeg4', t / 'mp4v.mp4')

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def run_one(self, src, man_extra=None, bad=()):
        dr = Drive()
        dr.bad = set(bad)
        dr.files[VID] = (self.tmp / src).read_bytes()
        man = {'v': 1, 'job': '', 't': 'הרצאה', 'k': 'tr', 'fr': 'en', 'to': ['he'], 'd': 6, 'ch': [], 'at': 1,
               'f': [{'r': 'v', 'k': 'src', 'n': 'הרצאה (מקור).mkv', 'id': VID, 's': len(dr.files[VID]), 'md5': 'x'},
                     {'r': 's', 'k': 'srt', 'n': 'הרצאה.srt', 'id': 'libSubsAAAAAAAAAAAA', 's': 10, 'md5': 'y'}]}
        man.update(man_extra or {})
        dr.files[MAN] = json.dumps(man).encode()
        ctx = FakeCtx({'spec': {}})
        d = self.tmp / ('w-' + src)
        shutil.rmtree(d, ignore_errors=True)
        d.mkdir()
        with mock.patch.object(job, 'drive_download', dr.download), mock.patch.object(job, 'drive_head', dr.head), \
                mock.patch.object(job, 'drive_upload', dr.upload), mock.patch.object(job, 'drive_delete', dr.delete), \
                mock.patch.object(job, 'drive_purge_revisions', lambda c, f: 0):
            try:
                r = job.lf_one(ctx, FOLD, MAN, d)
            except SystemExit as e:
                r = 'raised:' + str(e)
        return r, dr, json.loads(dr.files[MAN])

    def test_packed_only_manifest(self):
        r, dr, m = self.run_one('packed.mp4')
        self.assertEqual(r, 'ok')
        self.assertEqual(m['pl'], {'a': []})
        self.assertNotIn(VID, dr.down, 'קובץ ארוז ותקין — בלי להוריד את כולו')
        self.assertEqual(dr.files[VID], (self.tmp / 'packed.mp4').read_bytes(), 'המקור לא השתנה')

    def test_plain_is_packed_in_place(self):
        r, dr, m = self.run_one('plain.mp4')
        self.assertEqual(r, 'ok')
        self.assertTrue(LD.sidx_index(dr.files[VID][:256 * 1024]), 'אותו מזהה — עכשיו ארוז')
        v = m['f'][0]
        self.assertEqual((v['id'], v['md5'], v['s']), (VID, hashlib.md5(dr.files[VID]).hexdigest(), len(dr.files[VID])))
        self.assertTrue(v['n'].endswith('.mp4'))
        self.assertEqual(m['pl'], {'a': []})
        self.assertEqual([x['r'] for x in m['f']], ['v', 's'], 'שאר הקבצים כמו שהם')

    def test_far_keyframes_rekeyed(self):
        r, dr, m = self.run_one('far.mp4')
        self.assertEqual(r, 'ok')
        p = self.tmp / 'far-out.mp4'
        p.write_bytes(dr.files[VID])
        self.assertLessEqual(LD.probe(p)['gop'], LD.REKEY_KEY + 0.05, 'מפתח כל 2 שנ׳')
        self.assertIn('pl', m)

    def test_two_audio_tracks_get_copies(self):
        r, dr, m = self.run_one('two.mp4')
        self.assertEqual(r, 'ok')
        self.assertEqual([x['r'] for x in m['f']], ['v', 'a', 'a', 's'], 'עותקי הקול מיד אחרי המקור (= libItems)')
        self.assertEqual(m['pl']['a'], [{'l': 'eng', 'd': 0}, {'l': 'heb', 'd': 1}])
        for x in m['f'][1:3]:
            self.assertEqual(x['md5'], hashlib.md5(dr.files[x['id']]).hexdigest())
        self.assertEqual(dr.files[VID], (self.tmp / 'two.mp4').read_bytes(), 'כבר ארוז — המקור לא מוחלף')

    def test_unpackable_marked(self):
        r, dr, m = self.run_one('mp4v.mp4')
        self.assertEqual(r, 'px:vcodec')
        self.assertEqual(m['px'], 'vcodec')
        self.assertNotIn('pl', m)
        self.assertEqual(dr.files[VID], (self.tmp / 'mp4v.mp4').read_bytes())

    def test_already_upgraded_skipped(self):
        for ex in ({'pl': {'a': []}}, {'px': 'gop'}):
            r, dr, m = self.run_one('plain.mp4', ex)
            self.assertEqual(r, 'skip')
            self.assertEqual(dr.n, 0, 'בלי העלאות')

    def test_md5_mismatch_leaves_no_copies(self):
        r, dr, m = self.run_one('two.mp4', bad=('a',))
        self.assertTrue(r.startswith('raised:'), r)
        self.assertNotIn('pl', m, 'המניפסט לא השתנה')
        self.assertEqual(len(dr.deleted), 1, 'העותק שהועלה נמחק')
        self.assertEqual(set(dr.files), {VID, MAN})


class Items(unittest.TestCase):
    def test_lf_items(self):
        ok = {'f': FOLD, 'm': MAN}
        sp = {'dx': {'fix': 1, 'fx': [ok, ok, {'f': 'R2_x' + 'A' * 20, 'm': MAN}, {'f': FOLD, 'm': 'a/b'}, None] + [ok] * 40}}
        self.assertEqual(job.lf_items(sp), [(FOLD, MAN)], 'רק Drive, בלי כפילויות')
        many = {'dx': {'fx': [{'f': FOLD, 'm': 'm%02dAAAAAAAAAAAAAAA' % i} for i in range(40)]}}
        self.assertEqual(len(job.lf_items(many)), job.LF_MAX)
        self.assertEqual(job.lf_items({'dx': {}}), [])

    def test_needs(self):
        self.assertEqual(job.lf_needs({'gop': 2.0, 'aud': ['mp4a.40.2']}), {'rekey': False, 'alt': False})
        self.assertEqual(job.lf_needs({'gop': 10.0, 'aud': ['opus']}), {'rekey': True, 'alt': False})
        self.assertEqual(job.lf_needs({'gop': 2.0, 'aud': ['ec-3']}), {'rekey': False, 'alt': True})
        self.assertEqual(job.lf_needs({'gop': 2.0, 'aud': ['mp4a.40.2', 'mp4a.40.2']}), {'rekey': False, 'alt': True})
        self.assertEqual(job.lf_needs({'gop': 2.0, 'aud': []}), {'rekey': False, 'alt': False})

    def test_memory_lane(self):
        import agent as A
        self.assertEqual(A.mem_kind({'kind': 'dx', 'mk': 'lf'}), 'lf', 'השרתון שולח mk lf (= memClass) — שריון של קידוד')
        self.assertEqual(A.mem_kind({'kind': 'dx'}), 'dx', 'העתקה רגילה — כמו קודם')
        self.assertGreater(A.mem_need('lf', 0), A.mem_need('dx', 0))
        self.assertIn('-threads', LD.remux_cmd('a', 'b', dict(na=1, w=1920, h=1080, v='h264', vbr=4e6, **{'as': []}), rekey=True))

    def test_run_reports_and_continues(self):
        ctx = FakeCtx({'spec': {'dx': {'fix': 1, 'fx': [{'f': FOLD, 'm': MAN}, {'f': FOLD, 'm': 'libManifestBBBBBBBB'}]}}})
        seen = []

        def one(c, f, m, d):
            seen.append(m)
            if m == MAN:
                raise job.StepError('✗ רשת', 'store_net')
            return 'ok'
        with tempfile.TemporaryDirectory() as d, mock.patch.object(job, 'DX_DIR', Path(d)), mock.patch.object(job, 'lf_one', one):
            rc = job.lib_fix(ctx)
        self.assertEqual((rc, len(seen)), (0, 2), 'פריט שנכשל לא עוצר את השאר')
        self.assertTrue(ctx.reports[-1].get('done'))
        self.assertIn('שודרגו 1', ctx.reports[-1]['msg'])


if __name__ == '__main__':
    unittest.main()

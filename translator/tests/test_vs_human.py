"""tools/learn-vs-human.py v2 (02/11/2026, תוכנית איכות התרגום PR1 1.1) — בחירת הגרסה, נרמול, בלוקים, שלבים. נתונים סינתטיים בלבד."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
_spec = importlib.util.spec_from_file_location('lvh', ROOT / 'tools' / 'learn-vs-human.py')
V = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(V)


def xml(rows, mt=False):
    """rows = [(start|None, end|None, text)] → XML בצורה של OPUS"""
    def t(v):
        h, r = divmod(v, 3600)
        m, s = divmod(r, 60)
        return '%02d:%02d:%02d,%03d' % (h, m, int(s), round((s - int(s)) * 1000))
    out = []
    for i, (s, e, x) in enumerate(rows, 1):
        b = (f'<time id="T{i}S" value="{t(s)}" />' if s is not None else '') + x + (f'<time id="T{i}E" value="{t(e)}" />' if e is not None else '')
        out.append(f'<s id="{i}">{b}</s>')
    meta = '<meta><subtitle><machine_translated>%d</machine_translated></subtitle></meta>' % (1 if mt else 0)
    return '<document>' + ''.join(out) + meta + '</document>'


WORDS = ['בוקר טוב לכולם היום', 'אנחנו נוסעים לים הגדול', 'מי מביא את הכריכים', 'אני מביא את השתייה הקרה',
         'אל תשכחו את המגבות', 'השמש חזקה מאוד היום', 'נחזור לפני השקיעה', 'כולם מוכנים לצאת עכשיו']


def corpus_item(n=40):
    cu, fin = [], []
    for i in range(n):
        s, e = i * 3.0, i * 3.0 + 2.5
        h = WORDS[i % len(WORDS)] + ' %d' % i
        cu.append({'i': i + 1, 's': s, 'e': e, 'en': 'line', 'd': h})
        fin.append({'s': s, 'e': e, 'h': h})
    return {'id': 'x', 'fn': 'Show.S01E02.mp4', 'mode': 'haiku-medium', 'cu': cu, 'fin': fin}


class ParseOpus(unittest.TestCase):
    def test_interpolation(self):
        ref, mt, dens = V.parse_text(xml([(10, 11, 'אחת'), (None, None, 'שתיים'), (20, 21, 'שלוש')]))
        self.assertFalse(mt)
        self.assertAlmostEqual(dens, 2 / 3)
        self.assertTrue(10 < ref[1][0] < 20)             # האמצעי בין שני העוגנים, לפי מיקום התווים
        self.assertLessEqual(ref[1][1], 20)
        # M0 (02/11/2026): גם סוף ידוע הוא עוגן (כמו parse2 של המחקר), וסוף לא אחרי ההתחלה — שנייה
        ref, _mt, _d = V.parse_text(xml([(10, 11, 'אחת'), (None, 19, 'שתיים שלוש ארבע'), (20, 21, 'חמש')]))
        self.assertEqual(ref[1][1], 19)
        self.assertTrue(11 <= ref[1][0] < 19)
        self.assertEqual(V.parse_text(xml([(5, 5, 'אחת')]))[0][0][:2], [5, 6.0])


class Norm(unittest.TestCase):
    def test_pipes(self):
        self.assertEqual(V.cf('שלום|עולם', 'שלום עולם'), V.cf('שלום עולם', 'שלום עולם'))
        self.assertEqual(V.cf('שלום||עולם', 'שלום עולם'), V.cf('שלום עולם', 'שלום עולם'))
        self.assertEqual(V.vis_len('א|ב'), 3)


class Blocks(unittest.TestCase):
    def test_sentence_once(self):
        cues = [(0, 2), (2, 4), (10, 12)]
        R = [(0.5, 3.5, 'משפט ארוך אחד'), (10, 12, 'עוד')]
        BL = V.blocks(cues, R)
        self.assertEqual(sorted(BL), [([0, 1], [0]), ([2], [1])])
        refs = [r for _h, r in V.block_texts(BL, ['א', 'ב', 'ג'], R)]
        self.assertEqual(sum(len(r) for r in refs), len('משפט ארוך אחד') + len('עוד'))   # בלי ספירה כפולה


class PickVersion(unittest.TestCase):
    def test_broken_long_version_loses(self):
        c = [{'file': 'long.xml', 'anchors': 40, 'lr': 2.2, 'chrf': 60, 'cov': 0.9, 'drift': 1, 'end': 1},
             {'file': 'ok.xml', 'anchors': 90, 'lr': 1.0, 'chrf': 45, 'cov': 0.7, 'drift': 1, 'end': 1}]
        self.assertEqual(V.pick_version(c)['file'], 'ok.xml')
        self.assertEqual(max(c, key=lambda x: x['cov'])['file'], 'long.xml')       # הכלל הישן (כיסוי) היה בוחר את השבורה

    def test_same_edit_rule(self):
        c = [{'file': 'a.xml', 'anchors': 90, 'lr': 1.0, 'chrf': 50, 'drift': 60, 'end': 70},
             {'file': 'b.xml', 'anchors': 85, 'lr': 1.0, 'chrf': 49.3, 'drift': 2, 'end': 3}]
        self.assertEqual(V.pick_version(c, 'edit')['file'], 'b.xml')
        self.assertEqual(V.pick_version(c, 'd7')['file'], 'a.xml')
        self.assertEqual(V.pick_version(c, 'edit', fixed='a.xml')['file'], 'a.xml')   # refmap קפוא


class Stages(unittest.TestCase):
    def test_from_tx(self):
        c = {'i': 5, 'd': 'טיוטה', 'f': 'תיקון', 'r': 'צופה', 'z': 'בקרה'}
        fx = V.fix_files({'tr/fixes_review.txt': '#5 ביקורת\n', 'tr/fixes_rview.txt': '#5 צופה\n',
                          'tr/fixes_zfinal.txt': '#5 אחרון\n', 'tr/fixes_zqc.txt': '#5 בקרה\n', 'tr/other.txt': '#5 x'})
        t = V.stage_texts(c, fx)
        self.assertEqual((t['r'], t['v'], t['z0'], t['z']), ('ביקורת', 'צופה', 'אחרון', 'בקרה'))
        t0 = V.stage_texts(c)
        self.assertEqual((t0['v'], t0['z0']), (t0['r'], t0['z']))
        self.assertEqual([s[0] for s in V.STEPS], ['pick', 'fix', 'review', 'viewer', 'zfinal', 'qc'])
        self.assertEqual(list(V.FIX_ORDER), sorted(V.FIX_ORDER))                       # = sorted(glob) בבנייה


class EndToEnd(unittest.TestCase):
    def test_run_offline(self):
        o = corpus_item()
        o['cu'][3]['f'] = o['cu'][3]['d'].replace(' ', '|', 1)                           # שינוי של שבירת שורה בלבד
        o['cu'][5]['f'] = 'משהו אחר לגמרי'
        good = [(c['s'] + 0.2, c['e'] + 0.2, c['d']) for c in o['cu']]
        merged = [(good[i][0], good[i + 1][1], good[i][2] + ' ' + good[i + 1][2] + ' ' + good[i][2]) for i in range(0, len(good) - 1, 2)]
        with tempfile.TemporaryDirectory() as t:
            T = Path(t)
            d = T / 'opus' / 'he' / '777'
            d.mkdir(parents=True)
            (d / 'a_good.xml').write_text(xml(good), encoding='utf-8')
            (d / 'b_merged.xml').write_text(xml(merged), encoding='utf-8')
            (d / 'c_mt.xml').write_text(xml(good, mt=True), encoding='utf-8')
            (T / 'c.json').write_text(json.dumps([o, dict(corpus_item(), id='y', xf=['smf'])]), encoding='utf-8')
            (T / 'im.json').write_text(json.dumps({'S01E02': '777'}), encoding='utf-8')
            out = T / 'out'
            sc = V.main(['--corpus', str(T / 'c.json'), '--imdb-map', str(T / 'im.json'), '--opus-dir', str(T / 'opus'), '--out', str(out)])
            ep = sc['eps']['S01E02']
            self.assertEqual(json.loads((out / 'refmap.json').read_text())['S01E02']['ver'], 'a_good.xml')
            self.assertEqual(ep['dec']['fix'], {'worse': 1})                              # רק השינוי האמיתי נספר
            self.assertGreater(ep['chrf']['z'], 90)
            txt = (out / 'scores.json').read_text(encoding='utf-8')
            self.assertNotIn('בוקר', txt)                                                 # מספרים בלבד
            # ריצה שנייה עם refmap קפוא — אותה בחירה גם כשהמועמדים משתנים
            (d / 'a_good.xml').rename(d / 'z_good.xml')
            (d / 'a2.xml').write_text(xml(good), encoding='utf-8')
            json.dump({'S01E02': {'ver': 'z_good.xml'}}, open(T / 'rm.json', 'w'))
            sc2 = V.main(['--corpus', str(T / 'c.json'), '--imdb-map', str(T / 'im.json'), '--opus-dir', str(T / 'opus'), '--out', str(out), '--refmap', str(T / 'rm.json')])
            self.assertEqual(json.loads((out / 'refmap.json').read_text())['S01E02']['ver'], 'z_good.xml')
            self.assertEqual(len(sc2['eps']), 1)                                         # עבודת ניסוי (xf) לא בדוח הזה

    def test_out_inside_repo(self):
        with self.assertRaises(SystemExit):
            V.main(['--corpus', 'x.json', '--imdb-map', 'x', '--out', str(ROOT / 'tmp-out')])


class Compare(unittest.TestCase):
    """מצב ההשוואה (05/12/2026, בדיקת העומק §6): בסיס מול דגל, כמה עבודות לפרק, אותה גרסת ייחוס לכולן"""

    def test_gender_detectors(self):
        self.assertEqual(V.g_first('אני יודעת את זה'), {'f'})
        self.assertEqual(V.g_first('ואני ממש בטוח'), {'m'})
        self.assertEqual(V.g_first('יודעת'), set())                                       # בלי "אני" — לא נספר
        self.assertEqual(V.g_second('תגידי לי'), {'f'})
        self.assertEqual(V.g_second('אתה בא?'), {'m'})
        self.assertEqual(V.g_second('את לא מוכנה'), {'f'})
        BL = [([0], [0]), ([1], [1])]
        R = [(0, 1, 'אני יודעת'), (2, 3, 'תגידי לי')]
        self.assertEqual(V.gender_agree(BL, ['אני יודע', 'תגידי לי'], R), {'1': {'dis': 1}, '2': {'agree': 1}})

    def test_parse_and_sign(self):
        self.assertEqual(V.parse_cmp('/lng'), (frozenset(), frozenset({'lng'})))
        self.assertEqual(V.parse_cmp('gq/gq, lng'), (frozenset({'gq'}), frozenset({'gq', 'lng'})))
        for bad in ('lng', 'a/b/c', 'x/x'):
            with self.assertRaises(SystemExit):
                V.parse_cmp(bad)
        self.assertEqual(V.sign_p(0, 0), None)
        self.assertAlmostEqual(V.sign_p(5, 0), 2 / 32)
        self.assertEqual(V.sign_p(3, 3), 1.0)

    def test_compare_noise_threshold(self):
        j = lambda z: {'chrf': {k: z for k in ('A', 'B', 'pick', 'f', 'r', 'v', 'z0', 'z')}, 'dec': {}, 'g': {'1': {}, '2': {}},
                       'cps50': 12, 'cps90': 17, 'dur50': 2, 'lr': 1}
        small = {f'S01E{i:02d}': {'base': [j(50), j(50.2)], 'arm': [j(50.2), j(50.2)]} for i in range(1, 21)}
        r = V.compare(small)
        self.assertEqual((r['n'], r['verdict']), (20, 'noise'))                         # Δ 0.1 על 20 פרקים — רעש
        self.assertAlmostEqual(r['rep_sd'], 0.1 / 2 ** 0.5, places=3)
        big = {f'S01E{i:02d}': {'base': [j(50), j(50)], 'arm': [j(51 + i / 10), j(51)]} for i in range(1, 11)}
        r = V.compare(big)
        self.assertEqual((r['verdict'], r['win'], r['loss']), ('better', 10, 0))

    def test_run_offline(self):
        good = corpus_item()
        human = [(c['s'] + 0.2, c['e'] + 0.2, c['d']) for c in good['cu']]
        def job(jid, ep, xf=None, bad=0, gs='src'):
            o = corpus_item()
            o.update(id=jid, fn=f'Show.S01E{ep:02d}.mp4', gs=gs)
            if xf is not None:
                o['xf'] = xf
            for i in range(bad):
                o['cu'][i]['d'] = o['fin'][i]['h'] = 'משהו אחר לגמרי %d' % i
            return o
        C = [job('b1', 2), job('b2', 2), job('a1', 2, ['lng'], 8), job('a2', 2, ['lng'], 6),
             job('b3', 3, []), job('a3', 3, ['lng'], 7),
             job('o1', 2, gs=None), job('x1', 2, ['gq'], 20), job('b4', 4)]            # מקורית, זרוע אחרת, פרק בלי דגל
        with tempfile.TemporaryDirectory() as t:
            T = Path(t)
            for ep, im in ((2, '777'), (3, '778'), (4, '779')):
                d = T / 'opus' / 'he' / im
                d.mkdir(parents=True)
                (d / 'a_good.xml').write_text(xml(human), encoding='utf-8')
                (d / 'b_alt.xml').write_text(xml([(s + 0.1, e, x) for s, e, x in human]), encoding='utf-8')
            (T / 'c.json').write_text(json.dumps(C), encoding='utf-8')
            (T / 'im.json').write_text(json.dumps({'S01E02': '777', 'S01E03': '778', 'S01E04': '779'}), encoding='utf-8')
            out = T / 'out'
            argv = ['--corpus', str(T / 'c.json'), '--imdb-map', str(T / 'im.json'), '--opus-dir', str(T / 'opus'), '--out', str(out), '--cmp', '/lng']
            r = V.main(argv)
            self.assertEqual(sorted(r['eps']), ['S01E02', 'S01E03'])                       # S01E04 — רק בסיס
            self.assertEqual((r['eps']['S01E02']['base']['n'], r['eps']['S01E02']['arm']['n']), (2, 2))   # בלי המקורית ובלי gq
            self.assertEqual(r['verdict'], 'worse')
            self.assertLess(r['d_mean'], -1)
            self.assertEqual(r['cmp'], {'base': [], 'arm': ['lng']})
            self.assertEqual(r['tot']['base']['min_jobs'], 1)
            rm = json.loads((out / 'refmap.json').read_text())
            self.assertEqual(set(rm), {'S01E02', 'S01E03'})
            txt = (out / 'scores.json').read_text(encoding='utf-8') + (out / 'report.md').read_text(encoding='utf-8')
            self.assertNotIn('בוקר', txt)                                                 # מספרים בלבד — גם בדוח של ההשוואה
            self.assertIn('עבודה אחת בלבד', txt)                                          # אזהרה: S01E03 עם עבודה אחת לצד
            # --orig מכניס את המקורית לבסיס; --refmap מקבע את הגרסה לכל העבודות
            json.dump({'S01E02': {'ver': 'b_alt.xml'}}, open(T / 'rm.json', 'w'))
            r2 = V.main(argv + ['--orig', '--refmap', str(T / 'rm.json')])
            self.assertEqual(r2['eps']['S01E02']['base']['n'], 3)
            self.assertEqual(json.loads((out / 'refmap.json').read_text())['S01E02']['ver'], 'b_alt.xml')
            with self.assertRaises(SystemExit):                                         # אין זוגות
                V.main(argv[:-1] + ['/gq,lng'])


if __name__ == '__main__':
    unittest.main()

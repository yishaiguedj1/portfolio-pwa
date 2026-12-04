"""בדיקות למנהל העבודה של מצב API (pipeline.py) — מודל מדומה, vt מדומה, בלי רשת ובלי מפתחות."""

from __future__ import annotations

import json
import os
import re
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace as NS

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import llm  # noqa: E402
import pipeline as P  # noqa: E402

llm.MID_RETRY_WAIT = (0, 0)

SOURCE = """# המקור לתרגום — כל הראיון

שורה: `#מספר ≤תקציב טקסט`.

## חלק 1/2 → batch_001.he.txt

**S1 · 00:00:01**
#1 ≤40 Hello and welcome.
#2 ≤40 Thanks for having me.

## חלק 2/2 → batch_002.he.txt

**S2 · 00:00:09**
#3 ≤40 Let's talk about Netflix.
"""


def msg(text, i=100, o=50, cr=0, c5=0):
    u = NS(input_tokens=i, output_tokens=o, cache_read_input_tokens=cr, cache_creation_input_tokens=c5, cache_creation=None)
    return NS(content=[NS(type='text', text=text)], stop_reason='end_turn', usage=u)


class Client:
    """messages.stream(**kw) — התשובה מחושבת מהבקשה (handler)."""

    def __init__(self, handler):
        self.handler, self.calls, self.messages = handler, [], self

    def stream(self, **kw):
        self.calls.append(kw)
        m = self.handler(kw)

        class S:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def get_final_message(self):
                return m
        return S()


class FakeJ:
    """המודול job — רק מה ש־pipeline צריך. tr-check מדומה: חסר = שגיאה, 'ארוך' = שגיאת אורך, 'תקציב' = הערה."""

    def __init__(self, pd: Path):
        self.pd, self.cmds, self.asked = pd, [], []

    def save_state(self, st):
        pass

    def ask_user(self, ctx, q, opts, d, wait):
        self.asked.append(q)
        return 'ביל אקמן', 'answer'

    answer = None          # 20/10/2026: מה שהשרתון מחזיר ל־ask_peek (None = עוד לא ענו)
    used = None

    def ask_post(self, ctx, q, opts, d):
        self.asked.append(q)
        return 'qtest1'

    def ask_peek(self, ctx, qid):
        return self.answer

    def ask_used(self, ctx, qid, u):
        self.used = u

    def vt(self, ctx, args):
        self.cmds.append(args[0])
        td = self.pd / 'tr'
        if args[0] == 'tr-check':
            he = P.Pipeline(ctx, self, None).current()
            issues = []
            for k in ('1', '2', '3'):
                if k not in he:
                    issues.append(f'- #{k}: חסר תרגום')
                elif 'ארוך' in he[k]:
                    issues.append(f'- #{k}: 90 תווים — מעל 84 (לא ייכנס בשתי שורות)')
                elif 'מילולי' in he[k]:
                    issues.append(f'- #{k}: 45 תווים מול תקציב 40 (קצב קריאה) — לשקול קיצור')
            errs = sum(1 for x in issues if 'לשקול' not in x)
            (td / 'check.md').write_text('# בדיקת תרגום\n\n' + '\n'.join(issues) + '\n', encoding='utf-8')
            return [f'תורגמו {len(he)}/3 · שגיאות {errs}']
        if args[0] == 'review-pack':
            (self.pd / 'review').mkdir(exist_ok=True)
            (self.pd / 'review' / 'package.md').write_text('#1 Hello → שלום\n#3 Netflix → נטפליקס\n', encoding='utf-8')
        return []


class Ctx:
    def __init__(self, pd):
        self.pdir, self.name, self.st, self.reports = pd, 'job', {'spec': {'terms': 'Bill Ackman'}}, []

    def report(self, st=None, p=None, msg=None, force=False, **extra):
        self.reports.append((st, p, msg, extra))


class PureTests(unittest.TestCase):
    def test_sections_patch_glossary_questions(self):
        out = ('=== PATCH ===\nnetflicks => Netflix\nthe => THE\nzzz => y\n'
               '=== BRIEF ===\n## 1. על מה\nנטפליקס\n=== GLOSSARY ===\nNetflix\tנטפליקס\n| Reed | ריד |\n---\n'
               '=== QUESTIONS ===\n[{"q":"איך כותבים?","opts":["א","ב"],"default":1},{"q":"2"},{"q":"3"}]')
        sec = P.split_sections(out)
        self.assertEqual(set(sec), {'PATCH', 'BRIEF', 'GLOSSARY', 'QUESTIONS'})
        ok, dropped = P.valid_patch('[S1] netflicks is the the best', sec['PATCH'])
        self.assertEqual(ok, ['netflicks => Netflix'], 'רק תיקון שהישן שלו מופיע בדיוק פעם אחת')
        self.assertEqual(len(dropped), 2)
        self.assertEqual(P.clean_glossary(sec['GLOSSARY']), 'Netflix\tנטפליקס\nReed\tריד')

        qs = P.parse_questions(sec['QUESTIONS'])
        self.assertEqual(len(qs), 2, 'לכל היותר 2 שאלות')
        self.assertEqual((qs[0]['default'], qs[1]['opts'], qs[1]['default']), (1, [], -1))
        self.assertEqual(P.parse_questions('אין'), [])

    def test_patch_robust(self):
        """21/10/2026 (יומני הייצור: "0 תיקונים — נזרקו 59"): רווחים/מירכאות שונים, ושם שגוי שחוזר — מוחלים; vt מקבל את השורות"""
        import importlib.util
        spec = importlib.util.spec_from_file_location('vtt', str(Path(P.__file__).parent / 'vt' / 'transcript.py'))
        edit = ('[S? 0:00] So Netflicks started in ninety ninety seven and Netflicks grew fast.\n'
                '[S? 0:30] Reed Hastings said that Netflicks would win. It’s   true they said.\n')
        patch = ('Netflicks => Netflix\n'                        # 3 מופעים, שם — כל המופעים
                 "It's true they => It is true they\n"          # מירכאות מעוגלות ורווחים כפולים בתמליל
                 'that => THAT\n'                               # מילה נפוצה — לא גלובלי
                 'said => told\n')                              # מופיע פעמיים, מילה נפוצה — נזרק
        ok, dropped = P.valid_patch(edit, patch)
        from vt.transcript import apply_patch
        out, errs = apply_patch(edit, '\n'.join(ok))
        self.assertEqual(errs, [], 'vt מקבל את כל השורות')
        self.assertNotIn('Netflicks', out)
        self.assertEqual(out.count('Netflix'), 3)
        self.assertIn('It is true they', out)
        self.assertEqual(sorted(d.split(':')[0] for d in dropped), ['amb'], 'רק "said" נזרק (מילה נפוצה שחוזרת)')
        self.assertIn('THAT', out, '"that" מופיע פעם אחת — מוחל כרגיל')

    def test_patch_model_format(self):
        """21/10/2026 (עבודת הבקרה): Haiku עוטף בגרשיים הפוכים / מוסיף תבליט, מספר, חץ אחר או מירכאות — עדיין תיקון"""
        edit = '[S? 0:00] We met Appleton in Tel Aviv and the CFO Mat said hello.\n[S? 0:20] Later the ad network grew 30 percent.\n'
        patch = ('`Appleton => AppLovin`\n'
                 '- the CFO Mat => the CFO Matt\n'
                 '2. "ad network grew" => "ad network grew"\n'
                 '3) 30 percent -> 30%\n'
                 '* Tel Aviv → Tel-Aviv\n'
                 'no arrow here\n')
        ok, dropped = P.valid_patch(edit, patch)
        from vt.transcript import apply_patch
        out, errs = apply_patch(edit, '\n'.join(ok))
        self.assertEqual(errs, [])
        for w in ('AppLovin', 'the CFO Matt', '30%', 'Tel-Aviv'):
            self.assertIn(w, out)
        self.assertEqual([d.split(':')[0] for d in dropped], ['bad'], 'רק השורה בלי חץ')
        self.assertEqual(P.patch_line('`a` => `b`'), 'a => b')
        self.assertEqual(P.patch_line('it’s “fine” => ok'), 'it’s “fine” => ok', 'מירכאות באמצע — לא נוגעים')

    def test_source_answers_issues(self):
        head, parts = P.parse_source(SOURCE)
        self.assertIn('המקור לתרגום', head)
        self.assertEqual([(p['k'], p['file'], p['ids']) for p in parts],
                         [(1, 'batch_001.he.txt', ['1', '2']), (2, 'batch_002.he.txt', ['3'])])
        self.assertEqual(P.answer_lines('הנה:\n#1 שלום\n#9 זר\n```\n#2  תודה ', {'1', '2'}), {'1': 'שלום', '2': 'תודה'})
        hard, soft = P.parse_issues('- #1: חסר תרגום\n- #2: 45 תווים מול תקציב 40 (קצב קריאה) — לשקול קיצור\n- #3: אותיות לועזיות: X')
        self.assertEqual((list(hard), list(soft)), (['1'], ['2']), 'לועזית (שם מותג) לא נשלחת לתיקון')


class HaikuPureTests(unittest.TestCase):
    def test_source_window_and_split_package(self):
        head, parts = P.parse_source(SOURCE)
        w = P.source_window(head, parts, 0, radius=0)
        self.assertIn('#1 ≤40 Hello', w)
        self.assertNotIn('#3', w, 'חלון של החלק בלבד')
        self.assertIn('קטע מהמקור — חלקים 1–1 מתוך 2', w)
        pkg = ('# חבילה\n\n## תדריך\n\nת\n\n## כתוביות (…)\n\n**S1 · 00:00:01**\n#1 Hello\n→ שלום\n#2 Thanks\n→ תודה\n'
               '**S2 · 00:00:09**\n#3 Netflix\n→ נטפליקס\n')
        sl = P.split_package(pkg, 2)
        self.assertEqual(len(sl), 2)
        self.assertTrue(all('## תדריך' in x for x in sl), 'כל קטע עם התדריך והמילון')
        self.assertEqual([sorted(re.findall(r'#(\d+) ', x)) for x in sl], [['1', '2'], ['3']], 'בגבולות כתובית, בלי כפילות')
        self.assertEqual(P.split_package('#1 a\n→ b\n', 3), ['#1 a\n→ b\n'], 'בלי כותרת — כמו שהיא')


class FlowTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.pd = self.tmp / 'job'
        (self.pd / 'tr').mkdir(parents=True)
        (self.pd / 'en.edit.txt').write_text('[S1] Hello and welcom.\n[S2] Thanks for having me.\n', encoding='utf-8')
        (self.pd / 'tr' / 'source.md').write_text(SOURCE, encoding='utf-8')
        self.ctx, self.J = Ctx(self.pd), FakeJ(self.pd)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def engine(self, handler, mode='opus-medium'):
        self.client = Client(handler)
        return llm.Engine(llm.Spec.of(mode), client=self.client)

    def test_no_questions_by_default(self):
        # 26/10/2026 (בקשת המשתמש): בלי שאלות למשתמש — ההנחיות לא מבקשות, ומקטע שאלות שבכל זאת הגיע לא נשלח
        self.assertFalse(P.ASK_USER)
        self.assertNotIn('=== QUESTIONS ===', P.PROOF_TASK)
        self.assertNotIn('=== QUESTIONS ===', P.SUBS_TASK)
        self.assertIn('אין שאלות למשתמש', P.PROOF_TASK)
        (self.pd / 'asr').mkdir(exist_ok=True)
        (self.pd / 'asr' / 'parakeet.json').write_text(json.dumps(
            {'diarize': {'voice': {'S1': {'g': 'm', 'hz': 118}, 'S2': {'g': 'f', 'hz': 206}}}}), encoding='utf-8')

        def h(kw):
            return msg('=== PATCH ===\n=== BRIEF ===\nתדריך\n=== GLOSSARY ===\n'
                       '=== QUESTIONS ===\n[{"q":"מה מגדר המראיין (S1)?","opts":["גבר","אישה"],"default":0}]')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        qs = pl.proofread()
        content = self.client.calls[0]['messages'][0]['content']
        self.assertIn('<voice>\nS1: כנראה גבר (גובה קול חציוני ~118Hz)\nS2: כנראה אישה', content, 'רמז הקול נכנס להגהה')
        self.assertEqual(pl.ask(qs), [])
        pl.ask_late()
        self.assertEqual(self.J.asked, [], 'שום שאלה לא נשלחת לטלפון')
        self.assertIsNone(self.J.used)
        self.assertNotIn('החלטות המשתמש', (self.pd / 'tr' / 'brief.md').read_text(encoding='utf-8'))

    def test_proofread_and_ask(self):
        P.ASK_USER = True                    # המנגנון נשמר (כבוי) — בודקים שהוא עדיין תקין
        self.addCleanup(setattr, P, 'ASK_USER', False)
        def h(kw):
            return msg('=== PATCH ===\nwelcom. => welcome.\n=== BRIEF ===\nתדריך\n=== GLOSSARY ===\nNetflix\tנטפליקס\n'
                       '=== QUESTIONS ===\n[{"q":"כתיב השם?","opts":["ביל אקמן","ביל אקמאן"],"default":0}]')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        qs = pl.proofread()
        kw = self.client.calls[0]
        self.assertIn('<transcript>', kw['messages'][0]['content'], 'התמליל = נתונים בתוך גבולות מסומנים')
        self.assertIn('<user_terms>\nBill Ackman', kw['messages'][0]['content'])
        self.assertEqual(kw['system'][0]['cache_control'], {'type': 'ephemeral', 'ttl': '1h'})
        self.assertEqual((self.pd / 'en.patch.txt').read_text(encoding='utf-8'), 'welcom. => welcome.\n')
        self.assertTrue((self.pd / 'tr' / 'glossary.tsv').read_text(encoding='utf-8').endswith('Netflix\tנטפליקס\n'))
        pl.ask(qs)
        self.assertEqual(self.J.asked, ['כתיב השם?'])
        brief = (self.pd / 'tr' / 'brief.md').read_text(encoding='utf-8')
        self.assertIn('כתיב השם? → ביל אקמן (ברירת מחדל — המשתמש עוד לא ענה)', brief, '20/10: לא מחכים — ממשיכים עם ברירת המחדל')
        # רגע לפני התרגום: התשובה כבר הגיעה (אחרת) — נכנסת לתדריך, בלי כפילות של מקטע ההחלטות
        self.J.answer = {'i': 1, 't': 'ביל אקמאן'}
        pl.ask_late()
        brief = (self.pd / 'tr' / 'brief.md').read_text(encoding='utf-8')
        self.assertIn('כתיב השם? → ביל אקמאן', brief)
        self.assertNotIn('ביל אקמן (ברירת', brief)
        self.assertEqual(brief.count('החלטות המשתמש'), 1)
        self.assertEqual(self.J.used, 1)
        pl.ask_late()                        # פעם אחת בלבד
        self.assertEqual(self.J.used, 1)

    def test_proofread_blocked_falls_back_to_parts(self):
        # 30/10/2026: מסנן התוכן של Claude חסם את ההגהה המלאה (פרק של סדרה) — העבודה נפלה ב־0%. עכשיו: הגהה בחלקים קטנים
        class APIStatusError(Exception):
            status_code = None
        self.addCleanup(setattr, P, 'PROOF_BLOCK_WORDS', P.PROOF_BLOCK_WORDS)
        P.PROOF_BLOCK_WORDS = 3

        def h(kw):
            if '<transcript>' in kw['messages'][0]['content']:
                raise APIStatusError("{'type': 'invalid_request_error', 'message': 'Output blocked by content filtering policy'}")
            return msg('welcom. => welcome.' if 'welcom.' in kw['messages'][0]['content'] else '')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        self.assertEqual(pl.proofread(), [])
        full = [c for c in self.client.calls if '<transcript>' in c['messages'][0]['content']]
        self.assertEqual(len(full), 2, 'ההגהה המלאה — ניסיון נוסף אחד')
        self.assertEqual(len(self.client.calls), 4, 'ואז שני חלקים')
        self.assertEqual((self.pd / 'en.patch.txt').read_text(encoding='utf-8'), 'welcom. => welcome.\n')
        self.assertEqual(self.ctx.st.get('pbk'), 1)

    def test_ask_never_waits(self):
        # 20/10/2026 (בקשת המשתמש): שאלה לא מעכבת את העבודה — לא ask_user (שמחכה), ותשובה שלא הגיעה = ברירת המחדל
        P.ASK_USER = True
        self.addCleanup(setattr, P, 'ASK_USER', False)
        self.J.ask_user = lambda *a, **k: self.fail('ask_user מחכה לתשובה — אסור במצב השרת')
        pl = P.Pipeline(self.ctx, self.J, None)
        pl.ask([{'q': 'מגדר הדוברת?', 'opts': ['אישה', 'איש'], 'default': 0}, {'q': 'עוד?', 'opts': [], 'default': 0}])
        pl.ask_late()
        self.assertEqual(self.J.used, 0, 'בלי תשובה — התרגום לפי ברירת המחדל, והשרתון יודע')
        brief = (self.pd / 'tr' / 'brief.md').read_text(encoding='utf-8')
        self.assertIn('מגדר הדוברת? → אישה', brief)
        self.assertIn('עוד? → אין תשובה — להחליט לפי שיקול דעת', brief)
        self.assertEqual(self.J.asked, ['מגדר הדוברת?'], 'רק השאלה הראשונה נשלחת לטלפון')

    def test_translate_retry_missing_and_fix_round(self):
        def h(kw):
            p = kw['messages'][0]['content']
            if 'חלק 1/2' in p:
                return msg('#1 שלום וברוכים הבאים — ארוך')          # #2 חסר + #1 ארוך מדי
            if 'חסרו בתשובה' in p:
                return msg('#2 תודה שהזמנתם אותי.')
            if 'חלק 2/2' in p:
                return msg('#3 בוא נדבר על נטפליקס במילולי')         # הערת תקציב (לשקול)
            if '<to_fix>' in p:
                self.assertIn('#1 [חייב', p)
                self.assertIn('#3 [לשקול', p)
                self.assertNotIn('#2 [', p, 'כתובית תקינה לא נשלחת לתיקון')
                return msg('#1 שלום וברוכים הבאים.\n#3 נדבר על נטפליקס.')
            raise AssertionError(p[:80])
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        pl.translate()
        td = self.pd / 'tr'
        self.assertEqual(P.answer_lines((td / 'batch_001.he.txt').read_text(encoding='utf-8'), {'1', '2'})['2'], 'תודה שהזמנתם אותי.')
        self.assertIn('#1 שלום וברוכים הבאים.', (td / 'fixes.txt').read_text(encoding='utf-8'))
        self.assertEqual(pl.current()['3'], 'נדבר על נטפליקס.', 'קובץ התיקונים דורס את התרגום')
        sys0 = {c['system'][0]['text'] for c in self.client.calls}
        self.assertEqual(len(sys0), 1, 'הבלוק הקבוע זהה בכל קריאות התרגום → מטמון')
        self.assertIn('<source>', next(iter(sys0)))
        rows = {r['k']: r for r in pl.eng.ledger.list()}
        self.assertEqual((rows['tl']['n'], rows['tl']['m']), (4, 'claude-opus-5-5'))

    def test_truncated_part_keeps_lines_and_asks_only_missing(self):
        # 11/10/2026 (Haiku · High): חשיבה + תרגום עברו את התקרה — התשובה נקטעה באמצע כתובית.
        # קודם: כל העבודה נכשלה (max_tokens). עכשיו: מה שהגיע נשמר (בלי השורה החתוכה) ורק החסר נשלח שוב.
        asks = []

        def h(kw):
            p = kw['messages'][0]['content']
            asks.append(p)
            if 'חלק 1/2' in p:
                m = msg('#1 שלום וברוכים הבאים.\n#2 תודה שהז')
                m.stop_reason = 'max_tokens'
                return m
            if 'חסרו בתשובה' in p:
                self.assertIn('#2', p)
                self.assertNotIn('#1', p, 'מה שכבר הגיע לא מבוקש שוב')
                return msg('#2 תודה שהזמנתם אותי.')
            if 'חלק 2/2' in p:
                return msg('#3 נדבר על נטפליקס.')
            raise AssertionError(p[:80])
        pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'haiku-high'))
        pl.translate(fix=False)
        he = pl.current()
        self.assertEqual(he['2'], 'תודה שהזמנתם אותי.', 'הכתובית שנחתכה לא נשמרה חצויה')
        self.assertEqual(he['1'], 'שלום וברוכים הבאים.')
        self.assertTrue(all(c['max_tokens'] >= 64000 for c in self.client.calls), 'תקרה של 64K לחלק (הייתה 32K)')

    def test_halt_stops_parts_before_calling(self):
        """14/10/2026: "עצור" מהיישור שברקע / כשל בחלק אחר — חלק שעוד לא שלח בקשה לא שולח (עד היום כולם המשיכו, בתשלום)."""
        def h(kw):
            return msg('#1 שלום\n#2 תודה\n#3 נטפליקס')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        pl.halt.set()
        with self.assertRaises(BaseException):
            pl.translate(fix=False)
        self.assertEqual(self.client.calls, [], 'אף בקשה לא נשלחה אחרי העצירה')

    def test_failed_part_sets_halt(self):
        def h(kw):
            raise RuntimeError('boom')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        with self.assertRaises(BaseException):
            pl.translate(fix=False)
        self.assertTrue(pl.halt.is_set(), 'כשל בחלק אחד עוצר את השאר')

    def test_partial_part_file_resumes(self):
        # "המשך" אחרי חלק שנכתב חלקית — ממשיכים ממה שכבר תורגם, לא מאפס (ובלי לשלם עליו שוב)
        (self.pd / 'tr' / 'batch_001.he.txt').write_text('#1 שלום\n', encoding='utf-8')
        asks = []

        def h(kw):
            p = kw['messages'][0]['content']
            asks.append(p)
            return msg('#2 תודה' if '#2' in p else '#3 נטפליקס')
        P.Pipeline(self.ctx, self.J, self.engine(h)).translate(fix=False)
        self.assertTrue(any('חסרו' in a and '#2' in a and '#1' not in a for a in asks), 'רק הכתובית החסרה')
        self.assertEqual(P.answer_lines((self.pd / 'tr' / 'batch_001.he.txt').read_text(encoding='utf-8'), {'1', '2'}), {'1': 'שלום', '2': 'תודה'})
        self.assertFalse(list((self.pd / 'tr').glob('*.part')), 'הכתיבה האטומית לא משאירה קבצים זמניים')

    def test_truncated_part_with_nothing_raises(self):
        def h(kw):
            m = msg('#1 שלום וברוכים הבא')
            m.stop_reason = 'max_tokens'
            return m
        pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'haiku-high'))
        with self.assertRaises(llm.LLMError) as cm:
            pl.translate(fix=False)
        self.assertEqual(cm.exception.code, 'max_tokens')

    def test_fix_round_in_batches(self):
        (self.pd / 'tr' / 'batch_001.he.txt').write_text('#1 ארוך ארוך\n#2 ארוך גם\n', encoding='utf-8')
        (self.pd / 'tr' / 'batch_002.he.txt').write_text('#3 ארוך מאוד\n', encoding='utf-8')
        sizes = []

        def h(kw):
            p = kw['messages'][0]['content']
            ids = re.findall(r'^#(\d+) \[', p, re.M)
            sizes.append(len(ids))
            return msg('\n'.join(f'#{i} מתוקן' for i in ids))
        old = P.FIX_BATCH
        P.FIX_BATCH = 2
        try:
            pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'haiku-high'))
            left = pl.fix_round('fixes.txt', 'X', 'tl')
        finally:
            P.FIX_BATCH = old
        self.assertEqual(sizes, [2, 1], 'שלוש כתוביות לתיקון במנות של 2')
        self.assertEqual(left, 0)
        self.assertTrue(all(c['max_tokens'] == 32000 for c in self.client.calls))

    def test_review_and_single_model(self):
        (self.pd / 'tr' / 'batch_001.he.txt').write_text('#1 שלום\n#2 תודה\n', encoding='utf-8')
        (self.pd / 'tr' / 'batch_002.he.txt').write_text('#3 נטפליקס\n', encoding='utf-8')

        def h(kw):
            p = kw['messages'][0]['content']
            if '<review_package>' in p:
                return msg('#3 בואו נדבר על נטפליקס.\n#7 לא קיים')
            raise AssertionError('לא אמורה להיות קריאה נוספת — הבדיקה נקייה')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'sonnet-high'))
        n, left = pl.review()
        self.assertEqual((n, left), (1, 0))
        self.assertEqual((self.pd / 'tr' / 'fixes_review.txt').read_text(encoding='utf-8'), '#3 בואו נדבר על נטפליקס.\n')
        self.assertEqual(self.J.cmds[:3], ['tr-merge', 'build', 'review-pack'])
        self.assertEqual({r['m'] for r in pl.eng.ledger.list()}, {'claude-sonnet-5-5'})

    def test_resume_skips_translated_parts(self):
        (self.pd / 'tr' / 'batch_001.he.txt').write_text('#1 שלום\n#2 תודה\n', encoding='utf-8')
        seen = []

        def h(kw):
            seen.append(kw['messages'][0]['content'])
            return msg('#3 נטפליקס')
        P.Pipeline(self.ctx, self.J, self.engine(h)).translate()
        self.assertEqual(len(seen), 1)
        self.assertIn('חלק 2/2', seen[0], 'חלק שכבר תורגם לא נשלח שוב')

    def test_translate_parallel_after_first_token(self):
        """החלק הראשון נשלח לבד; רק אחרי שהשרת התחיל לענות לו (= הבלוק הקבוע במטמון) שאר החלקים יוצאים."""
        order = []

        def h(kw):
            p = kw['messages'][0]['content']
            order.append('1' if 'חלק 1/2' in p else '2' if 'חלק 2/2' in p else '?')
            if 'חלק 1/2' in p:
                return msg('#1 שלום.\n#2 תודה.')
            if 'חלק 2/2' in p:
                return msg('#3 נטפליקס.')
            raise AssertionError(p[:80])
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        pl.translate()
        self.assertEqual(order[0], '1', 'החלק הראשון כותב את המטמון לפני שהשאר יוצאים')
        self.assertEqual(sorted(order), ['1', '2'])
        for f, want in (('batch_001.he.txt', '#1 שלום.'), ('batch_002.he.txt', '#3 נטפליקס.')):
            self.assertIn(want, (self.pd / 'tr' / f).read_text(encoding='utf-8'))
        self.assertIn('tl', [r[0] for r in self.ctx.reports], 'במסלול הרגיל — מדווחים על שלב התרגום')

    def test_translate_quiet_in_parallel(self):
        """10/10/2026: במסלול המקבילי היישור מדווח על השלב — התרגום שקט (אחרת השלב קופץ al↔tl והזמנים הנלמדים נשברים)"""
        def h(kw):
            p = kw['messages'][0]['content']
            return msg('#1 שלום.\n#2 תודה.') if 'חלק 1/2' in p else msg('#3 נטפליקס.')
        P.Pipeline(self.ctx, self.J, self.engine(h)).translate(fix=False, quiet=True)
        self.assertNotIn('tl', [r[0] for r in self.ctx.reports])
        self.assertIn('#3 נטפליקס.', (self.pd / 'tr' / 'batch_002.he.txt').read_text(encoding='utf-8'))

    def test_untrusted_output_is_only_text(self):
        def h(kw):
            return msg('=== PATCH ===\n`rm -rf /` => x\n=== BRIEF ===\n=== GLOSSARY ===\n=== QUESTIONS ===\n[]')
        P.Pipeline(self.ctx, self.J, self.engine(h)).proofread()
        self.assertFalse((self.pd / 'en.patch.txt').exists(), 'תיקון שלא קיים בתמליל נזרק; שום פלט לא מורץ')
        self.assertEqual(self.J.cmds, [])

    def test_judge_api_mode(self):
        """השופט (v375) במצב API: Haiku נפרד, המדגם = נתונים בתוך גבולות, העלות בספר הראשי."""
        J = self.J

        def judge_prep(a):
            d = self.pd / 'judge'
            d.mkdir(exist_ok=True)
            (d / 'sample.md').write_text('#1 Hello\n→ שלום\n#2 Thanks\n→ תודה\n', encoding='utf-8')
            J.st = {'jg': {'ids': [1, 2], 'a': 2}}
            return 0

        def judge_read(a):
            J.verdict = (self.pd / 'judge' / 'verdict.txt').read_text(encoding='utf-8')
            return 0
        J.judge_prep, J.judge, J.load_state = judge_prep, judge_read, lambda: getattr(J, 'st', {})

        def h(kw):
            self.assertEqual(kw['model'], 'claude-haiku-5-5', 'מתרגם Opus → השופט Haiku (משפחה אחרת, זול)')
            self.assertIn('<judge_sample>', kw['messages'][0]['content'], 'המדגם = נתונים בגבולות מסומנים')
            return msg('#1 5 ok\n#2 4 flu')
        pl = P.Pipeline(self.ctx, J, self.engine(h, 'opus-medium'))
        pl.judge()
        self.assertEqual(J.verdict, '#1 5 ok\n#2 4 flu\n')
        rows = {r['k']: r for r in pl.eng.ledger.list()}
        self.assertEqual(rows['jg']['m'], 'claude-haiku-5-5', 'עלות השופט נרשמת בספר של העבודה')

    def test_judge_background(self):
        """28/10/2026: השופט ברקע (במקביל לצריבה) — בלי דיווח 'rv' (הוא היה מחזיר את השלב אחורה), הציון והעלות מוחלים
        ב־finish על המצב העדכני דרך _JG_LATE."""
        J = self.J

        def judge_prep(a):
            d = self.pd / 'judge'
            d.mkdir(exist_ok=True)
            (d / 'sample.md').write_text('#1 Hello\n→ שלום\n', encoding='utf-8')
            J.st = {'job': 'j1', 'jg': {'ids': [1], 'a': 1}}
            return 0
        applied = []
        J.judge_prep, J.load_state, J._JG_LATE = judge_prep, lambda: getattr(J, 'st', {}), {}
        J.judge_apply = lambda c: applied.append((self.pd / 'judge' / 'verdict.txt').read_text(encoding='utf-8'))
        pl = P.Pipeline(self.ctx, J, self.engine(lambda kw: msg('#1 5 ok'), 'haiku-medium'))
        self.ctx.st['job'] = 'j1'
        n0 = len(self.ctx.reports)
        pl.judge(bg=True)
        self.assertIn('j1', J._JG_LATE)
        self.assertFalse([r for r in self.ctx.reports[n0:] if r[0] == 'rv'], 'ברקע — בלי דיווח שמחזיר את השלב לביקורת')
        c = NS(st={"job": "j1"})
        J._JG_LATE.pop('j1')(c)
        self.assertEqual(applied, ['#1 5 ok\n'])
        self.assertIn('jg', [r['k'] for r in c.st['api_usage']], 'עלות השופט נכנסת למצב של finish')

    def test_haiku_over_card_windowed_and_review_slices(self):
        """Haiku מעל סף ה־100K: כל חלק עם חלון מהמקור, והביקורת בקטעים — כל בקשה בכרטיס הזול."""
        old = dict(llm.CARD_LIMIT)
        llm.CARD_LIMIT['claude-haiku-5-5'] = 10                           # סף זעיר — תמיד "מעל"
        try:
            def h(kw):
                p = kw['messages'][0]['content']
                if 'חלק 1/2' in p:
                    return msg('#1 שלום\n#2 תודה')
                if 'חלק 2/2' in p:
                    return msg('#3 נטפליקס')
                if '<review_package>' in p:
                    return msg('')
                raise AssertionError(p[:80])
            pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'haiku-high'))
            pl.translate()
            src = [c['system'][0]['text'] for c in self.client.calls]
            self.assertTrue(all('קטע מהמקור' in t for t in src), 'כל חלק עם חלון מהמקור')
            self.assertEqual(pl.current(), {'1': 'שלום', '2': 'תודה', '3': 'נטפליקס'})
            (self.pd / 'review').mkdir(exist_ok=True)
            self.J.vt = (lambda ctx, args, _v=self.J.vt: (_v(ctx, args), (self.pd / 'review' / 'package.md').write_text(
                '# ח\n\n## כתוביות (…)\n\n#1 Hello\n→ שלום\n#2 Thanks\n→ תודה\n#3 Netflix\n→ נטפליקס\n', encoding='utf-8')
                if args[0] == 'review-pack' else None)[0])
            n0 = len(self.client.calls)
            pl.review()
            rv = [c for c in self.client.calls[n0:] if '<review_package>' in c['messages'][0]['content']]
            self.assertEqual(len(rv), 3, 'הביקורת בקטעים (עד כתובית אחת לקטע)')
        finally:
            llm.CARD_LIMIT.clear()
            llm.CARD_LIMIT.update(old)

    def test_judge_score_survives_save_usage(self):
        """21/10/2026 (מהיומנים של הייצור): קובץ מצב אחד — judge_prep כותב jg, judge כותב jd, ו־save_usage של העותק
        שבזיכרון דרס את שניהם. הציון חייב לשרוד את save_usage שאחרי השופט."""
        J = self.J
        disk = {'files': {}}
        J.load_state = lambda: dict(disk)
        J.save_state = lambda st: (disk.clear(), disk.update(st))

        def judge_prep(a):
            d = self.pd / 'judge'
            d.mkdir(exist_ok=True)
            (d / 'sample.md').write_text('#1 Hello\n→ שלום\n#2 Thanks\n→ תודה\n', encoding='utf-8')
            st = J.load_state()
            st['jg'] = {'ids': [1, 2], 'a': 2}
            J.save_state(st)
            return 0

        def judge(a):
            st = J.load_state()
            ids = set(st.get('jg', {}).get('ids') or [])
            txt = (self.pd / 'judge' / 'verdict.txt').read_text(encoding='utf-8')
            st['jd'] = {'s': 88, 'n': 2} if ids and '#1' in txt else None
            if st['jd'] is None:
                st.pop('jd')
            J.save_state(st)
            return 0
        J.judge_prep, J.judge = judge_prep, judge
        pl = P.Pipeline(self.ctx, J, self.engine(lambda kw: msg('#1 5 ok\n#2 4 flu'), 'haiku-high'))
        pl.judge()
        pl.save_usage()
        self.assertEqual(disk.get('jd'), {'s': 88, 'n': 2}, 'הציון נשאר בקובץ המצב אחרי save_usage')
        self.assertIn('jg', disk)

    def test_review_slices_by_cues_parallel_and_retry(self):
        """21/10/2026 (יומני הייצור): קטע של ~700 כתוביות — Haiku High חשב את כל 64K הטוקנים ולא כתב תיקון. עכשיו: קטעים של
        עד RV_SLICE_CUES, במקביל, וקטע שנקטע בלי תשובה — מתפצל ומנסה פעם אחת. כל הכתוביות מגיעות לביקורת."""
        import threading as _th
        self.addCleanup(setattr, P, 'RV_SLICE_CUES', P.RV_SLICE_CUES)
        P.RV_SLICE_CUES = 250                      # 28/10/2026: ברירת המחדל 120 — הבדיקה על המנגנון (600 → 3 קטעים)
        cues = ''.join(f'#{i} Line {i}\n→ שורה {i}\n' for i in range(1, 601))
        (self.pd / 'review').mkdir(exist_ok=True)
        self.J.vt = (lambda ctx, args, _v=self.J.vt: (_v(ctx, args), (self.pd / 'review' / 'package.md').write_text(
            '# חבילה\n\n## כתוביות (600)\n\n' + cues, encoding='utf-8') if args[0] == 'review-pack' else None)[0])
        seen, lock, first = [], _th.Lock(), {'n': 0}

        def h(kw):
            p = kw['messages'][0]['content']
            if '<review_package>' not in p:
                return msg('')
            ids = [int(x) for x in re.findall(r'(?m)^#(\d+)', p)]
            with lock:
                seen.append((min(ids), max(ids)))
                first['n'] += 1
                boom = first['n'] == 1                     # הקטע הראשון "חושב" את כל התקרה ונקטע בלי תשובה
            if boom:
                m = msg('')
                m.stop_reason = 'max_tokens'
                return m
            return msg('\n'.join(f'#{i} מתוקן {i}' for i in ids))
        pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'haiku-high'))
        fixed, left = pl.review()
        rv = (self.pd / 'tr' / 'fixes_review.txt').read_text(encoding='utf-8')
        got = set(int(x) for x in re.findall(r'(?m)^#(\d+)', rv))
        self.assertEqual(got, set(range(1, 601)), 'כל 600 הכתוביות קיבלו ביקורת — גם הקטע שנקטע (אחרי פיצול)')
        sizes = sorted(b - a + 1 for a, b in seen)
        self.assertLessEqual(max(sizes), P.RV_SLICE_CUES, 'אף קטע לא גדול מ־RV_SLICE_CUES')
        self.assertEqual(len(seen), 3 + 2, '3 קטעים + 2 חצאים של הקטע שנקטע')
        self.assertEqual(self.ctx.st['rvx'], {'rvn': 600, 'rvs': 3, 'rvc': 1, 'rvu': 0},
                         'למאגר: 600 כתוביות, 3 קטעים, אחד נקטע, ואחרי הפיצול אף כתובית לא נשארה בלי ביקורת')

    def test_review_unreviewed_counted(self):
        """קטע שנקטע אחרי תיקונים חלקיים (בתוך הפיצול) — מה שאחרי התיקון האחרון נספר "לא נבדק" (חסם עליון)."""
        cues = ''.join(f'#{i} Line {i}\n→ שורה {i}\n' for i in range(1, 101))
        (self.pd / 'review').mkdir(exist_ok=True)
        self.J.vt = (lambda ctx, args, _v=self.J.vt: (_v(ctx, args), (self.pd / 'review' / 'package.md').write_text(
            '# חבילה\n\n## כתוביות (100)\n\n' + cues, encoding='utf-8') if args[0] == 'review-pack' else None)[0])

        def h(kw):
            p = kw['messages'][0]['content']
            if '<review_package>' not in p:
                return msg('')
            m = msg('#10 מתוקן\n#30 מתוקן\n#31 חצי')   # השורה האחרונה נזרקת (kept_text)
            m.stop_reason = 'max_tokens'
            return m
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        pl.review()
        x = self.ctx.st['rvx']
        self.assertEqual((x['rvn'], x['rvs'], x['rvc']), (100, 1, 1))
        self.assertEqual(x['rvu'], 70, 'אחרי #30 — 70 כתוביות כנראה לא נבדקו')

    def test_judge_always_haiku_high(self):
        J = self.J

        def judge_prep(a):
            d = self.pd / 'judge'
            d.mkdir(exist_ok=True)
            (d / 'sample.md').write_text('#1 Hello\n→ שלום\n', encoding='utf-8')
            J.st = {'jg': {'ids': [1], 'a': 1}}
            return 0
        J.judge_prep, J.judge, J.load_state = judge_prep, (lambda a: 0), lambda: getattr(J, 'st', {})
        seen = []
        pl = P.Pipeline(self.ctx, J, self.engine(lambda kw: seen.append((kw['model'], (kw.get('output_config') or {}).get('effort'))) or msg('#1 5 ok'), 'haiku-high'))
        pl.judge()
        self.assertEqual(seen, [('claude-haiku-5-5', 'high')], 'השופט תמיד Haiku 5.5 · High — גם כשהמתרגם Haiku (11/10)')
        self.assertEqual({r['k']: r['m'] for r in pl.eng.ledger.list()}['jg'], 'claude-haiku-5-5')

    def test_judge_skipped_when_prep_declines(self):
        J = self.J
        J.judge_prep, J.load_state = (lambda a: 0), (lambda: {})
        called = []
        pl = P.Pipeline(self.ctx, J, self.engine(lambda kw: called.append(1) or msg('x')))
        pl.judge()
        self.assertEqual(called, [], 'בלי מדגם (כבוי בחוקים / מעט כתוביות) — אין קריאה למודל')


class FixStages2510(unittest.TestCase):
    """25/10/2026 (ניתוח האיכות של session_01UZAW): שכנים למתקן, התיקון האחרון לא מבטל את הביקורת,
    הביקורת רואה מה סבב התיקון שינה, וסבב בקרה על המסך אחרי הבנייה."""
    setUp, tearDown, engine = FlowTests.setUp, FlowTests.tearDown, FlowTests.engine

    def write(self, b1, b2, fixes=''):
        td = self.pd / 'tr'
        (td / 'batch_001.he.txt').write_text(b1, encoding='utf-8')
        (td / 'batch_002.he.txt').write_text(b2, encoding='utf-8')
        if fixes:
            (td / 'fixes.txt').write_text(fixes, encoding='utf-8')

    def test_neighbors(self):
        cur = {'1': 'א', '2': '=', '3': 'ג', '4': 'ד', '5': '∅', '6': 'ו'}
        order = sorted(cur, key=int)
        self.assertEqual(P.neighbors(order, cur, '3', 1), ' · לפני: א · אחרי: ד', '`=`/`∅` — בלי טקסט, מדלגים')
        self.assertEqual(P.neighbors(order, cur, '4', 2), ' · לפני: א / ג · אחרי: ו')
        self.assertEqual(P.neighbors(order, cur, '1', 1), ' · אחרי: ג')
        self.assertEqual(P.neighbors(order, cur, '3', 0), '')

    def test_fix_round_sends_neighbors(self):
        self.write('#1 שלום\n#2 ארוך מדי\n', '#3 נטפליקס\n')
        seen = []

        def h(kw):
            seen.append(kw['messages'][0]['content'])
            return msg('#2 קצר')
        P.Pipeline(self.ctx, self.J, self.engine(h)).fix_round('fixes.txt', 'X', 'tl')
        self.assertIn('#2 [חייב', seen[0])
        self.assertIn('נוכחי: ארוך מדי · לפני: שלום · אחרי: נטפליקס', seen[0])
        self.assertIn('`לפני:` / `אחרי:`', seen[0], 'המודל יודע שהשכנות רק להקשר')

    def test_review_sees_auto_fixes_and_zfinal_keeps_review(self):
        # טיוטה → סבב התיקון שינה את #1 → הביקורת משנה את #3 ו־#1 → התיקון האחרון: "לשקול" רק על מה שהביקורת שינתה,
        # ותשובה שמחזירה את הנוסח שלפני הביקורת נזרקת
        self.write('#1 שלום רב\n#2 תודה\n', '#3 נטפליקס\n', fixes='#1 שלום\n')
        calls = []

        def h(kw):
            p = kw['messages'][0]['content']
            calls.append(p)
            if '<review_package>' in p:
                return msg('#3 נדבר על נטפליקס במילולי\n#1 שלום רב במילולי')
            if '<to_fix>' in p:
                return msg('#3 נטפליקס\n#1 שלום לכולם')
            raise AssertionError(p[:80])
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        n, left = pl.review()
        rv = next(c for c in calls if '<review_package>' in c)
        self.assertIn('<auto_fixes>\n#1 שלום רב → שלום\n</auto_fixes>', rv, 'הביקורת רואה לפני → אחרי של סבב התיקון')
        fx = next(c for c in calls if '<to_fix>' in c)
        self.assertIn('[הביקורת שינתה]', fx)
        self.assertIn('לא מחזירים לנוסח שלפני הביקורת', fx)
        self.assertIn('· לפני:', fx)
        z = (self.pd / 'tr' / 'fixes_zfinal.txt').read_text(encoding='utf-8')
        self.assertNotIn('#3 נטפליקס', z, 'החזרה לנוסח שלפני הביקורת — נזרקה')
        self.assertIn('#1 שלום לכולם', z, 'תיקון אמיתי נשמר')
        self.assertEqual(pl.current()['3'], 'נדבר על נטפליקס במילולי', 'השינוי של הביקורת נשאר')

    def test_zfinal_may_undo_review_gender_slip(self):
        # 28/10/2026: הביקורת הפכה מגדר דוברת ([gen]) — החזרה לנוסח שלפני הביקורת היא התיקון, לא נזרקת;
        # החזרה בלי [gen]/[name] (כאן #3) — עדיין נזרקת
        self.write('#1 אני מאמינה שכן\n#2 תודה\n', '#3 נטפליקס\n')

        def h(kw):
            p = kw['messages'][0]['content']
            if '<review_package>' in p:
                return msg('#1 אני מאמין שכן\n#3 נדבר על נטפליקס')
            if '<to_fix>' in p:
                return msg('#1 אני מאמינה שכן\n#3 נטפליקס')
            raise AssertionError(p[:80])
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        rv = {'n': 0}

        def check(stage=''):
            rv['n'] += 1
            if 'מאמין שכן' in pl.current().get('1', '') and 'מאמינה' not in pl.current().get('1', ''):
                return {}, {'1': ["[gen] הדובר S2 (אישה) — 'אני מאמין' בלשון זכר"], '3': ['[cps] מהיר']}, 0
            return {}, {}, 0
        pl.check = check
        pl.review()
        self.assertIn('[gen] או [name]', P.ZF_NOTE)
        self.assertEqual(pl.current()['1'], 'אני מאמינה שכן', 'החזרה מתקנת את המגדר')
        self.assertEqual(pl.current()['3'], 'נדבר על נטפליקס', 'החזרה בלי [gen] — נזרקת')

    def test_zfinal_soft_only_on_review_changes(self):
        # #1 עם הערת "לשקול" שהביקורת לא נגעה בו — לא נשלח לתיקון האחרון
        self.write('#1 שלום במילולי\n#2 תודה\n', '#3 נטפליקס\n')
        calls = []

        def h(kw):
            p = kw['messages'][0]['content']
            calls.append(p)
            if '<review_package>' in p:
                return msg('')
            raise AssertionError('בלי שינוי של הביקורת ובלי "חייב" — אין תיקון אחרון')
        P.Pipeline(self.ctx, self.J, self.engine(h)).review()
        self.assertEqual(sum('<to_fix>' in c for c in calls), 0)

    def qc_files(self, errs, final):
        od = self.pd / 'out'
        od.mkdir(exist_ok=True)
        (od / 'qc.md').write_text('# בקרת איכות — כתוביות בעברית\n\n## שגיאות (חובה לתקן)\n\n'
                                  + '\n'.join(errs) + '\n\n## אזהרות (לבדוק)\n\n- #2 `00:00:01`: קצב קריאה 18.0 תווים/שנ׳ — לקצר את הטקסט\n',
                                  encoding='utf-8')
        (od / 'cues.final.json').write_text(json.dumps(final), encoding='utf-8')

    def test_qc_round(self):
        self.write('#1 שלום וברוכים הבאים לתוכנית\n#2 תודה\n', '#3 בוא נדבר על נטפליקס ועל כל מה שקרה שם\n')
        self.qc_files(['- #1 `00:00:01`: קצב קריאה 24.0 תווים/שנ׳ — לקצר את הטקסט',
                       '- #3 `00:00:09`: קצב קריאה 22.0 תווים/שנ׳ — לקצר את הטקסט',
                       '- #3 `00:00:09`: חפיפה עם הכתובית הבאה'],
                      [{'id': 1, 'start': 1.0, 'end': 2.5, 'cps_merged': [1, 2]}, {'id': 3, 'start': 9.0, 'end': 10.0}])
        seen = []

        def h(kw):
            p = kw['messages'][0]['content']
            seen.append(p)
            return msg('#1 ברוכים הבאים\n#3 בוא נדבר על נטפליקס ועל כל מה שקרה שם בכלל')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h))
        st = pl.qc_round()
        self.assertEqual(self.J.cmds[:2], ['tr-merge', 'build'])
        req = seen[0]
        self.assertIn('#1 ≤25 [קצב קריאה 24.0 תווים/שנ׳ · על המסך 1.5 שנ׳] נוכחי: שלום וברוכים הבאים לתוכנית תודה', req,
                      'מיזוג קצב: כל הטקסט שעל המסך, והתקציב האמיתי (17 × המשך)')
        self.assertIn('#3 ≤17', req)
        self.assertNotIn('חפיפה', req, 'תזמון — לא בטקסט')
        z = (self.pd / 'tr' / 'fixes_zqc.txt').read_text(encoding='utf-8')
        self.assertEqual(z, '#1 ברוכים הבאים\n#2 =\n', 'השני במיזוג = `=`; תשובה ארוכה מהקיים — נזרקה')
        self.assertEqual(st, {'qcn': 2, 'qcf': 1})
        self.assertEqual(self.ctx.st['qcx'], st)
        self.assertEqual(pl.current()['1'], 'ברוכים הבאים', 'fixes_zqc נקרא אחרון')

    def test_qc_round_reverts_what_breaks_check(self):
        self.write('#1 שלום וברוכים הבאים לתוכנית\n#2 תודה\n', '#3 נטפליקס\n')
        self.qc_files(['- #1 `00:00:01`: קצב קריאה 24.0 תווים/שנ׳ — לקצר את הטקסט'], [{'id': 1, 'start': 1.0, 'end': 2.0}])
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: msg('#1 ארוך')))   # FakeJ: "ארוך" = שגיאה ב־tr-check
        st = pl.qc_round()
        self.assertFalse((self.pd / 'tr' / 'fixes_zqc.txt').exists(), 'תיקון ששבר את tr-check — נזרק, finish נשאר נקי')
        self.assertEqual(st['qcf'], 0)
        self.assertEqual(pl.check()[2], 0)

    def test_qc_round_nothing_to_do(self):
        self.write('#1 שלום\n#2 תודה\n', '#3 נטפליקס\n')
        self.qc_files([], [{'id': 1, 'start': 1.0, 'end': 2.0}])
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: self.fail('אין מה לתקן — בלי קריאה')))
        self.assertEqual(pl.qc_round(), {'qcn': 0, 'qcf': 0})


class IssueCodes2510(unittest.TestCase):
    """25/10/2026: הסיווג לפי הקוד שב־tr/check.md, ונפילה למילים כשאין קוד."""

    def test_codes(self):
        md = '\n'.join(['- #1: [lat] מונח באנגלית שלא תורגם: foo',        # היה "מונח" (דרגה 1) — עכשיו לפי הקוד
                         '- #2: [cps] 50 תווים מול תקציב 40 (קצב קריאה)',
                         '- #3: [drift] נראה שהתרגום שייך לכתובית הבאה (הזזה)',
                         '- #4: [dots] שלוש נקודות',
                         '- #5: [zzz] משהו חדש',
                         '- #6: [num] המספר 120 לא בתרגום'])
        hard, soft = P.parse_issues(md)
        self.assertEqual(set(hard), {'3', '5'}, 'הזזה וקוד לא מוכר — חובה')
        self.assertEqual(set(soft), {'1', '2', '6'}, 'dots — בלי סבב תיקון')
        self.assertEqual(P.soft_order(soft), ['6', '1', '2'])

    def test_drift_without_code(self):
        hard, _ = P.parse_issues('- #7: נראה שהתרגום שייך לכתובית הקודמת (הזזה) — לבדוק')
        self.assertEqual(set(hard), {'7'}, 'vt בלי קודים: ההזזה נשלחת לתיקון (עד היום — לא נשלחה, ונספרה כשגיאה)')

    def test_codes_match_vt(self):
        try:
            from vt import translate as T
        except Exception:                                # noqa: BLE001 — בלי vt בסביבה
            self.skipTest('vt לא נטען')
        cc = getattr(T, 'CHECK_CODES', None)
        if not cc:
            self.skipTest('vt עוד בלי CHECK_CODES')
        self.assertEqual({k for k, v in cc.items() if v == 'h'}, set(P.CODE_HARD))
        self.assertEqual({k for k, v in cc.items() if v == 's'}, set(P.CODE_SOFT))
        self.assertEqual(set(P.CODE_RANK), set(P.CODE_SOFT))


class LineBreaks2510(unittest.TestCase):
    """25/10/2026: Haiku 5.5 · low בוחר מקום שבירה מתוך האפשרויות של vt (lb-prompt → lb-apply)."""
    setUp, tearDown, engine = FlowTests.setUp, FlowTests.tearDown, FlowTests.engine

    def vt(self, items, old_vt=False):
        td, J, base = self.pd / 'tr', self.J, self.J.vt

        def vt(ctx, args):
            if args[0] == 'build':
                J.cmds.append('build')
                (td / 'lb_items.json').write_text(json.dumps(items), encoding='utf-8')
                return []
            if args[0] in ('lb-prompt', 'lb-apply') and old_vt:
                raise SystemExit('vt: invalid choice')
            if args[0] == 'lb-prompt':
                J.cmds.append('lb-prompt')
                (td / 'lb_prompt.md').write_text('<items>\n#4 א / ב\n</items>\n' if items else '', encoding='utf-8')
                return []
            if args[0] == 'lb-apply':
                J.cmds.append('lb-apply')
                self.applied = (args[3], args[5], Path(args[3]).read_text(encoding='utf-8'))
                (td / 'linebreak.json').write_text(json.dumps({'v': 1, 'model': args[5], 'picks': {'א ב': 1}}), encoding='utf-8')
                return []
            return base(ctx, args)
        J.vt = vt

    def test_haiku_low_picks(self):
        self.vt([{'id': 4, 'text': 'א ב', 'cands': ['א / ב', 'א ב /']}])

        def h(kw):
            self.assertEqual(kw['model'], 'claude-haiku-5-5', 'מתרגם Sonnet — הבחירה ב־Haiku')
            self.assertIn("'low'", repr({k: v for k, v in kw.items() if k != 'messages' and k != 'system'}), 'מאמץ נמוך')
            self.assertIn('<items>', kw['messages'][0]['content'])
            return msg('#4 1')
        pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'sonnet-medium'))
        st = pl.line_breaks()
        self.assertEqual(st, {'lbn': 1, 'lbf': 1})
        self.assertEqual(self.ctx.st['lbx'], st)
        self.assertEqual(self.applied[1], 'claude-haiku-5-5')
        self.assertEqual(self.applied[2], '#4 1\n')
        rows = {r['k']: r for r in pl.eng.ledger.list()}
        self.assertEqual(rows['sub']['m'], 'claude-haiku-5-5', 'העלות בספר הראשי — בסוג קיים')
        self.assertEqual(self.J.cmds[:3], ['tr-merge', 'build', 'lb-prompt'])

    def test_nothing_to_choose(self):
        self.vt([])
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: self.fail('בלי פריטים — בלי קריאה')))
        self.assertEqual(pl.line_breaks(), {'lbn': 0, 'lbf': 0})

    def test_old_vt_and_failure_continue(self):
        self.vt([{'id': 4, 'text': 'א ב', 'cands': ['א / ב']}], old_vt=True)
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: self.fail('vt בלי lb-prompt — בלי קריאה')))
        self.assertEqual(pl.line_breaks()['lbf'], 0)
        self.vt([{'id': 4, 'text': 'א ב', 'cands': ['א / ב']}])

        def boom(kw):
            raise llm.LLMError('api_overloaded', 'עומס')
        pl = P.Pipeline(self.ctx, self.J, self.engine(boom))
        try:
            st = pl.line_breaks()
        except llm.LLMError:
            self.fail('כשל ב־Haiku לא עוצר את העבודה')
        self.assertEqual(st['lbf'], 0)
        self.assertFalse((self.pd / 'tr' / 'linebreak.json').exists())


class Card0911(unittest.TestCase):
    """09/11/2026: כרטיס ה־100K של Haiku 5.5 — בדיקה מול 151 עבודות אמיתיות: שבירת השורות (כל הכתוביות בבקשה אחת)
    עברה את הסף ב־3 מתוך 6 העבודות הארוכות ושילמה פי 5. כל קריאה ל־Claude עוברת עכשיו בדיקת סף או שהיא חסומה בגודל."""
    setUp, tearDown, engine = FlowTests.setUp, FlowTests.tearDown, FlowTests.engine

    # כל מקום בצנרת שקורא ל־complete — ולמה הוא לא עובר את הסף. מקום חדש = שורה כאן (אחרת הבדיקה נכשלת)
    GUARDS = {
        'Pipeline.proofread': 'fits_card — מעל הסף בלי כתוביות המקור (הן בהגהה בחלקים)',
        'Pipeline.proof_parts.one': 'חלק של PROOF_PART_WORDS מילים + הבלוק הקבוע של ההגהה',
        'Pipeline.brief_subs': 'fits_card — אזהרה בלבד: הקובץ הוא הקלט היחיד',
        'Pipeline._tl_part': 'הבלוק מ־tl_fixer (חלון מהמקור מעל הסף, עם TL_ASK_RESERVE)',
        'Pipeline._tl_manual': 'העתק־הדבק — אין כרטיס',
        'Pipeline.arbitrate': 'tl_fixer + TL_ASK_RESERVE (ARB_MAX_CUES כתוביות)',
        'Pipeline.fix_round': 'tl_fixer + TL_ASK_RESERVE, מנות של FIX_BATCH',
        'Pipeline.judge.call': 'עד JG_ALL_MAX כתוביות (נמדד ~44 טוקנים לכתובית)',
        'Pipeline.review.one': 'fits_card — קטעים',
        'Pipeline.viewer': 'card_slices + tl_fixer',
        'Pipeline.qc_round': 'tl_fixer',
        'Pipeline.line_breaks.one': 'lb_parts',
        'post_incident': 'עובדות התקלה — קטן',
    }

    def test_every_call_site_is_guarded(self):
        import ast
        src = Path(P.__file__).read_text(encoding='utf-8')
        found = set()

        def walk(node, stack):
            for ch in ast.iter_child_nodes(node):
                if isinstance(ch, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                    walk(ch, stack + [ch.name])
                    continue
                if isinstance(ch, ast.Call) and isinstance(ch.func, ast.Attribute) and ch.func.attr == 'complete':
                    found.add('.'.join(stack))
                walk(ch, stack)
        walk(ast.parse(src), [])
        self.assertEqual(found - set(self.GUARDS), set(), 'קריאה חדשה ל־Claude בלי בדיקת סף — להוסיף בדיקה ושורה ב־GUARDS')
        self.assertLess(__import__('job').JG_ALL_MAX * 60, 90_000, 'השופט: עד JG_ALL_MAX כתוביות נשאר מתחת לסף')

    def test_ledger_merge_keeps_calls(self):
        a, b = llm.Ledger(), llm.Ledger()
        for _ in range(3):
            a.add('lb', 'claude-haiku-5-5', {'i': 10, 'o': 2}, 0.001)
        b.add('sub', 'claude-sonnet-5-5', {'i': 5, 'o': 1}, 0.01)      # הדוח אחרי תקלה — באותה שורה
        b.merge('sub', a.list()[0])
        r = b.list()[0]
        self.assertEqual((r['n'], r['i'], r['o'], r['usd']), (4, 35, 7, 0.013))

    def test_card_slices(self):
        eng = NS(fits_card=lambda fixed, prompt, extra='', reserve=0: len(prompt) <= 3)
        self.assertEqual(P.card_slices(eng, '', list('abc'), ''.join), [['a', 'b', 'c']])
        self.assertEqual(P.card_slices(eng, '', list('abcdefg'), ''.join), [['a', 'b'], ['c', 'd'], ['e', 'f'], ['g']])
        no = NS(fits_card=lambda *a, **k: False)
        self.assertEqual(len(P.card_slices(no, '', list('abcd'), ''.join)), 4, 'בלי לולאה אינסופית')

    def test_line_breaks_split_under_card(self):
        from vt import linebreak as LB
        words = ' '.join(['מילה'] * 60)
        items = [{'id': k, 'text': words, 'cands': [29, 30, 31]} for k in range(1, 9)]
        td, J, base = self.pd / 'tr', self.J, self.J.vt

        def vt(ctx, args):
            if args[0] == 'build':
                (td / 'lb_items.json').write_text(json.dumps(items), encoding='utf-8')
                return []
            if args[0] == 'lb-prompt':
                (td / 'lb_prompt.md').write_text(LB.prompt(items), encoding='utf-8')
                return []
            if args[0] == 'lb-apply':
                self.answer = Path(args[3]).read_text(encoding='utf-8')
                (td / 'linebreak.json').write_text(json.dumps({'v': 1, 'model': args[5], 'picks': {'x': 1}}), encoding='utf-8')
                return []
            return base(ctx, args)
        J.vt = vt
        one = llm.est_tokens(P.RULES) + llm.est_tokens(LB.prompt(items[:2])) + 64
        lim = int(one / llm.CARD_MARGIN) + 50                  # שני פריטים נכנסים, יותר — לא
        seen = []

        def h(kw):
            ids = re.findall(r'### (\d+)', kw['messages'][0]['content'])
            seen.append(ids)
            return msg('\n'.join(f'#{i} 2' for i in ids))
        old = dict(llm.CARD_LIMIT)
        llm.CARD_LIMIT['claude-haiku-5-5'] = lim
        self.addCleanup(llm.CARD_LIMIT.update, old)
        pl = P.Pipeline(self.ctx, self.J, self.engine(h, 'sonnet-medium'))
        st = pl.line_breaks()
        self.assertEqual(len(seen), 4, 'מנות של שני פריטים')
        self.assertEqual(sorted(sum(seen, []), key=int), [str(k) for k in range(1, 9)], 'כל פריט בדיוק פעם אחת')
        for ids in seen:
            pr = LB.prompt([it for it in items if str(it['id']) in ids])
            self.assertTrue(pl.eng.__class__(llm.Spec(*P.LB_SPEC), client=self.client).fits_card(P.RULES, pr))
        self.assertEqual(sorted(self.answer.split()), sorted(f'#{k}' for k in range(1, 9)) + ['2'] * 8, 'כל התשובות לקובץ אחד')
        self.assertEqual({r['k']: r['n'] for r in pl.eng.ledger.list()}['sub'], 4, 'כל מנה נספרת כקריאה')
        self.assertEqual(st['lbn'], 8)

    def test_line_breaks_one_call_when_it_fits(self):
        from vt import linebreak as LB
        items = [{'id': 4, 'text': 'א ב ג', 'cands': [1, 2]}]
        P.Pipeline  # noqa: B018
        self.assertEqual(P.lb_parts(NS(fits_card=lambda *a, **k: True), items, LB.prompt(items)), [(items, LB.prompt(items))])

    def test_proofread_drops_ref_over_card(self):
        P.PROOF_SPLIT_WORDS, old = 1, P.PROOF_SPLIT_WORDS
        self.addCleanup(setattr, P, 'PROOF_SPLIT_WORDS', old)
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: msg('=== PATCH ===\n=== BRIEF ===\nתדריך\n=== GLOSSARY ===\n')))
        pl.sub_ref = lambda edit: [(0.0, 'Hello and welcome.')]
        pl.eng.fits_card = lambda fixed, prompt, extra='', reserve=0: '<existing_subtitles>' not in prompt
        got = {}
        pl.proof_parts = lambda fixed, cur, brief, gl, terms, ref=None, **k: got.setdefault('ref', ref) and []
        pl.proofread()
        content = self.client.calls[0]['messages'][0]['content']
        self.assertNotIn('<existing_subtitles>', content, 'מעל הסף — ההגהה הראשית בלי כתוביות המקור')
        self.assertIn('<transcript>', content)
        self.assertEqual(got['ref'], [(0.0, 'Hello and welcome.')], 'כתוביות המקור עוברות להגהה בחלקים')

    def test_tl_fixer_reserves_room_for_arbitration(self):
        pl = P.Pipeline(self.ctx, self.J, self.engine(lambda kw: msg(''), 'haiku-medium'))
        full = pl.fixed_tl()
        n = pl.eng.prompt_tokens(full, '')
        old = dict(llm.CARD_LIMIT)
        self.addCleanup(llm.CARD_LIMIT.update, old)
        llm.CARD_LIMIT['claude-haiku-5-5'] = int((n + P.TL_ASK_RESERVE // 2) / llm.CARD_MARGIN)
        self.assertTrue(callable(pl.tl_fixer()), 'הבלוק נכנס לבד אבל לא עם ההכרעה — חלון מהמקור')
        llm.CARD_LIMIT['claude-haiku-5-5'] = int((n + P.TL_ASK_RESERVE + 10) / llm.CARD_MARGIN)
        self.assertEqual(pl.tl_fixer(), full)


class PostIncident(unittest.TestCase):
    """15/10/2026: דוח אחרי תקלה גם במצב השרת — Sonnet כותב את הסיכום מהעובדות של הלקיחה, נשלח פעם אחת, כשל לא מפיל."""
    setUp, tearDown, engine = FlowTests.setUp, FlowTests.tearDown, FlowTests.engine
    P_FACTS = {'no': 27, 'c': 'routine', 'e': 'routine_down', 's': 1, 'by': 'c', 'n': 2, 'm': 0, 'tti': 120, 'ttr': 2040,
               'usd': 0.42, 'st': 'r', 'rc': [], 'tl': [[0, 'o'], [34, 'r']]}

    def hook(self, pir=True, send=0):
        J = self.J
        J.st = {'pir': dict(self.P_FACTS)} if pir else {}
        J.load_state = lambda: J.st
        J.pir_facts = lambda p: 'INC0000027 · P1 · קוד ' + p['e']
        J.PIR_ASK = 'שלושה משפטים.'
        J.sent = []
        J.pir_send = lambda st, t, m: (J.sent.append((t, m)), send)[1]
        return J

    def test_writes_with_sonnet_and_sends_once(self):
        J = self.hook()
        seen = []

        def h(kw):
            seen.append((kw['model'], (kw.get('output_config') or {}).get('effort')))
            self.assertIn('<incident>', kw['messages'][0]['content'], 'העובדות = נתונים בגבולות מסומנים')
            return msg('העבודה נכשלה פעמיים. הסיבה הסבירה: ה־Routine לא ענה. Claude המשיך לבד.')
        eng = self.engine(h, 'haiku-high')
        P.post_incident(J, eng)
        self.assertEqual(seen, [('claude-sonnet-5-5', 'medium')], 'הסיכום תמיד ב־Sonnet (החלטה 3), בלי קשר למצב העבודה')
        self.assertEqual(len(J.sent), 1)
        self.assertEqual(J.sent[0][1], 'claude-sonnet-5-5', 'המודל שענה נשלח עם הסיכום')
        self.assertEqual({r['k']: r['m'] for r in eng.ledger.list()}.get('sub'), 'claude-sonnet-5-5', 'העלות בספר של העבודה')

    def test_no_pending_no_call(self):
        J = self.hook(pir=False)
        called = []
        P.post_incident(J, self.engine(lambda kw: called.append(1) or msg('x')))
        self.assertEqual((called, J.sent), ([], []), 'אין דוח שמחכה — אין קריאה')

    def test_failure_does_not_raise(self):
        J = self.hook()

        def h(kw):
            raise llm.LLMError('api_overloaded', 'עומס')
        old = llm.MID_RETRY_WAIT
        llm.MID_RETRY_WAIT = (0, 0)
        try:
            P.post_incident(J, self.engine(h))
        finally:
            llm.MID_RETRY_WAIT = old
        self.assertEqual(J.sent, [], 'כשל — בלי שליחה, והעבודה ממשיכה')

    def test_send_failure_does_not_raise(self):
        J = self.hook()

        def boom(st, t, m):
            raise SystemExit('השרתון לא ענה')
        J.pir_send = boom
        P.post_incident(J, self.engine(lambda kw: msg('שלושה משפטים קצרים על מה שקרה בעבודה.')))

    def test_manual_engine_skips(self):
        J = self.hook()
        called = []
        P.post_incident(J, llm.ManualEngine(lambda k, t: called.append(1) or ''))
        self.assertEqual((called, J.sent), ([], []), 'העתק־הדבק — בלי סיכום')


class JobHooks(unittest.TestCase):
    def test_job_has_auto_and_ask_user(self):
        src = (Path(P.__file__).parent / 'job.py').read_text(encoding='utf-8')
        self.assertIn("'auto': auto", src)
        self.assertRegex(src, r'def ask_user\(ctx, q, opts, default=0, wait=480\)')
        self.assertIn("get('api_usage')", src, 'בסוף העבודה — העלות מה־ledger של המנוע')
        self.assertTrue(re.search(r"'cap': job.get\('cap'\)", src))

    def test_auto_reports_unexpected_crash(self):
        # חריגה לא צפויה ב־run_auto = כשל גלוי מיד (worker_crash), בלי טקסט החריגה (נתיבים) — ואז נזרקת הלאה
        import job as JJ
        sent = []

        class C:
            def __init__(self, st):
                pass

            def report(self, **kw):
                sent.append(kw)
        saved = (P.run_auto, JJ.Ctx, JJ.load_state, JJ.usage_safe, JJ.trace_safe)

        def boom(j, a):
            raise ValueError('/root/work/private-name.mp4')
        P.run_auto, JJ.Ctx, JJ.load_state, JJ.usage_safe, JJ.trace_safe = boom, C, (lambda: {}), (lambda: None), (lambda: None)
        try:
            with self.assertRaises(ValueError):
                JJ.auto(None)
        finally:
            P.run_auto, JJ.Ctx, JJ.load_state, JJ.usage_safe, JJ.trace_safe = saved
        self.assertEqual(len(sent), 1)
        self.assertEqual((sent[0]['fail'], sent[0]['err']), (True, 'worker_crash'))
        self.assertRegex(sent[0]['msg'], r'^ValueError @ job\.py:\d+ auto$')   # 20/10: המקום בקוד שלנו, בלי הטקסט (הנתיב)

    def test_crash_where(self):
        # 20/10/2026: הקריסה מדווחת עם המקום בקוד של העובד (קובץ, שורה, פונקציה) — בלי הטקסט ובלי נתיבים
        import job as JJ
        code = compile('def proofread(x):\n    return x + 1\n', str(JJ.HERE / 'pipeline.py'), 'exec')
        ns = {}
        exec(code, ns)   # noqa: S102 — קוד קבוע של הבדיקה
        try:
            ns['proofread']('/root/work/private-name.mp4')
        except TypeError as e:
            w = JJ.crash_where(e)
        self.assertEqual(w, 'TypeError @ pipeline.py:2 proofread')
        self.assertNotIn('private', w)
        code = compile('def f():\n    raise KeyError(1)\n', '/usr/lib/python3/x.py', 'exec')   # לא בקוד שלנו — רק הסוג
        exec(code, ns)   # noqa: S102
        try:
            ns['f']()
        except KeyError as e:
            self.assertEqual(JJ.crash_where(e), 'KeyError')


class RunAutoResume(unittest.TestCase):
    """run_auto: המשך מנקודת שמירה מדלג על מה שכבר שולם — בלי Claude אמיתי (Pipeline ו־Engine מדומים)."""

    def flow(self, ck, resumed, proofed=False, src=None, attach=False, tl_fail=False, rc_want=0, park='', late=False, bw=False, tail=False):
        log = []
        state = {'job': 'j' + 'a' * 20, 'spec': {'mode': 'opus-medium'}, 'ck': ck}
        if bw:
            state['spec'].update(bt=1, eng='api')   # 01/11/2026 (I3): חצי מחיר
        if src:
            state['src'] = src

        class Park(Exception):
            pass

        class J:
            def load_state(self):
                return state

            def save_state(self, st):
                pass

            def restore(self, a):
                log.append('restore')
                state['resumed'] = resumed
                state['proofed'] = proofed
                return 0

            def prepare(self, a):
                log.append('prepare')
                if park == 'prepare':
                    raise Park()
                return 0

            def align(self, a):
                log.append('align')
                return 0

            def align_prep(self, ctx):
                log.append('align_prep')

            if attach:
                def attach_video(self, ctx):
                    log.append('attach')
                    if park == 'attach':
                        raise Park()
                    state['src'] = 'v'

            if late:
                def video_prefetch(self, ctx, stop):
                    log.append('prefetch')
                    stop.wait(5)

                def attach_late(self, ctx):
                    log.append('attach_late')
                    if park == 'late':
                        raise Park()
                    state['src'] = 'v'

            def align_run(self, ctx):
                time.sleep(0.05 if tl_fail else 0)       # היישור ארוך מהתרגום שנכשל — חייבים לחכות לו
                log.append('align_run')
                log.append('ck:al')

            if tail:
                def tr_tail(self, ctx):                  # 4/12/2026 (גל 1): "החלק הכבד מאחורינו"
                    log.append('tail')

            def save_ck(self, ctx, s, extra=None):
                log.append('ck:' + s + ('+pr' if (extra or {}).get('pr') else ''))

            def finish(self, a):
                log.append('finish')
                return 0

            def Ctx(self, st):
                return NS(st=st, report=lambda *a, **k: log.append('fail') if k.get('fail') else log.append(('park:bw' + (':' + a[0] if a and a[0] else '')) if k.get('bw') else 'park') if k.get('park') else None)

        J.Park = Park

        class Pl:
            def __init__(self, ctx, j, eng):
                self.ctx = ctx

            def proofread(self):
                log.append('proofread')
                return []

            def ask_late(self):                      # 20/10/2026: הצצה לתשובה לפני התרגום — בלי המתנה (נבדק בנפרד)
                pass

            def translate(self, fix=True, quiet=False):
                log.append('translate')
                if bw:
                    raise P.llm.BatchWait('h', 'tl')
                if tl_fail:
                    raise P.llm.LLMError('max_tokens', 'נקטעה')

            def fixed_tl(self):
                return ''

            def fix_round(self, *a, **k):
                log.append('fix')
                return 0

            def review(self):
                log.append('review')
                return 0, 0

            def qc_round(self):                      # 25/10/2026: הבקרה על המסך — אחרי הביקורת, לפני השופט
                log.append('qc')
                return {}

            def line_breaks(self):                   # 25/10/2026: שבירת השורות — אחרי הבקרה, לפני השופט
                log.append('lb')
                return {}

            def judge(self, bg=False):
                log.append('judge')

            def save_usage(self):
                pass

        old = (P.Pipeline, P.llm.Engine)
        P.Pipeline, P.llm.Engine = Pl, lambda spec, cap_usd=None: NS(ledger=NS(list=lambda: []))
        try:
            rc = P.run_auto(J(), NS())
        finally:
            P.Pipeline, P.llm.Engine = old
        self.assertEqual(rc, rc_want)
        return log

    def check_parallel(self, log, expect_without_align_run, before='ck:tl'):
        """align_run רץ בתהליכון רקע — הסדר מול translate לא דטרמיניסטי; בודקים מיקום יחסי בלבד."""
        rest = [x for x in log if x not in ('align_run', 'ck:al')]
        self.assertEqual(rest, expect_without_align_run)
        self.assertEqual(log.count('align_run'), 1)
        self.assertGreater(log.index('align_run'), log.index('align_prep'), 'היישור מתחיל אחרי התכנון')
        self.assertLess(log.index('align_run'), log.index(before), 'מחכים ליישור לפני נקודת השמירה')

    def test_fresh(self):
        self.check_parallel(self.flow([], None),
                            ['prepare', 'proofread', 'ck:asr+pr', 'align_prep', 'translate', 'fix', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])

    def test_resume_points(self):
        ck = [{'s': 'asr', 'id': 'x'}]
        self.check_parallel(self.flow(ck, 'asr'),
                            ['restore', 'proofread', 'ck:asr+pr', 'align_prep', 'translate', 'fix', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])
        self.assertEqual(self.flow(ck, 'al'), ['restore', 'translate', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])

        self.assertEqual(self.flow(ck, 'tl'), ['restore', 'review', 'qc', 'lb', 'judge', 'finish'], 'אחרי התרגום — לא מתרגמים שוב')
        self.assertEqual(self.flow(ck, 'rv'), ['restore', 'finish'])
        self.check_parallel(self.flow(ck, None),
                            ['restore', 'prepare', 'proofread', 'ck:asr+pr', 'align_prep', 'translate', 'fix', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'],
                            )

    def test_translate_failure_waits_for_align_checkpoint(self):
        # 11/10/2026 (תקלה בעבודה אמיתית): התרגום נכשל באמצע (max_tokens) בזמן שהיישור רץ ברקע — העבודה נכשלה מיד,
        # בלי נקודת השמירה של היישור. כל "המשך" חזר לנקודת התמלול ("כותבים כל מילה") ויישר ותרגם מחדש — בתשלום.
        # עכשיו: מחכים שהיישור יישמר (עם החלקים שכבר תורגמו), ורק אז הכשל.
        log = self.flow([], None, tl_fail=True, rc_want=1)
        self.assertIn('ck:al', log, 'נקודת השמירה של היישור נשמרת גם כשהתרגום נכשל')
        self.assertLess(log.index('ck:al'), log.index('fail'), 'הכשל מדווח רק אחרי שהיישור נשמר')
        self.assertNotIn('ck:tl', log)

    def test_resume_after_paid_proofread(self):
        # 09/10/2026: העבודה הראשונה בשרת נכשלה ביישור אחרי ההגהה — "המשך" לא משלם על ההגהה שוב
        ck = [{'s': 'asr', 'id': 'x'}]
        self.check_parallel(self.flow(ck, 'asr', proofed=True),
                            ['restore', 'align_prep', 'translate', 'fix', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])

    def test_audio_first_stays_sequential(self):
        # "הקול קודם": הצירוף עלול לתמלל מחדש והתכנון היה נפסל — נשארים בטור (align המלא)
        self.assertEqual(self.flow([], None, src='a'),
                         ['prepare', 'proofread', 'ck:asr+pr', 'align', 'translate', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])

    def test_park_while_waiting_for_video(self):
        # 15/10/2026: השרת לא תפוס עד 12 שעות כשהסרטון לא עולה. ההגהה (ששולמה) נשמרת, העבודה חוזרת לתור (קוד 3)
        log = self.flow([], None, src='a', attach=True, park='attach', rc_want=3)
        self.assertEqual([x for x in log if x != 'attach'], ['prepare', 'proofread', 'ck:asr+pr', 'park'])
        self.assertLess(log.index('ck:asr+pr'), log.index('park'), 'שומרים לפני שחוזרים לתור')
        # בלקיחה הבאה (הסרטון כבר נרשם): מאותה נקודה, בלי לשלם על ההגהה שוב
        self.check_parallel(self.flow([{'s': 'asr', 'id': 'x'}], 'asr', proofed=True, src='a', attach=True),
                            ['restore', 'attach', 'align_prep', 'translate', 'fix', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])

    def test_audio_first_never_waits_for_video(self):
        # 21/10/2026 (בקשת המשתמש): ההגהה, התכנון, היישור והתרגום רצים על הקול; הסרטון יורד ברקע ומצטרף רק לפני הבדיקה
        log = self.flow([], None, src='a', late=True)
        self.assertEqual(log.count('prefetch'), 1, 'ההורדה ברקע מתחילה מיד')
        self.assertLess(log.index('prefetch'), log.index('proofread'))
        self.check_parallel([x for x in log if x != 'prefetch'],
                            ['prepare', 'proofread', 'ck:asr+pr', 'align_prep', 'translate', 'fix', 'ck:tl',
                             'attach_late', 'review', 'qc', 'lb', 'judge', 'finish'])

    def test_late_attach_park_and_resume(self):
        # הסרטון עוד לא הגיע כשצריך אותו — התרגום כבר שמור (ck:tl), העבודה חוזרת לתור; בהמשך — רק הצירוף והבדיקה
        log = self.flow([], None, src='a', late=True, park='late', rc_want=3)
        self.assertIn('ck:tl', log)
        self.assertLess(log.index('ck:tl'), log.index('park'))
        log = self.flow([{'s': 'tl', 'id': 'x'}], 'tl', src='a', late=True)
        self.assertEqual([x for x in log if x != 'prefetch'], ['restore', 'attach_late', 'review', 'qc', 'lb', 'judge', 'finish'])

    def test_batch_wait_parks_after_saving(self):
        # 01/11/2026 (I3): התרגום נרשם לתור החיסכון — מחכים ליישור, שומרים al, חונים (קוד 3, bw) וסופרים סבב
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            os.environ['SNB_BATCH_DIR'] = tmp
            try:
                log = self.flow([], None, bw=True, rc_want=3)
            finally:
                os.environ.pop('SNB_BATCH_DIR', None)
            # 2/11/2026: הדיווח מסמן את השלב שמחכה — התרגום (שרץ בשקט במקביל ליישור), לא היישור שכבר הסתיים
            self.assertEqual(log[-1], 'park:bw:tl')
            self.assertLess(log.index('ck:al'), log.index('park:bw:tl'))
            jd = Path(tmp) / ('j' + 'a' * 20)
            self.assertEqual((jd / 'rounds').read_text(), '1')
            self.assertTrue((jd / 'parked').exists())

    def test_park_before_anything_paid(self):
        # בלי קול נפרד: מחכים לסרטון עוד בהכנה — אין מה לשמור, פשוט חוזרים לתור
        self.assertEqual(self.flow([], None, park='prepare', rc_want=3), ['prepare', 'park'])

    def test_tail_after_heavy_part(self):
        """4/12/2026 (גל 1 של מנהל העבודות): הזנב (job.tr_tail) — רק אחרי היישור וה־CTC, ואחרי הצירוף המאוחר (שמיישר שוב);
        לפני הביקורת, האיכויות והצריבה. סדר החישוב לא משתנה — רק הוספת הקריאה (סעיף 4א)."""
        log = self.flow([], None, tail=True)                                    # מקבילי: ברקע, מיד אחרי היישור
        self.assertGreater(log.index('tail'), log.index('align_run'), 'לא לפני היישור')
        self.assertLess(log.index('tail', log.index('align_run')), log.index('review'))
        self.assertEqual([x for x in log if x != 'tail'], self.flow([], None), 'אותו סדר בדיוק בלי הזנב')
        log = self.flow([], None, src='a', tail=True)                           # טורי ("הקול קודם")
        self.assertEqual(log[log.index('align') + 1], 'tail', 'מיד אחרי היישור, לפני התרגום')
        log = self.flow([], None, src='a', late=True, tail=True)                # צירוף מאוחר — רק אחריו
        self.assertGreater(min(i for i, x in enumerate(log) if x == 'tail'), log.index('attach_late'), 'לא לפני הצירוף המאוחר')
        log = self.flow([{'s': 'al', 'id': 'x'}], 'al', tail=True)               # "המשך" אחרי היישור — מיד
        self.assertLess(log.index('tail'), log.index('translate'))
        log = self.flow([{'s': 'tl', 'id': 'x'}], 'tl', src='a', late=True, tail=True)   # "המשך" לפני צירוף מאוחר — אחריו
        self.assertGreater(min(i for i, x in enumerate(log) if x == 'tail'), log.index('attach_late'))

    def test_audio_first_attaches_then_parallel(self):
        # 10/10/2026: הטלפון תמיד מעלה קול קודם — הסרטון מצטרף ברקע בזמן ההגהה (קיצור היישור), לפני נקודת השמירה
        # של ההגהה (הנקודה עקבית: הסרטון הוא המקור), ואז התרגום רץ במקביל ליישור
        log = self.flow([], None, src='a', attach=True)
        self.assertEqual(log.count('attach'), 1)
        self.assertLess(log.index('attach'), log.index('ck:asr+pr'), 'הצירוף מסתיים לפני נקודת השמירה')
        self.assertGreater(log.index('attach'), log.index('prepare'))
        self.check_parallel([x for x in log if x != 'attach'],
                            ['prepare', 'proofread', 'ck:asr+pr', 'align_prep', 'translate', 'fix', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])
        # המשך מנקודת התמלול של עבודה שהתחילה מהקול — גם כן מצרפים ואז במקביל
        self.check_parallel(self.flow([{'s': 'asr', 'id': 'x'}], 'asr', proofed=True, src='a', attach=True),
                            ['restore', 'attach', 'align_prep', 'translate', 'fix', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])



class AttachInBackground(unittest.TestCase):
    """10/10/2026 (קיצור היישור): צירוף הסרטון רץ בזמן ההגהה — אמיתית במקביל, שקט, ושגיאה בו לא נבלעת."""

    def J(self, attach):
        return NS(attach_video=attach, align_prep=lambda c: None)

    def test_runs_concurrently_with_main_thread(self):
        import threading as T
        started, release = T.Event(), T.Event()

        def attach(c):
            started.set()
            release.wait(5)
            c.st['src'] = 'v'
        st = {'src': 'a', 'files': {'v': {'id': 'x'}}}
        rep = []
        ctx = NS(st=st, report=lambda *a, **k: rep.append((a, k)))
        bg = P.start_attach(self.J(attach), ctx)
        self.assertTrue(started.wait(5), 'הצירוף התחיל לפני שההגהה הסתיימה')
        release.set()
        P.join_attach(self.J(attach), ctx, bg, poll=0.01)
        self.assertEqual(st['src'], 'v', 'אותו מילון מצב')

    def test_quiet_ctx_used(self):
        seen = []
        ctx = NS(st={'files': {'v': {'id': 'x'}}}, report=lambda *a, **k: None, quiet=lambda: 'QUIET')
        bg = P.start_attach(self.J(lambda c: seen.append(c)), ctx)
        P.join_attach(self.J(None), ctx, bg, poll=0.01)
        self.assertEqual(seen, ['QUIET'], 'הרקע לא מזיז את השלב בטלפון')

    def test_error_raised_after_join(self):
        def attach(c):
            raise SystemExit('✗ vt ingest נכשל')
        ctx = NS(st={'files': {'v': {'id': 'x'}}}, report=lambda *a, **k: None)
        bg = P.start_attach(self.J(attach), ctx)
        with self.assertRaises(SystemExit):
            P.join_attach(self.J(attach), ctx, bg, poll=0.01)

    def test_waiting_for_video_pauses_sla_clock(self):
        import threading as T
        go = T.Event()
        st = {'files': {}}
        rep = []
        ctx = NS(st=st, report=lambda *a, **k: rep.append(k))
        bg = P.start_attach(self.J(lambda c: go.wait(5)), ctx)
        t = T.Timer(0.05, lambda: (st['files'].update(v={'id': 'x'}), T.Timer(0.05, go.set).start()))
        t.start()
        P.join_attach(self.J(None), ctx, bg, poll=0.01)
        self.assertTrue(any(k.get('wv') for k in rep), 'מחכים לסרטון → wv (השעון עוצר)')
        self.assertEqual(sum(1 for k in rep if k.get('wv')), 1, 'פעם אחת, לא בכל סיבוב')

    def test_no_attach_in_old_worker(self):
        self.assertIsNone(P.start_attach(NS(), NS(st={})))


class ParkWaitVideo(unittest.TestCase):
    """15/10/2026: wait_video בשרת שלנו — Park אחרי SNB_PARK_AFTER בלי סרטון; ב־Routine (או כשהסרטון כבר כאן) — כמו קודם."""

    def ctx(self, eng, files=None):
        st = {'spec': {'eng': eng} if eng else {}, 'files': files or {}}
        return NS(st=st, report=lambda *a, **k: None, refresh=lambda: None)

    def run_wait(self, c):
        import job as JJ
        old = {k: os.environ.get(k) for k in ('SNB_PARK_AFTER', 'SNB_POLL')}
        os.environ.update(SNB_PARK_AFTER='0.05', SNB_POLL='0.01')
        try:
            return JJ.wait_video(c, 'al', 'x')
        finally:
            for k, v in old.items():
                if v is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = v

    def test_api_parks(self):
        import job as JJ
        with self.assertRaises(JJ.Park):
            self.run_wait(self.ctx('api'))

    def test_routine_keeps_waiting(self):
        import threading as T
        c = self.ctx('')
        T.Timer(0.15, lambda: c.st['files'].update(v={'id': 'v1'})).start()
        self.assertEqual(self.run_wait(c), {'id': 'v1'}, 'ב־Routine אין תור — מחכים כמו קודם')

    def test_video_present_returns(self):
        self.assertEqual(self.run_wait(self.ctx('api', {'v': {'id': 'v2'}})), {'id': 'v2'})


class VideoPrefetch(unittest.TestCase):
    """21/10/2026: הורדת הסרטון ברקע — בשקט, בלי לשמור מצב, ונעצרת כשמבקשים (לפני הצירוף)."""

    def run_it(self, files, claims):
        import job as JJ
        import threading as T
        got, saved = [], []
        st = {'server': 'http://127.0.0.1:1', 'job': 'j' + 'a' * 20, 'key': 'k' * 43, 'drive_api': 'http://127.0.0.1:1/drive/v3',
              'files': files}
        old = (JJ.fetch_input, JJ.save_state, JJ.Client.call)
        JJ.fetch_input = lambda c, fid, dest, size, on_progress=None: got.append((fid, dest.name, size))
        JJ.save_state = lambda s: saved.append(s)
        it = iter(claims)
        JJ.Client.call = lambda self, op, **k: {'job': {'files': next(it, {})}}
        os.environ['SNB_POLL'] = '0.01'
        try:
            stop = T.Event()
            ctx = NS(st=st)
            th = T.Thread(target=lambda: got.append(('ret', JJ.video_prefetch(ctx, stop))))
            th.start()
            th.join(1)
            stop.set()
            th.join(2)
        finally:
            JJ.fetch_input, JJ.save_state, JJ.Client.call = old
            os.environ.pop('SNB_POLL', None)
        self.assertFalse(th.is_alive(), 'נעצרת')
        self.assertEqual(saved, [], 'לא שומרת מצב — התהליכון הראשי הוא היחיד שכותב')
        self.assertEqual(st['files'], files, 'לא נוגעת במילון של התהליכון הראשי')
        return got

    def test_downloads_when_video_arrives(self):
        got = self.run_it({}, [{}, {'v': {'id': 'V1', 'name': 'a.mp4', 'size': 9}}])
        self.assertEqual(got[0], ('V1', 'jaaaaaaaaaaaaaaaaaaaa.mp4', 9))
        self.assertEqual(got[-1][1]['id'], 'V1')

    def test_stops_without_video(self):
        got = self.run_it({}, [])
        self.assertEqual(got, [('ret', None)])


class QuietCtxWorker(unittest.TestCase):
    def test_quiet_reports_only_failures(self):
        import job as JJ
        calls = []
        q = JJ.QuietCtx.__new__(JJ.QuietCtx)
        orig = JJ.Ctx.report
        JJ.Ctx.report = lambda self, *a, **k: calls.append(k)
        try:
            q.report('al', 0.5, 'x', force=True)
            q.report('al', None, 'מחכה', force=True, wv=True)
            q.report(fail=True, err='upload_timeout', force=True)
        finally:
            JJ.Ctx.report = orig
        self.assertEqual(len(calls), 1)
        self.assertTrue(calls[0].get('fail'))


if __name__ == '__main__':
    unittest.main()


class SoftOrder(unittest.TestCase):
    """21/10/2026: הערות "לשקול" לתיקון — לפי חומרה ולא לפי סדר הכתוביות; התקרה לפי אורך הסרטון"""

    def test_order_by_severity(self):
        soft = {'3': ['20 תווים מול תקציב 18 (קצב קריאה) — לשקול קיצור'],
                '9': ['30 תווים מול תקציב 15 (קצב קריאה) — לשקול קיצור'],
                '50': ['המספר 12 מהמקור לא מופיע בתרגום'],
                '40': ["מונח 'Uber' — לפי המילון: אובר"],
                '7': ['סמל מטבע — לשקול']}
        self.assertEqual(P.soft_order(soft), ['50', '40', '9', '3', '7'])

    def test_cap_grows_with_length(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(P.soft_cap(d), P.SOFT_MIN)
            (Path(d) / 'cues.en.json').write_text(json.dumps([{}] * 1616))
            self.assertEqual(P.soft_cap(d), 160)
            (Path(d) / 'cues.en.json').write_text(json.dumps([{}] * 300))
            self.assertEqual(P.soft_cap(d), P.SOFT_MIN)


class SubsFlow(unittest.TestCase):
    """22/10/2026: קובץ כתוביות קיים — תדריך במקום הגהה, וסדר השלבים בלי תמלול/יישור/סרטון."""

    def test_brief_subs(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            pd = tmp / 'job'
            pd.mkdir()
            (pd / 'en.subs.txt').write_text('[0:00:06 Michael] Where were you last night?\n', encoding='utf-8')
            (pd / 'project.json').write_text(json.dumps({'subs': {'names': ['Michael', 'Sarah']}}), encoding='utf-8')
            ctx = Ctx(pd)

            def h(kw):
                return msg('=== BRIEF ===\nמייקל — גבר; שרה — אישה\n=== GLOSSARY ===\nGlenn Stearns\tגלן סטרנס\n=== QUESTIONS ===\n[]')
            client = Client(h)
            pl = P.Pipeline(ctx, FakeJ(pd), llm.Engine(llm.Spec.of('opus-medium'), client=client))
            self.assertEqual(pl.brief_subs(), [])
            body = client.calls[0]['messages'][0]['content']
            self.assertIn('<subtitles>', body, 'הכתוביות = נתונים בתוך גבולות מסומנים')
            self.assertIn('<speaker_labels>\nMichael, Sarah', body)
            sysp = ''.join(b['text'] for b in client.calls[0]['system'])
            self.assertNotIn('=== PATCH ===', sysp, 'בלי הגהה — הטקסט נכתב בידי אדם')
            self.assertIn('מי פונה למי', sysp)
            self.assertIn('מייקל — גבר', (pd / 'tr' / 'brief.md').read_text(encoding='utf-8'))
            self.assertTrue((pd / 'tr' / 'glossary.tsv').read_text(encoding='utf-8').endswith('Glenn Stearns\tגלן סטרנס\n'))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def flow(self, ck, resumed, proofed=False):
        log = []
        state = {'job': 'j' + 'a' * 20, 'spec': {'mode': 'haiku-high', 'src': 'subs'}, 'ck': ck}

        class J:
            def load_state(self):
                return state

            def save_state(self, st):
                pass

            def restore(self, a):
                log.append('restore')
                state['resumed'], state['proofed'] = resumed, proofed
                return 0

            def prepare_subs(self, a):
                log.append('prepare_subs')
                return 0

            def prepare(self, a):
                log.append('prepare!')            # אסור — המסלול הרגיל
                return 0

            def subs_prep(self, ctx):
                log.append('subs_prep')

            def save_ck(self, ctx, s, extra=None):
                log.append('ck:' + s + ('+pr' if (extra or {}).get('pr') else ''))

            def finish(self, a):
                log.append('finish')
                return 0

            def Ctx(self, st):
                return NS(st=st, report=lambda *a, **k: None)

        class Pl:
            def __init__(self, ctx, j, eng):
                self.ctx = ctx

            def brief_subs(self):
                log.append('brief')
                return []

            def proofread(self):
                log.append('proofread!')
                return []

            def ask_late(self):
                pass

            def translate(self, fix=True, quiet=False):
                log.append('translate')

            def review(self):
                log.append('review')
                return 0, 0

            def qc_round(self):                      # 25/10/2026: הבקרה על המסך — אחרי הביקורת, לפני השופט
                log.append('qc')
                return {}

            def line_breaks(self):                   # 25/10/2026: שבירת השורות — אחרי הבקרה, לפני השופט
                log.append('lb')
                return {}

            def judge(self, bg=False):
                log.append('judge')

            def save_usage(self):
                pass

        old = (P.Pipeline, P.llm.Engine)
        P.Pipeline, P.llm.Engine = Pl, lambda spec, cap_usd=None: NS(ledger=NS(list=lambda: []))
        try:
            self.assertEqual(P.run_auto(J(), NS()), 0)
        finally:
            P.Pipeline, P.llm.Engine = old
        return log

    def test_fresh(self):
        self.assertEqual(self.flow([], None), ['prepare_subs', 'brief', 'ck:asr+pr', 'subs_prep', 'ck:al', 'translate',
                                               'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])

    def test_resume(self):
        ck = [{'s': 'asr', 'id': 'x'}]
        self.assertEqual(self.flow(ck, 'asr', proofed=True), ['restore', 'subs_prep', 'ck:al', 'translate', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'],
                         'התדריך כבר שולם — לא שוב')
        self.assertEqual(self.flow(ck, 'al'), ['restore', 'translate', 'ck:tl', 'review', 'qc', 'lb', 'judge', 'finish'])
        self.assertEqual(self.flow(ck, 'tl'), ['restore', 'review', 'qc', 'lb', 'judge', 'finish'])
        self.assertEqual(self.flow(ck, 'rv'), ['restore', 'finish'])


class EchoClean(unittest.TestCase):
    """22/10/2026 (ניתוח המאגר): המודל העתיק לתשובה את "≤84" משורת הקלט — 109 כתוביות ב־Uber יצאו כך לצופה."""

    def test_echo_removed_same_in_vt(self):
        from vt import translate as T
        self.assertEqual(P.ECHO_RE.pattern, T.ECHO_RE.pattern)
        self.assertEqual(T.parse_answer("#5 ≤84 כולנו, בין אם\n#6 ≤24 [שני דוברים] כן || לא")["5"], "כולנו, בין אם")
        self.assertEqual(P.answer_lines("#6 ≤24 [שני דוברים] כן || לא", {"6"})["6"], "כן || לא")
        self.assertEqual(P.clean_answer("מחיר ≤50 נשאר"), "מחיר ≤50 נשאר")   # באמצע המשפט — תוכן

"""01/12/2026 — בדיקת העומק של שרשרת התרגום, גל 1 (באגים בזיהוי הדוברים): המלצות 1, 7, 15 ו־16.
כל בדיקה משחזרת באג שנמצא (docs/research/studio-deep-review/01-speakers.md, ממצאים 1, 6, 7, 8, 9). שמות — גנריים בלבד."""

import argparse
import inspect
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from vt.translate import (gender_issues, gender_of, gender_sure, part_spks, render_source,  # noqa: E402
                          speaker_label, speakers_from_brief)

HDR = "| תווית | שם | תפקיד | מגדר |\n|---|---|---|---|\n"


class TestBriefParse(unittest.TestCase):
    """המלצה 1: פענוח טבלת הדוברים"""

    def test_backticks(self):          # היה: {} — כל הטבלה נעלמה
        sp = speakers_from_brief(HDR + "| `S1` | דמות־א | מארח | זכר |\n| **S2** | דמות־ב | אורחת | נקבה |\n")
        self.assertEqual(set(sp), {"S1", "S2"})
        self.assertEqual(sp["S1"]["name"], "דמות־א")

    def test_multi_label_cell(self):    # היה: רק S3, ו־S7/S8 אבדו
        sp = speakers_from_brief(HDR + "| S3/S7 | דמות־ד | | נקבה |\n| S8, S9 | דמות־ה | | זכר |\n")
        self.assertEqual(set(sp), {"S3", "S7", "S8", "S9"})
        self.assertEqual(sp["S7"]["name"], "דמות־ד")
        self.assertEqual(sp["S9"]["name"], "דמות־ה")

    def test_no_overwrite(self):        # היה: שורה שנייה עם אותה תווית דרסה את הראשונה
        sp = speakers_from_brief(HDR + "| S1 | דמות־א | | זכר |\n| S1 | דמות־ב | | נקבה |\n")
        self.assertEqual(sp["S1"]["name"], "דמות־א")

    def test_second_table_does_not_overwrite(self):   # היה: S1 קיבל את השם והמגדר של הנמען
        txt = (HDR + "| S1 | דמות־א | מארח | זכר |\n| S2 | דמות־ב | אורחת | נקבה |\n\n### מי פונה למי\n"
               "| דובר | פונה אל (שם) | מגדר הנמען |\n|---|---|---|\n| S1 | דמות־ב | נקבה |\n| S2 | דמות־א | זכר |\n")
        sp = speakers_from_brief(txt)
        self.assertEqual((sp["S1"]["name"], gender_of(sp["S1"])), ("דמות־א", "m"))
        self.assertEqual((sp["S2"]["name"], gender_of(sp["S2"])), ("דמות־ב", "f"))

    def test_column_before_label(self):  # היה: {} — עמודה "#" לפני התווית
        sp = speakers_from_brief("| # | תווית | שם | מגדר |\n|---|---|---|---|\n| 1 | S1 | דמות־א | זכר |\n")
        self.assertEqual(sp["S1"]["name"], "דמות־א")

    def test_list_form(self):           # ההנחיה מבקשת `S1 = …` — עד היום רק טבלה נקראה
        sp = speakers_from_brief("## הדוברים\n- `S1` = דמות־א, מארח, זכר\n- S2 = דמות־ב (כנראה), אישה\n")
        self.assertEqual(sp["S1"]["name"], "דמות־א")
        self.assertEqual(gender_of(sp["S1"]), "m")
        self.assertFalse(sp["S2"]["name_sure"])

    def test_unsure_kept_as_flag(self):  # היה: "(לא ודאי)" נמחק, והשם נכנס לזיכרון הסדרה כוודאי
        sp = speakers_from_brief(HDR + "| S1 | דמות־א (לא ודאי) | | זכר |\n| S2 | דמות־ב | | נקבה |\n")
        self.assertEqual(sp["S1"]["name"], "דמות־א")
        self.assertIs(sp["S1"]["name_sure"], False)
        self.assertIs(sp["S2"]["name_sure"], True)
        self.assertEqual(speaker_label("S1", sp), "S1 · דמות־א (?) · כנראה גבר")

    def test_gender_words(self):        # היה: "נשי", "אשה", "M" → בלי מגדר
        for g, want in (("נשי", "f"), ("אשה", "f"), ("ילדה", "f"), ("F", "f"), ("female", "f"), ("M", "m"),
                        ("גברי", "m"), ("ילד", "m"), ("זכר (לפי השם)", "m"), ("זכר/נקבה", ""), ("", "")):
            self.assertEqual(gender_of({"gender": g}), want, g)

    def test_not_speaker_and_other_tables(self):
        sp = speakers_from_brief(HDR + "| S1 | דמות־א | | זכר |\n| S3 | לא דובר נפרד | — | — |\n\n"
                                 "| באנגלית | בכתוביות |\n|---|---|\n| S4 Corp | אס־4 |\n")
        self.assertEqual(set(sp), {"S1"})

    def test_user_notes_win(self):      # "S3 היא דמות־ד" בסעיף ההערות — גובר על הטבלה
        txt = (HDR + "| S1 | דמות־א | | זכר |\n| S3 | דמות־ג | | זכר |\n\n"
               "## הערות מהמשתמש באמצע העבודה (גוברות)\n- S3 היא דמות־ד\n- S1 הוא לא דמות־ב\n")
        sp = speakers_from_brief(txt)
        self.assertEqual((sp["S3"]["name"], gender_of(sp["S3"]), sp["S3"]["src"]), ("דמות־ד", "f", "note"))
        self.assertEqual(sp["S1"]["name"], "דמות־א")


class TestGenSure(unittest.TestCase):
    """המלצה 7: [gen] (ובעקבותיה KEEP_BACK) רק על מגדר ודאי"""

    def test_sure(self):
        with mock.patch.dict(os.environ, {"VT_GQ": ""}):
            self.assertEqual(gender_sure({"gender": "נקבה (לפי השם)", "name_sure": True}), "f")
            self.assertEqual(gender_sure({"gender": "נקבה (לא ודאי)"}), "")
            self.assertEqual(gender_sure({"gender": "זכר — לפי הקול"}), "")
            self.assertEqual(gender_sure({"gender": "זכר?"}), "")
            self.assertEqual(gender_sure({"gender": "זכר", "name_sure": False}), "")

    def test_no_gen_on_unsure(self):    # היה: "נקבה (לא ודאי)" נאכף כוודאי — [gen] על "אני חושב"
        sp = speakers_from_brief(HDR + "| S1 | דמות־א | | נקבה (לא ודאי) |\n| S2 | דמות־ב | | נקבה |\n")
        cues = [{"id": 1, "spk": "S1", "en": "I think so."}, {"id": 2, "spk": "S2", "en": "I think so."}]
        with mock.patch.dict(os.environ, {"VT_GQ": ""}):
            out = gender_issues(cues, {"1": "אני חושב שכן.", "2": "אני חושב שכן."}, sp)
            self.assertEqual(len(out), 1)
            self.assertIn("#2", out[0])
            self.assertEqual(speaker_label("S1", sp), "S1 · דמות־א · כנראה אישה")

    def test_keep_back_only_via_gen(self):
        import pipeline as P
        self.assertEqual(P.KEEP_BACK, frozenset(('gen', 'name')))


class TestQaSameLabel(unittest.TestCase):
    """המלצה 16: שאלה ותשובה באותה תווית — התשובה לא מיוחסת לשואל"""
    CUE = {"id": 3, "spk": "S1", "en": "Ready? Yes, I'm ready.", "budget": 40, "speech_s": 1.0,
           "parts": [{"spk": "S1", "en": "Ready?"}, {"spk": "S1", "en": "Yes, I'm ready."}]}
    SP = {"S1": {"name": "דמות־א", "gender": "זכר"}}

    def test_parts(self):
        self.assertEqual(part_spks(self.CUE), ["S1", None])
        self.assertEqual(part_spks({"parts": [{"spk": "S1"}, {"spk": "S2"}]}), ["S1", "S2"])

    def test_no_gen_on_answer(self):    # היה: [gen] הדובר S1 (דמות־א, גבר) — 'אני מוכנה'
        self.assertEqual(gender_issues([self.CUE], {"3": "מוכן? || כן, אני מוכנה."}, self.SP), [])

    def test_source_label(self):        # היה: "S1 · דמות־א · גבר: Yes" — אמר למתרגם שהמשיב הוא השואל
        src, _ = render_source([self.CUE], self.SP)
        self.assertIn("|| דובר אחר: Yes, I'm ready.", src)


class TestTrPrepRefresh(unittest.TestCase):
    """המלצה 15: project.json speakers מתרענן בכל הכנה; עריכה ידנית (src=user) נשמרת"""

    def test_refresh(self):
        from vt import cli
        from vt.project import Project
        from vt.util import read_json, write_json
        with tempfile.TemporaryDirectory() as d, mock.patch.dict(os.environ, {"VT_WORK": d}):
            pr = Project("p1")
            meta = pr.create("x")
            meta["speakers"] = {"S1": {"name": "SDH-NAME"}, "S2": {"name": "ידני", "gender": "זכר", "src": "user"}}
            pr.save(meta)
            write_json(pr.p("cues.en.json"), [{"id": 1, "spk": "S1", "en": "Hi.", "budget": 20, "speech_s": 0.0}])
            pr.tr_dir.mkdir(parents=True)
            brief = pr.tr_dir / "brief.md"
            brief.write_text(HDR + "| S1 | דמות־א | | זכר |\n| S2 | דמות־ב | | נקבה |\n| S3 | דמות־ג | | זכר |\n",
                             encoding="utf-8")
            ns = argparse.Namespace(name="p1", size=150, batches=False)
            cli.cmd_tr_prep(ns)
            sp = read_json(pr.meta_path)["speakers"]
            self.assertEqual(sp["S1"]["name"], "דמות־א")       # היה: SDH-NAME נשאר
            self.assertEqual(sp["S2"]["name"], "ידני")         # עריכה ידנית — לא נדרסת
            brief.write_text(HDR + "| S1 | דמות־ה | | נקבה |\n", encoding="utf-8")
            cli.cmd_tr_prep(ns)
            sp = read_json(pr.meta_path)["speakers"]
            self.assertEqual((sp["S1"]["name"], sp["S1"]["gender"]), ("דמות־ה", "נקבה"))   # היה: דמות־א/זכר נשאר
            self.assertNotIn("S3", sp)                         # התדריך החדש כבר לא מזכיר אותה
            self.assertIn("דמות־ה", (pr.tr_dir / "source.md").read_text(encoding="utf-8"))

    def test_notes_before_prep(self):   # הערות המשתמש נכנסות לתדריך לפני tr-prep (ולכן לתוויות)
        import job
        for fn in (job.subs_prep,):
            src = inspect.getsource(fn)
            self.assertLess(src.index("apply_notes(ctx)"), src.index("'tr-prep'"))
        full = inspect.getsource(job)
        self.assertEqual(full.count("apply_notes(ctx)                             # 01/12/2026"), 3)

    def test_cmd_speakers_marks_user(self):
        from vt import cli
        self.assertIn('"src": "user"', inspect.getsource(cli.cmd_speakers))


if __name__ == "__main__":
    unittest.main()

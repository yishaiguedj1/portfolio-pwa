"""ממשק הפקודות: python -m vt <פקודה> <שם-ראיון> [אפשרויות]

סדר העבודה המלא מתואר ב"מדריך-עבודה.md". הפקודה status מראה מה נעשה ומה הבא.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import shutil
import sys
from pathlib import Path

from . import config as C
from .project import Project, STAGES, work_root
from .util import log, die, read_json, write_json, write_text, fmt_ts, human_size


# ---------------------------------------------------------------------------
# עזר
# ---------------------------------------------------------------------------

def _info(pr: Project) -> dict:
    p = pr.p("media.json")
    if not p.exists():
        die("חסר media.json — הריצו קודם: python -m vt ingest " + pr.name)
    return read_json(p)


def _words_for_plan(pr: Project) -> list[dict]:
    for name in ("en.aligned.json", "en.words.json"):
        p = pr.p(name)
        if p.exists():
            if name == "en.words.json":
                log("אזהרה: אין יישור כפוי — משתמש בזמנים המשוערים (הריצו vt align לדיוק מרבי)")
            return read_json(p)["words"]
    die("אין תמליל מוגה — הריצו edit-import (ואז align)")


def _asr_preferred(pr: Project, engine: str | None) -> tuple[str, dict]:
    order = [engine] if engine else ["elevenlabs", "assemblyai", "parakeet"]
    for e in order:
        p = pr.p("asr", f"{e}.json")
        if p.exists():
            return e, read_json(p)
    die("אין תמלול — הריצו: python -m vt asr " + pr.name)


def _style(meta: dict, override: str | None = None) -> C.Style:
    name = override or meta.get("settings", {}).get("style", C.DEFAULT_STYLE)
    if name not in C.STYLES:
        die(f"סגנון לא מוכר: {name} (קיימים: {', '.join(C.STYLES)})")
    return C.STYLES[name]


# ---------------------------------------------------------------------------
# פקודות
# ---------------------------------------------------------------------------

def cmd_new(a):
    pr = Project(a.name)
    if pr.exists() and not a.force:
        die(f"הפרויקט {pr.name} כבר קיים ({pr.dir})")
    meta = pr.create(a.source, a.title or "")
    if a.speakers:
        meta["settings"]["num_speakers"] = a.speakers
        pr.save(meta)
    log(f"נוצר פרויקט: {pr.dir}")
    print(pr.dir)


def cmd_ingest(a):
    from . import media, drive
    pr = Project(a.name)
    meta = pr.load()
    src = meta["source"]
    existing = pr.source_path()
    if existing and not a.force:
        log(f"המקור כבר קיים: {existing.name}")
        dest = existing
    elif re.match(r"^https?://", src):
        ext = Path(src.split("?")[0]).suffix.lower() or ".mp4"
        if ext not in (".mp4", ".mkv", ".mov", ".webm", ".m4a", ".mp3", ".wav", ".m4v", ".ts"):
            ext = ".mp4"
        dest = drive.fetch(src, pr.p("source" + ext))
    elif src.startswith("drive:"):
        tmp = pr.p("_dl")
        drive.get(src[len("drive:"):], tmp)
        f = next((x for x in tmp.iterdir() if x.is_file()), None)
        if not f:
            die("ההורדה מ־Drive לא החזירה קובץ")
        dest = pr.p("source" + f.suffix.lower())
        f.rename(dest)
        shutil.rmtree(tmp, ignore_errors=True)
    else:
        sp = Path(src).expanduser()
        if not sp.exists():
            die(f"הקובץ לא נמצא: {sp}")
        dest = drive.copy_local(sp, pr.p("source" + sp.suffix.lower()))
    info = media.probe(dest)
    write_json(pr.p("media.json"), info)
    v, au = info.get("video"), info.get("audio")
    if not au:
        die("אין רצועת אודיו בקובץ")
    log(f"משך {info['duration'] / 60:.1f} דק׳ · " + (f"וידאו {v['width']}x{v['height']} @ {v['fps_float']:.3f}fps" if v else "אודיו בלבד")
        + f" · היסט אודיו {au.get('t0', 0):.3f} שנ׳")
    if v and v.get("vfr"):
        log("אזהרה: קצב פריימים משתנה (VFR) — התזמון יחושב לפי הקצב הממוצע")
    media.extract_audio(dest, pr.p("audio16k.wav"))
    # 10/10/2026: audio_api.ogg (Opus) רק למנועי התמלול בענן — נוצר ב־asr כשבאמת צריך אותו. Parakeet (המקומי)
    # קורא את audio16k.wav, והקידוד היה ~7 שנ׳ לכל 5 דק׳ (פעמיים בעבודה: בקליטה ובצירוף הסרטון). מקור חדש — ישן נמחק.
    stale = pr.p("audio_api.ogg")
    if stale.exists():
        stale.unlink()
    pr.mark("ingest", duration=info["duration"])


def _api_audio(pr):
    from . import media
    out = pr.p("audio_api.ogg")
    if not out.exists():
        media.extract_api_audio(pr.source_path(), out)
        log(f"אודיו לתמלול: {human_size(out.stat().st_size)}")
    return out


def cmd_asr(a):
    _asr_run(Project(a.name), a.engine, a.fp32, a.num_speakers)


def _asr_run(pr, engine: str, fp32: bool = False, num_speakers=None) -> dict:
    """התמלול של התרגום (vt asr): המנוע, הדוברים מהקול → asr/<מנוע>.json. 18/11/2026: גם מהניתוח עם "גם תרגום"
    (_vi_asr_proj) — אותה פונקציה, כדי שהתרגום ימשיך מתמלול זהה לשלו."""
    meta = pr.load()
    terms = meta.get("keyterms", [])
    n_spk = num_speakers or meta.get("settings", {}).get("num_speakers")
    if engine == "parakeet":
        from . import asr_parakeet
        # 6/12/2026 (גל 3 של מנהל העבודות, שכבה 5): נקודת שמירה לכל מנה — רק כשמנהל המשאבים דולק (SNB_RM)
        part = str(pr.p("asr.part.json")) if os.environ.get("SNB_RM_SOCK") else None
        res = asr_parakeet.transcribe(str(pr.p("audio16k.wav")), quantization=None if fp32 else "int8", cache=part)
    elif engine == "elevenlabs":
        from . import asr_api
        res = asr_api.elevenlabs(_api_audio(pr), terms, n_spk)
    elif engine == "assemblyai":
        from . import asr_api
        ctx = meta.get("asr_context") or meta.get("title")
        res = asr_api.assemblyai(_api_audio(pr), terms, n_spk, ctx)
    else:
        die("מנוע לא מוכר")
    from . import diarize                      # 22/10/2026: דוברים מהקול כשהמנוע לא מחזיר (Parakeet)
    st = diarize.diarize(res["words"], str(pr.p("audio16k.wav")))
    if st:
        res["diarize"] = st
    write_json(pr.p("asr", f"{engine}.json"), res)
    log(f"נשמר asr/{engine}.json — {len(res['words'])} מילים, דוברים: {sorted({w.get('spk') for w in res['words'] if w.get('spk')})}")
    pr.mark("asr", engine=engine, words=len(res["words"]))
    return res


def cmd_compare(a):
    from .transcript import compare, compare_report
    pr = Project(a.name)
    A = read_json(pr.p("asr", f"{a.a}.json"))["words"]
    B = read_json(pr.p("asr", f"{a.b}.json"))["words"]
    diffs = compare(A, B)
    out = pr.p("asr", f"diff_{a.a}_{a.b}.md")
    write_text(out, compare_report(a.a, a.b, diffs, len(A)))
    log(f"{len(diffs)} נקודות מחלוקת → {out}")


def cmd_speech(a):
    """09/11/2026: כמה דיבור יש בקול (Silero) → asr/speech.json. job.py בודק את זה לפני התמלול של הקול שעלה ראשון
    מהטלפון — קול שבור עובר לסרטון במקום תמלול של 18 דק׳. בלי המודל / תקלה — sp=None ושום דבר לא נופל."""
    pr = Project(a.name)
    pr.load()
    out = pr.p("asr", "speech.json")
    try:
        from .asr_parakeet import speech_share
        sp, dur = speech_share(str(pr.p("audio16k.wav")))
    except Exception as e:      # noqa: BLE001 — בדיקה משנית; בלעדיה התמלול רץ כרגיל
        write_json(out, {"sp": None})
        log(f"דיבור: הבדיקה לא רצה ({type(e).__name__})")
        return
    write_json(out, {"sp": round(sp, 4), "dur": round(dur, 1)})
    log(f"דיבור: {sp * 100:.1f}% מתוך {dur / 60:.1f} דק׳")


def cmd_lang(a):
    """A12 (01/11/2026): קטעים שאינם באנגלית → foreign.json (vt/lang.py). רק Parakeet (מנועי הענן רב־לשוניים);
    בלי המודל בתמונה / בלי מועמדים — קובץ ריק, ושום דבר לא נופל.
    16/11/2026: עם ציר השפות (vt/lid.py) — על כל הדיבור, לא רק על מילים בביטחון נמוך (עברית שנשמעה "בטוחה" ל־Parakeet
    לא נמצאה, ומעל 30 מועמדים — כלום). הקטעים: עברית ב־ivrit, אחרת whisper-small; ‏tl = תקציר הציר (share, ‏regions)."""
    _lang_run(Project(a.name))


def _lang_run(pr, tl=None, have_tl: bool = False) -> dict:
    """vt lang → foreign.json (ומחזיר אותו). 18/11/2026 ("גם תרגום" בניתוח): have_tl — ציר השפות כבר חושב (tl; None = אין
    ציר — הדרך הישנה), ולא מחשבים אותו שוב."""
    from . import lang as L
    from . import lid
    pr.load()
    out = pr.p("foreign.json")
    eng, res = _asr_preferred(pr, None)
    use_tl = (tl is not None) if have_tl else lid.ready() and os.environ.get("SNB_LID") != "off"
    if eng != "parakeet" or not (use_tl or L.ready()):
        doc0 = {"v": 1, "seg": []}
        write_json(out, doc0)
        log("שפות: " + ("המנוע רב־לשוני" if eng != "parakeet" else "אין מודל זיהוי בתמונה") + " — מדלגים")
        return doc0
    wav = str(pr.p("audio16k.wav"))
    doc: dict = {"v": 1, "seg": []}
    try:
        if use_tl:
            from .vi import _load16, langs_doc, verify_fn
            audio = _load16(wav)
            if tl is None:
                tl = lid.timeline(audio, prefer="en", verify_fn=verify_fn())
            found = L.foreign_regions(tl, "en", audio=audio)
            doc["seg"] = L.transcribe_spans(audio, found) if found else []
            doc["tl"] = {k: v for k, v in langs_doc(tl).items() if k in ("src", "main", "share", "n", "s", "vf")}
            log("שפות (ציר): " + ", ".join(f"{k} {round(v * 100)}%" for k, v in tl["share"].items()))
        else:
            doc["seg"] = L.detect(wav, res.get("words") or [])
    except Exception as e:      # noqa: BLE001 — שלב משני; התמלול באנגלית ממשיך כרגיל
        log(f"שפות: הזיהוי נכשל ({type(e).__name__}) — ממשיכים בלעדיו")
        doc = {"v": 1, "seg": []}
    seg = doc["seg"]
    write_json(out, doc)
    log(f"שפות: {len(seg)} קטעים שאינם באנגלית" + (" — " + ", ".join(sorted({g['lg'] for g in seg})) if seg else ""))
    return doc


def cmd_edit_export(a):
    from .transcript import export_edit
    pr = Project(a.name)
    meta = pr.load()
    eng, res = _asr_preferred(pr, a.source)
    out = pr.p("en.edit.txt")
    if out.exists() and not a.force:
        die("en.edit.txt כבר קיים (ייתכן שכבר הוגה). ‏--force כדי לדרוס.")
    write_text(out, export_edit(res["words"], meta.get("speakers")))
    pr.mark("edit_export", source=eng)
    log(f"נוצר {out} (ממנוע {eng})")


def cmd_edit_import(a):
    from .transcript import import_edit, apply_patch
    pr = Project(a.name)
    meta = pr.load()
    patch = pr.p("en.patch.txt")
    if patch.exists():                     # תיקוני הגהה כקובץ קצר (חוסך כתיבה מחדש של כל התמליל)
        text, errs = apply_patch(pr.p("en.edit.txt").read_text(encoding="utf-8"), patch.read_text(encoding="utf-8"))
        if errs:
            die("en.patch.txt לא הוחל:\n" + "\n".join(errs))
        write_text(pr.p("en.edit.txt"), text)
        n = len([x for x in patch.read_text(encoding="utf-8").splitlines() if " => " in x])
        patch.rename(pr.p(f"en.patch.applied.{len(list(pr.dir.glob('en.patch.applied.*')))}.txt"))
        log(f"הוחלו {n} תיקוני הגהה מ־en.patch.txt")
    eng = meta.get("stages", {}).get("edit_export", {}).get("source")
    eng, res = _asr_preferred(pr, eng)
    words, stats = import_edit(res["words"], pr.p("en.edit.txt").read_text(encoding="utf-8"))
    write_json(pr.p("en.words.json"), {"source": eng, "words": words})
    log(f"יובאו {len(words)} מילים · זהות {stats['equal']} · הוחלפו {stats['replaced']} · "
        f"נוספו {stats['inserted']} · נמחקו {stats['deleted']}")
    unknown = sum(1 for w in words if w.get("spk") in (None, "S?"))
    if unknown:
        log(f"אזהרה: {unknown} מילים בלי דובר מזוהה (S?) — לתקן בקובץ ההגהה")
    pr.mark("edit_import", **stats)


def _release_memory() -> None:
    """מחזיר למערכת זיכרון ש־glibc שומר אחרי ש־Qwen שוחרר. נמדד 20/10/2026 על 84 דק׳: בלי זה התהליך נשאר על 5.3GB
    גם כל שלב ה־CTC (12 דק׳), ובשרת זה הצטבר עם איכויות הצפייה והקבצים של סרטון ארוך עד שהקונטיינר נפל. בלי השפעה
    על התוצאה; תקלה = כלום."""
    import gc
    gc.collect()
    try:
        import ctypes
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except (OSError, AttributeError):
        pass


def cmd_align(a):
    from .align import align_words
    pr = Project(a.name)
    words = read_json(pr.p("en.words.json"))["words"]
    part = pr.p("align.part.json")               # 21/10/2026: התקדמות היישור — המשך מאותו קטע אחרי הפעלה מחדש
    words, stats = align_words(words, str(pr.p("audio16k.wav")), device=a.device, cache=str(part))
    aligner = "Qwen3-ForcedAligner-0.6B" + (" · ONNX INT8" if str(stats.get("engine", "")).startswith("onnx-int8") else "")
    log(f"יושרו {stats['aligned']} מילים · חשודות {stats['suspicious']} · משוערות {stats['kept_approx']} "
        f"· {stats['seconds']} שנ׳")
    if not a.no_ctc:
        # מנוע שני + חציון של שלושה מקורות (Qwen, ‏CTC, תמלול) — מבחן TED: אפס הקדמות
        # של יותר מ־0.2 שנ׳, ו־95% מהכתוביות עד חצי שנייה מהתזמון האנושי (Qwen לבד: 90%)
        from .align_ctc import ctc_align, consensus
        _release_memory()                    # 20/10/2026: הזיכרון של Qwen (‎~5GB באריזה של ONNX) לפני CTC — לא סכום של שניהם
        for w in words:
            if w.get("s_asr") is None and w.get("align") in ("suspicious", "approx"):
                w["s_asr"], w["e_asr"] = w["s"], w["e"]
        stats["ctc"] = ctc_align(words, str(pr.p("audio16k.wav")), cache=str(part))
        stats["consensus"] = consensus(words)
        aligner += " + MMS_FA (CTC) + ASR · median"
        log(f"CTC: {stats['ctc']['aligned']} מילים ב־{stats['ctc']['seconds']} שנ׳ · "
            f"הכרעה הזיזה {stats['consensus']['moved_100ms']} מילים ביותר מ־0.1 שנ׳")
    write_json(pr.p("en.aligned.json"), {"aligner": aligner, "stats": stats, "words": words})
    part.unlink(missing_ok=True)
    pr.mark("align", **{k: v for k, v in stats.items() if not isinstance(v, dict)})


def cmd_retime(a):
    """אחרי יישור משופר: זמני דיבור חדשים לכתוביות שכבר תורגמו (החלוקה והתרגום נשמרים)."""
    from .segment import retime
    pr = Project(a.name)
    meta = pr.load()
    words = read_json(pr.p("en.aligned.json"))["words"]
    cues = read_json(pr.p("cues.en.json"))
    st = retime(words, cues, C.timing_rules(meta["settings"].get("timing")),
                C.text_rules(meta["settings"].get("text")))
    write_json(pr.p("cues.en.json"), cues)
    log(f"עודכנו זמני {st['cues']} כתוביות · זזו מעל 0.1 שנ׳: {st['moved_over_100ms']} · "
        f"מעל 0.3: {st['moved_over_300ms']} · מרבי {st['max_moved_s']} שנ׳ (הריצו tr-check ו־build)")


def cmd_import_subs(a):
    """22/10/2026: קובץ כתוביות קיים (SRT/VTT/ASS) במקום תמלול — הזמנים נשמרים (template), בלי סרטון.

    כותב: cues.en.json (עם tpl ותקציבים), en.subs.txt (הטקסט לתדריך), media.json בלי וידאו (קצב פריימים לגריד),
    והדוברים מתוויות ה־SDH. הפענוח עצמו — translator/subsimport.py (זהה לטלפון)."""
    import sys
    from .segment import budgets
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from subsimport import import_subs, to_vt, transcript
    pr = Project(a.name)
    meta = pr.load() if pr.exists() else pr.create("subs:" + Path(a.file).name, a.name)
    imp = import_subs(Path(a.file).read_bytes(), sdh=not a.keep_sdh)
    if not imp["cues"]:
        die("לא נמצאו כתוביות בקובץ (" + (imp["fmt"] or "פורמט לא מוכר") + ")")
    cues, spk = to_vt(imp)
    budgets(cues, C.timing_rules(meta["settings"].get("timing")), C.text_rules(meta["settings"].get("text")))
    write_json(pr.p("cues.en.json"), cues)
    write_text(pr.p("en.subs.txt"), transcript(imp))
    write_json(pr.p("media.json"), {"video": None, "audio": None, "fps": a.fps, "duration": imp["stats"]["dur"] / 1000})
    meta = pr.load()
    meta["src"] = "subs"
    meta["subs"] = dict(imp["stats"], names=[n for n, _ in imp["names"][:40]])
    for k, v in spk.items():
        meta.setdefault("speakers", {}).setdefault(k, {}).update(v)
    pr.save(meta)
    st = imp["stats"]
    log(f"יובאו {st['n']} כתוביות ({st['fmt']}, {st['enc']}) · פרסומות {st['ads']} · SDH {st['sdh']} · "
        f"דוברים {st['names']} · בהטיה {st['it']} · בראש המסך {st['top']}")
    pr.mark("import_subs", cues=st["n"], fmt=st["fmt"])


def cmd_shots(a):
    from . import media
    pr = Project(a.name)
    meta = pr.load()
    info = _info(pr)
    if not info.get("video"):
        write_json(pr.p("shots.json"), {"threshold": None, "shots": []})
        log("אין וידאו — אין חילופי שוטים")
        return
    th = a.threshold or meta.get("settings", {}).get("shot_threshold", 10.0)
    shots = media.detect_shots(pr.source_path(), th, burn_out=None if os.environ.get("SNB_BURN") == "off"
                               else pr.p("burned.json"))
    write_json(pr.p("shots.json"), {"threshold": th, "shots": shots})
    log(f"נמצאו {len(shots)} חילופי שוטים")
    pr.mark("shots", count=len(shots))


# ---------------------------------------------------------------- ניתוח סרטונים — כלים על קבצים (גל 0, PR 0.1)
# בלי פרויקט: קובץ נכנס, JSON יוצא (‏--out, או לפלט הרגיל). הצנרת עצמה (analyze.py, ‏PR 0.2) קוראת לאותם מודולים.

def _vi_out(a, data) -> None:
    import json
    if a.out:
        write_json(a.out, data)
        log(f"נכתב: {a.out}")
    else:
        print(json.dumps(data, ensure_ascii=False, indent=1))


def cmd_slides(a):
    """גלאי השקפים (vt/slides.py) על סרטון → יחידות s<n> ומצבים s<n>.<k>."""
    from . import slides
    if not Path(a.src).is_file():
        die(f"אין קובץ: {a.src}")
    _vi_out(a, slides.detect(a.src, fps=a.fps, max_s=a.max_s, log=log))


def cmd_ocr(a):
    """OCR (vt/ocr.py) על תמונות של שקפים → שורות בסדר קריאה, עם תיבה, שפה וכיוון."""
    from . import ocr
    if not ocr.available():
        die("Tesseract לא מותקן")
    miss = [x for x in a.images if not Path(x).is_file()]
    if miss:
        die(f"אין קובץ: {miss[0]}")
    import time
    t0 = time.time()
    pool = ocr.Pool(a.procs)
    res = pool.map(a.images)
    out = {"v": ocr.V, "engine": ocr.version(), "langs": ocr.LANGS, "procs": pool.max,
           "images": [dict(r, src=Path(x).name) for x, r in zip(a.images, res)]}
    bad = sum(1 for r in res if r.get("error"))
    log(f"OCR: {len(res)} תמונות, {sum(len(r['lines']) for r in res)} שורות, {bad} שגיאות · "
        f"{time.time() - t0:.1f} שנ׳ ({pool.max} תהליכים)")
    _vi_out(a, out)


def cmd_asr_he(a):
    """התמלול העברי לניתוח (vt/asr_he.py): VAD → ivrit turbo לכל קטע → zipformer לכיסוי → פענוח חוזר."""
    import tempfile
    from . import asr_he, media
    src = Path(a.src)
    if not src.is_file():
        die(f"אין קובץ: {src}")
    with tempfile.TemporaryDirectory(prefix="vi-asr-") as td:
        wav = src
        if src.suffix.lower() != ".wav" or not _is_16k_mono(src):
            wav = Path(td) / "a.wav"
            media.extract_audio(src, wav, asr_he.SR)
        try:
            r = asr_he.run(str(wav), log=log, use_ivrit=not a.no_ivrit, use_zf=not a.no_zf)
        except RuntimeError as e:
            die(str(e))
    s = r["stats"]
    log(f"תמלול עברי ({r['engine']}, איכות {r['quality']}): {s['n_seg']} קטעים, {s['w_words']} מילים · "
        f"כיסוי {s['cover']} · חשודים {s['n_susp']}, תוקנו {s['n_w2']} · {r['timing']}")
    _vi_out(a, r)


def _is_16k_mono(p: Path) -> bool:
    try:
        import soundfile as sf
        i = sf.info(str(p))
        return i.samplerate == 16000 and i.channels == 1
    except Exception:  # noqa: BLE001 — לא WAV שאפשר לקרוא: נחלץ מחדש
        return False


def cmd_vi_asr(a):
    """ניתוח סרטונים, שלב tr: שמע 16kHz → מילים עם זמן (עברית — vt/asr_he.py, אנגלית — Parakeet). PR 0.2."""
    from . import vi
    if a.proj:
        return _vi_asr_proj(a)
    if not a.wav or not Path(a.wav).is_file():
        die(f"אין קובץ: {a.wav}")
    try:
        r = vi.asr(a.wav, a.lang)
    except RuntimeError as e:
        die(str(e))
    log(f"תמלול ({r['lang']}, {r['engine']}, איכות {r['quality']}): {len(r['words'])} מילים · {r['stats'].get('s')} שנ׳")
    vi.write(Path(a.out), r)


def _vi_asr_proj(a):
    """18/11/2026 (בקשת המשתמש: "גם תרגום" בניתוח — "שאין כפילויות בין הכלים של התמלול"): הניתוח והתרגום על אותו פרויקט
    (vt new + ingest — הקול שלו הוא הקול של הניתוח). ציר השפות פעם אחת (vi.asr); כשהשפה אנגלית — התמלול של התרגום עצמו
    (_asr_run: ‏Parakeet + הדוברים → asr/parakeet.json, ו־_lang_run מאותו ציר → foreign.json), והמילים של הניתוח נגזרות
    ממנו (vi.from_asr) במקום Parakeet ו־lang_mix שניים. עברית / שפה אחרת — התמלול של הניתוח כרגיל, בלי קבצי התרגום.
    vt בתוצאה: 1 = הפרויקט מוכן להמשך התרגום (job.vt_hand)."""
    from . import vi
    pr = Project(a.proj)
    pr.load()
    wav = str(pr.p("audio16k.wav"))
    if not Path(wav).is_file():
        die(f"אין קול בפרויקט: {wav}")
    box: dict = {}

    def en_fn(t0, tl):
        res = _asr_run(pr, "parakeet")
        doc = _lang_run(pr, tl, have_tl=True)
        box["vt"] = 1
        return vi.from_asr(res, doc.get("seg") or [], t0)
    try:
        r = vi.asr(wav, a.lang, en_fn=en_fn)
    except RuntimeError as e:
        die(str(e))
    r["vt"] = box.get("vt", 0)
    log(f"תמלול ({r['lang']}, {r['engine']}, איכות {r['quality']}): {len(r['words'])} מילים · {r['stats'].get('s')} שנ׳"
        + (" · משותף עם התרגום" if r["vt"] else ""))
    vi.write(Path(a.out), r)


def cmd_vi_align(a):
    """ניתוח סרטונים, שלב al: זמן לכל מילה ודוברים (בלי MMS_FA). PR 0.2."""
    from . import vi
    tr = read_json(a.tr)
    r = vi.align(tr, a.wav)
    s = r["stats"]
    log(f"יישור ({r['aligner']}): {s['n']} מילים · גסות {s['coarse']} · זמן {r['ts']} · {s['align_s']} שנ׳")
    vi.write(Path(a.out), r)


def cmd_vi_screen(a):
    """ניתוח סרטונים, שלב al: שקפים → פריים → OCR + WebP (vis.bin, ‏thumb.jpg, ‏screen.json). PR 0.2."""
    from . import vi
    if not Path(a.src).is_file():
        die(f"אין קובץ: {a.src}")
    out = Path(a.out)
    r = vi.screen(a.src, out, procs=a.procs, mem_mb=a.mem_mb or 0, max_s=a.max_s)
    vi.write(out / "screen.json", r)


def cmd_vi_same(a):
    """ניתוח סרטונים, שלב bn: הסרטון באיכות המקור, בלי צריבה (4.4, ה4; ‏PR 1.2ב — במקום עותק 480p)."""
    from . import vi, media
    info = media.probe(Path(a.src))
    if not info.get("video"):
        die("אין וידאו בקובץ")
    print("same: " + vi.same(a.src, Path(a.out), info), flush=True)


def cmd_plan(a):
    from .segment import plan
    pr = Project(a.name)
    meta = pr.load()
    words = _words_for_plan(pr)
    tr = C.timing_rules(meta["settings"].get("timing"))
    tx = C.text_rules(meta["settings"].get("text"))
    cues = plan(words, tr, tx)
    write_json(pr.p("cues.en.json"), cues)
    sp = meta.get("speakers", {})
    lines = [f"# תכנון כתוביות — {len(cues)} כתוביות", ""]
    for c in cues:
        who = sp.get(c.get("spk") or "", {}).get("name", c.get("spk"))
        extra = " [שני דוברים]" if c.get("parts") else ""
        lines.append(f"#{c['id']} {fmt_ts(c['speech_s'])} ({c['dur']}ש׳, ≤{c['budget']}) {who}{extra}: {c['en']}")
    write_text(pr.p("plan.md"), "\n".join(lines) + "\n")
    durs = [c["speech_e"] - c["speech_s"] for c in cues]
    log(f"{len(cues)} כתוביות · משך דיבור ממוצע {sum(durs) / max(len(durs), 1):.2f} שנ׳ → plan.md")
    pr.mark("plan", cues=len(cues))


def cmd_tr_prep(a):
    from .translate import batches, render_batch, load_answers, render_source
    pr = Project(a.name)
    meta = pr.load()
    cues = read_json(pr.p("cues.en.json"))
    td = pr.tr_dir
    td.mkdir(parents=True, exist_ok=True)
    for tpl, dest in (("brief.md", "brief.md"), ("glossary.tsv", "glossary.tsv")):
        if not (td / dest).exists():
            shutil.copy(C.TEMPLATES_DIR / tpl, td / dest)
    # 26/10/2026: טבלת הדוברים מהתדריך (S1 = שם, מגדר) → project.json, כך שהמתרגם רואה מי מדבר ובאיזה מגדר בכל החלפת
    # דובר (ולא רק בטבלה שבתדריך). דובר שכבר נקבע ביד (vt speakers) — לא נדרס
    # 01/12/2026 (בדיקת העומק, המלצה 15): נבנה מחדש מהתדריך בכל הכנה — עד היום רק תווית בלי שם התעדכנה, ותדריך חדש,
    # הערות המשתמש ושמות SDH במצב כתוביות לא הגיעו לתוויות ולבדיקת [gen]. רק עריכה ידנית (src=user, ‏vt speakers) נשמרת;
    # תווית שהתדריך הקודם קבע והחדש כבר לא מזכיר — יוצאת
    if (td / "brief.md").exists():
        from .translate import speakers_from_brief
        sp = meta.setdefault("speakers", {})
        new = speakers_from_brief((td / "brief.md").read_text(encoding="utf-8"))
        before = json.dumps(sp, sort_keys=True, ensure_ascii=False)
        for k in [k for k, v in sp.items() if isinstance(v, dict) and v.get("src") in ("brief", "note") and k not in new]:
            sp.pop(k)
        add = {}
        for k, v in new.items():
            cur = sp.get(k) if isinstance(sp.get(k), dict) else {}
            if cur.get("src") == "user":
                continue
            sp[k] = dict(v, src=v.get("src") or "brief")
            add[k] = v
        if json.dumps(sp, sort_keys=True, ensure_ascii=False) != before:
            pr.save(meta)
            log("דוברים מהתדריך: " + ", ".join(f"{k} = {v['name']}" for k, v in add.items()))
    src, nb = render_source(cues, meta.get("speakers", {}), a.size)
    write_text(td / "source.md", src)
    if a.batches:                       # הפורמט הישן (מנה לקובץ עם הקשר חוזר) — רק לבקשה
        he, _ = load_answers(td)
        bs = batches(cues, a.size)
        prev: list[dict] = []
        for k, b in enumerate(bs, start=1):
            write_text(td / f"batch_{k:03d}.md", render_batch(k, len(bs), b, prev[-8:], he, meta.get("speakers", {})))
            prev = b
    log(f"tr/source.md: {len(cues)} כתוביות ב־{nb} חלקים ({len(src) // 1000}K תווים) — לקרוא פעם אחת")
    pr.mark("tr_prep", batches=nb)


def cmd_tr_check(a):
    from .translate import load_answers, load_glossary, check, check_report
    pr = Project(a.name)
    cues = read_json(pr.p("cues.en.json"))
    he, dups = load_answers(pr.tr_dir)
    # 01/11/2026 (A2): --agree = גם בדיקת ההתאמה לפי הניתוח הדקדוקי. רק בבדיקה הראשונה של כל סבב תיקון (הצנרת) —
    # טעינת המודל ~15 שנ׳ לתהליך; הניתוח נשמר ב־lb_parse.json, ושבירת השורות אחר כך קוראת ממנו.
    dep = None
    if getattr(a, "agree", False) and os.environ.get("SNB_LB", "") != "off":
        from . import linebreak as LB
        m = LB.DepModel(cache_file=pr.tr_dir / "lb_parse.json")
        dep = m if m.available() else None
    issues, stats = check(cues, he, load_glossary(pr.tr_dir / "glossary.tsv"), speakers=pr.load().get("speakers") or {}, dep=dep)
    for d in dups:
        issues.insert(0, f"- #{d}: מופיע ביותר ממנה אחת")
    write_text(pr.tr_dir / "check.md", check_report(issues, stats))
    log(f"תורגמו {stats['translated']}/{stats['total']} · שגיאות {stats['errors']} · "
        f"מעל תקציב {stats['over_budget']} · מספרים {stats['numbers']} · מילון {stats['glossary']} → tr/check.md")


def cmd_tr_merge(a):
    from .translate import load_answers
    from .hebrew import normalize_he
    pr = Project(a.name)
    cues = read_json(pr.p("cues.en.json"))
    he, _ = load_answers(pr.tr_dir)
    missing = [c["id"] for c in cues if str(c["id"]) not in he]
    if missing and not a.allow_missing:
        die(f"חסרים תרגומים ל־{len(missing)} כתוביות (למשל {missing[:10]}). ‏--allow-missing כדי להמשיך")
    out = {k: (v if v in ("=", "∅") else normalize_he(v)) for k, v in he.items()}
    write_json(pr.p("he.json"), out)
    log(f"נשמר he.json ({len(out)} כתוביות)")
    pr.mark("tr_merge", count=len(out), missing=len(missing))


def build(pr: Project, style_name: str | None = None, sty: dict | None = None) -> dict:
    """25/10/2026: שבירת השורות בזמן הבנייה — בחירה של Haiku (tr/linebreak.json) › מודל תחבירי › הכללים (vt/linebreak.py)."""
    from .hebrew import set_break_chooser
    from . import linebreak as LB
    model = LB.DepModel(cache_file=pr.tr_dir / "lb_parse.json") if os.environ.get("SNB_LB", "") != "off" else None
    chooser = LB.Chooser(LB.load_picks(pr.tr_dir / "linebreak.json"), model if model and model.available() else None)
    set_break_chooser(chooser)
    try:
        return _build(pr, style_name, chooser, sty)
    finally:
        set_break_chooser(None)


def hide_burned(pr, final, burned_d, hs, st, meas, W, H, od, base_ass, dur, warns):
    """16/11/2026: מצב הסתרה — מלבנים אטומים מעל הכתוביות הצרובות, ובדיקה שבאמת לא רואים אותן (vt/burnin.hide:
    מציירים על פריימים של המקור ומחפשים טקסט של המקור שמבצבץ; דליפה → מכסים ובודקים שוב; דליפה ששרדה — ±שנייה וחצי סביבה).
    התוצאה ב־out/hide.json — העובד מדווח אותה לטלפון ("✓ נבדק")."""
    from . import burnin, media
    src = pr.source_path()
    if not isinstance(burned_d, dict) and src and os.environ.get("SNB_BURN") != "off":
        try:
            burned_d = media.burn_scan(src)           # אין burned.json (השוטים בלי הזיהוי) — סורקים עכשיו
        except Exception as e:                        # noqa: BLE001
            log(f"סריקת הכתוביות הצרובות נכשלה ({type(e).__name__}) — לפי האזור בלבד")
            burned_d = None

    def write(ev):
        write_text(od / "he.ass", burnin.cover_ass(base_ass, ev, W, H))

    def check():
        if not src or os.environ.get("SNB_HS_CHECK") == "off":
            return None
        try:
            return media.hide_check(src, od / "he.ass")
        except Exception as e:                        # noqa: BLE001 — הבדיקה עצמה נכשלה: הכיסוי נשאר, ok=0
            log(f"בדיקת ההסתרה נכשלה ({type(e).__name__})")
            return None
    try:
        ev, res = burnin.hide(final, burned_d if isinstance(burned_d, dict) else None, hs["z"], st, meas, W, H,
                              write, check, dur=dur)
    except (ValueError, KeyError, TypeError) as e:
        log(f"הסתרת הכתוביות הצרובות נכשלה ({type(e).__name__}) — רק הרקע האטום")
        return None
    res = dict(res, ev=len(ev), z=hs["z"])
    write_json(od / "hide.json", res)
    msg = (f"כתוביות צרובות במקור: {len(ev)} מלבנים אטומים מעליהן · נבדקו {res['n']} פריימים"
           + (f" · {res['lk']} דליפות כוסו" if res["lk"] else "")
           + ("" if res["ok"] else " · ⚠ לא נבדק עד הסוף"))
    log(msg)
    warns.append(msg)
    return res


def _build(pr: Project, style_name: str | None, chooser, sty: dict | None = None) -> dict:
    from .hebrew import layout_lines, Measurer, visible_len
    from . import linebreak as LB
    from .media import grid_from
    from .qc import run_qc
    from .subs import write_ass, write_ass_compat, write_srt, write_vtt, frame_check
    from .timing import time_cues
    from .translate import apply_merges

    meta = pr.load()
    info = _info(pr)
    v = info.get("video") or {"width": 1920, "height": 1080}
    W, H = int(v["width"]), int(v["height"])
    # 26/10/2026: העיצוב שנבחר בטופס (או בזמן העבודה) כבר בבנייה — גם המדידה ושבירת השורות לפי הגודל החדש
    from .sty import apply_sty, box_ass
    from . import burnin
    burned_d = None
    if pr.p("burned.json").exists() and os.environ.get("SNB_BURN") != "off":
        try:
            burned_d = read_json(pr.p("burned.json"))
        except (OSError, ValueError):
            burned_d = None
    # 16/11/2026: כתוביות צרובות במקור + רקע כהה = מצב הסתרה — רקע אטום, מלבן מעל הצרובות, ושלנו לא עוקפות אותן
    hs = None
    if sty and sty.get("bx"):
        try:
            hs = burnin.hardsub(burned_d, W, H) if isinstance(burned_d, dict) else None
        except (ValueError, KeyError, TypeError):
            hs = None
        if not hs and pr.p("hardsub.json").exists():     # הבדיקה המהירה בתחילת העבודה (הטלפון הציע לפיה)
            try:
                hz = burnin.norm_hz((read_json(pr.p("hardsub.json")) or {}).get("z"))
            except (OSError, ValueError, AttributeError):
                hz = None
            hs = {"z": hz} if hz else None
    style = apply_sty(_style(meta, style_name), sty, hide=bool(hs))
    st = style.scaled(W, H)
    fix = box_ass if sty and sty.get("bx") else (lambda t: t)
    tr = C.timing_rules(meta["settings"].get("timing"))
    tx = C.text_rules(meta["settings"].get("text"))
    grid = grid_from(info)
    cues = read_json(pr.p("cues.en.json"))
    # 22/10/2026: קובץ כתוביות בלי סרטון (tpl) — אין תמליל; בדיקת "דיבור בלי כתובית" לא רלוונטית
    words = [] if (meta.get("src") == "subs" and not pr.p("en.aligned.json").exists()
                   and not pr.p("en.words.json").exists()) else _words_for_plan(pr)
    he = read_json(pr.p("he.json"))
    shots_raw = read_json(pr.p("shots.json"))["shots"] if pr.p("shots.json").exists() else []
    shots = sorted({grid.frame_at(s["t"]) for s in shots_raw})
    meas = Measurer(C.FONTS_DIR / style.font_file, st.size, st.spacing, st.outline)

    final, warns = apply_merges(cues, he, tr.max_dur_s)
    if chooser.model is not None:            # ניתוח באצווה של כל מה שיישבר — לא טקסט־טקסט בתוך הלולאה
        from .hebrew import normalize_he
        chooser.model.parse([normalize_he(str(c.get("he") or "")) for c in final
                             if "||" not in str(c.get("he") or "")
                             and LB.needs_break(str(c.get("he") or ""), tx.max_chars_line, meas, st.max_line_px)])

    def refit(c):
        lines, ok = layout_lines(c["he"], bool(c.get("parts")), tx.max_chars_line, meas, st.max_line_px)
        c["lines"] = lines
        c["chars"] = sum(visible_len(x) for x in lines) + (len(lines) - 1)
        c["_fits"] = ok
        return ok

    for c in final:
        refit(c)
    time_cues(final, grid, shots, tr)
    # מיזוג מונע־CPS: כתובית שנשארה מהירה מדי גם אחרי ההארכה מתאחדת עם שכנתה, והתזמון מחושב מחדש
    from .segment import cps_merge
    final, n_merged = cps_merge(final, tr, tx, refit)
    if n_merged:
        for c in final:
            c["flags"] = []
            for key in ("snap_in", "snap_out", "chained"):
                c.pop(key, None)
        time_cues(final, grid, shots, tr)
        warns.append(f"מיזוג מונע־CPS: {n_merged} זוגות כתוביות אוחדו כדי לעמוד בקצב הקריאה")
    bad_fit = [c["id"] for c in final if not c.pop("_fits", True)]
    issues = frame_check(final, grid)
    # 25/10/2026: טקסט שעל המסך (burned.json מ־vt shots) — הכתובית מורמת מעליו או עוברת לראש המסך (vt/burnin.py)
    if isinstance(burned_d, dict):
        try:
            bst = burnin.place(final, burnin.without_subs(burned_d, W, H, hs["z"]) if hs else burned_d, st, meas, W, H)
            if bst["lift"] or bst["top"]:
                log(f"טקסט על המסך: {bst['lift']} כתוביות הורמו מעליו · {bst['top']} בראש המסך")
                warns.append(f"טקסט על המסך: {bst['lift']} כתוביות הורמו מעליו, {bst['top']} עברו לראש המסך")
        except (ValueError, KeyError, TypeError) as e:
            log(f"קובץ הטקסט שעל המסך לא תקין ({type(e).__name__}) — הכתוביות במקומן")
    if hs:
        nz = burnin.zone_lift(final, hs["z"], st, H)
        if nz:
            log(f"כתוביות צרובות: {nz} כתוביות עלו לגובה שלהן (מלבן אחד לשתיהן)")
    od = pr.out_dir
    od.mkdir(parents=True, exist_ok=True)
    title = meta.get("title", pr.name)
    base_ass = fix(write_ass(final, style, W, H, title))
    write_text(od / "he.ass", base_ass)
    (od / "hide.json").unlink(missing_ok=True)
    if hs:
        hide_burned(pr, final, burned_d, hs, st, meas, W, H, od, base_ass, float(info.get("duration") or 0), warns)
    write_text(od / "he.srt", write_srt(final), bom=True)
    write_text(od / "he.vtt", write_vtt(final))
    write_text(od / "he.player.ass", fix(write_ass_compat(final, style, W, H, title)))   # לרצועה הרכה ב־MKV
    if pr.p("foreign.json").exists():   # 10/11/2026: כתובית בשפה אחרת — lg ו־src (המקור בשפה שלה) לטלפון ולעורך
        from . import lang as L
        try:
            nl = L.cue_lang((read_json(pr.p("foreign.json")) or {}).get("seg") or [], final)
            if nl:
                log(f"שפות: {nl} כתוביות בשפה אחרת — המקור שלהן בשפה המדוברת")
        except (ValueError, KeyError, TypeError, AttributeError, IndexError) as e:
            log(f"שפות: קובץ הקטעים לא תקין ({type(e).__name__}) — הכתוביות בלי שפה")
    en_cues = [dict(c, en_lines=[c.get("src") or c["en"]]) for c in final]   # קובץ המקור — בשפה המדוברת בכל קטע
    write_text(od / "en.reference.srt", write_srt(en_cues, with_rlm=False, key="en_lines"))
    keep = ("id", "spk", "speech_s", "speech_e", "si", "so", "fi", "fo", "start", "end", "lines", "chars",
            "cps", "flags", "en", "he", "snap_in", "snap_out", "chained", "merged", "cps_merged", "it", "top", "lift", "tpl", "plan_s",
            "lg", "src")
    write_json(od / "cues.final.json", [{k: c[k] for k in keep if k in c} for c in final])
    # האפשרויות לבחירה של Haiku (pipeline: lb-prompt → Claude → lb-apply → build שוב)
    lb_items = LB.items_for(final, tx.max_chars_line, meas, st.max_line_px)
    pr.tr_dir.mkdir(parents=True, exist_ok=True)
    write_json(pr.tr_dir / "lb_items.json", lb_items)
    rep, stats = run_qc(final, words, tr, tx, grid.fps_f, shots, meas, st.max_line_px)
    extra = []
    if warns:
        extra += ["## הערות בנייה", ""] + [f"- {w}" for w in warns] + [""]
    if bad_fit:
        extra += ["## לא נכנס בשתי שורות — לקצר", "", ", ".join(f"#{i}" for i in bad_fit), ""]
    if issues:
        extra += ["## בדיקת פריימים", ""] + [f"- {x}" for x in issues] + [""]
    write_text(od / "qc.md", rep + "\n" + "\n".join(extra))
    log(f"נבנו {len(final)} כתוביות ({style.name}) · שגיאות QC: {stats['errors']} · אזהרות: {stats['warnings']} "
        f"· לא נכנסו: {len(bad_fit)} → out/")
    u = chooser.used
    log(f"שבירת שורות: בחירה {u['pick']} · מודל {u['tree']} · כללים {u['rules']} · לבחירה של Claude: {len(lb_items)}")
    pr.mark("build", style=style.name, **({"sty": sty} if sty else {}), **stats)
    return {"cues": final, "stats": stats, "bad_fit": bad_fit}


def cmd_build(a):
    import json
    from .sty import norm_sty
    try:
        sty = norm_sty(json.loads(a.sty)) if a.sty else None
    except ValueError:
        sty = None
    build(Project(a.name), a.style, sty)


def cmd_lb_prompt(a):
    """ההנחיה ל־Claude: לבחור שבירה לכל כתובית דו־שורתית (tr/lb_items.json מה־build האחרון) → tr/lb_prompt.md.
    בלי פריטים — קובץ ריק (אין מה לשאול)."""
    from . import linebreak as LB
    pr = Project(a.name)
    p = pr.tr_dir / "lb_items.json"
    items = read_json(p) if p.exists() else []
    write_text(pr.tr_dir / "lb_prompt.md", LB.prompt(items) if items else "")
    log(f"שבירת שורות: {len(items)} כתוביות לבחירה → tr/lb_prompt.md")


def cmd_lb_apply(a):
    """התשובה של Claude (קובץ) → tr/linebreak.json. בחירות קודמות לכתוביות אחרות נשמרות; ה־build הבא מחיל."""
    from . import linebreak as LB
    pr = Project(a.name)
    p = pr.tr_dir / "lb_items.json"
    items = read_json(p) if p.exists() else []
    ans = Path(a.answer).read_text(encoding="utf-8") if Path(a.answer).exists() else ""
    got = LB.parse_answer(ans, items)
    picks = LB.load_picks(pr.tr_dir / "linebreak.json")
    picks.update(got)
    write_json(pr.tr_dir / "linebreak.json", {"v": 1, "model": a.model or "", "picks": picks})
    log(f"שבירת שורות: {len(got)} בחירות מתוך {len(items)} → tr/linebreak.json")


def cmd_breaks(a):
    """כל הכתוביות הדו־שורתיות לבדיקה בעין — שבירה לא טבעית מתקנים עם '|' בקובץ המנה."""
    from .hebrew import _break_cost
    pr = Project(a.name)
    cues = read_json(pr.out_dir / "cues.final.json")
    rows, flagged = [], 0
    for c in cues:
        if len(c["lines"]) != 2:
            continue
        top, bottom = c["lines"][0].split(" "), c["lines"][1].split(" ")
        cost = _break_cost(top, bottom, len(top) + len(bottom), shape=False)
        manual = "|" in (c.get("he") or "")
        mark = "⚠ " if cost > 2.5 and not manual else ""
        flagged += bool(mark)
        rows.append(f"- {mark}#{c['id']}: {c['lines'][0]}  ⏎  {c['lines'][1]}")
    head = ["# בדיקת שבירות שורה", "",
            "לא מפרקים: סמיכות (\"הזמנת | התוכן\"), מספר ונספר, שם עצם ותואר, צירוף קבוע (\"אי | אפשר\"), שם אדם.",
            "שוברים: אחרי פיסוק, לפני מילת קישור / ו׳ החיבור / מילת יחס. תיקון: '|' במקום השבירה בקובץ המנה.",
            f"⚠ = שבירה שהכללים האוטומטיים מסמנים כחשודה ({flagged}).", ""]
    write_text(pr.out_dir / "breaks.md", "\n".join(head + rows) + "\n")
    log(f"{len(rows)} כתוביות דו־שורתיות ({flagged} חשודות) → out/breaks.md")


def cmd_snapshot(a):
    """עותק של out/ ו־tr/ (למשל לפני תיקוני ביקורת) — בשביל דף צילומי לפני/אחרי."""
    pr = Project(a.name)
    dest = pr.p("snap", a.label)
    if dest.exists():
        shutil.rmtree(dest)
    dest.mkdir(parents=True)
    for f in ("he.ass", "cues.final.json", "he.srt"):
        if (pr.out_dir / f).exists():
            shutil.copy(pr.out_dir / f, dest / f)
    if pr.tr_dir.exists():
        shutil.copytree(pr.tr_dir, dest / "tr")
    log(f"נשמר עותק → snap/{a.label}")


def cmd_preview(a):
    from .render import preview_frames, contact_sheet
    pr = Project(a.name)
    info = _info(pr)
    cues = read_json(pr.out_dir / "cues.final.json")
    if a.ids:
        want = {int(x) for x in a.ids.split(",")}
        sel = [c for c in cues if c["id"] in want]
    else:
        from .hebrew import has_latin
        tricky = [c for c in cues if has_latin(" ".join(c["lines"])) or any(ch.isdigit() for ch in " ".join(c["lines"]))]
        two = [c for c in cues if len(c["lines"]) == 2]
        random.seed(7)
        pool = tricky[:a.auto // 2] + random.sample(two, min(len(two), a.auto // 3))
        rest = [c for c in cues if c not in pool]
        pool += random.sample(rest, min(len(rest), a.auto - len(pool)))
        sel = sorted(pool, key=lambda c: c["id"])[:a.auto]
    times = [(c["start"] + c["end"]) / 2 for c in sel]
    base = info.get("timeline_base", 0.0)
    frames = preview_frames(pr.source_path(), pr.out_dir / "he.ass", times, pr.out_dir / "preview", base)
    contact_sheet(frames, pr.out_dir / "preview" / "sheet.png")
    log(f"{len(frames)} תמונות → out/preview/sheet.png")


def cmd_render(a):
    from .render import burn, mux_mkv
    pr = Project(a.name)
    meta = pr.load()
    info = _info(pr)
    src = pr.source_path()
    od = pr.out_dir
    style = _style(meta)
    start = end = None
    suffix = ""
    if a.clip:
        s, e = a.clip.split("-")
        from .util import parse_ts
        start, end = parse_ts(s), parse_ts(e)
        suffix = f".clip_{int(start)}-{int(end)}"
    burned = od / f"{pr.name}.he{suffix}.mp4"
    comp = od / f"{pr.name}.he{suffix}.compact.mp4"
    # ברירת המחדל (בקשת המשתמש, 07/10/2026): רק הגרסה הדחוסה (+ SRT מ־build). "זהה למקור" (--burn) ו־MKV — לבקשה.
    if not (a.burn or a.mkv or a.compact or a.small):
        a.compact = True
    if a.mkv:
        ass_mkv = od / "he.player.ass"
        if not ass_mkv.exists():
            die("חסר out/he.player.ass — הריצו vt build מחדש")
        mux_mkv(src, ass_mkv, od / "he.srt", od / f"{pr.name}.he.mkv", style.font_file)
    if a.burn:
        r = burn(src, od / "he.ass", burned, info, codec=a.codec, profile="same", crf=a.crf, preset=a.preset,
                 start=start, end=end, scale_h=a.height, work=pr.p("overlay"))
        log(f"✔ {burned.name}: {human_size(burned.stat().st_size)} (המקור: {human_size(src.stat().st_size)})")
    if a.compact:
        burn(src, od / "he.ass", comp, info, codec="av1", profile="small", start=start, end=end,
             work=pr.p("overlay"))
        log(f"✔ {comp.name}: {human_size(comp.stat().st_size)}")
    if a.small:
        from .render import small_copy
        base = burned if burned.exists() else comp
        if not base.exists():
            die("אין סרטון צרוב לעותק קטן — הריצו קודם vt render")
        small_copy(base, base.with_suffix(".small.mp4"), a.small)
    pr.mark("render", burn=bool(a.burn), compact=bool(a.compact), mkv=bool(a.mkv), small=bool(a.small))


def cmd_review_pack(a):
    from .review import package
    pr = Project(a.name)
    meta = pr.load()
    cues = read_json(pr.p("cues.en.json"))
    he = read_json(pr.p("he.json")) if pr.p("he.json").exists() else {}
    brief = (pr.tr_dir / "brief.md").read_text(encoding="utf-8") if (pr.tr_dir / "brief.md").exists() else ""
    gl = (pr.tr_dir / "glossary.tsv").read_text(encoding="utf-8") if (pr.tr_dir / "glossary.tsv").exists() else ""
    out = pr.p("review", "package.md")
    write_text(out, package(meta, cues, he, brief, gl))
    log(f"חבילת ביקורת → {out}")


def cmd_review_gemini(a):
    from .review import gemini_review
    pr = Project(a.name)
    pkg = pr.p("review", "package.md")
    if not pkg.exists():
        cmd_review_pack(a)
    gemini_review(pkg.read_text(encoding="utf-8"), pr.p("review"))


def cmd_drive(a):
    from . import drive
    if a.action == "ls":
        print(drive.ls(a.path or ""))
    elif a.action == "get":
        drive.get(a.path, Path(a.dest or "."))
    elif a.action == "put":
        drive.put(Path(a.path), a.dest)


def cmd_publish(a):
    from . import drive
    pr = Project(a.name)
    meta = pr.load()
    dest = a.dest or f"{os.environ.get('VT_DRIVE_OUT', 'תרגום ראיונות/פלט')}/{meta.get('title', pr.name)}"
    od = pr.out_dir
    # ברירת המחדל: רק מה שהמשתמש צריך — הסרטונים (בלי קטעי בדיקה ועותקים קטנים) ו־he.srt. ‏--all: גם ASS/VTT/qc.md.
    sent = []
    for f in sorted(od.iterdir()):
        if not f.is_file():
            continue
        video = f.suffix in (".mp4", ".mkv") and ".clip_" not in f.name and not f.name.endswith(".small.mp4")
        extra = a.all and f.suffix in (".srt", ".ass", ".vtt", ".md")
        if video or f.name == "he.srt" or extra:
            drive.put(f, dest)
            sent.append(f.name)
    log(f"הועלה ל־Drive: {dest} ({', '.join(sent)})")


def cmd_status(a):
    pr = Project(a.name)
    meta = pr.load()
    st = meta.get("stages", {})
    print(f"פרויקט: {meta.get('title')}  ({pr.dir})")
    nxt = None
    for key, desc, cmd in STAGES:
        done = key in st
        print(f"  {'✔' if done else '·'} {desc}" + (f"  [{st[key].get('at')}]" if done else ""))
        if not done and nxt is None:
            nxt = cmd.format(n=pr.name)
    if nxt:
        print(f"\nהשלב הבא: {nxt}")


def cmd_speakers(a):
    pr = Project(a.name)
    meta = pr.load()
    for item in a.items:
        k, _, v = item.partition("=")
        parts = (v.split("|") + ["", "", ""])[:3]
        meta.setdefault("speakers", {})[k.strip()] = {"name": parts[0].strip(), "role": parts[1].strip(),
                                                      "gender": parts[2].strip(), "src": "user"}   # tr-prep לא דורס
    pr.save(meta)
    for k, v in meta["speakers"].items():
        print(f"{k}: {v}")


def cmd_doctor(a):
    import importlib
    import subprocess
    ok = True
    conf = subprocess.run(["ffmpeg", "-hide_banner", "-buildconf"], capture_output=True, text=True).stdout
    for flag in ("libass", "libfribidi", "libharfbuzz", "libx264", "libsvtav1", "libvmaf"):
        has = f"--enable-{flag}" in conf
        ok &= has
        print(f"{'✔' if has else '✘'} ffmpeg {flag}")
    for f in ("Arimo-Bold.ttf", "Assistant-SemiBold.ttf"):
        has = (C.FONTS_DIR / f).exists()
        ok &= has
        print(f"{'✔' if has else '✘'} גופן {f}")
    for mod, need in (("numpy", True), ("soundfile", True), ("PIL", True), ("requests", True),
                      ("onnx_asr", False), ("qwen_asr", False), ("torch", False), ("torchaudio", False)):
        try:
            importlib.import_module(mod)
            print(f"✔ {mod}")
        except Exception:
            print(f"{'✘' if need else '·'} {mod}" + ("" if need else " (אופציונלי)"))
            ok &= not need
    for env in ("ELEVENLABS_API_KEY", "ASSEMBLYAI_API_KEY", "GEMINI_API_KEY", "RCLONE_DRIVE_TOKEN"):
        print(f"{'✔' if os.environ.get(env) else '·'} {env} {'מוגדר' if os.environ.get(env) else 'לא מוגדר'}")
    print(f"תיקיית עבודה: {work_root()}")
    sys.exit(0 if ok else 1)


import re  # noqa: E402  (בשימוש ב־cmd_ingest)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="vt", description="תרגום ראיונות וידאו לעברית ברמה מקצועית")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def add(name, fn, *args, **kw):
        p = sub.add_parser(name, **kw)
        p.set_defaults(fn=fn)
        if "name" in args:
            p.add_argument("name")
        return p

    p = add("new", cmd_new, "name", help="פרויקט חדש")
    p.add_argument("--source", required=True, help="נתיב, קישור (Drive/Dropbox/ישיר) או drive:נתיב")
    p.add_argument("--title")
    p.add_argument("--speakers", type=int, help="מספר הדוברים הצפוי")
    p.add_argument("--force", action="store_true")
    p = add("ingest", cmd_ingest, "name", help="קליטה וחילוץ אודיו")
    p.add_argument("--force", action="store_true")
    p = add("asr", cmd_asr, "name", help="תמלול")
    p.add_argument("--engine", choices=["elevenlabs", "assemblyai", "parakeet"], default="parakeet")
    p.add_argument("--num-speakers", type=int)
    p.add_argument("--fp32", action="store_true", help="Parakeet בדיוק מלא (איטי יותר)")
    p = add("compare", cmd_compare, "name", help="השוואת שני תמלולים")
    p.add_argument("a")
    p.add_argument("b")
    add("lang", cmd_lang, "name", help="קטעים שאינם באנגלית (A12)")
    add("speech", cmd_speech, "name", help="כמה דיבור יש בקול (Silero)")
    p = add("edit-export", cmd_edit_export, "name", help="קובץ הגהה")
    p.add_argument("--from", dest="source")
    p.add_argument("--force", action="store_true")
    add("edit-import", cmd_edit_import, "name", help="ייבוא ההגהה")
    p = add("align", cmd_align, "name", help="יישור כפוי (Qwen + CTC + הכרעה)")
    p.add_argument("--device", default="cpu")
    p.add_argument("--no-ctc", action="store_true", help="בלי המנוע השני (מהיר יותר, פחות עמיד)")
    add("retime", cmd_retime, "name", help="זמנים חדשים לכתוביות קיימות אחרי יישור משופר")
    p = add("import-subs", cmd_import_subs, "name", help="קובץ כתוביות קיים במקום תמלול (בלי סרטון)")
    p.add_argument("--file", required=True)
    p.add_argument("--keep-sdh", action="store_true", help="להשאיר תיאורי צלילים ותוויות דובר")
    p.add_argument("--fps", default="24000/1001", help="קצב הפריימים לגריד התזמון (בלי סרטון)")
    p = add("shots", cmd_shots, "name", help="חילופי שוטים")
    p.add_argument("--threshold", type=float)
    p = add("slides", cmd_slides, help="ניתוח סרטונים: גלאי השקפים על קובץ (JSON)")
    p.add_argument("src")
    p.add_argument("--fps", type=float, help="דגימות לשנייה (ברירת מחדל VI_FPS, ‏1)")
    p.add_argument("--max-s", type=float, help="רק השניות הראשונות")
    p.add_argument("--out")
    p = add("ocr", cmd_ocr, help="ניתוח סרטונים: OCR של תמונות שקפים (Tesseract heb+eng, ‏JSON)")
    p.add_argument("images", nargs="+")
    p.add_argument("--procs", type=int, help="תהליכים במקביל (ברירת מחדל VI_OCR_PROCS, ‏4)")
    p.add_argument("--out")
    p = add("asr-he", cmd_asr_he, help="ניתוח סרטונים: התמלול העברי (ivrit + zipformer, ‏JSON)")
    p.add_argument("src", help="WAV ‏16kHz מונו, או סרטון/קול (הקול יחולץ)")
    p.add_argument("--no-ivrit", action="store_true", help="zipformer לבד (מהיר, איכות נמוכה)")
    p.add_argument("--no-zf", action="store_true", help="ivrit לבד, בלי בדיקת הכיסוי")
    p.add_argument("--out")
    p = add("vi-asr", cmd_vi_asr, help="ניתוח סרטונים: תמלול לשלב tr (JSON)")
    p.add_argument("wav", nargs="?")
    p.add_argument("--proj", help="18/11/2026: על פרויקט התרגום (\"גם תרגום\") — הקול והתמלול שלו, פעם אחת")
    p.add_argument("--lang", choices=("auto", "he", "en"), required=True)
    p.add_argument("--out", required=True)
    p = add("vi-align", cmd_vi_align, help="ניתוח סרטונים: זמן לכל מילה ודוברים (JSON)")
    p.add_argument("tr")
    p.add_argument("wav")
    p.add_argument("--out", required=True)
    p = add("vi-screen", cmd_vi_screen, help="ניתוח סרטונים: שקפים, OCR וחבילת השקפים לתיקייה")
    p.add_argument("src")
    p.add_argument("--out", required=True)
    p.add_argument("--procs", type=int, help="תהליכי OCR (ברירת מחדל VI_OCR_PROCS, ‏4)")
    p.add_argument("--mem-mb", type=float, help="ההזמנה של העבודה (MB) — לשומר הזיכרון")
    p.add_argument("--max-s", type=float, help="רק השניות הראשונות")
    p = add("vi-same", cmd_vi_same, help="ניתוח סרטונים: הסרטון לנגן באיכות המקור")
    p.add_argument("src")
    p.add_argument("--out", required=True)
    add("plan", cmd_plan, "name", help="תכנון כתוביות")
    p = add("tr-prep", cmd_tr_prep, "name", help="קובץ המקור לתרגום (tr/source.md)")
    p.add_argument("--size", type=int, default=150, help="כתוביות בחלק (= קובץ תשובה אחד)")
    p.add_argument("--batches", action="store_true", help="גם קובצי מנה נפרדים בפורמט הישן")
    p = add("tr-check", cmd_tr_check, "name", help="בדיקת תרגום")
    p.add_argument("--agree", action="store_true", help="גם התאמת מין ומספר לפי הניתוח הדקדוקי (DictaBERT)")
    p = add("tr-merge", cmd_tr_merge, "name", help="איחוד תרגום")
    p.add_argument("--allow-missing", action="store_true")
    p = add("build", cmd_build, "name", help="בניית כתוביות + QC")
    p.add_argument("--style", choices=list(C.STYLES))
    p.add_argument("--sty", default="", help="עיצוב הכתוביות (JSON: k/c/bx/y — מספרים וקודים בלבד)")
    add("breaks", cmd_breaks, "name", help="רשימת שבירות שורה לבדיקה")
    add("lb-prompt", cmd_lb_prompt, "name", help="שבירת שורות: ההנחיה לבחירה של Claude (tr/lb_prompt.md)")
    p = add("lb-apply", cmd_lb_apply, "name", help="שבירת שורות: התשובה של Claude → tr/linebreak.json")
    p.add_argument("--answer", required=True)
    p.add_argument("--model", help="המודל שענה (לתיעוד)")
    p = add("snapshot", cmd_snapshot, "name", help="עותק של התוצרים (לפני/אחרי)")
    p.add_argument("label")
    p = add("preview", cmd_preview, "name", help="תמונות בדיקה")
    p.add_argument("--ids")
    p.add_argument("--auto", type=int, default=12)
    p = add("render", cmd_render, "name", help="צריבה / MKV")
    p.add_argument("--burn", action="store_true", help="גם גרסה זהה למקור (בגודל המקור) — לבקשה")
    p.add_argument("--mkv", action="store_true", help="גם MKV: הווידאו המקורי + כתוביות שאפשר לכבות — לבקשה")
    p.add_argument("--clip", help="קטע בלבד, למשל 00:10:00-00:12:00")
    p.add_argument("--small", type=float, nargs="?", const=28.0,
                   help="גם עותק קטן לשליחה בצ'אט (עד 30MB; ברירת מחדל 28MB). לסרטון ארוך — Drive")
    p.add_argument("--codec", choices=["av1", "h264"], default="av1",
                   help="av1 (ברירת מחדל): בגודל המקור; h264: תאימות לנגנים ישנים מאוד, קובץ גדול פי 3–5")
    p.add_argument("--compact", action="store_true",
                   help="הגרסה הדחוסה (ברירת המחדל כשלא מבקשים דבר אחר; עם --burn/--mkv צריך לציין במפורש)")
    p.add_argument("--crf", type=int, help="דריסה ידנית (ברירת מחדל: כיול אוטומטי לגודל המקור)")
    p.add_argument("--preset", help="דריסה ידנית (av1: 9; h264: slow)")
    p.add_argument("--height", type=int, help="הקטנה (למשל 720) לקובץ קטן יותר")
    add("review-pack", cmd_review_pack, "name", help="חבילת ביקורת")
    add("review-gemini", cmd_review_gemini, "name", help="ביקורת חיצונית (Gemini)")
    p = add("publish", cmd_publish, "name", help="העלאת התוצרים ל־Drive (סרטונים + he.srt)")
    p.add_argument("--dest")
    p.add_argument("--all", action="store_true", help="גם he.ass, he.vtt ו־qc.md")
    add("status", cmd_status, "name", help="מצב השלבים")
    p = add("speakers", cmd_speakers, "name", help="הגדרת דוברים: S1='שם|תפקיד|m/f'")
    p.add_argument("items", nargs="+")
    p = sub.add_parser("drive", help="Drive: ls/get/put")
    p.set_defaults(fn=cmd_drive)
    p.add_argument("action", choices=["ls", "get", "put"])
    p.add_argument("path", nargs="?")
    p.add_argument("dest", nargs="?")
    p = sub.add_parser("doctor", help="בדיקת סביבה")
    p.set_defaults(fn=cmd_doctor)

    a = ap.parse_args(argv)
    a.fn(a)


if __name__ == "__main__":
    main()

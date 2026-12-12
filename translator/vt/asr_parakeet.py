"""תמלול מקומי וחינמי: NVIDIA Parakeet TDT 0.6B (דרך onnx-asr, רץ על CPU).

שעה של אודיו ≈ 10 דקות על 4 ליבות. האודיו נחתך לקטעים של עד ~40 שניות
בנקודות שקט (Silero VAD) כדי שמשפטים לא ייחתכו באמצע. התוצאה כוללת מילות
מילוי (um/uh) — טוב ליישור הכפוי. אין זיהוי דוברים (הדוברים מסומנים בהגהה).
"""

from __future__ import annotations

import math
import os
import re
import time
from pathlib import Path

import numpy as np

from .rmc import cpu
from .util import log

MODEL = "nemo-parakeet-tdt-0.6b-v2"   # אנגלית בלבד, הדיוק הגבוה ביותר במשפחה


def _sess_options():
    """05/11/2026: כמו ביישור (align_onnx.session) — כל הליבות שמותרות לתהליך, ובלי "סיבוב" של תהליכונים מחכים.
    ברירת המחדל של onnxruntime מסובבת: כשעבודה שנייה רצה במקביל (יישור/צריבה), התהליכונים של התמלול שורפים את
    הליבות שהיא צריכה. SNB_ASR_SPIN=1 מחזיר את ברירת המחדל (מדידה). שגיאה כלשהי — None = ברירת המחדל של onnx_asr."""
    if os.environ.get("SNB_ASR_SPIN") == "1":
        return None
    try:
        import onnxruntime as ort
        so = ort.SessionOptions()
        so.intra_op_num_threads = len(os.sched_getaffinity(0))
        so.inter_op_num_threads = 1
        so.add_session_config_entry("session.intra_op.allow_spinning", "0")
        return so
    except Exception:            # noqa: BLE001
        return None


def _chunks(segments: list[tuple[int, int]], n: int, sr: int, max_s: float = 40.0,
            pad: int = 0) -> list[tuple[int, int]]:
    """אורז קטעי דיבור לחלונות של עד max_s, חותך רק בשתיקות."""
    out = []
    max_len = int(max_s * sr)
    cur_s, cur_e = None, None
    for s, e in segments:
        if cur_s is None:
            cur_s, cur_e = s, e
        elif e - cur_s <= max_len:
            cur_e = e
        else:
            out.append((cur_s, cur_e))
            cur_s, cur_e = s, e
        while cur_e - cur_s > max_len * 1.5:          # דיבור רציף ארוך מאוד — חיתוך כפוי
            out.append((cur_s, cur_s + max_len))
            cur_s += max_len
    if cur_s is not None:
        out.append((cur_s, cur_e))
    # ריפוד קטן לכל צד, בתוך גבולות השתיקה
    res = []
    for i, (s, e) in enumerate(out):
        lo = max(0, s - pad) if i == 0 else max(s - pad, (out[i - 1][1] + s) // 2)
        hi = min(n, e + pad) if i == len(out) - 1 else min(e + pad, (e + out[i + 1][0]) // 2)
        res.append((lo, hi))
    return res


def tokens_to_words(tokens: list[str], ts: list[float], offset: float, chunk_end: float,
                    lps: list[float] | None = None) -> list[dict]:
    """lps (26/10/2026, מאגר הלמידה) = log-prob לכל טוקן — onnx_asr מחשב אותו ממילא (with_timestamps מבקש need_logprobs).
    ביטחון המילה = exp של הממוצע (ממוצע גאומטרי של ההסתברויות), 0–1. בלי lps — None כמו קודם (גם בטלפון, ph2)."""
    words: list[dict] = []
    cur, cur_s, cur_l = "", None, []
    lp = list(lps) if lps is not None and len(lps) == len(tokens) else None
    for j, (tok, t) in enumerate(zip(tokens, ts)):
        if tok.startswith(" ") or tok.startswith("▁") or cur_s is None:
            if cur.strip():
                words.append({"w": cur.strip(), "s": cur_s, "_l": cur_l})
            cur, cur_s, cur_l = tok.replace("▁", " "), offset + t, []
        else:
            cur += tok
        if lp is not None:
            cur_l.append(float(lp[j]))
    if cur.strip():
        words.append({"w": cur.strip(), "s": cur_s, "_l": cur_l})
    for i, w in enumerate(words):
        nxt = words[i + 1]["s"] if i + 1 < len(words) else min(chunk_end, w["s"] + 0.6)
        w["e"] = max(w["s"] + 0.04, min(nxt, w["s"] + 1.5))
        w["s"], w["e"] = round(w["s"], 3), round(w["e"], 3)
        w["spk"] = None
        ls = w.pop("_l")
        w["conf"] = round(math.exp(min(0.0, sum(ls) / len(ls))), 3) if lp is not None and ls else None
    return [w for w in words if w["w"] and w["w"] not in {",", "."}]


def _lps(r):
    return getattr(r, "logprobs", None)


def audio_stats(audio, sr: int, segs: list[tuple[int, int]], words: list[dict]) -> dict:
    """26/10/2026 (מאגר הלמידה): מצב הקול — רק מספרים, בלי עיבוד כבד. sp = חלק הזמן שבו Silero שמע דיבור,
    snr = dB בין עוצמת הדיבור לעוצמת מה שבין קטעי הדיבור (רעש/מוזיקה ברקע), wpm = מילים לדקת דיבור,
    lc = חלק המילים בביטחון נמוך (<0.5), cm = ביטחון חציוני. מה שלא אפשר לחשב — לא נכנס."""
    out: dict = {}
    n = len(audio)
    if not n:
        return out
    if not isinstance(audio, np.ndarray):
        sp, ps, pn = _stats_blocks(audio, segs)
    else:
        mask = np.zeros(n, dtype=bool)
        for a, b in segs:
            mask[max(0, a):min(n, b)] = True
        sp = float(mask.mean())
        x = np.asarray(audio, dtype=np.float32)
        ps = float(np.mean(x[mask] ** 2)) if mask.any() and (~mask).any() else 0.0
        pn = float(np.mean(x[~mask] ** 2)) if mask.any() and (~mask).any() else 0.0
    out["sp"] = round(sp, 3)
    if ps > 0 and pn > 0:
        out["snr"] = round(10 * math.log10(ps / pn), 1)
    if sp > 0:
        out["wpm"] = round(len(words) / (sp * n / sr / 60), 1)
    cs = sorted(w["conf"] for w in words if isinstance(w.get("conf"), (int, float)))
    if cs:
        out["cm"] = cs[len(cs) // 2]
        out["lc"] = round(sum(1 for c in cs if c < 0.5) / len(cs), 4)
    return out


def _stats_blocks(audio, segs: list[tuple[int, int]]) -> tuple[float, float, float]:
    """5/12/2026 (גל 2): אותה סטטיסטיקה על הקול מהדיסק, בחלקים של דקה — בלי מסכה ובלי עותק של כל הקול.
    sp — ספירה מדויקת (זהה). העוצמות מצטברות ב־float64 (לפני כן — ממוצע float32 על הכל), ולכן snr יכול לזוז
    בספרה העשרונית האחרונה. snr הוא מדד למאגר הלמידה בלבד — לא נוגע במילים, בזמנים או בדוברים."""
    n = len(audio)
    if not n:
        return 0.0, 0.0, 0.0
    iv: list[list[int]] = []
    for a, b in sorted((max(0, a), min(n, b)) for a, b in segs):
        if b <= a:
            continue
        if iv and a <= iv[-1][1]:
            iv[-1][1] = max(iv[-1][1], b)
        else:
            iv.append([a, b])
    ns = sum(b - a for a, b in iv)
    if not ns or ns == n:
        return ns / n, 0.0, 0.0
    es = et = 0.0
    k = 0
    for a0, x in audio.blocks():
        b0 = a0 + len(x)
        sq = x.astype(np.float64) ** 2
        et += float(sq.sum())
        while k < len(iv) and iv[k][1] <= a0:
            k += 1
        j = k
        while j < len(iv) and iv[j][0] < b0:
            es += float(sq[max(iv[j][0], a0) - a0:min(iv[j][1], b0) - a0].sum())
            j += 1
    return ns / n, es / ns, (et - es) / (n - ns)


HOLE_S = 0.9      # דיבור (לפי Silero) בלי אף מילה — חור (25/10/2026: 1.2→0.9 — עוד משפט לפרק בניסוי, בלי מילים מומצאות)
HOLE_PAD = 2.0    # שוליים לחלון התמלול החוזר
WORD_S = 0.6      # כמה זמן "תופסת" מילה כשאין לה סוף אמיתי
QUIET_S = 1.8     # (25/10/2026: 2.5→1.8) גם "שקט" ארוך: Silero מפספס דיבור ברעש (מסוק, רחוב — Undercover, ~70 מילים לפרק)
PIECE_S = 28.0    # חור ארוך מתומלל בחלקים


# 25/10/2026 (ניתוח האיכות): בחלון ארוך (כ־40 שנ׳) Parakeet עובר לפעמים למצב בלי פיסוק ובלי אותיות גדולות — לכל
# החלון ("i'm looking for a mop and people are chatting outside..."). ב־Uber ‏12 חלונות מתוך 165 (8%), ב־AppLovin ‏9 מתוך
# 140; בחלון רגיל 13%–18% מהמילים נגמרות בסימן פיסוק. אותו קול בחלונות של עד 20 שנ׳ — חוזר עם פיסוק. בכתוביות שנבנו
# מקטע כזה היו פי 1.5 בעיות בחומרה בינונית ומעלה (חלוקה לכתוביות פי 6.5, זרימה פי 7.5 — אין גבולות משפט).
FLAT_MIN = 40       # מילים בחלון — פחות מזה, מעט פיסוק הוא טבעי
FLAT_P = 0.035      # מתחת לזה סימני פיסוק (חלק מהמילים) — וגם
FLAT_C = 0.04       # אותיות גדולות — החלון "שטוח"
FLAT_C2 = 0.08      # או: "i" קטנה כמילה (i, i'm) ומעט אותיות גדולות — חלון "חצי שטוח", במצב רגיל היא תמיד I
FLAT_MAX_S = 20.0   # תמלול חוזר בחלונות של עד כך
FLAT_KEEP = 0.15    # התוצאה החדשה נכנסת רק אם מספר המילים בטווח הזה מהקודם (לא מאבדים ולא ממציאים מילים)


def _shape(ws: list[dict]) -> tuple[float, float]:
    """(חלק המילים שנגמרות בסימן פיסוק, חלק המילים שמתחילות באות גדולה)"""
    if not ws:
        return 0.0, 0.0
    p = sum(1 for w in ws if re.search(r"[.?!,;:]$", w["w"])) / len(ws)
    c = sum(1 for w in ws if w["w"][:1].isupper()) / len(ws)
    return p, c


def flat(ws: list[dict]) -> bool:
    if len(ws) < FLAT_MIN:
        return False
    p, c = _shape(ws)
    low_i = any(re.fullmatch(r"i(?:'(?:m|ve|ll|d))?[.,?!]?", w["w"]) for w in ws)
    return (p < FLAT_P and c < FLAT_C) or (low_i and c < FLAT_C2)


def unflatten(parts: list[list[dict]], chunks: list[tuple[int, int]], segs: list[tuple[int, int]], n: int, sr: int,
              recog) -> int:
    """parts[k] = המילים של חלון k. חלון שטוח מתומלל שוב בחלונות קצרים (באותן שתיקות); נכנס רק אם חזר פיסוק ומספר
    המילים דומה. recog(a, b) → מילים (בדגימות). מחזיר כמה חלונות הוחלפו."""
    done = 0
    for k, (a, b) in enumerate(chunks):
        if not flat(parts[k]):
            continue
        inner = [(max(s, a), min(e, b)) for s, e in segs if e > a and s < b]
        sub = [(max(x, a), min(y, b)) for x, y in _chunks(inner, n, sr, max_s=FLAT_MAX_S, pad=int(0.12 * sr))]
        got = [w for x, y in sub for w in recog(x, y)]
        p0, _c0 = _shape(parts[k])
        p1, _c1 = _shape(got)
        if p1 >= max(FLAT_P, 2 * p0) and abs(len(got) - len(parts[k])) <= FLAT_KEEP * len(parts[k]):
            parts[k] = got
            done += 1
    return done


def _norm(w: str) -> str:
    return "".join(c for c in w.lower() if c.isalnum())


def _dup(g: dict, near: list[dict]) -> bool:
    t = _norm(g["w"])
    if not t:
        return True
    for w in near:
        u = _norm(w["w"])
        if abs(w["s"] - g["s"]) <= 1.2 and u == t:
            return True
        win = 5.0 if len(t) == 1 else 2.5                     # איות ארוך ("W-I-S-P-R-F-L-O-W") נמשך כמה שניות
        spelled = bool(re.search(r"[-/]|\.\w", w["w"]))     # רק איות/כתובת — לא "a" בתוך "platform."
        if abs(w["s"] - g["s"]) <= win and spelled and len(u) > 4 and (u.endswith(t) or u.startswith(t) or t in u):
            return True
    return False


def holes(words: list[dict], segs: list[tuple[float, float]], total: float) -> list[tuple[int, float, float]]:
    """22/10/2026 (ניתוח המאגר): בחלון ארוך Parakeet מדלג לפעמים על משפט שלם — ב־Uber 28 מילים ב־0:35
    ו־11 ב־1:53, באמצע קטע דיבור רציף. חור = בין שתי מילים סמוכות יש לפחות HOLE_S שניות של דיבור.
    מחזיר (אינדקס המילה שאחריה החור, תחילה, סוף)."""
    out = []
    for i in range(len(words) + 1):
        a = words[i - 1]["s"] + WORD_S if i > 0 else 0.0
        b = words[i]["s"] if i < len(words) else total
        if b - a < HOLE_S:
            continue
        sp = sum(max(0.0, min(e, b) - max(s, a)) for s, e in segs)
        if sp >= HOLE_S or b - a >= QUIET_S:
            k = max(1, int(-(-(b - a) // PIECE_S)))
            step = (b - a) / k
            out += [(i, a + j * step, a + (j + 1) * step) for j in range(k)]
    return out


def rescue(words: list[dict], found: list[tuple[int, float, float]], recog, total: float) -> int:
    """תמלול חוזר של כל חור בחלון קצר משלו; נכנסות רק מילים שמתחילות בתוך החור. recog(a, b) → מילים."""
    add: dict[int, list[dict]] = {}
    for i, a, b in found:
        prev = words[i - 1] if i > 0 else None
        nxt = words[i] if i < len(words) else None
        lo = max((prev["s"] + 0.05) if prev else 0.0, a if add.get(i) is not None else 0.0)
        hi = (nxt["s"] - 0.05) if nxt else total
        hi = min(hi, b) if b < hi - 0.5 else hi            # חלק שאינו האחרון — רק מה שמתחיל בתוכו
        got = [w for w in recog(max(0.0, a - HOLE_PAD), min(total, b + HOLE_PAD)) if lo < w["s"] < hi]
        near = [w for w in words[max(0, i - 6):i + 6]]      # בלי כפילויות: מה שכבר נשמע ליד החור ("slash slash", איות)
        got = [g for g in got if not _dup(g, near)]
        add.setdefault(i, [])
        if got:
            if nxt:
                got[-1]["e"] = min(got[-1]["e"], nxt["s"])
            add[i] += got
    if not any(add.values()):
        return 0
    res = []
    for i in range(len(words) + 1):
        res += add.get(i, [])
        if i < len(words):
            res.append(words[i])
    for i in range(len(res) - 1):                     # המילה שלפני החור נגמרת לפני המילה שנוספה
        if res[i]["e"] > res[i + 1]["s"]:
            res[i]["e"] = round(max(res[i]["s"] + 0.04, res[i + 1]["s"]), 3)
    n = len(res) - len(words)
    words[:] = res
    return n


def _vad_segs(vad, audio, **kw) -> list[tuple[int, int]]:
    """קטעי הדיבור של Silero. מערך — הקריאה של onnx_asr כמו תמיד. ‏`Wav` (מהדיסק) — אותו חישוב בדיוק, פריים אחרי
    פריים מחלקים שנקראים מהקובץ (onnx_asr בונה sliding_window_view על המערך המלא, ולכן צריך את כל הקול בזיכרון):
    אותם פריימים (576 דגימות כל 512, ריפוד בהתחלה ובסוף), אותו מצב, ואותו _find_segments/_merge_segments.
    בלי הפונקציות הפנימיות (גרסה אחרת של onnx_asr) או בקול קצר — קוראים הכל, כמו קודם."""
    n = len(audio)
    hop, ctx = 512, 64
    inner = all(hasattr(vad, k) for k in ("_model", "_find_segments", "_merge_segments"))
    if isinstance(audio, np.ndarray) or not inner or n < 16000 * 60:
        x = np.asarray(audio, dtype=np.float32)
        with cpu():
            return list(next(vad.segment_batch(x[None, :], np.array([n]), 16000, **kw)))
    state = np.zeros((2, 1, 128), dtype=np.float32)

    def process(frame):
        nonlocal state
        output, new_state = vad._model.run(["output", "stateN"], {"input": frame, "state": state, "sr": [16000]})
        state = new_state
        return output[:, 0]

    def probs():
        yield process(np.pad(audio[0:hop][None, :], ((0, 0), (ctx, 0))))
        w = ctx + hop
        starts = range(hop - ctx, n - w + 1, hop)
        per = 2048                                         # פריימים לכל קריאה מהדיסק (~65 שנ׳)
        for k in range(0, len(starts), per):
            st = starts[k:k + per]
            buf = audio[st[0]:st[-1] + w]
            with cpu():                                    # 6/12/2026 (גל 3): אסימון מעבד לכל חלק — סבב בין העבודות
                for s0 in st:
                    yield process(buf[None, s0 - st[0]:s0 - st[0] + w])
        if last := n % hop:
            yield process(np.pad(audio[n - last - ctx:n][None, :], ((0, 0), (0, hop - last))))
    p = (pr[0] for pr in probs())
    return list(vad._merge_segments(vad._find_segments(p, hop, **kw), int(n), 16000, **kw))


def speech_share(wav_path: str) -> tuple[float, float]:
    """09/11/2026: חלק הזמן שבו Silero שומע דיבור (0..1) ואורך הקול בשניות — בלי Parakeet (שניות ספורות לפרק).
    קול "ריק" מהטלפון (העתקה שבורה) = כ־0, ופרק רגיל = ~0.5. התמלול של קול כזה סרק ~390 "חורים" ולקח 18 דק׳."""
    import onnx_asr

    from .wav import load
    audio, sr = load(wav_path)
    n = len(audio)
    if not n:
        return 0.0, 0.0
    vad = onnx_asr.load_vad("silero")
    segs = _vad_segs(vad, audio, min_silence_duration_ms=150, max_speech_duration_s=3600,
                     min_speech_duration_ms=150, speech_pad_ms=0)
    return sum(max(0, min(n, b) - max(0, a)) for a, b in segs) / n, n / sr


class _WordCache:
    """6/12/2026 (גל 3 של מנהל העבודות, שכבה 5 — docs/studio-scheduler-research.md 4.5): המילים של כל מנה נשמרות תוך כדי
    (asr.part.json), כך שתמלול שנעצר (בלם הזיכרון, חריגה מהתקרה) ממשיך מהמנה האחרונה ולא מההתחלה. אותו מבנה כמו PartCache
    של היישור: המפתח = המודל, הדיוק, גודל המנה, החלוקה וטביעת הקול — קובץ של תמלול אחר לא נקרא. התוצאה זהה בבייט: JSON
    שומר float בדיוק (repr). נמחק בסיום — לא נכנס לנקודת השמירה."""

    EVERY = 15.0

    def __init__(self, path, key_src):
        import hashlib
        import json
        self.json = json
        self.path = Path(path)
        self.key = hashlib.sha1(json.dumps(key_src, sort_keys=True).encode()).hexdigest()[:16]
        self.data, self.t = {}, 0.0
        try:
            d = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(d, dict) and d.get("k") == self.key and isinstance(d.get("r"), dict):
                self.data = d["r"]
        except (OSError, ValueError):
            pass

    def get(self, i):
        return self.data.get(str(i))

    def put(self, i, got, force=False):
        self.data[str(i)] = got
        if not force and time.time() - self.t < self.EVERY:
            return
        self.t = time.time()
        try:
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(self.json.dumps({"k": self.key, "r": self.data}), encoding="utf-8")
            os.replace(tmp, self.path)
        except (OSError, TypeError, ValueError):
            pass

    def clear(self):
        try:
            self.path.unlink()
        except OSError:
            pass


def _word_cache(path, audio, sr, chunks, quantization, batch):
    if not path:
        return None
    try:
        from .align import audio_key
        return _WordCache(path, [MODEL, quantization or "", batch, [[int(a), int(b)] for a, b in chunks], audio_key(audio, sr)])
    except Exception:                    # noqa: BLE001 — בלי נקודת שמירה: מתמללים כרגיל
        return None


def transcribe(wav_path: str, quantization: str | None = "int8", batch: int = 4, cache: str | None = None) -> dict:
    import onnx_asr

    from .wav import load
    t0 = time.time()
    audio, sr = load(wav_path)        # 5/12/2026 (גל 2): מהדיסק לפי חלק — לא כל הקול בזיכרון
    if sr != 16000:
        raise ValueError("נדרש WAV ב־16kHz (vt ingest מייצר כזה)")
    so = _sess_options()
    try:
        model = onnx_asr.load_model(MODEL, quantization=quantization, sess_options=so).with_timestamps()
    except TypeError:                            # גרסה ישנה של onnx_asr בלי sess_options — ברירת המחדל
        model = onnx_asr.load_model(MODEL, quantization=quantization).with_timestamps()
    vad = onnx_asr.load_vad("silero")
    segs = _vad_segs(vad, audio, min_silence_duration_ms=150, max_speech_duration_s=3600,
                     min_speech_duration_ms=150, speech_pad_ms=0)
    chunks = _chunks(segs, len(audio), sr, pad=int(0.12 * sr))
    log(f"Parakeet: {len(chunks)} קטעים, {len(audio) / sr / 60:.1f} דקות אודיו")
    parts: list[list[dict]] = []
    pc = _word_cache(cache, audio, sr, chunks, quantization, batch)
    for i in range(0, len(chunks), batch):
        part = chunks[i:i + batch]
        got = pc.get(i // batch) if pc else None
        if isinstance(got, list) and len(got) == len(part):
            parts.extend(got)                            # 6/12/2026 (גל 3, שכבה 5): המנה כבר תומללה לפני העצירה
        else:
            with cpu():                                  # 6/12/2026 (גל 3): אסימון מעבד למנה — אותו חישוב, רק מתי
                res = model.recognize([audio[s:e] for s, e in part], sample_rate=16000)
            got = [tokens_to_words(r.tokens, r.timestamps, s / sr, e / sr, _lps(r)) if r.tokens else [] for (s, e), r in zip(part, res)]
            parts.extend(got)
            if pc:
                pc.put(i // batch, got, force=i + batch >= len(chunks))
        if (i // batch) % 10 == 0:
            done = part[-1][1] / sr
            log(f"  {done / 60:.1f}/{len(audio) / sr / 60:.1f} דק׳ ({time.time() - t0:.0f} שנ׳)")
    nf = sum(1 for x in parts if flat(x))
    if nf:
        def recog_s(a: int, b: int) -> list[dict]:
            with cpu():
                r = model.recognize(audio[a:b], sample_rate=16000)
            return tokens_to_words(r.tokens, r.timestamps, a / sr, b / sr, _lps(r)) if r.tokens else []
        log(f"Parakeet: {nf} חלונות בלי פיסוק — תמלול חוזר בחלונות קצרים החליף {unflatten(parts, chunks, segs, len(audio), sr, recog_s)}")
    words: list[dict] = [w for x in parts for w in x]
    total = len(audio) / sr
    found = holes(words, [(a / sr, b / sr) for a, b in segs], total)
    if found:
        def recog(a: float, b: float) -> list[dict]:
            with cpu():
                r = model.recognize(audio[int(a * sr):int(b * sr)], sample_rate=16000)
            return tokens_to_words(r.tokens, r.timestamps, a, b, _lps(r)) if r.tokens else []
        n = rescue(words, found, recog, total)
        log(f"Parakeet: {len(found)} חורים בדיבור — תמלול חוזר החזיר {n} מילים")
    log(f"Parakeet הסתיים: {len(words)} מילים ב־{time.time() - t0:.0f} שניות")
    try:
        au = audio_stats(audio, sr, segs, words)
    except Exception:                    # noqa: BLE001 — מידע משני, לא מפיל את התמלול
        au = {}
    au.update({"flat": nf, "holes": len(found), "rescued": n if found else 0})
    if pc:
        pc.clear()
    return {"engine": "parakeet", "model": MODEL, "language": "en", "words": words, "events": [], "audio": au}

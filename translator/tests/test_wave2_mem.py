"""5/12/2026 — גל 2 של מנהל העבודות: "זיכרון קבוע לשלב" (docs/studio-scheduler-research.md, סעיפים 4.2 ו־7.2).
שער האיכות סוג ב: אותו פלט בדיוק. כאן — כל רכיב מול הדרך הישנה, לבייט:
קול מהדיסק לפי חלק (vt/wav.py) מול sf.read, ה־VAD בחלקים מול segment_batch על המערך המלא, הסטטיסטיקה,
ה־fbank לפי מנה (אותן מנות לאותו מודל) והמכפלה של האשכול בבלוקים. ההשוואה המלאה על המודלים — בתמונת העובד
(סעיף 7.2: 10, 60 ו־270 דק׳)."""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

try:
    import soundfile as sf
except ImportError:              # בלי soundfile (סביבה מינימלית) — רק הבדיקות שלא צריכות קובץ
    sf = None

from vt import asr_parakeet as P  # noqa: E402
from vt import diarize as D  # noqa: E402
from vt import wav as WV  # noqa: E402


def _wav(n, ch=1, sub="PCM_16", seed=1):
    r = np.random.default_rng(seed)
    x = (r.normal(size=(n, ch) if ch > 1 else n) * 0.2).clip(-1, 1)
    d = tempfile.mkdtemp()
    p = os.path.join(d, "a.wav")
    sf.write(p, x, 16000, sub)
    return p


def _full(p):
    a, sr = sf.read(p, dtype="float32")
    return a.mean(axis=1) if a.ndim > 1 else a


@unittest.skipIf(sf is None, "אין soundfile")
class LazyWav(unittest.TestCase):
    def test_slices_equal_full_read(self):
        for ch, sub in ((1, "PCM_16"), (2, "PCM_16"), (1, "FLOAT")):
            p = _wav(50_003, ch, sub)
            full, w = _full(p), WV.Wav(p)
            self.assertEqual(len(w), len(full))
            for a, b in ((0, 10), (17, 4097), (49_990, 60_000), (-300, -5), (-10, 5), (60_000, 70_000), (5, 5),
                         (None, None), (100, None)):
                self.assertEqual(w[a:b].tobytes(), full[a:b].tobytes(), (ch, sub, a, b))
                self.assertEqual(w[a:b].dtype, np.float32)
            self.assertEqual(w[::997].tobytes(), full[::997].tobytes())
            self.assertEqual(w[3:40_000:1234].tobytes(), full[3:40_000:1234].tobytes())
            self.assertEqual(w[7], full[7])
            self.assertEqual(w[-1], full[-1])
            self.assertEqual(np.asarray(w).tobytes(), full.tobytes())
            w.close()

    def test_off_flag_gives_array(self):
        p = _wav(1000)
        with mock.patch.dict(os.environ, {"SNB_WAV_LAZY": "off"}):
            a, sr = WV.load(p)
        self.assertIsInstance(a, np.ndarray)
        a2, _ = WV.load(p)
        self.assertIsInstance(a2, WV.Wav)
        self.assertEqual(sr, 16000)

    def test_audio_key_same(self):
        from vt.align import audio_key
        p = _wav(16000 * 35)
        self.assertEqual(audio_key(WV.Wav(p), 16000), audio_key(_full(p), 16000))


class FakeSilero:
    """Silero מדומה עם אותו ממשק פנימי של onnx_asr: הסתברות מהעוצמה של הפריים ומהמצב (תלות בסדר), ו־segment_batch
    שבונה את הפריימים כמו onnx_asr (sliding_window_view על המערך המלא)."""

    class _M:
        def run(self, names, feeds):
            x, st = feeds["input"], feeds["state"]
            assert x.shape == (1, 576) and st.shape == (2, 1, 128)
            e = float(np.sqrt(np.mean(x.astype(np.float64) ** 2)))
            p = np.float32(min(1.0, e * 8 + 0.05 * float(st[0, 0, 0])))
            ns = st.copy()
            ns[0, 0, 0] = p
            return np.array([[p]], dtype=np.float32), ns

    def __init__(self):
        self._model = self._M()

    def _find_segments(self, probs, hop, threshold=0.5, **kw):
        state, start = 0, 0
        for i, p in enumerate(list(probs) + [np.float32(0)]):
            if state == 0 and p >= threshold:
                state, start = 1, i * hop
            elif state == 1 and p < threshold - 0.15:
                state = 0
                yield start, i * hop

    def _merge_segments(self, segs, n, sr, **kw):
        for s, e in segs:
            yield s, min(e, n)

    def segment_batch(self, w, wl, sr, **kw):
        hop, ctx = 512, 64
        frames = np.lib.stride_tricks.sliding_window_view(w, ctx + hop, axis=-1)[:, hop - ctx::hop]
        state = np.zeros((2, 1, 128), np.float32)

        def proc(f):
            nonlocal state
            o, state = self._model.run(["output", "stateN"], {"input": f, "state": state, "sr": [sr]})
            return o[:, 0]

        def enc():
            yield proc(np.pad(w[:, :hop], ((0, 0), (ctx, 0))))
            for i in range(frames.shape[1]):
                yield proc(frames[:, i])
            if last := w.shape[1] % hop:
                yield proc(np.pad(w[:, -last - ctx:], ((0, 0), (0, hop - last))))
        yield self._merge_segments(self._find_segments((p[0] for p in enc()), hop, **kw), int(wl[0]), sr, **kw)


@unittest.skipIf(sf is None, "אין soundfile")
class VadStream(unittest.TestCase):
    def test_same_segments_as_full_array(self):
        r = np.random.default_rng(4)
        for n in (16000 * 61, 16000 * 61 + 511, 16000 * 61 + 512, 16000 * 61 + 7, 16000 * 75 + 300):
            x = np.zeros(n)
            t = 0
            while t < n:                          # דיבור ושקט לסירוגין
                L = int(r.integers(2000, 60000))
                if r.random() < 0.55:
                    x[t:t + L] = r.normal(size=len(x[t:t + L])) * 0.3
                t += L + int(r.integers(1000, 30000))
            d = tempfile.mkdtemp()
            p = os.path.join(d, "v.wav")
            sf.write(p, x.clip(-1, 1), 16000, "PCM_16")
            full = _full(p)
            a = P._vad_segs(FakeSilero(), full)
            b = P._vad_segs(FakeSilero(), WV.Wav(p))
            self.assertTrue(len(a) > 3)
            self.assertEqual(a, b, n)

    def test_stats_same(self):
        p = _wav(16000 * 130, seed=9)
        full, w = _full(p), WV.Wav(p)
        segs = [(1000, 50_000), (40_000, 900_000), (1_000_000, 1_000_001), (2_000_000, 16000 * 140), (5, 2)]
        words = [{"conf": 0.9}] * 50
        a = P.audio_stats(full, 16000, segs, words)
        b = P.audio_stats(w, 16000, segs, words)
        self.assertEqual(a, b)
        self.assertIn("snr", b)


class Embeds(unittest.TestCase):
    def test_n_frames_matches_fbank(self):
        def fix(x):
            if len(x) < D.MIN_EMB_S * D.SR:
                x = np.tile(x, int(np.ceil(D.MIN_EMB_S * D.SR / max(1, len(x)))))[:int(D.MIN_EMB_S * D.SR)]
            return D.fbank(x)
        for n in (0, 1, 160, 399, 400, 401, 15_999, 16_000, 16_001, 16_159, 16_160, 33_333, 80_000):
            self.assertEqual(D.n_frames(n), len(fix(np.ones(n, np.float32) * 0.01)), n)

    def test_same_batches_lazy(self):
        """אותן מנות בדיוק (אותם קטעים באותו סדר) — עם fbank מראש (הדרך הישנה) ולפי מנה."""
        r = np.random.default_rng(2)
        audio = (r.normal(size=16000 * 40) * 0.1).astype(np.float32)
        spans = [(int(a), int(a) + int(L)) for a, L in zip(r.integers(0, 16000 * 38, 90), r.integers(160, 40000, 90))]
        spans += [(16000 * 40 - 50, 16000 * 40 + 300), (16000 * 41, 16000 * 41 + 160)]   # אחרי הסוף — קצר / ריק
        seen = []

        class S:
            def run(self, _, feeds):
                f = feeds["feats"]
                seen.append(f.tobytes())
                return [f.mean(axis=1)[:, :1].repeat(256, axis=1) + np.arange(256, dtype=np.float32)]
        e = D.Embedder.__new__(D.Embedder)
        e.s = S()
        new = e.many(D.Clips(audio, spans), batch=7)
        got, seen[:] = list(seen), []

        def old_many(xs, batch):                  # הקוד של לפני גל 2, מילה במילה
            def fix(x):
                if len(x) < D.MIN_EMB_S * D.SR:
                    x = np.tile(x, int(np.ceil(D.MIN_EMB_S * D.SR / max(1, len(x)))))[:int(D.MIN_EMB_S * D.SR)]
                return D.fbank(x)
            feats = [fix(x) for x in xs]
            groups = {}
            for i, f in enumerate(feats):
                groups.setdefault(len(f), []).append(i)
            out = np.zeros((len(feats), 256), dtype=np.float32)
            for ix_all in groups.values():
                for k in range(0, len(ix_all), batch):
                    ix = ix_all[k:k + batch]
                    q = e.s.run(None, {"feats": np.stack([feats[i] for i in ix])})[0]
                    out[ix] = q / (np.linalg.norm(q, axis=1, keepdims=True) + 1e-9)
            return out
        old = old_many([audio[a:b] for a, b in spans], 7)
        self.assertEqual(got, seen)
        self.assertEqual(new.tobytes(), old.tobytes())

    def test_sim64_same_as_full_product(self):
        r = np.random.default_rng(8)
        for n in (5, 1023, 1024, 1025, 2600):
            emb = r.normal(size=(n, 256)).astype(np.float32)
            emb /= np.linalg.norm(emb, axis=1, keepdims=True)
            full = (emb @ emb.T).astype(np.float64)
            S = D.sim64(emb)
            self.assertEqual(S.shape, (n, n))
            self.assertEqual(S.tobytes(), full.tobytes(), n)
        self.assertEqual(D.sim64(np.zeros((0, 256), np.float32)).shape, (0, 0))

    def test_assign_same_with_lazy_audio(self):
        if sf is None:
            self.skipTest("אין soundfile")
        p = _wav(16000 * 30, seed=6)
        full, w = _full(p), WV.Wav(p)
        ws = []
        t = 0.0
        while t < 29:
            ws.append({"w": "a.", "s": round(t, 3), "e": round(t + 0.4, 3), "spk": None})
            t += 0.45 + (0.5 if len(ws) % 7 == 0 else 0)

        def emb(x):
            v = np.array([float(np.mean(x)), float(np.std(x)), len(x) / 1e5, 1.0])
            return v / np.linalg.norm(v)
        a = [dict(x) for x in ws]
        b = [dict(x) for x in ws]
        sa = D.assign(a, full, emb)
        sb = D.assign(b, w, emb)
        self.assertEqual(sa, sb)
        self.assertEqual(a, b)
        self.assertEqual(D.voice_gender(a, full), D.voice_gender(b, w))


if __name__ == "__main__":
    unittest.main()

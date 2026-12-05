"""קול מהדיסק לפי חלק (5/12/2026, גל 2 של מנהל העבודות — docs/studio-scheduler-research.md, סעיף 4.2).

עד היום כל שלב כבד (תמלול, דוברים, יישור, CTC) קרא את כל הקול לזיכרון ב־float32 — 3.84MB לדקה, ‏~1GB בסרטון של
4.5 שעות, בכל שלב. ‏`Wav` מתנהג כמו המערך בכל מה שהשלבים עושים איתו (‏`len`, ‏`audio[a:b]`, ‏`audio[::k]`, ‏`audio[i]`),
אבל קורא מהקובץ רק את הטווח שביקשו. הערכים זהים בבייט: libsndfile ממיר כל דגימה בנפרד (int16 → float32 באותו
מקדם), כך שקריאה חלקית אחרי `seek` נותנת בדיוק את מה שהקריאה המלאה נותנת באותם אינדקסים. קול עם כמה ערוצים —
ממוצע לכל שורה, כמו `audio.mean(axis=1)` על המערך המלא.

`np.asarray(wav)` (או קוד שלא הוסב) — קורא הכל, כמו קודם: נכון תמיד, רק בלי החיסכון.
‏`SNB_WAV_LAZY=off` — כל הפונקציות שמשתמשות ב־`load` מקבלות את המערך המלא, כמו עד היום.
"""

from __future__ import annotations

import os
import threading

import numpy as np


class Wav:
    ndim = 1
    dtype = np.dtype(np.float32)

    def __init__(self, path: str):
        import soundfile as sf
        self.path = str(path)
        info = sf.info(self.path)
        self.sr = int(info.samplerate)
        self.n = int(info.frames)
        self.ch = int(info.channels)
        self._f = None
        self._lock = threading.Lock()

    # --- מה שהשלבים עושים עם מערך ---
    def __len__(self) -> int:
        return self.n

    @property
    def shape(self) -> tuple[int]:
        return (self.n,)

    @property
    def size(self) -> int:
        return self.n

    def __getitem__(self, k):
        if isinstance(k, slice):
            a, b, step = k.indices(self.n)
            if step == 1:
                return self.read(a, b)
            if step < 1:
                return np.asarray(self)[k]
            return np.array([self.read(i, i + 1)[0] for i in range(a, b, step)], dtype=np.float32)
        if isinstance(k, (int, np.integer)):
            i = int(k) + (self.n if k < 0 else 0)
            if not 0 <= i < self.n:
                raise IndexError(k)
            return self.read(i, i + 1)[0]
        return np.asarray(self)[k]

    def __array__(self, dtype=None, copy=None):
        x = self.read(0, self.n)
        return x if dtype is None else x.astype(dtype)

    # --- הקריאה ---
    def read(self, a: int, b: int) -> np.ndarray:
        a, b = max(0, int(a)), min(self.n, int(b))
        if b <= a:
            return np.zeros(0, dtype=np.float32)
        with self._lock:
            if self._f is None:
                import soundfile as sf
                self._f = sf.SoundFile(self.path)
            self._f.seek(a)
            x = self._f.read(b - a, dtype="float32", always_2d=False)
        if x.ndim > 1:
            x = x.mean(axis=1)
        return x

    def blocks(self, size: int = 16000 * 60):
        """(התחלה, מערך) — כל הקול בחלקים, לחישובים שעוברים על הכל (סטטיסטיקה)."""
        for a in range(0, self.n, size):
            yield a, self.read(a, a + size)

    def close(self) -> None:
        with self._lock:
            if self._f is not None:
                self._f.close()
                self._f = None

    def __del__(self):
        try:
            self.close()
        except Exception:                # noqa: BLE001
            pass


def lazy_on() -> bool:
    return os.environ.get("SNB_WAV_LAZY", "").lower() not in ("off", "0")


def load(path: str):
    """(audio, sr) — ‏`Wav` (לפי חלק), או המערך המלא כש־SNB_WAV_LAZY=off. ערוצים — ממוצע, כמו קודם."""
    import soundfile as sf
    if lazy_on() and hasattr(sf, "info") and hasattr(sf, "SoundFile"):     # soundfile חלקי (מדומה) — הכל, כמו קודם
        w = Wav(path)
        return w, w.sr
    audio, sr = sf.read(path, dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    return audio, sr

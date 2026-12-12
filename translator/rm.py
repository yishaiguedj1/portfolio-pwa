"""מנהל המשאבים של השרת (6/12/2026, גל 3 של מנהל העבודות — docs/studio-scheduler-research.md, סעיפים 4.1, 4.3–4.5).

העיקרון: עבודה = רצף שלבים. רק **שלב כבד** (פקודת vt כבדה: תמלול, יישור, צריבה…) מחזיק זיכרון, ורק **חלק** שרץ עכשיו
מחזיק את המעבד. הסוכן מריץ כאן שרת קטן על Unix socket (‏`/state/rm.sock` — בתוך הקונטיינר בלבד):
- **שריון לשלב** (`mem`): לפני שלב כבד העבודה מבקשת את השיא הצפוי של *אותו שלב* (נלמד מהשיאים שנמדדו לכל פקודה,
  ‎+15%), ומחזירה אותו בסוף. סכום השריונות ≤ ‏85% מהתקרה (שכבה 1). עבודה שנפלה = החיבור נסגר = השריון חוזר מעצמו.
- **אסימון מעבד** (`cpu`): לפני כל חלק (מנה של תמלול, חלון של יישור, מנה של טביעות קול) תהליך ה־vt מבקש אסימון,
  מריץ את החלק עם **כל** הליבות ומחזיר. כמה עבודות בשלב כבד = סבב, חלק אחר חלק (FIFO = סבב טבעי).
- **בלם במקום PSI** (שכבה 4): דגימה 4 פעמים בשנייה של מה שבאמת תפוס. מעל 85% — לא נותנים שריונות חדשים; מעל 92% —
  עוצרים את השלב הכבד **הצעיר** ביותר (הכי מעט עבודה הולכת לאיבוד) ומחזירים אותו לראש התור.

**כלל האיכות (סעיף 4א, סוג א):** כאן משתנה רק *מתי* — אף פעם לא *מה* מחושב: אותן פקודות, אותם מודלים, אותם תהליכונים.
‏SNB_RM=off (ברירת המחדל) = הכל כמו היום. הסוכן לא זמין / החיבור נפל → העבודה ממשיכה בלי לחכות (כמו היום).

הפרוטוקול — שורת JSON לכל הודעה, חיבור אחד לכל תהליך:
  ← {"op":"mem","mb":0,"k":"align","du":3600,"sl":2}  →  {"q":1,"h":2} (מקום בתור, כמה בשלב כבד) … ואז {"ok":1,"mb":5200}
  ← {"op":"pid","pid":123}                            (תהליך ה־vt של השריון — לבלם)
  ← {"op":"free","rss":4100,"vp":9000,"as":15600}     →  {"ok":1,"pre":0}  (pre=1: השלב נעצר בבלם, לא חריגה שלו; as = התקרה הווירטואלית)
  ← {"op":"cpu"}  →  {"ok":1}      ← {"op":"cpuf"}
  ← {"op":"st"}   →  {"h":2,"w":1,"c":1}
"""
import collections
import json
import os
import re
import signal
import socket
import threading
import time
from pathlib import Path


def on() -> bool:
    """הדגל: SNB_RM=on מדליק. כל ערך אחר (וגם בלי) = כבוי — בדיוק כמו היום."""
    return os.environ.get('SNB_RM', 'off').lower() in ('on', '1')


def fair_on() -> bool:
    """12/12/2026 (גל 4, §4.6 — ההוגנות בתוך השרת): SNB_RM_FAIR=on — מי מקבל שריון: סבב בין משתמשים, ובתוך זה השלב שהכי
    קרוב לסוף (SRPT) עם aging. כבוי (ברירת המחדל) = FIFO עם backfill, כמו בגל 3."""
    return os.environ.get('SNB_RM_FAIR', 'off').lower() in ('on', '1')


SOCK_ENV = 'SNB_RM_SOCK'
UH_RE = re.compile(r'^[0-9a-f]{10}$')  # המשתמש — hash קצר מהשרתון (S.fairUh), לא ה־uid
# כמה עבודה כבדה עוד נשארת אחרי שהשלב מתחיל, לפי הפקודה — חלק מאורך הסרטון (SRPT: הקרוב לכתוביות קודם). תמלול = הכל
# עוד לפניה (תמלול, דוברים, יישור, צריבה); צריבה = כמעט סוף
REM_W = {'asr': 1.0, 'asr-he': 1.0, 'vi-asr': 1.0, 'lang': 0.9, 'speakers': 0.7, 'align': 0.6, 'vi-align': 0.6,
         'ocr': 0.5, 'slides': 0.5, 'vi-screen': 0.5, 'render': 0.2}
FAIR_AGE_K = 2.0                    # כל דקת המתנה = 2 דקות פחות במה שנשאר (aging)
FAIR_OLD_S = 3600.0                 # חיכה שעה לשריון — לפני כולם (לפי הסדר)
N_JOBS = 8                          # כמה עבודות פעילות במקביל כשהמנהל דולק (ההחלטה של המשתמש, 4/12/2026)
BASE_MB = 700                       # בסיס לכל עבודה פעילה (שלב קל: הורדה, Claude, הגהה) — כמו גיליון AI; למדוד
CAP = 0.85                          # סכום השריונות ≤ 85% מהתקרה (שכבה 1)
BRAKE_HI = 0.85                     # שכבה 4: מעל — לא נותנים שריונות חדשים
BRAKE_KILL = 0.92                   # שכבה 4: מעל — עוצרים את השלב הכבד הצעיר ביותר
KILL_GAP_S = 30.0                   # לכל היותר עצירה אחת בכל 30 שנ׳ (הזיכרון משתחרר לאט)
BF_MAX_S = 600.0                    # backfill: שריון קטן עוקף את ראש התור רק כל עוד הראשון מחכה פחות מ־10 דק׳ (aging)
MARGIN = 1.15                       # השיא הנמדד + 15% (ה־sentry של gVisor לא נספר ב־MemAvailable)
LEARN_N = 3                         # מכמה מדידות של פקודה המודל יכול לרדת לקראת מה שנמדד
FLOOR = 0.8                         # ולא מתחת ל־80% מה־prior
DB_N = 160
STAT_N = 60                         # 12/12/2026: כמה שלבים אחרונים נכנסים לשורה במסך השרת (Ledger.stats)
CMD_RE = re.compile(r'^[a-z][a-z0-9-]{0,15}$')
# השיא הצפוי לפי פקודת vt: [קבוע MB, MB לדקה]. נמדד בגל 2 (5/12/2026, הקול לפי חלק — docs §7.2): התמלול (עם הדוברים
# באותה פקודה) ‏3471 ב־60 וב־270 דק׳; היישור (עם ה־CTC באותה פקודה) 4017 ב־60, ‏4485 ב־270. צריבה — כמו ה־prior של rr.
# פקודה שלא נמדדה — שמרני (כמו תרגום שלם). הכל נלמד מהשרת (המעטפת של מה שנמדד), כמו agent.mem_model.
PRIOR = {'asr': (3600, 1), 'align': (4600, 2), 'render': (2400, 0), 'speakers': (1500, 3)}
PRIOR_DEF = (4600, 2)
# הפקודות הכבדות (שלב כבד = שריון). קלות (new, ingest, plan, tr-*, build…) — בלי שריון: נספרות בבסיס
HEAVY = frozenset(('asr', 'asr-he', 'speakers', 'align', 'lang', 'slides', 'ocr', 'vi-asr', 'vi-align', 'vi-screen', 'render'))


def sock_path(state_dir) -> Path:
    return Path(state_dir) / 'rm.sock'


# ---------------------------------------------------------------- הלמידה — השיא של כל פקודה (‏/cache, שורד הפעלה מחדש)
def _db_path() -> Path:
    return Path(os.environ.get('SNB_RM_DB', '/cache/snb-rm.json'))


def db_read() -> list:
    """[פקודה, שניות סרטון, שיא RSS MB, שיא וירטואלי MB] — DB_N האחרונות. מספרים ושמות פקודות בלבד."""
    try:
        d = json.loads(_db_path().read_text(encoding='utf-8'))
        return [x for x in d if isinstance(x, list) and len(x) == 4 and isinstance(x[0], str) and CMD_RE.match(x[0])
                and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in x[1:])][-DB_N:]
    except (OSError, ValueError, TypeError):
        return []


def db_note(cmd: str, dur_s: float, rss: float, vp: float = 0):
    if not (isinstance(cmd, str) and CMD_RE.match(cmd)) or not (isinstance(rss, (int, float)) and 0 < rss < 1e6):
        return
    try:
        p = _db_path()
        p.parent.mkdir(parents=True, exist_ok=True)
        rows = db_read() + [[cmd, round(max(0.0, float(dur_s or 0))), round(rss), round(vp if isinstance(vp, (int, float)) and 0 < vp < 1e7 else 0)]]
        tmp = p.with_suffix('.tmp')
        tmp.write_text(json.dumps(rows[-DB_N:]), encoding='utf-8')
        os.replace(tmp, p)
    except OSError:
        pass


def need_mb(cmd: str, dur_s: float, rows: list | None = None) -> int:
    """השריון לשלב (MB): המעטפת של מה שנמדד לפקודה (כל מדידה מנוכה בשיפוע לפי האורך שלה), ‎+15%. עד LEARN_N מדידות —
    לא מתחת ל־prior; אחר כך עד FLOOR ממנו. אותו מבנה כמו agent.mem_model."""
    a0, b = PRIOR.get(cmd, PRIOR_DEF)
    seen = [x[2] - b * x[1] / 60 for x in (db_read() if rows is None else rows) if x[0] == cmd]
    a = max(max(seen), a0 * FLOOR) if len(seen) >= LEARN_N else max([a0] + seen)
    du = min(max(0.0, float(dur_s or 0)), 86400.0)
    return int(round((a + b * du / 60) * MARGIN))


# ---------------------------------------------------------------- הזיכרון בפועל (ל"בלם")
def _meminfo() -> dict:
    try:
        return {k: int(v.split()[0]) for k, v in (ln.split(':', 1) for ln in Path('/proc/meminfo').read_text().splitlines() if ':' in ln)}
    except (OSError, ValueError, IndexError):
        return {}


def used_ratio(lim_mb: float, mi: dict | None = None) -> float:
    """כמה מהתקרה באמת תפוס: MemTotal − MemAvailable (תחת gVisor ‏MemAvailable = MemFree — זה מה שאפשר לדעת). 0 = לא ידוע."""
    mi = _meminfo() if mi is None else mi
    tot, av = mi.get('MemTotal', 0) / 1024, mi.get('MemAvailable', mi.get('MemFree', 0)) / 1024
    if not (lim_mb > 0 and tot > 0):
        return 0.0
    used = tot - av if tot <= lim_mb * 1.05 else max(0.0, tot - av)   # בלי gVisor התקרה של ה־cgroup קטנה מהמכונה — עדיין מה שתפוס
    return max(0.0, min(1.5, used / lim_mb))


def kill_tree(pid: int):
    """התהליך וכל הצאצאים שלו (ffmpeg של vt) — SIGKILL. עצירה ב"בלם": השלב חוזר מנקודת השמירה של החלק."""
    kids = {}
    for d in Path('/proc').iterdir() if Path('/proc').is_dir() else []:
        if d.name.isdigit():
            try:
                st = (d / 'stat').read_text()
                kids.setdefault(int(st[st.rindex(')') + 2:].split()[1]), []).append(int(d.name))
            except (OSError, ValueError, IndexError):
                continue
    todo, all_ = [pid], []
    while todo:
        x = todo.pop()
        all_.append(x)
        todo.extend(kids.get(x, []))
    for x in reversed(all_):
        try:
            os.kill(x, signal.SIGKILL)
        except OSError:
            pass


# ---------------------------------------------------------------- הספר — מי מחזיק מה, מי מחכה (בלי sockets: נבדק ישירות)
class Ledger:
    """המצב המשותף. כל השיטות תחת self.cv (Condition). cap_fn() = כמה MB מותר לשריונות כולם (שכבה 1, אחרי הבסיסים);
    ratio_fn() = כמה מהתקרה באמת תפוס (שכבה 4)."""

    def __init__(self, cap_fn, ratio_fn=lambda: 0.0, cpu_n: int = 1, now=time.time, fair: bool = False):
        self.cv = threading.Condition()
        self.cap_fn, self.ratio_fn, self.now = cap_fn, ratio_fn, now
        self.mem = {}                  # cid → {'mb', 'k', 'sl', 't', 'pid'}
        self.mq = []                   # [{'cid', 'mb', 'k', 'sl', 't'}] — הסדר = התור
        self.pre = set()               # cid שהשלב שלהם נעצר בבלם (עד free)
        self.cpu_n = max(1, int(cpu_n))
        self.fair = bool(fair)
        self.cpu = []                  # cid שמחזיקים אסימון
        self.cq = []                   # cid שמחכים לאסימון
        self.last_kill = 0.0
        self.kills = 0
        # 12/12/2026 (ההדלקה בשרת): מה שצריך לראות כדי לדעת שהמנהל עובד — במסך השרת (agent.rm_view → hb.rm)
        self.waits = collections.deque(maxlen=STAT_N)    # שניות שכל שריון חיכה בתור
        self.runs = collections.deque(maxlen=STAT_N)     # (פקודה, שריון, שיא RSS, VmPeak, תקרה וירטואלית, חרג) — MB
        self.hot_n = 0                                   # כמה פעמים הזיכרון עלה מעל BRAKE_HI (אין שריונות חדשים)
        self._hot = False

    # --- זיכרון
    def held(self) -> int:
        return sum(x['mb'] for x in self.mem.values())

    def mem_req(self, cid, mb: int, k: str = '', sl: int = 0, front: bool = False, u: str = '', du: float = 0):
        with self.cv:
            self.mem_free(cid, _lock=False)
            r = max(0.0, float(du or 0)) / 60 * REM_W.get(k, 1.0)
            it = {'cid': cid, 'mb': max(1, int(mb)), 'k': k, 'sl': sl, 't': self.now(), 'u': u if isinstance(u, str) else '', 'r': r, 'f': bool(front)}
            if front:
                self.mq.insert(0, it)
            else:
                self.mq.append(it)
            self._grant()

    def _key(self, it, now) -> float:
        w = max(0.0, now - it['t'])
        return -1e9 - w if w >= FAIR_OLD_S else it['r'] - FAIR_AGE_K * w / 60

    def queue(self) -> list:
        """סדר התור. כבוי — כמו שנכנסו (FIFO). דלוק (fair) — מי שנעצר בבלם או חרג (front) ראשון, בסדר שלו; אחריו סבב: המשתמש עם
        הכי מעט שלבים כבדים (מוחזקים + מה שכבר נבחר), ובשוויון / בתוך המשתמש — הכי מעט עבודה כבדה שנשארה פחות aging."""
        if not self.fair or len(self.mq) < 2:
            return list(self.mq)
        now = self.now()
        out = [x for x in self.mq if x.get('f')]
        by = {}
        for x in self.mq:
            if not x.get('f'):
                by.setdefault(x.get('u', ''), []).append(x)
        for l in by.values():
            l.sort(key=lambda x: (self._key(x, now), x['t']))
        busy = {}
        for v in self.mem.values():
            busy[v.get('u', '')] = busy.get(v.get('u', ''), 0) + 1
        for x in out:
            busy[x.get('u', '')] = busy.get(x.get('u', ''), 0) + 1
        while by:
            u = min(by, key=lambda u: (busy.get(u, 0), self._key(by[u][0], now), by[u][0]['t']))
            out.append(by[u].pop(0))
            busy[u] = busy.get(u, 0) + 1
            if not by[u]:
                del by[u]
        return out

    def _grant(self):
        """מעניק לפי הסדר. הראשון — אם נכנס (או שאף אחד לא מחזיק: שריון גדול מהתקרה לא מחכה לנצח); אחריו backfill — רק מה
        שנכנס, וכל עוד הראשון מחכה פחות מ־BF_MAX_S (אחר כך — לפי הסדר בלבד, כדי שהגדול לא יורעב)."""
        if not self.mq:
            return
        hot = self.ratio_fn() >= BRAKE_HI
        cap, used, now = self.cap_fn(), self.held(), self.now()
        out = []
        for i, it in enumerate(self.queue()):
            fits = used + it['mb'] <= cap and not hot
            alone = not self.mem and not out and i == 0
            if fits or alone:
                out.append(it)
                used += it['mb']
                continue
            if i == 0 and now - it['t'] >= BF_MAX_S:
                break                                    # הראשון חיכה מספיק — אף אחד לא עוקף אותו
            if i == 0:
                continue
        for it in out:
            self.mq.remove(it)
            self.waits.append(max(0.0, now - it['t']))
            self.mem[it['cid']] = {'mb': it['mb'], 'k': it['k'], 'sl': it['sl'], 't': now, 'pid': 0, 'u': it.get('u', '')}
        if out:
            self.cv.notify_all()

    def mem_pos(self, cid):
        """None = מוענק; אחרת המקום בתור (1 = הבא)."""
        if cid in self.mem:
            return None
        for i, it in enumerate(self.queue()):
            if it['cid'] == cid:
                return i + 1
        return 0

    def mem_pid(self, cid, pid: int):
        with self.cv:
            if cid in self.mem and isinstance(pid, int) and pid > 1:
                self.mem[cid]['pid'] = pid

    def mem_free(self, cid, _lock: bool = True) -> bool:
        """משחרר (גם יציאה מהתור). מחזיר אם השלב נעצר בבלם."""
        def go():
            self.mem.pop(cid, None)
            self.mq = [x for x in self.mq if x['cid'] != cid]
            was = cid in self.pre
            self.pre.discard(cid)
            self._grant()
            return was
        if not _lock:
            return go()
        with self.cv:
            return go()

    def heavy(self) -> int:
        return len(self.mem)

    # --- מעבד
    def cpu_req(self, cid):
        with self.cv:
            if cid in self.cpu or cid in self.cq:
                return
            self.cq.append(cid)
            self._cpu_grant()

    def _cpu_grant(self):
        while self.cq and len(self.cpu) < self.cpu_n:
            self.cpu.append(self.cq.pop(0))
            self.cv.notify_all()

    def cpu_free(self, cid):
        with self.cv:
            if cid in self.cpu:
                self.cpu.remove(cid)
            self.cq = [x for x in self.cq if x != cid]
            self._cpu_grant()

    def drop(self, cid):
        """החיבור נסגר (התהליך מת / סיים) — כל מה שהחזיק חוזר."""
        with self.cv:
            self.mem_free(cid, _lock=False)
            if cid in self.cpu:
                self.cpu.remove(cid)
            self.cq = [x for x in self.cq if x != cid]
            self._cpu_grant()
            self.cv.notify_all()

    # --- הבלם (שכבה 4)
    def brake(self, kill=kill_tree) -> int:
        """נקרא מהדוגם. מעל BRAKE_KILL ויש לפחות שני שלבים כבדים — עוצרים את הצעיר (pid ידוע), מחזירים אותו לראש התור.
        מחזיר את ה־pid שנעצר (0 = כלום); השריון שלו חוזר מיד. כששלב אחד לבד — לא עוצרים: אין למי לפנות מקום, והוא היה חוזר לאותו מצב."""
        with self.cv:
            r = self.ratio_fn()
            if r >= BRAKE_HI and not self._hot:
                self.hot_n += 1
            self._hot = r >= BRAKE_HI
            if r < BRAKE_KILL or len(self.mem) < 2 or self.now() - self.last_kill < KILL_GAP_S:
                if r < BRAKE_HI:
                    self._grant()                        # ירד מתחת לסף — מי שחיכה לבלם נכנס
                return 0
            cand = [(v['t'], c) for c, v in self.mem.items() if v['pid'] > 1]
            if not cand:
                return 0
            _, cid = max(cand)
            v = self.mem.pop(cid)
            self.pre.add(cid)                            # הניסיון החוזר (job.vt) מבקש שוב עם front — לראש התור
            self.last_kill, self.kills = self.now(), self.kills + 1
        kill(v['pid'])
        return v['pid']

    def view(self) -> dict:
        with self.cv:
            return {'h': len(self.mem), 'w': len(self.mq), 'c': len(self.cq), 'mb': self.held(), 'cap': int(self.cap_fn()), 'kl': self.kills,
                    'fr': 1 if self.fair else 0}

    def note_run(self, k: str, mb, rss, vp, asl, bad: bool = False):
        num = lambda x: float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) and 0 <= x < 1e7 else 0.0  # noqa: E731
        with self.cv:
            self.runs.append((k if isinstance(k, str) and CMD_RE.match(k) else '', num(mb), num(rss), num(vp), num(asl), bool(bad)))

    def stats(self) -> dict:
        """view ועוד: hn — כמה פעמים נדלק הבלם (מעל 85%), wn/wx/wa — כמה שריונות חיכו לפחות 5 שנ׳, המרבי והממוצע (שנ׳),
        n — כמה שלבים נמדדו, pr/prk — השיא מול השריון (%) והפקודה, pv/pvk — VmPeak מול התקרה הווירטואלית (%) והפקודה,
        bd — כמה שלבים חרגו. מספרים וקודי פקודה בלבד."""
        with self.cv:
            v = self.view()
            v['hn'] = self.hot_n
            ws = [w for w in self.waits if w >= 5]
            v['wn'], v['wx'], v['wa'] = len(ws), round(max(ws)) if ws else 0, round(sum(ws) / len(ws)) if ws else 0
            runs = list(self.runs)
        v['n'] = len(runs)
        v['bd'] = sum(1 for r in runs if r[5])
        for key, a, b in (('pr', 2, 1), ('pv', 3, 4)):
            ok = [r for r in runs if r[a] > 0 and r[b] > 0]
            if ok:
                w = max(ok, key=lambda r: r[a] / r[b])
                v[key], v[key + 'k'] = round(100 * w[a] / w[b]), w[0]
        return v


class Lines:
    """שורות מ־socket עם מאגר משלו (SocketIO של makefile מסרב לקרוא שוב אחרי timeout אחד). None = נסגר."""

    def __init__(self, s):
        self.s, self.buf = s, b''

    def line(self):
        while b'\n' not in self.buf:
            ch = self.s.recv(4096)
            if not ch:
                return None
            self.buf += ch
            if len(self.buf) > 65536:
                return None
        ln, self.buf = self.buf.split(b'\n', 1)
        return ln


def alive(c) -> bool:
    """הצד השני עוד מחובר? (מי שמחכה בתור ומת — החיבור נסגר; בלי הבדיקה הוא היה נשאר בראש התור וחוסם את כולם)"""
    try:
        return c.recv(1, socket.MSG_PEEK | socket.MSG_DONTWAIT) != b''
    except BlockingIOError:
        return True
    except OSError:
        return False


# ---------------------------------------------------------------- השרת (בסוכן)
class Server:
    """שרת על Unix socket — חוט לכל חיבור (לכל היותר כמה עשרות: עבודה + vt לכל משבצת). מחיקה של קובץ ה־socket
    הקודם בעלייה; הרשאות 600 (רק המשתמש של העובד)."""

    def __init__(self, path, ledger: Ledger, need=need_mb, note=db_note, tick: float = 0.25):
        self.path, self.lg, self.need, self.note, self.tick = Path(path), ledger, need, note, tick
        self.stop_ev = threading.Event()
        self.sock = None
        self._n = 0

    def start(self):
        try:
            self.path.unlink()
        except OSError:
            pass
        self.path.parent.mkdir(parents=True, exist_ok=True)
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.bind(str(self.path))
        os.chmod(self.path, 0o600)
        s.listen(64)
        s.settimeout(0.5)
        self.sock = s
        threading.Thread(target=self._accept, daemon=True, name='rm-accept').start()
        threading.Thread(target=self._sample, daemon=True, name='rm-brake').start()
        return self

    def close(self):
        self.stop_ev.set()
        try:
            self.sock.close()
        except (OSError, AttributeError):
            pass
        try:
            self.path.unlink()
        except OSError:
            pass

    def _sample(self):
        while not self.stop_ev.wait(self.tick):
            try:
                pid = self.lg.brake()
                if pid:
                    print('· מנהל המשאבים: הזיכרון מעל ' + str(int(BRAKE_KILL * 100)) + '% — השלב הכבד הצעיר נעצר וחוזר לראש התור', flush=True)
            except Exception:     # noqa: BLE001 — הבלם לא מפיל את הסוכן
                continue

    def _accept(self):
        while not self.stop_ev.is_set():
            try:
                c, _ = self.sock.accept()
            except socket.timeout:
                continue
            except OSError:
                return
            self._n += 1
            threading.Thread(target=self._conn, args=(c, self._n), daemon=True, name='rm-c').start()

    def _conn(self, c, cid):
        c.settimeout(None)
        rd = Lines(c)
        cur = {}                                         # השריון הפתוח של החיבור: פקודה ואורך — ללמידה

        def send(d):
            c.sendall((json.dumps(d) + '\n').encode())

        try:
            while True:
                raw = rd.line()
                if raw is None:
                    break
                try:
                    m = json.loads(raw.decode('utf-8', 'replace'))
                except ValueError:
                    continue
                op = m.get('op') if isinstance(m, dict) else None
                if op == 'mem':
                    k = m.get('k') if isinstance(m.get('k'), str) and CMD_RE.match(m.get('k')) else ''
                    du = m.get('du') if isinstance(m.get('du'), (int, float)) and not isinstance(m.get('du'), bool) else 0
                    mb = m.get('mb') if isinstance(m.get('mb'), (int, float)) and not isinstance(m.get('mb'), bool) and m.get('mb') > 0 else 0
                    sl = m.get('sl') if isinstance(m.get('sl'), int) else 0
                    u = m.get('u') if isinstance(m.get('u'), str) and UH_RE.match(m.get('u')) else ''
                    mb = int(max(mb, self.need(k, du)))      # mb מהעבודה = מינימום (ניסיון חוזר: כפול)
                    cur = {'k': k, 'du': du, 'mb': mb}
                    self.lg.mem_req(cid, mb, k, sl, front=bool(m.get('front')), u=u, du=du)
                    last = None
                    while True:
                        with self.lg.cv:
                            self.lg._grant()             # הבלם ירד / התקרה השתנתה (עבודה נכנסה או יצאה)
                            pos = self.lg.mem_pos(cid)
                            st = (pos, self.lg.heavy())
                            if pos is not None and st == last:
                                self.lg.cv.wait(2.0)
                                pos = self.lg.mem_pos(cid)
                                st = (pos, self.lg.heavy())
                        if pos is None or self.stop_ev.is_set() or not alive(c):
                            break
                        if st != last:
                            send({'q': pos, 'h': st[1]})
                            last = st
                    if not alive(c):
                        break
                    send({'ok': 1, 'mb': mb, 'h': self.lg.heavy()})
                elif op == 'pid':
                    self.lg.mem_pid(cid, m.get('pid') if isinstance(m.get('pid'), int) else 0)
                elif op == 'free':
                    pre = self.lg.mem_free(cid)
                    rss = m.get('rss')
                    if cur and not pre:
                        self.lg.note_run(cur['k'], cur['mb'], rss, m.get('vp'), m.get('as'), bool(m.get('bad')))
                    if cur and not pre and isinstance(rss, (int, float)) and not isinstance(rss, bool) and rss > 0 and not m.get('bad'):
                        self.note(cur['k'], cur['du'], rss, m.get('vp') or 0)
                    cur = {}
                    send({'ok': 1, 'pre': 1 if pre else 0})
                elif op == 'cpu':
                    self.lg.cpu_req(cid)
                    while True:
                        with self.lg.cv:
                            if cid not in self.lg.cpu:
                                self.lg.cv.wait(2.0)
                            got = cid in self.lg.cpu
                        if got or self.stop_ev.is_set() or not alive(c):
                            break
                    if not alive(c):
                        break
                    send({'ok': 1})
                elif op == 'cpuf':
                    self.lg.cpu_free(cid)
                elif op == 'st':
                    send(self.lg.view())
        except OSError:
            pass
        finally:
            self.lg.drop(cid)
            try:
                c.close()
            except OSError:
                pass


# ---------------------------------------------------------------- הלקוח (העבודה — job.py)
class Client:
    """חיבור אחד לשלב כבד. כל תקלה = None/False: העבודה ממשיכה כמו היום (בלי לחכות)."""

    def __init__(self, path=None, timeout: float = 5.0):
        p = path or os.environ.get(SOCK_ENV, '')
        self.s = self.rd = None
        self.h = 0
        if not p:
            return
        try:
            s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            s.settimeout(timeout)
            s.connect(str(p))
            self.s, self.rd = s, Lines(s)
        except OSError:
            try:
                s.close()
            except (OSError, UnboundLocalError):
                pass
            self.s = self.rd = None

    @property
    def ok(self) -> bool:
        return self.s is not None

    def _send(self, d) -> bool:
        try:
            self.s.settimeout(10.0)
            self.s.sendall((json.dumps(d) + '\n').encode())
            return True
        except (OSError, AttributeError, ValueError):
            self.close()
            return False

    def _recv(self, timeout: float | None = None):
        try:
            self.s.settimeout(timeout)
            ln = self.rd.line()
            if ln is None:
                self.close()
                return None
            return json.loads(ln.decode('utf-8', 'replace'))
        except socket.timeout:
            return 'tmo'
        except (OSError, AttributeError, ValueError):
            self.close()
            return None

    def mem(self, k: str, du: float, mb: int = 0, sl: int = 0, front: bool = False, on_wait=None, beat: float = 60.0, u: str = ''):
        """מחכה לשריון. on_wait(מקום, כמה בשלב כבד) — כשהמקום משתנה, ולפחות כל beat שניות (כדי שהעבודה תמשיך לדווח
        לשרתון: STALE_MS). מחזיר את השריון (MB), או 0 — אין מנהל / החיבור נפל (ממשיכים בלי לחכות)."""
        if not self.ok or not self._send({'op': 'mem', 'k': k, 'du': du, 'mb': mb, 'sl': sl, 'front': front, 'u': u}):
            return 0
        last = (0, 0)
        while True:
            r = self._recv(beat)
            if r == 'tmo':
                if on_wait:
                    on_wait(*last)
                continue
            if not isinstance(r, dict):
                return 0
            if r.get('ok'):
                self.h = r.get('h') or 0
                return int(r.get('mb') or 0)
            if 'q' in r:
                last = (int(r.get('q') or 0), int(r.get('h') or 0))
                if on_wait:
                    on_wait(*last)

    def pid(self, pid: int):
        if self.ok:
            self._send({'op': 'pid', 'pid': int(pid)})

    def free(self, rss: float = 0, vp: float = 0, bad: bool = False, asl: int = 0) -> bool:
        """משחרר. מחזיר True אם השלב נעצר בבלם (ולא נכשל בעצמו). asl = התקרה הווירטואלית שהוצבה (MB) — למסך השרת."""
        if not self.ok or not self._send({'op': 'free', 'rss': rss, 'vp': vp, 'bad': bad, 'as': asl}):
            return False
        r = self._recv(10.0)
        return isinstance(r, dict) and r.get('pre') == 1

    def close(self):
        try:
            self.s.close()
        except (OSError, AttributeError):
            pass
        self.s = self.rd = None


def status(path=None) -> dict:
    """{h: בשלב כבד, w: מחכים לשריון, c: מחכים לאסימון} — חיבור קצר. {} = אין מנהל."""
    c = Client(path, timeout=2.0)
    if not c.ok or not c._send({'op': 'st'}):
        c.close()
        return {}
    r = c._recv(2.0)
    c.close()
    return r if isinstance(r, dict) else {}

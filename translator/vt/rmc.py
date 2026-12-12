"""אסימון מעבד לכל חלק (6/12/2026, גל 3 של מנהל העבודות — docs/studio-scheduler-research.md, סעיף 4.3).

לפני כל חלק (מנה של תמלול, חלון של יישור, מנה של טביעות קול) — `with cpu():`. הסוכן (translator/rm.py) נותן את האסימון
בסבב בין העבודות שבשלב כבד; החלק רץ עם **כל** הליבות כמו היום (מספר התהליכונים לא משתנה — סעיף 4א). בלי SNB_RM_SOCK
(המנהל כבוי, הרצה מקומית, הטלפון) או כשהחיבור נופל — לא מחכים לשום דבר, בדיוק כמו קודם. משנה רק *מתי* החלק רץ.
הפרוטוקול = rm.Server: {"op":"cpu"} → {"ok":1}, ואז {"op":"cpuf"}.
"""
import json
import os
import socket
import threading
from contextlib import contextmanager

_L = threading.RLock()
_st = {'s': None, 'dead': False, 'depth': 0, 'buf': b''}


def _conn():
    if _st['s'] is not None or _st['dead']:
        return _st['s']
    p = os.environ.get('SNB_RM_SOCK', '')
    if not p:
        _st['dead'] = True
        return None
    try:
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.settimeout(10.0)
        s.connect(p)
        s.settimeout(None)
        _st['s'] = s
    except OSError:
        _st['dead'] = True
    return _st['s']


def _drop():
    try:
        _st['s'].close()
    except (OSError, AttributeError):
        pass
    _st['s'], _st['dead'] = None, True


def _ask() -> None:
    s = _conn()
    if s is None:
        return
    try:
        s.sendall(b'{"op":"cpu"}\n')
        while b'\n' not in _st['buf']:
            ch = s.recv(4096)
            if not ch:
                raise OSError('closed')
            _st['buf'] += ch
        ln, _st['buf'] = _st['buf'].split(b'\n', 1)
        if not json.loads(ln.decode('utf-8', 'replace')).get('ok'):
            raise OSError('bad')
    except (OSError, ValueError, AttributeError):
        _drop()                                          # המנהל לא זמין — ממשיכים בלי אסימון (כמו היום)


def _give() -> None:
    s = _st['s']
    if s is None:
        return
    try:
        s.sendall(b'{"op":"cpuf"}\n')
    except OSError:
        _drop()


@contextmanager
def cpu():
    """חלק אחד עם האסימון. מקונן (באותו תהליך) — אסימון אחד; תהליכונים באותו תהליך — אחד אחרי השני."""
    with _L:
        if _st['depth'] == 0:
            _ask()
        _st['depth'] += 1
        try:
            yield
        finally:
            _st['depth'] -= 1
            if _st['depth'] == 0:
                _give()

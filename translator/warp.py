"""10/12/2026 (בקשת המשתמש: "פיתרון חינמי קבוע, ללא מגבלה של תעבורה"): המסלול החינמי ליוטיוב בשרת — מנהרת
Cloudflare WARP בתוך הקונטיינר של העובד. WARP בחינם בלי מכסת תעבורה, והיציאה שלו היא לא הכתובת של Hetzner.

למה: יוטיוב חוסם כתובות של חוות שרתים (גם Hetzner) עוד לפני שהוא בודק עוגיות — החשבון הייעודי וה־PO token רק דוחים את
החסימה. נמדד בפרויקט פתוח (30/11/2026, אותו שרת ואותה דקה): יציאת ה־IPv4 של WARP — 0 מתוך 3, יציאת ה־IPv6 — 4 מתוך 4.
לכן ברירת המחדל היא היציאה ב־IPv6, והחלופה ב־IPv4; מה שעובד נבחר בבדיקת הבריאות (fetchurl.py yt-canary), לא מראש.

איך (שני כלים בקוד פתוח, נבנים מהמקור בגרסה נעולה ב־infra/worker/Dockerfile):
  • wgcf (MIT) — רושם "מכשיר" WARP חינמי: מפתח WireGuard שנוצר כאן. החשבון והפרופיל נשמרים ב־/cache/yt/warp
    (התיקייה 0700, הקבצים 0600) ולא יוצאים מהשרת, לא נשלחים לשרתון ולא מודפסים. wgcf מחקה את טביעת ה־TLS של האפליקציה
    (מ־9/2026 Cloudflare דוחה לקוחות אחרים) — לכן הוא ולא קוד משלנו.
  • wireproxy (ISC) — WireGuard במרחב המשתמש: בלי TUN ובלי הרשאות (מתאים ל־gVisor, ל־cap_drop ALL ולמשתמש 10001).
    מקשיב רק ב־127.0.0.1 כפרוקסי HTTP — רק תהליכים בתוך הקונטיינר מגיעים אליו (גם ffmpeg יודע לעבור בו).
fetchurl שולח דרכו רק קישורי יוטיוב — גם החילוץ וגם ההורדה (כתובות הווידאו קשורות לכתובת שביקשה אותן).

המצבים: '6' (יציאה ב־IPv6) ו־'4'. נכשלו שניהם באותה זהות → רישום חדש (זהות וכתובת יציאה אחרות), לכל היותר פעם
ב־REREG_S. המנהרה לא עלתה → פורט אחר של WARP בפעם הבאה (EP_PORTS). warp.url נכתב רק כשהמנהרה עלתה ונבדקה.
"""
from __future__ import annotations

import os
import re
import signal
import subprocess
import time
import urllib.request
from pathlib import Path

BIN = Path(os.environ.get('SNB_WARP_BIN', '/opt/warp'))
PORT = int(os.environ.get('SNB_WARP_PORT', '40080'))
REREG_S = float(os.environ.get('SNB_WARP_REREG_S', str(6 * 3600)))
REG_FAIL_S = float(os.environ.get('SNB_WARP_REG_FAIL_S', '3600'))
UP_S = int(os.environ.get('SNB_WARP_UP_S', '20'))
MODES = ('6', '4')
EP_PORTS = ('2408', '500', '1701', '4500')     # הפורטים שבהם WARP מקבל WireGuard — כשאחד חסום בדרך
TRACE = 'https://www.cloudflare.com/cdn-cgi/trace'

KEY_RE = re.compile(r'^[A-Za-z0-9+/]{43}=$')
A4_RE = re.compile(r'^\d{1,3}(?:\.\d{1,3}){3}/32$')
A6_RE = re.compile(r'^[0-9A-Fa-f:]{2,39}/128$')
EP_RE = re.compile(r'^(?:\[[0-9A-Fa-f:]+\]|[A-Za-z0-9.-]{1,253}):\d{1,5}$')


def parse_profile(text: str):
    """הפרופיל של wgcf → {priv, pub, ep, v4, v6}, או None כשמשהו חסר או לא בצורה הצפויה (לא כותבים קונפיגורציה
    משדות שלא נבדקו)"""
    sec, kv = '', {}
    for line in str(text or '').splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        m = re.match(r'^\[(\w+)\]$', line)
        if m:
            sec = m.group(1).lower()
        elif '=' in line:
            k, v = line.split('=', 1)
            kv[sec + '.' + k.strip().lower()] = v.strip()
    addrs = [a.strip() for a in kv.get('interface.address', '').split(',') if a.strip()]
    v4 = [a for a in addrs if A4_RE.match(a)]
    v6 = [a for a in addrs if A6_RE.match(a)]
    p = {'priv': kv.get('interface.privatekey', ''), 'pub': kv.get('peer.publickey', ''), 'ep': kv.get('peer.endpoint', '')}
    if not (KEY_RE.match(p['priv']) and KEY_RE.match(p['pub']) and EP_RE.match(p['ep']) and v4 and v6):
        return None
    p.update(v4=v4[0], v6=v6[0])
    return p


def endpoint(ep: str, k: int) -> str:
    """הפורט ה־k ברשימה (0 — כמו בפרופיל)"""
    if k <= 0:
        return ep
    return ep.rsplit(':', 1)[0] + ':' + EP_PORTS[k % len(EP_PORTS)]


def config(p: dict, mode: str, port: int = PORT, k: int = 0) -> str:
    """הקונפיגורציה של wireproxy. ResolveStrategy קובע את משפחת היציאה (השם נפתר בתוך המנהרה, אצל 1.1.1.1)"""
    dns = '2606:4700:4700::1111, 1.1.1.1' if mode == '6' else '1.1.1.1, 2606:4700:4700::1111'
    return ('[Interface]\nPrivateKey = %s\nAddress = %s, %s\nDNS = %s\nMTU = 1280\n\n'
            '[Peer]\nPublicKey = %s\nAllowedIPs = 0.0.0.0/0, ::/0\nEndpoint = %s\nPersistentKeepalive = 25\n\n'
            '[Resolve]\nResolveStrategy = %s\n\n'
            '[http]\nBindAddress = 127.0.0.1:%d\n') % (p['priv'], p['v4'], p['v6'], dns, p['pub'], endpoint(p['ep'], k),
                                                       'ipv6' if mode == '6' else 'ipv4', port)


def parse_trace(text: str) -> str:
    """cdn-cgi/trace → '6' / '4' כשהבקשה יצאה דרך WARP (warp=on/plus), אחרת ''. הכתובת עצמה לא נשמרת ולא מודפסת"""
    kv = dict(x.split('=', 1) for x in str(text or '').splitlines() if '=' in x)
    if kv.get('warp') not in ('on', 'plus'):
        return ''
    ip = kv.get('ip', '')
    return '6' if ':' in ip else '4' if ip.count('.') == 3 else ''


def _trace(url: str) -> str:
    try:
        op = urllib.request.build_opener(urllib.request.ProxyHandler({'http': url, 'https': url}))
        with op.open(TRACE, timeout=10) as r:
            return parse_trace(r.read(4096).decode('utf-8', 'replace'))
    except (OSError, ValueError):
        return ''


def _write(path: Path, text: str):
    tmp = path.with_name('.' + path.name + '.' + str(os.getpid()))
    fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w') as fh:
        fh.write(text)
    os.replace(str(tmp), str(path))


class Warp:
    """המנהרה של הסוכן: tick() בכל סבב של חוט יוטיוב (מפעיל / מכבה / מרים מחדש), rotate() אחרי שבדיקת הבריאות נכשלה
    דרך WARP (המצב הבא / רישום חדש), good() אחרי הצלחה. run/popen/trace/sleep/now — להזרקה בבדיקות."""

    def __init__(self, yt_dir: Path, run=subprocess.run, popen=subprocess.Popen, trace=_trace, sleep=time.sleep,
                 now=time.time, log=print):
        self.root = Path(yt_dir)
        self.d = self.root / 'warp'
        self.acc, self.prof, self.conf = self.d / 'wgcf-account.toml', self.d / 'wgcf-profile.conf', self.d / 'wp.conf'
        self.url_file = self.root / 'warp.url'
        self.run, self.popen, self.trace, self.sleep, self.now, self.log = run, popen, trace, sleep, now, log
        self.p = None
        self.k = 0                    # הפורט (EP_PORTS)
        self.tried = set()            # המצבים שנכשלו בזהות הנוכחית
        self.reg_fail = None          # מתי נכשל הרישום האחרון (None — לא נכשל)
        try:
            m = (self.d / 'mode').read_text().strip()
        except OSError:
            m = ''
        self.mode = m if m in MODES else MODES[0]
        try:
            self.reg_at = float((self.d / 'reg').read_text().strip() or 0)
        except (OSError, ValueError):
            self.reg_at = 0.0

    def url(self) -> str:
        return 'http://127.0.0.1:%d' % PORT

    def available(self) -> bool:
        return (BIN / 'wgcf').is_file() and (BIN / 'wireproxy').is_file()

    def profile(self):
        try:
            return parse_profile(self.prof.read_text())
        except OSError:
            return None

    def up(self) -> bool:
        return self.p is not None and self.p.poll() is None and self.url_file.is_file()

    def _dir(self):
        self.d.mkdir(parents=True, exist_ok=True)
        os.chmod(self.d, 0o700)

    def register(self) -> bool:
        """זהות חדשה (החשבון והפרופיל הקודמים נמחקים). כשל → לא מנסים שוב לפני REG_FAIL_S. הפלט של wgcf (מזהה המכשיר,
        המפתח) לא מודפס — רק קוד היציאה"""
        if self.reg_fail is not None and self.now() - self.reg_fail < REG_FAIL_S:
            return False
        self.stop()
        self._dir()
        for f in (self.acc, self.prof):
            if f.exists():
                f.unlink()
        env = {'HOME': str(self.d), 'PATH': '/usr/bin:/bin'}
        wg = str(BIN / 'wgcf')
        why = ''
        try:
            r = self.run([wg, '--config', str(self.acc), 'register', '--accept-tos'], cwd=str(self.d), env=env,
                         capture_output=True, text=True, timeout=90)
            if r.returncode == 0:
                r = self.run([wg, '--config', str(self.acc), 'generate', '--profile', str(self.prof)], cwd=str(self.d),
                             env=env, capture_output=True, text=True, timeout=90)
            why = '' if r.returncode == 0 else 'קוד ' + str(r.returncode)
        except subprocess.TimeoutExpired:
            why = 'זמן'
        except OSError:
            why = 'הכלי חסר'
        for f in (self.acc, self.prof):
            if f.exists():
                os.chmod(f, 0o600)
        if why or not self.profile():
            self.reg_fail = self.now()
            self.log('· WARP: הרישום נכשל (' + (why or 'פרופיל לא תקין') + ')', flush=True)
            return False
        self.reg_at, self.tried, self.k, self.reg_fail = self.now(), set(), 0, None
        (self.d / 'reg').write_text(str(int(self.reg_at)))
        self.log('· WARP: נרשם מכשיר חדש', flush=True)
        return True

    def _orphan(self):
        """wireproxy שנשאר מסוכן קודם באותו קונטיינר מחזיק את הפורט (ומתחזה למנהרה החדשה בבדיקה) — עוצרים אותו לפי
        קובץ ה־pid, רק אם זה באמת wireproxy"""
        try:
            pid = int((self.d / 'pid').read_text().strip())
            with open('/proc/%d/cmdline' % pid, 'rb') as fh:
                if b'wireproxy' in fh.read():
                    os.kill(pid, signal.SIGTERM)
                    self.sleep(1)
        except (OSError, ValueError):
            pass

    def stop(self):
        if self.url_file.exists():
            try:
                self.url_file.unlink()
            except OSError:
                pass
        p, self.p = self.p, None
        if p is not None and p.poll() is None:
            p.terminate()
            try:
                p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                p.kill()

    def start(self, mode: str) -> bool:
        """מרים את wireproxy במצב mode ובודק דרכו (cdn-cgi/trace) שהבקשה יוצאת דרך WARP ובמשפחה הנכונה. רק אז warp.url"""
        self.stop()
        p = self.profile()
        if not p:
            return False
        self._dir()
        self.mode = mode
        (self.d / 'mode').write_text(mode)
        _write(self.conf, config(p, mode, PORT, self.k))
        self._orphan()
        try:
            self.p = self.popen([str(BIN / 'wireproxy'), '-s', '-c', str(self.conf)], stdin=subprocess.DEVNULL,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            (self.d / 'pid').write_text(str(self.p.pid))
        except OSError:
            self.p = None
            return False
        fam = ''
        for _ in range(UP_S):
            if self.p.poll() is not None:
                break
            fam = self.trace(self.url())
            if fam:
                break
            self.sleep(1)
        if fam != mode:
            self.log('· WARP: המנהרה לא עלתה (' + ('יציאה ב־IPv' + fam if fam else 'אין תשובה') + ', מצב ' + mode +
                     ', פורט ' + endpoint(p['ep'], self.k).rsplit(':', 1)[1] + ')', flush=True)
            self.stop()
            if not fam:
                self.k = (self.k + 1) % len(EP_PORTS)
            return False
        _write(self.url_file, self.url() + '\n')
        self.log('· WARP: המנהרה עלתה (יציאה ב־IPv' + mode + ')', flush=True)
        return True

    def tick(self, enabled: bool) -> bool:
        """סבב: כבוי / אין כלים → עוצרים. אחרת מוודאים זהות ותהליך חי. → האם המסלול זמין עכשיו"""
        if not enabled or not self.available():
            if self.p is not None or self.url_file.exists():
                self.stop()
                self.log('· WARP: כבוי', flush=True)
            return False
        if self.up():
            return True
        if self.p is not None:
            self.log('· WARP: התהליך נעצר — מרים מחדש', flush=True)
        if not self.profile() and not self.register():
            self.stop()
            return False
        return self.start(self.mode)

    def rotate(self) -> bool:
        """בדיקת הבריאות נכשלה דרך WARP → המצב הבא שלא נוסה בזהות הזו; נוסו כולם → רישום חדש (לא לפני REREG_S מהקודם).
        → האם יש עכשיו תצורה חדשה שעלתה ושווה לבדוק"""
        self.tried.add(self.mode)
        for m in MODES:
            if m not in self.tried:
                if self.start(m):
                    return True
                self.tried.add(m)
        if self.now() - self.reg_at >= REREG_S and self.register():
            return self.start(MODES[0])
        return False

    def good(self):
        self.tried = set()

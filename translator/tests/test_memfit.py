"""17/11/2026: mem_fit — גם כשאין מקום לעוד עבודה הסוכן שואל את השרתון (mb=0, ובלחץ זיכרון ps=1), כדי שהשרתון ירשום
על הראשונה בתור למה היא מחכה (qw). רק כשתקרת הזיכרון לא ידועה — None (לא שואלים).
הרצה: python3 -m unittest tests.test_memfit   (מתוך translator/)"""
import unittest
import sys
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import agent  # noqa: E402


class Slot:
    def __init__(self, need, peak):
        self.need, self.peak = need, peak
        self.lt, self.rss = 0, peak
        self.kind, self.dur, self.t0, self.state = 'vi', 4200, 0, Path('/nonexistent')

    def reserved(self):
        return max(self.need, self.peak * agent.MEM_MARGIN)


class TailSlot(Slot):
    """4/12/2026 (גל 1): עבודה בזנב (lt) — השריון = הזנב (הצריבה עוד לפניה), היא תופסת עכשיו מעט, והשיא (היישור) כבר עבר"""
    def __init__(self, lt, rss, peak):
        super().__init__(lt, peak)
        self.lt, self.rss = lt, rss

    def reserved(self):
        return max(self.lt, self.rss * agent.MEM_MARGIN)


def fit(lim, avail, psi, slots):
    with mock.patch.object(agent, 'mem_limit_mb', return_value=lim), mock.patch.object(agent, 'mem_pressure', return_value=psi), \
            mock.patch.object(agent, '_meminfo', return_value={'MemAvailable': avail * 1024}), \
            mock.patch.object(agent, 'mem_samples', return_value=[]), mock.patch.object(agent, 'perf_dmax', return_value=None):
        return agent.mem_fit(slots)


class MemFit(unittest.TestCase):
    def test_room(self):
        f = fit(20224, 15000, 0.0, {1: Slot(6800, 3000)})
        self.assertGreater(f['mb'], 5000)
        self.assertNotIn('ps', f)

    def test_full_still_asks_with_zero(self):
        f = fit(20224, 15000, 0.0, {1: Slot(9000, 3000), 2: Slot(8500, 3000)})
        self.assertEqual(f['mb'], 0)
        self.assertIn('a', f)                       # המודל נשלח — השרתון מחשב כמה העבודה צריכה

    def test_pressure(self):
        f = fit(20224, 15000, agent.PSI_MAX + 1, {1: Slot(6800, 3000)})
        self.assertEqual((f['mb'], f.get('ps')), (0, 1))

    def test_tail_growth_counts(self):
        # 4/12/2026 (גל 1): תופסת 1GB, השריון 4GB, השיא שעבר 9GB. מה שעוד יגדל = 4000 − 1000 (לא max(0, 4000 − 9000)) —
        # אחרת הצריבה שעוד לפניה נספרת כזיכרון פנוי. התקרה 30000 → מרווח 3000
        f = fit(30000, 12000, 0.0, {1: TailSlot(4000, 1000, 9000)})
        self.assertEqual(f['mb'], 12000 - 3000 - 3000)
        f = fit(30000, 12000, 0.0, {1: Slot(4000, 3000)})
        self.assertEqual(f['mb'], 12000 - 3000 - (4000 - 3000), 'לפני הזנב — כמו עד היום (מול השיא)')

    def test_mem_probe(self):
        """4/12/2026 (גל 1): בדיקת הסביבה — PSI, ‏memory.stat, ‏RLIMIT_AS (בתהליך בן), מטמון הקבצים; p/s/a פעם אחת לתהליך."""
        agent._MP.clear()
        self.addCleanup(agent._MP.clear)
        with mock.patch.object(agent, 'mem_stat', return_value={}), mock.patch.object(agent, '_meminfo', return_value={'Cached': 2048 * 1024}):
            m = agent.mem_probe()
        self.assertEqual(m['s'], 0)
        self.assertIn(m['p'], (0, 1))
        self.assertEqual(m['a'], 1, 'בלינוקס רגיל RLIMIT_AS נאכף')
        self.assertEqual(m['ca'], 2048)
        with mock.patch.object(agent.subprocess, 'run', side_effect=AssertionError('פעם אחת לתהליך')), \
                mock.patch.object(agent, '_meminfo', return_value={}):
            m2 = agent.mem_probe()
        self.assertNotIn('ca', m2)
        self.assertEqual(m2['a'], 1)

    def test_unknown_limit(self):
        self.assertIsNone(fit(0, 15000, 0.0, {1: Slot(6800, 3000)}))


if __name__ == '__main__':
    unittest.main()

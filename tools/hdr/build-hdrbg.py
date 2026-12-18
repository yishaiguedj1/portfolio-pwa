#!/usr/bin/env python3
"""דף התצוגה המקדימה של "צבע רקע ההדר" (18/12/2026, בקשת המשתמש).
   סרטוני תרחיש מלא (מעבר בכל הטאבים + גלילה), רצועת ההדר פריים־פריים לפני/אחרי, והמדידות.
   הרצה: python3 tools/hdr/build-hdrbg.py <תיקיית-סרטונים> <תיקיית-cast> <פלט.html>"""
import io, base64, os, sys, glob
from PIL import Image
FI, CA, OUT = sys.argv[1], sys.argv[2], sys.argv[3]

def vid(name):
    p = os.path.join(FI, name + '.mp4')
    if not os.path.exists(p): return '<div class="miss">אין סרטון</div>'
    return ('<video src="data:video/mp4;base64,' + base64.b64encode(open(p,'rb').read()).decode()
            + '" autoplay loop muted playsinline controls></video>')

def band(d, n=8, w=760):
    """רצועת ההדר (110px עליונים) מ־n פריימים של המעבר, זה לצד זה."""
    fs = sorted(glob.glob(os.path.join(CA, d, 'f*.png')))
    if not fs: return '<div class="miss">אין פריימים</div>'
    step = max(1, len(fs)//n); fs = fs[::step][:n]
    ims = []
    for f in fs:
        im = Image.open(f).convert('RGB'); s = im.width/390.0
        ims.append(im.crop((0, 0, im.width, int(110*s))))
    H = max(i.height for i in ims); W = sum(i.width for i in ims) + 2*(len(ims)-1)
    out = Image.new('RGB', (W, H), (48,54,61)); x = 0
    for i in ims: out.paste(i, (x, 0)); x += i.width + 2
    out = out.resize((w, round(out.height*w/out.width)), Image.LANCZOS)
    b = io.BytesIO(); out.save(b, 'JPEG', quality=86, optimize=True)
    return '<img src="data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode() + '">'

h = ['''<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>רקע ההדר — תצוגה מקדימה</title>
<style>
:root{--bg:#0d1117;--card:#161b22;--line:#30363d;--fg:#e6edf3;--mut:#8b949e;--ok:#3fb950;--no:#f85149;--ac:#58a6ff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 system-ui,"Segoe UI",sans-serif;padding:20px 20px 70px}
h1{font-size:27px;margin:0 0 6px}h2{font-size:21px;margin:38px 0 6px;padding-top:18px;border-top:1px solid var(--line)}
h3{font-size:15px;margin:20px 0 6px;font-weight:600}h3.bad{color:var(--no)}h3.good{color:var(--ok)}
p{color:var(--mut);margin:4px 0 14px;max-width:76ch}
video{width:330px;border-radius:16px;border:1px solid var(--line);background:#000;display:block}
.row{display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start}
.cell{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px}
.cell b{display:block;margin-bottom:8px;font-size:15px}
img{max-width:100%;border-radius:8px;display:block}
table{border-collapse:collapse;margin:10px 0 4px;font-size:15px}
td,th{border:1px solid var(--line);padding:7px 13px;text-align:right}
th{background:var(--card);font-weight:600}
.g{color:var(--ok);font-weight:600}.r{color:var(--no);font-weight:600}
code{background:#21262d;padding:2px 6px;border-radius:5px;font-size:13px;direction:ltr;display:inline-block}
.miss{color:var(--no);padding:30px;text-align:center}
</style>
<h1>רקע ההדר — למה הוא היה משתנה, ומה תוקן</h1>
<p>כל הסרטונים הוקלטו עכשיו מהקוד שבעבודה: מעבר דרך <b>כל</b> הטאבים בחוגה, ובכל טאב גלילה מלאה למטה וחזרה למעלה.</p>
''']

h.append('<h2>השורש</h2><p>במעבר הקובייה הפאות נחתכות מאזור ההדר (כדי שקווי הקיפול לא ייראו מבעד לזכוכית). '
         'בראש העמוד ההדר <b>שקוף לגמרי</b> — ה־<code>hdrScrim</code> נכנס רק מ־0 ל־72px — ולכן מה שנחשף מאחוריו הוא הרקע של '
         '<code>::view-transition</code>. הוא היה <code>var(--bg)</code> נקי, בלי הזוהר בגוון האפליקציה '
         '(<code>--gl-ambient</code>) שצובע את העמוד עצמו — והגוון קפץ באמצע התנועה. '
         'ב־Invest זה לא הורגש כי שם הקובייה מסובבת רק את <code>&lt;main&gt;</code>, שמתחיל מתחת להדר.</p>')

h.append('<h2>המדידה — ממוצע צבע ברצועת ההדר לאורך פריימי המעבר</h2>'
         '<table><tr><th>אפליקציה</th><th>לפני</th><th>אחרי</th><th>Invest (היעד)</th></tr>'
         '<tr><td>Studio</td><td class="r">13 יחידות</td><td class="g">1</td><td rowspan="2">1</td></tr>'
         '<tr><td>Academy</td><td class="r">15 יחידות</td><td class="g">4</td></tr></table>'
         '<p>היחידות הן הפרש מרבי בערוץ RGB בין כל שני פריימים של המעבר. 1 = יציב לחלוטין.</p>')

for d0, d1, lbl in [('bg-st','fin-st','Studio'), ('bg-ac','fin-ac','Academy')]:
    h.append(f'<h2>{lbl} — רצועת ההדר, פריים אחרי פריים במהלך הקובייה</h2>')
    h.append(f'<h3 class="bad">לפני — הגוון מתחלף באמצע</h3>{band(d0)}')
    h.append(f'<h3 class="good">אחרי — אותו גוון לכל אורך המעבר</h3>{band(d1)}')
h.append('<h2>Invest — היעד</h2>' + band('fin-iv'))

h.append('<h2>תרחיש מלא — כל הטאבים, גלילה למטה וחזרה</h2><div class="row">')
for a, lbl in [('studio','Studio'), ('academy','Academy'), ('invest','Invest')]:
    h.append(f'<div class="cell"><b>{lbl}</b>{vid("fix-" + a)}</div>')
h.append('</div>')

io.open(OUT,'w',encoding='utf-8').write(''.join(h))
print(OUT, str(round(os.path.getsize(OUT)/1024)) + 'KB')

#!/usr/bin/env python3
"""בונה את דף התצוגה המקדימה (18/12/2026): סרטונים לפני/אחרי, צילומי ההדר, והחוגה.
   הרצה: python3 tools/hdr/build-preview.py <תיקיית-צילומים> <תיקיית-סרטונים> <תיקיית-חיתוכים> <פלט.html>"""
import io, base64, os, sys
from PIL import Image
SH, FI, CR, OUT = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]

def enc(fp, w=330, q=72):
    if not fp or not os.path.exists(fp): return '<div class="miss">אין צילום</div>'
    im = Image.open(fp).convert('RGB'); im = im.resize((w, round(im.height*w/im.width)), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q, optimize=True)
    return '<img src="data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode() + '">'
def shot(t, n, w=330, q=72): return enc(f'{SH}/{t}/{n}.png', w, q)
def crop(n, w=400, q=80): return enc(f'{CR}/{n}.png', w, q)
def vid(name):
    p = f'{FI}/{name}.mp4'
    if not os.path.exists(p): return '<div class="miss">אין סרטון</div>'
    return ('<video src="data:video/mp4;base64,' + base64.b64encode(open(p,'rb').read()).decode()
            + '" autoplay loop muted playsinline controls></video>')

PAGES = [('st','tower','מגדל הפיקוח (Studio)'), ('st','job','מנהל עבודות (Studio)'),
         ('st','lib','ספריית הסרטונים (Studio)'), ('ac','notes','מה למדתי (Academy)')]
h = ['''<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>תצוגה מקדימה מלאה</title>
<style>
:root{--bg:#0d1117;--card:#161b22;--line:#30363d;--fg:#e6edf3;--mut:#8b949e;--ok:#3fb950;--no:#f85149;--ac:#58a6ff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 system-ui,"Segoe UI",sans-serif;padding:20px 20px 70px}
h1{font-size:27px;margin:0 0 6px}h2{font-size:21px;margin:40px 0 4px;padding-top:20px;border-top:1px solid var(--line)}
h3{font-size:16px;margin:22px 0 8px;color:var(--ac);font-weight:600}h3.bad{color:var(--no)}h3.good{color:var(--ok)}
p{color:var(--mut);margin:4px 0 14px;max-width:74ch}
code{background:#1c2128;padding:1px 5px;border-radius:4px;font-size:13px;color:#d2a8ff}
.pair{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start}
.col{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:10px}
.col>b{display:block;font-size:13px;margin-bottom:7px;letter-spacing:.3px}
.col img,.col video{display:block;border-radius:9px;background:#000;max-width:100%}
.col.v video{width:300px}
.bad>b{color:var(--no)}.good>b{color:var(--ok)}.ref>b{color:var(--mut)}
.miss{width:300px;height:180px;display:grid;place-items:center;color:var(--mut);border:1px dashed var(--line);border-radius:8px}
table{border-collapse:collapse;margin:12px 0;font-size:14px}
td,th{border:1px solid var(--line);padding:6px 12px;text-align:start}
th{background:#1c2128}.y{color:var(--ok);font-weight:700}.n2{color:var(--no);font-weight:700}
.note{background:#15202b;border-inline-start:3px solid var(--ac);padding:12px 15px;border-radius:0 9px 9px 0;margin:16px 0;color:#c9d1d9;font-size:14px;max-width:82ch}
.tip{color:#8b949e;font-size:13px;margin-top:-6px}
</style>
<h1>תצוגה מקדימה מלאה — סרטונים</h1>
<p>כל סרטון: מעבר בין כל הטאבים, ובכל טאב גלילה למטה וחזרה למעלה. טלפון מדומה 390×844, נתוני דמו, 30 פריימים לשנייה.
הסרטונים רצים בלולאה — אפשר לעצור ולהתקדם פריים־פריים עם הבקרים.</p>''']

h.append('<h2>1. סטודיו — לפני ואחרי</h2><div class="pair">'
  f'<div class="col v bad"><b>לפני</b>{vid("before-studio")}</div>'
  f'<div class="col v good"><b>אחרי</b>{vid("after-studio")}</div>'
  f'<div class="col v ref"><b>Invest — הייחוס</b>{vid("ref-invest")}</div></div>')
h.append('''<p>מה להסתכל עליו: ב"לפני" המעבר ל"מנהל עבודות", ל"ספרייה" ול"מגדל" מגיע לעמוד בלי הדר — רק שורה דקה עם "חזרה" —
וההדר של הבית מסתובב יחד עם כל המסך. ב"אחרי" ההדר זהה בכל הטאבים, נשאר <b>קבוע וחד</b> בזמן שהדף מסתובב מתחתיו,
והלוגו מתכווץ בגלילה. בדיוק כמו ב־Invest שמימין.</p>''')

h.append('<h2>2. אקדמיה — לפני ואחרי</h2><div class="pair">'
  f'<div class="col v bad"><b>לפני</b>{vid("before-academy")}</div>'
  f'<div class="col v good"><b>אחרי</b>{vid("after-academy")}</div>'
  f'<div class="col v ref"><b>Invest — הייחוס</b>{vid("ref-invest")}</div></div>')
h.append('''<p>מה להסתכל עליו: ב"לפני" המעבר הוא <b>הצלבה</b> — שני העמודים דוהים זה לתוך זה בלי שום סיבוב,
ו"מה למדתי" מגיע בלי הדר. ב"אחרי" המעבר הוא קובייה, וההדר קבוע מעליה.</p>''')

h.append('<h2>3. שלושת התיקונים</h2>')
h.append('''<h3>א. ההדר העליון — קיים וסטטי בכל הטאבים</h3>
<p>בארבעת העמודים האלה לא היה הדר כלל. עכשיו בכולם אותו הדר — לוגו, בועת מצב, גלובוס ו־☰ — דביק בראש, וכותרת הטאב מתחתיו.
הפעולה של העמוד (למשל "לבחור" במנהל העבודות) עברה לצד הכותרת.</p><div class="pair">''')
for a,k,t in PAGES:
    h.append(f'<div class="col bad"><b>לפני · {t}</b>{shot("before",f"{a}-{k}-top",230)}</div>')
    h.append(f'<div class="col good"><b>אחרי · {t}</b>{shot("after",f"{a}-{k}-top",230)}</div>')
h.append('</div>')

h.append('''<h3>ב. ההדר לא נכנס לקובייה</h3>
<p>זו הנקודה שהערת עליה. ב־Invest הקובייה מסובבת רק את גוף העמוד (<code>.tabpage</code>), וההדר אח שלו — ולכן הוא לא זז.
ב־Studio וב־Academy המעבר הוא על השכבה כולה, שההדר בתוכה, ולכן כל המסך הסתובב.
התיקון: ההדר מקבל שם מעבר משלו (<code>view-transition-name: snb-hdr</code>) ויוצא מקבוצת ה־root — הפאות מצלמות רק את התוכן,
וההדר הוא קבוצה שלא מונפשת.</p><div class="pair">''')
h.append(f'<div class="col good"><b>סטודיו — ההדר קבוע, הדף מסתובב</b>{crop("n-st",470,76)}</div>')
h.append(f'<div class="col good"><b>אקדמיה — אותו דבר</b>{crop("n-ac",470,76)}</div></div>')
h.append('<p class="tip">ארבעה פריימים מתוך מעבר אחד. ההדר באותו מקום ובאותה חדות בכולם, והדף מתחיל מתחתיו.</p>')
h.append('''<p>ועוד דבר שתפסת נכון: גם אחרי שההדר הוצא מהקובייה, הדף <b>נראה מבעדו</b> — ההדר הוא זכוכית, רקע שקוף למחצה,
וקווי הקיפול של הקובייה עברו דרכו עד הלוגו. העין קוראת את זה כאילו ההדר עצמו מסתובב. ב־Invest זה לא קורה כי הקובייה
מתחילה מתחת לשורת ההדר. לכן הפאות נחתכות עכשיו בגובה ההדר (<code>clip-path</code> במרחב של הפאה, לפני הסיבוב).</p>
<div class="pair">''')
h.append(f'<div class="col bad"><b>בלי החיתוך — הקיפול עובר דרך ההדר</b>{crop("col-now-ac",330,80)}</div>')
h.append(f'<div class="col good"><b>עם החיתוך — אזור ההדר נקי</b>{crop("col-clip-ac",330,80)}</div></div>')

h.append('''<h3>ג. הטאבים בחוגה דרסו זה את זה — תקלה אמיתית, ותוקנה</h3>
<p>צדקת, וזה לא נבע מהשינוי הזה: בסטודיו הפריט "ספריית הסרטונים" ישב <b>תמיד במרכז החוגה, בדיוק מעל הפריט הפעיל</b>.
הסיבה: כש־Drive לא מחובר הפריט יוצא מרשימת החוגה, ומנוע החוגה מצייר רק את מה שברשימה — אז הפריט נשאר בלי מיקום,
כלומר במרכז. ההסתרה הייתה רשימה ידנית של שלושה פריטים, והוא נשכח. עכשיו מוסתר כל פריט שיצא מהרשימה.</p><div class="pair">''')
h.append(f'<div class="col bad"><b>לפני — שתי תוויות זו על זו</b>{crop("b-dial",420,82)}</div>')
h.append(f'<div class="col good"><b>אחרי — שלושה פריטים נפרדים</b>{crop("n-dial",420,82)}</div></div>')
h.append('''<table><tr><th>מצב החוגה בסטודיו</th><th>לפני</th><th>אחרי</th></tr>
<tr><td>בפתיחה</td><td class="n2">home@149 ו־lib@149 — חפיפה</td><td class="y">tower@-55 job@47 home@149</td></tr>
<tr><td>אחרי "מנהל עבודות"</td><td class="n2">job@149 ו־lib@149 — חפיפה</td><td class="y">tower@47 job@149 home@255</td></tr>
<tr><td>אחרי "מגדל"</td><td class="n2">lib@149 ו־tower@149 — חפיפה</td><td class="y">tower@149 job@255 home@361</td></tr>
<tr><td>אקדמיה — בכל המצבים</td><td class="y">בלי חפיפה</td><td class="y">בלי חפיפה</td></tr></table>''')

h.append('''<h2>4. הגלילה — נמדדה מול Invest</h2>
<p>בדקתי את הטענה שההדר "עדיין נגלל": הוא לא. שלוש האפליקציות מתנהגות <b>זהה לחלוטין</b> —
ההדר נשאר ב־<code>top=0</code>, בגובה קבוע 110px, והלוגו מתכווץ מ־1 ל־0.6. מה שבאמת היה שונה זה הקובייה, וזה סעיף ב׳.</p>
<table><tr><th>גלילה</th><th>Invest</th><th>Studio</th><th>Academy</th></tr>
<tr><td>0</td><td>top=0 · לוגו 1</td><td>top=0 · לוגו 1</td><td>top=0 · לוגו 1</td></tr>
<tr><td>80</td><td>top=0 · לוגו 0.71</td><td>top=0 · לוגו 0.71</td><td>top=0 · לוגו 0.71</td></tr>
<tr><td>180</td><td>top=0 · לוגו 0.6</td><td>top=0 · לוגו 0.6</td><td>top=0 · לוגו 0.6</td></tr>
<tr><td>320</td><td>top=0 · לוגו 0.6</td><td>top=0 · לוגו 0.6</td><td>top=0 · לוגו 0.6</td></tr></table>''')

h.append('''<div class="note"><b>למה הקובייה באקדמיה נשברה:</b> ב־<code>library.css</code> היה <code>view-transition-name: lib-root</code> על השכבה עצמה.
מנוע הקובייה עושה מעבר <i>ממוקד</i> (<code>root.startViewTransition</code>), ואז השכבה היא שורש המעבר — אבל שם מפורש הפך את קבוצת המעבר
ל־<code>lib-root</code> במקום <code>root</code>. התוצאה: <code>::view-transition-old(root)</code> לא נוצר, המנוע לא תפס את הפאות,
וכללי <code>.cube-vt</code> לא חלו — אז הדפדפן עשה את ברירת המחדל שלו, הצלבה. עכשיו השם ניתן רק למעבר של עמודי המשנה,
שבשבילו נכתב. מדידת הפאה היוצאת פריים־פריים: <code>matrix3d</code> מ־0.985 ל־0.002, זהה לסטודיו.</div></html>''')

io.open(OUT, 'w', encoding='utf-8').write('\n'.join(h))
print('נכתב:', OUT, round(os.path.getsize(OUT)/1024), 'KB')

#!/usr/bin/env node
/* תיקון נקודתי ל־hls.js 1.6.19 המוטמע (vendor/hls) — 5/12/2026, נגן הסטודיו.
   הבעיה: ה־passthrough-remuxer של hls.js "מאפס" את ציר הזמן (initPTS) כשהדגימה הראשונה של חתיכה רחוקה יותר משנייה מזמן
   הקטע ברשימה, או כשיחידות הזמן של הרצועה שונות משל הציר. אצלנו (1) הקטעים מגיעים בחתיכות של רבע שנייה מתוך קטע ארוך
   (פיצול תוך כדי הגעה) — חתיכה מאמצע הקטע "רחוקה" מתחילתו ומאפסת את הציר, והדילוג נתקע; (2) עותק הקול (Opus, ‏48000)
   ביחידות שונות מהווידאו — האיפוס מיישר אותו לאפס ומוחק את ההשהיה שלו מול הווידאו (סנכרון).
   התיקון: כש־self.SNB_PTS_TOL מוגדר (studioplay.js מגדיר) — סף הסטייה = הערך הזה, ויחידות זמן שונות לא מאפסות.
   בלי הדגל — ההתנהגות המקורית בדיוק. הרשימות שלנו נבנות מה־sidx, כך שזמני הרשימה = זמני הקובץ (אין צורך באיפוס).
   שימוש: node tools/hls-patch.js        — מתקן (פעם אחת; הרצה שנייה לא משנה)
          node tools/hls-patch.js --check — יוצא בשגיאה אם קובץ לא מתוקן */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const FILES = { 'vendor/hls/hls.light.min.js': '997b01f5943bbc5750c4f52c5e6671d161728104b03c75ec4ea4eb7db9628ab6', 'vendor/hls/hls.min.js': '72b87a6e58db623feca73ab370970c1126ec06eb3dcd0a67fd14b47b6340b820' };
const MARK = 'self.SNB_PTS_TOL';
const BANNER = '/*! hls.js 1.6.19 (Apache-2.0) — שונה ב־THE SNOWBALL ב־5/12/2026: סף ל־initPTS לפי הדגל SNB_PTS_TOL (ראו tools/hls-patch.js ו־vendor/hls/VERSION) */\n';
const RE = /(if\(null===\w\)return!0;var \w=Math\.max\(\w,1)(\),\w=\w-\w\.baseTime\/\w\.timescale;return Math\.abs\(\w-\w\)>\w\}\(\w,\w,\w,\w\)&&)(\w===\w\.timescale)(\|\|\()/g;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function patch(src) {
  if (src.includes(MARK)) return { out: src, already: true };
  const m = src.match(RE);
  if (!m || m.length !== 1) throw new Error('לא נמצא מקום התיקון בדיוק פעם אחת (' + (m ? m.length : 0) + ') — גרסה אחרת של hls.js? לבדוק מחדש');
  return { out: BANNER + src.replace(RE, '$1,' + MARK + '||0$2(!!' + MARK + '||$3)$4'), already: false };
}
function isPatched(src) { return src.startsWith(BANNER) && (src.split(MARK).length - 1) === 2; }

if (require.main === module) {
  const check = process.argv.includes('--check');
  let bad = 0;
  for (const [rel, orig] of Object.entries(FILES)) {
    const p = path.join(root, rel), buf = fs.readFileSync(p), src = buf.toString('utf8');
    if (check) { if (!isPatched(src)) { console.error('לא מתוקן: ' + rel); bad++; } continue; }
    if (!src.includes(MARK) && sha(buf) !== orig) { console.error('sha256 לא מוכר: ' + rel + ' — לא מתקן גרסה שלא נבדקה'); bad++; continue; }
    const r = patch(src);
    if (!r.already) fs.writeFileSync(p, r.out);
    console.log((r.already ? 'כבר מתוקן: ' : 'תוקן: ') + rel + ' sha256 ' + sha(Buffer.from(r.out, 'utf8')));
  }
  process.exit(bad ? 1 : 0);
}
module.exports = { patch, isPatched, MARK, BANNER, FILES };

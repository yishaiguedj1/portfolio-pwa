# ספריית וידאו מתקדמת ל־Google TV ולאנדרואיד — מחקר

מחקר 13/12/2026. ההשוואה ל־Tizen ב־`docs/samsung-tv-research.md`. התשתית הקיימת של הספרייה ב־`docs/studio-library-research.md`, והנגן ב־`docs/studio-player-research.md`.

## 0. התשובה בשורה

> **החלטת המשתמש (13/12/2026): מאגר פרטי לו ולחברים — לא מסחרי, לא פתוח לכולם. ההשלכות המלאות בפרק 12, והן גוברות על כל המלצה אחרת כאן.**

**כן, הרבה יותר פשוט — בערך בסדר גודל.** אין DUID, אין נעילה למכשיר, אין תקרת 120MB, אין תעודה שפגה כל שנה, ו־`adb install app.apk` פשוט עובד. בנוסף: אותה שפה (Kotlin) ואותו נגן (Media3) משרתים גם את הטלפון וגם את הסטרימר, ובפרויקט **כבר יש קוד Kotlin נייטיב** (Studio DM, Studio Browser). המחיר: חובה לבנות ממשק TV נפרד (Compose for TV), כי UI של טלפון לא עובר לטלוויזיה.

---

## 1. Tizen מול Google TV — ההשוואה שמכריעה

| | סמסונג (Tizen) | Google TV / Android TV |
|---|---|---|
| **התקנה מחוץ לחנות** | `.wgt` חתום, **נעול ל־DUID של כל טלוויזיה**, עד 50 | `adb install app.apk` — ללא הגבלת מכשירים |
| **חתימה** | תעודת author + distributor מסמסונג, פגה (~שנה), חידוש ידני | חתימה עצמית, `keystore` מקומי, תקף 25+ שנים |
| **תקרת זיכרון** | **120MB** לאפליקציה שהותקנה לבדיקות | אין תקרה ייעודית; המכשיר עם **4GB RAM** |
| **שפה** | JS (web app בלבד; `.tpk` לא נתמך) | Kotlin/Java נייטיב, או Compose |
| **שיתוף קוד עם הטלפון** | רק אם הטלפון הוא PWA | **מלא** — KMP/Kotlin, אותו נגן, אותה שכבת נתונים |
| **נגן** | AVPlay (API ייחודי) או MSE מוגבל | **Media3/ExoPlayer** — אותו קוד בטלפון ובטלוויזיה |
| **4K ב־H.264** | רק דרך AVPlay (MSE מוגבל ל־FHD) | מלא |
| **כלים** | Tizen Studio מיושן, מעבר ל־VS Code באמצע | Android Studio, בוגר ויציב |
| **דיבוג** | Web Inspector בלבד, אין לוגים, אין פרופיילינג, אין root | `adb logcat`, Profiler מלא, Layout Inspector |
| **עמידות אחרי כיבוי/עדכון** | מוטלת בספק (ראו המחקר) | האפליקציה נשארת כמו כל אפליקציה |
| **קהל** | טלוויזיות סמסונג בלבד | סטרימרים, טלוויזיות Sony/TCL/Philips/Hisense, Nvidia Shield, onn |

**מסקנה:** אם אין אילוץ שמחייב דווקא סמסונג — Google TV הוא הנתיב.

---

## 2. החומרה: Google TV Streamer 4K

הוכרז **6/8/2024**, יחד עם סגירת קו ה־Chromecast. מחיר השקה **99$**.

| | Streamer 4K | Chromecast with Google TV (קודמו) |
|---|---|---|
| SoC | **MediaTek MT8696** (לא אושר רשמית ע"י Google; אותו שבב כמו Fire TV Stick 4K Max 2021) | Amlogic S905D3 |
| CPU | Quad Cortex‑A55 @ ~1.8GHz, 12nm | Quad A55 @ 1.9GHz |
| GPU | PowerVR GE9215 @ 750MHz | Mali‑G31 MP2 |
| RAM | **4GB** | 2GB |
| אחסון | **32GB** | 8GB |
| מערכת | Google TV על **Android 14** | Android 10 → 12 |
| וידאו | 4K@60, **פענוח AV1 בחומרה**, VP9, HEVC, H.264 | ללא AV1 בחומרה |
| HDR | Dolby Vision (פרופילים 5 ו־8), HDR10, HDR10+, HLG | Dolby Vision, HDR10, HDR10+ |
| אודיו | Dolby Atmos / Digital Plus | כנ"ל |
| **DRM** | **Widevine L1** + PlayReady | Widevine L1 |
| רשת | **Ethernet מובנה** + Wi‑Fi | Ethernet רק דרך מתאם |
| בית חכם | **Thread border router + Matter** | — |

**מה זה אומר לנו:** 4GB RAM ו־32GB אחסון — אין בעיית זיכרון. AV1 בחומרה — אפשר לקודד ב־AV1 ולחסוך ~30% תעבורה מול H.264 באותה איכות. Widevine L1 — אם אי־פעם יהיה תוכן מוגן, אין חסם.

**לא אומת:** גרסת HDMI (מקורות סותרים: 2.0 מול 2.1), Wi‑Fi ו־Bluetooth המדויקים. דף המפרט הרשמי של Google לא ניתן לקריאה אוטומטית (JavaScript).

---

## 3. התקנה מחוץ לחנות — כמה זה פשוט

### 3.1 השלבים

1. **Settings ← System ← About** ← ללחוץ 7 פעמים על **"Android TV OS build"** → נפתח Developer options.
2. ב־Developer options: **USB debugging** ו־**Network debugging** דלוקים.
3. מהמחשב: `adb connect <IP>` → לאשר על המסך → `adb install app.apk`.
4. אין הגבלת מכשירים, אין DUID, אין תעודה ייעודית.

### 3.2 שתי מגבלות אמיתיות

- **Split APK לא נתמך** במתקין המובנה: `.apks`/`.xapk` לא ייכנסו — רק `.apk` יחיד. (דרך `adb install-multiple` כן.)
- **אימות מפתחים של Google** — זו הנקודה שצריך לעקוב אחריה. Google מכניסה דרישת אימות מפתח במכשירים מאושרים, עם פריסה גלובלית **מתוכננת ל־2027**. לפי הדיווחים: אפליקציה ממפתח לא־מאומת עדיין תותקן דרך מסלול מתקדם עם **המתנה של 24 שעות**, ודרך ADB ללא שינוי. **לא אומת מול תיעוד רשמי של Google** — לבדוק לפני שמסתמכים.

### 3.3 מה שהמשתמש צריך לדעת
התקנה דרך ADB דורשת מחשב ברשת. לשימוש שוטף אפשר גם: להעלות את ה־APK לכתובת ציבורית ולהוריד דרך אפליקציית דפדפן/מוריד על הטלוויזיה (צריך להתיר "Install unknown apps" לאפליקציה הזאת ב־Settings ← Apps ← Security & restrictions). זה בדיוק מה שאנחנו כבר עושים עם ה־APK של Studio DM.

---

## 4. הסטאק: מה בונים בו ב־2026

### 4.1 ממשק — Compose for TV

- **Leanback מיושן רשמית.** התיעוד של Google: "The Leanback library is deprecated. Use Jetpack Compose for Android TV OS instead." לא להתחיל שם.
- **התלות הנוכחית** (מהדף הרשמי): `androidx.tv:tv-material:1.1.0` + `platform("androidx.compose:compose-bom:2026.11.01")` + `androidx.activity:activity-compose:1.13.0`.
- **כלל קריטי:** להשתמש ב־`androidx.tv.material3` **במקום** `androidx.compose.material3`, לא לצד זה. לכל ספרייה יש `MaterialTheme` משלה, וערבוב גורם לצבעים/טיפוגרפיה/צורות לא עקביים — "unexpected behavior" בלשון התיעוד.
- עובד מ־Android 5.0 (API 21) ומעלה.
- דוגמאות רשמיות: `github.com/android/tv-samples` — **TvMaterialCatalog** ו־**JetStreamCompose** (האחרון הוא בדיוק אפליקציית וידאו לדוגמה).
- **לא אומת:** הטענה שצצה בקהילה ש־`tv-foundation` הוקפא ו־`TvLazyRow`/`TvLazyColumn` התמזגו ל־lazy lists הרגילים. הדף הרשמי לא מזכיר הקפאה, אבל גם לא מפרט את רשימת הרכיבים. לבדוק ב־release notes של androidx.

### 4.2 נגן — Media3 / ExoPlayer

- **אותו נגן בטלפון ובטלוויזיה.** זה ההבדל הגדול מול Tizen.
- HLS ו־DASH נתמכים מלא. התיעוד הרשמי ממליץ **demuxed streams** (וידאו ואודיו בנפרד) ולא קבצים מאוחדים.
- **DRM:** Widevine מ־API 19 (סכמת `cenc`) ומ־API 25 (`cbcs`); PlayReady SL2000 **רק ב־Android TV**. ל־Widevine מעל HLS צריך סגמנטי **fMP4** ולא MPEG‑TS — בדיוק כמו ב־Tizen.
- כתוביות: WebVTT ו־CEA‑608/708. (מקורות סותרים לגבי IMSC/TTML — לבדוק מול תיעוד Media3 העדכני.)
- בחירת מסלולי שמע/כתוביות דרך `player.currentTracks`.
- לכלול רק את המודולים שבשימוש — אין טעם ב־`media3-exoplayer-dash` אם מגישים רק HLS.

### 4.3 שיתוף קוד בין הטלפון לטלוויזיה

**מה משותף ומה לא** — זו שאלת הארכיטקטורה המרכזית:

```
:core:data        ← משותף מלא (Kotlin): מודל, API, מטמון, DB
:core:domain      ← משותף מלא: לוגיקת הרשימות, החיפוש, ההמלצות
:core:player      ← משותף מלא: עטיפת Media3, מצב ההשמעה, דוחות
:app:mobile       ← UI טלפון  (androidx.compose.material3)
:app:tv           ← UI טלוויזיה (androidx.tv.material3) + D-pad
```

- Google תומכת רשמית ב־**Kotlin Multiplatform (KMP)** לשיתוף לוגיקה עסקית; **Compose Multiplatform** של JetBrains משתף גם UI — אבל **לא בין טלפון לטלוויזיה**. ממשק TV הוא מודול נפרד.
- **דוגמה אמיתית שעובדת:** הפרויקט הפתוח **Silo** (`Silo-Server/silo-android`) — "one shared business-logic core, two Jetpack Compose apps (touch + 10‑foot TV)", עם **application ID אחד** ו**רישום אחד ב־Play**, כש־Play בוחר את הבנייה לפי סינון יכולות ב־manifest. זה בדיוק הדפוס לחקות.
- הערכה מעשית: **65–75% מהקוד משותף**, ה־UI הוא הדלתא.

---

## 5. ספריית הווידאו המתקדמת — הלב של הבקשה

זה החלק שבאמת מבדיל בין "עוד נגן" לבין מה שביקשת. הבקשה — "כל הראיונות של מנכ"ל מסוים", "של חברות מסוימות", "סדרות עסקיות", "הכנסים של באפט מתורגמים" — היא **לא בקשת נגן. זו בקשת קטלוג.** הנגן הוא 20% מהעבודה; המודל והמטא־דאטה הם 80%.

### 5.1 הטעות שצריך להימנע ממנה

הדגם הנפוץ (Jellyfin, Plex) בנוי סביב **סרט/סדרה/פרק** — היררכיה של קבצים בתיקיות. הוא לא יודע לענות על "כל הראיונות של מנכ"ל X", כי "מנכ"ל" הוא לא ישות אצלו. Jellyfin אפילו לא תומך ב־smart playlists (רק collections ו־playlists סטטיות); רק Plex כן. **אם בונים את הקטלוג כעץ קבצים — הרשימות החכמות לא ייבנו אחר כך.**

### 5.2 המודל הנכון: גרף ישויות, לא עץ קבצים

```
Video (הפריט)
 ├── מזהה, כותרת, תיאור, אורך, מקור, תאריך
 ├── מדיה: ladder (איכויות), כתוביות, פרקים, פוסטר
 └── קשרים ←──┐
               │
People   ─────┤  person:warren-buffett   (role: speaker | interviewer | mentioned)
Companies ────┤  company:BRK.B           (role: subject | mentioned)
Events   ─────┤  event:brk-annual-2024   (+ year, part)
Series   ─────┤  series:how-to-build-x   (+ episode no.)
Topics   ─────┤  topic:capital-allocation
Languages ────┘  he (translated) | en (original)
```

**הקשר נושא תפקיד ומשקל.** ראיון *עם* באפט, סרטון ש*מזכיר* את באפט, וכנס ש*באפט מנחה* — שלושתם `person:warren-buffett`, אבל עם `role` שונה. בלי זה, "כל הראיונות של המנכ"ל" יחזיר גם כל סרטון שבו מישהו הזכיר אותו.

### 5.3 הרשימות: שאילתה שמורה, לא אוסף ידני

**אוסף חכם = שאילתה שנשמרת ומתרעננת.** המשתמש בוחר קריטריונים, המערכת בונה את הרשימה ומעדכנת אותה כשנכנס תוכן חדש:

| הרשימה שביקשת | השאילתה |
|---|---|
| כל הראיונות של מנכ"ל X | `person:X AND role:speaker AND format:interview` — ממוין לפי תאריך יורד |
| כל מה שקשור לחברה Y | `company:Y` — מקובץ לפי שנה |
| סדרות עסקיות | `type:series` — כרטיס לכל סדרה, בתוכו פרקים לפי סדר |
| הכנסים של באפט בעברית | `event:brk-annual AND lang:he` — מקובץ לפי שנה |
| ממשיכים לצפות | `progress > 2% AND progress < 95%` — לפי זמן צפייה אחרון |
| חדש בספרייה | `addedAt > now-30d` |

שלוש יכולות שהופכות את זה למתקדם:
1. **קיבוץ (`groupBy`)** — לפי שנה, חברה, סדרה. זה מה שהופך 200 סרטונים לשורות שאפשר לנווט בהן בשלט.
2. **שאילתות מקוננות** — "חברות שבאפט דיבר עליהן ב־5 השנים האחרונות" = שאילתה שמזינה שאילתה.
3. **רשימה דו־לשונית** — אותו אירוע עם גרסה מקורית ומתורגמת מקושרות (`relatesTo: {sameEvent}`), ומעבר ביניהן בלי לצאת מהנגן.

### 5.4 איך הישויות נכנסות — ארבע שכבות, מהזול ליקר

1. **ידני מובנה** (תמיד): מסך עריכה בטלפון. 30 שניות לפריט. ל־200 פריטים — יומיים. **זה הבסיס, ואסור לדלג עליו**, כי הוא הגיבוי לכל שכבה אוטומטית שטועה.
2. **מהמקור**: כותרת ותיאור YouTube/RSS → זיהוי שם המנכ"ל והחברה בעזרת התאמה למילון שלנו. מדויק כשהכותרת מסודרת ("Warren Buffett on…"), חסר־תועלת כשלא.
3. **מהכתוביות — זה הייחוד שלנו.** הסטודיו כבר מפיק תמלול מלא עם דוברים ומגדר (`docs/studio-deep-review.md`). מתוך התמלול אפשר לחלץ אוטומטית: מי מדבר, אילו חברות הוזכרו ובאיזה דקה, ואילו נושאים. **אף אחד מהמתחרים לא יכול לעשות את זה, כי לאף אחד אין את התמלול.**
4. **Claude על התמלול**: סיכום, נושאים, פרקים אוטומטיים, "חמשת הרגעים החשובים". עולה כסף — לכן לפי בחירה ולא אוטומטית.

### 5.5 החיפוש — היכולת שאי אפשר להעתיק

מחקר הספרייה הקיים כבר קבע את זה: **"חיפוש שנכנס לתוך הסרטונים — על השם, התגיות ועל טקסט הכתוביות. תוצאה = 'משפט, זמן', ונגיעה פותחת את הנגן בדיוק ברגע הזה."**

בטלוויזיה זה שווה אפילו יותר מבטלפון: "מה באפט אמר על ביטוח" מחזיר 14 רגעים מ־9 כנסים, וכל אחד נפתח בשנייה המדויקת. זו **הסיבה היחידה** שמישהו יעדיף את האפליקציה הזאת על חיפוש ביוטיוב.

ארכיטקטורה: אינדקס טקסט מלא בצד השרת (SQLite FTS5 — כבר יש לנו SQLite ב־`ldb`, ראו `docs/ldb.md`), ומטמון מקומי במכשיר לתוצאות אחרונות. **לא** לחפש בצד הלקוח על מאות אלפי cues.

### 5.6 שילוב במסך הבית של Google TV

זו היכולת שגורמת לאפליקציה להרגיש מובנית, ויש לה API רשמי (`androidx.tvprovider:tvprovider:1.0.0`):

- **ערוץ משלנו** במסך הבית: `Channel.Builder().setType(TYPE_PREVIEW).setDisplayName(...)`, לוגו 80dp×80dp אטום דרך `ChannelLogoUtils.storeChannelLogo`, ואז `TvContractCompat.requestChannelBrowsable()`.
- **אישור המשתמש** נדרש: `Intent(ACTION_REQUEST_CHANNEL_BROWSABLE)` עם `startActivityForResult`.
- **פריטים**: `PreviewProgram.Builder()` עם `setPosterArtUri`, `setIntentUri`, `setInternalProviderId`.
- **"Play Next"** (השורה השנייה, "ממשיכים לצפות") — המערכת מתחזקת את הערוץ, האפליקציה מוסיפה אליו `WatchNextProgram`.
- הרשאה: `com.android.providers.tv.permission.WRITE_EPG_DATA`. (`READ_EPG_DATA` מיושנת מ־API 23.)
- אתחול: receiver ל־`android.media.tv.action.INITIALIZE_PROGRAMS`.
- **חובה לכבד הסרה**: בקבלת `ACTION_PREVIEW_PROGRAM_BROWSABLE_DISABLED` או `ACTION_WATCH_NEXT_PROGRAM_BROWSABLE_DISABLED` — להסיר את הפריט ו**לא להחזיר אותו**.
- מגבלה: `WHERE` לא מותר בשאילתות (זורק security exception). עבודת רקע דרך `JobScheduler`.
- **Engage SDK** — Google מכוונת אליו (הוא דרישת Tier 1 בצ'קליסט האיכות, ו"חיפוש בתוך האפליקציה" הוסר ממנו במאי 2026 לטובתו). יש דיווחי קהילה ש־Watch Next API יאבד תמיכה ב־Google TV במחצית השנייה של 2027, ודיווחים נגדיים. **לא אומת מול הודעה של Google.** להתחיל ב־TvProvider (עובד, בלי allowlist) ולעקוב.

---

## 6. מקורות התוכן — והחלק המשפטי, בכנות

זה הסעיף שקובע אם הפרויקט הוא כלי אישי או מוצר.

### 6.1 מה אומרים המקורות

| מקור | מה מותר | מה בעייתי |
|---|---|---|
| **CNBC Warren Buffett Archive** — וידאו מלא + תמלול מסונכרן של כל כנס מ־1994 | צפייה חינם באתר. הצילומים נמסרו ל־CNBC ע"י באפט עצמו, והוסבו לדיגיטל כדי "שכולם יוכלו לצפות בחינם" | **זכויות: "© Berkshire Hathaway and CNBC, as applicable".** הורדה, תרגום והפצה — לא מכוסים |
| **YouTube** | **הנגן המוטמע (embed) הוא המסלול המורשה.** התנאים מתירים הצגה דרך "the embeddable YouTube player" | מדיניות המפתחים אוסרת: הורדה לצפייה לא־מקוונת מחוץ ל־Premium, השמעה שממשיכה כשהחלון סגור, ו"mass aggregate embedded videos, creating an identical copy of YouTube". ה־API מנוטר ואפשר לחסום גישה |
| **YouTube Data API** | 10,000 יחידות ליום לפרויקט. **מ־1/6/2026 — מכסה גרנולרית**: `search.list` בדלי נפרד, בערך **100 חיפושים ביום** | הרחבה דורשת audit ידני של Google |
| **שיחות משקיעים (earnings calls)** | בית המשפט הפדרלי (Swatch נגד Bloomberg) קבע שפרסום הקלטה של שיחת משקיעים הוא **fair use כדיווח חדשותי** — "companies use earnings calls to disseminate financial information to investors and analysts" | פסיקה במקרה אחד, לא רישיון גורף |
| **RSS / פודקאסטים** | קישור לקובץ המדיה מה־feed | שידור מחדש של ה־feed הוא שאלה אחרת מקישור אליו |
| **מסמכי SEC** | מסמכי ממשל בנחלת הכלל | לא רלוונטי לווידאו |

### 6.2 הקו המעשי

**שימוש אישי** (אתה, בבית, בטלוויזיה שלך, מהחשבון שלך) — זה האזור שבו הפרויקט הזה חי בנוחות. אתה כבר מתרגם סרטונים לעצמך בסטודיו, ובניית ספרייה אישית מסודרת מעל זה היא אותו דבר בדיוק.

**הפצה** — מרגע שמישהו אחר מתקין את האפליקציה ורואה דרכה תרגומים של תוכן CNBC/Berkshire, זה כבר הפצה של יצירה נגזרת של תוכן מוגן. זה דורש רישוי, ולא משנה שהתרגום שלך.

**הארכיטקטורה שמחזיקה את שתי האפשרויות:** האפליקציה היא **קונטיינר ריק**. התוכן של כל משתמש הוא **ב־Drive/R2 שלו**, הקטלוג שלו **בחשבון שלו**, ושום סרטון לא נארז באפליקציה ולא עובר דרך שרת משותף. בדיוק הארכיטקטורה שכבר בנינו לספרייה (`docs/studio-library-research.md`, סעיף 6). כך ההפצה היא של כלי, לא של תוכן — וזה ההבדל בין Jellyfin (חוקי) לבין אפליקציית פיראטיות.

### 6.3 שתי החלטות שצריך לקבל מראש
1. **יוטיוב — embed או הורדה?** Embed = חוקי, אבל מגיע עם הנגן של יוטיוב, בלי התרגומים שלנו, ובלי החיפוש בכתוביות. הורדה = כל היכולות, אבל מחוץ לתנאים. **זו החלטה שלך, ולא שלי.** ההמלצה שלי: המקור נשאר אצל המשתמש, והאפליקציה מנגנת רק מה שכבר נמצא ב־Drive/R2 שלו.
2. **האם זה אי־פעם יגיע לחנות?** אם כן — התוכן חייב להיות של המשתמש בלבד, בלי קטלוג מרכזי שמצביע על תוכן מוגן.

---

## 7. דרישות Play — ⚠️ לא רלוונטי למאגר פרטי (ראו פרק 12)

> **ההחלטה (13/12/2026): מאגר פרטי לבעלים ולחברים, לא מסחרי, לא פתוח לכולם.** לכן כל הפרק הזה נשמר כרקע בלבד — אין הגשה לחנות, אין ביקורת, אין צ'קליסט איכות. ההפצה היא APK ישיר. פרק 12 הוא התוכנית בפועל.

הצ'קליסט הרשמי מחולק לשלוש רמות: **Tier 3 "TV Ready"** (מינימום), **Tier 2 "TV Optimized"**, **Tier 1 "TV Differentiated"**.

**החובה (Tier 3) — מה שבאמת תופס:**
- `ACTION_MAIN` עם **`CATEGORY_LEANBACK_LAUNCHER`** ב־manifest (TV‑ML).
- `android.hardware.touchscreen` ושאר היכולות **לא נדרשות** (TV‑MT).
- **באנר 320×180** + אייקון **160×160** (xhdpi), והבאנר **מכיל את שם האפליקציה** (TV‑LB, TV‑BN).
- **כל פעולה נגישה ב־D‑pad חמש־כיווני** — בלי עכבר וירטואלי ובלי מגע (TV‑DP). **זו הדרישה שמפילה הכי הרבה אפליקציות.**
- Back מוביל למסך הבית (TV‑DB). אין תלות בכפתור Menu (TV‑DM).
- לרוחב, בלי פסים שחורים, בלי חיתוך overscan, רקע אטום (TV‑LO, TV‑OV, TV‑TR).
- **`minSdkVersion` ≤ 31** (TV‑PS, נוסף בדצמבר 2025).
- `KEYCODE_MEDIA_PLAY_PAUSE` נתמך (TV‑PP); `MediaSession` לבקרת מדיה.
- **Android App Bundle חובה** (TV‑G1).
- **מ־1/8/2026: תמיכה ב־32 ו־64 סיביות + תאימות ל־16KB page size** (TV‑G6).
- צילומי מסך חייבים להראות את הממשק האמיתי — לא גרפיקה שיווקית ולא מסגרות טלפון.

**Tier 2 (מומלץ):** Baseline Profiles, 4K, **Cast Connect**, חיפוש קולי, `MediaSession`.
**Tier 1:** Engage SDK.

**התהליך:** הוספת form factor של Android TV ב־Play Console מפעילה **ביקורת נפרדת** (Pending / Approved / Not approved). רק אחרי אישור האפליקציה נמצאת בטלוויזיות.

---

## 8. כמה זה מורכב — הערכה כנה

### 8.1 מה שאומר השוק (סוכנויות, 2026)

| | טווח |
|---|---|
| MVP של VOD | 25–60 אלף $ |
| אפליקציית VOD בינונית | 80–180 אלף $ |
| אנדרואיד לבדו | 25–80 אלף $ (הערכות נמוכות) עד 80–250 אלף $ (גבוהות) |
| Smart TV | 100–300 אלף $ |
| כל קליינט TV נוסף | 15–40 אלף $ |
| מנוע ההזרמה לבדו | 300–600 שעות |
| תחזוקה שנתית | 15–20% מעלות הבנייה |

הערה מפוכחת מאחד המקורות: צוותים שמתייחסים ל־Smart TV כ"עוד פורט של אפליקציית הטלפון" **מכפילים את תקציב ה־TV עוד לפני שה־QA נגמר**. כל המספרים האלה מסוכנויות עם אינטרס מסחרי — כיווניים בלבד.

### 8.2 מה זה אומר **אצלנו** — וזה סיפור אחר לגמרי

רוב העלות בהערכות למעלה היא בדיוק מה שכבר בנוי אצלנו:

| רכיב | אצל סוכנות | **אצלנו** |
|---|---|---|
| צנרת מדיה, קידוד, איכויות | 300–600 שעות | **קיים** — `translator/ladder.py` |
| אחסון ו־CDN | 10–50 אלף $ | **קיים** — R2 + Drive |
| נגן HLS עם טווחי בתים | 100+ שעות | **קיים** — `studioplay.js`, מחקר הנגן |
| תמלול, תרגום, כתוביות | — | **קיים, וזה הנכס** |
| מניפסט פרויקט, md5, המשך אחרי תקלה | — | **קיים** — עבודת `lib` |
| חשבונות וסנכרון | 80+ שעות | **קיים** — `lib/accounts.js` |
| Kotlin נייטיב בפרויקט | — | **קיים** — Studio DM, Studio Browser |

**הדלתא האמיתית:**

| גל | מה | הערכה | מה זה פותח |
|---|---|---|---|
| **0 — היתכנות** | סטרימר ביד, `adb connect`, "Hello TV" עם Compose for TV, קליפ HLS אמיתי מ־R2 ב־Media3 | **1–2 ימים** | חושף 90% מהסיכון הטכני |
| **1 — מודל הקטלוג** | סכמת הישויות (`People`/`Companies`/`Events`/`Series`/`Topics`), שאילתות שמורות, מסך עריכה ידני בטלפון, FTS5 בשרת | **שבוע–שבועיים** | **הלב. בלעדיו אין רשימות חכמות.** |
| **2 — אפליקציית TV בסיסית** | `:app:tv` — שורות, כרטיסים, דף פריט, ניווט D‑pad מלא, נגן Media3 עם כתוביות ופרקים | **שבועיים** | המוצר קיים |
| **3 — החיפוש בכתוביות** | אינדקס cues, תוצאה "משפט + זמן", קפיצה לשנייה המדויקת, בטלפון ובטלוויזיה | **שבוע** | **היכולת שאי אפשר להעתיק** |
| **4 — חילוץ ישויות אוטומטי** | מהתמלול: דוברים, חברות שהוזכרו ומתי, נושאים; Claude לפי בחירה | **שבוע** | הקטלוג מתמלא לבד |
| **5 — שילוב במסך הבית** | ערוץ `PreviewProgram`, "Play Next" עם `WatchNextProgram`, Cast Connect | **3–5 ימים** | מרגיש מובנה |
| **6 — ליטוש והפצה** | Baseline Profiles, 4K, 16KB/64‑bit, App Bundle, באנרים, QA בשלט | **שבוע** | מוכן לחנות |

**סה"כ: 7–9 שבועות עבודה ממוקדת** לרמה גבוהה, מתוכם **גלים 0–2 (3.5–4.5 שבועות) נותנים מוצר שמישהו באמת משתמש בו.** בלי התשתית הקיימת זה היה 6–9 חודשים.

### 8.3 סדר העדיפויות אם צריך לקצץ

לפי התועלת לשעה: **1 ← 2 ← 3 ← 0 ← 5 ← 4 ← 6**. גל 1 לפני הכול, כי מודל נתונים לא נוסף בדיעבד. גל 4 (חילוץ אוטומטי) הוא הכי מפתה והכי פחות דחוף — מסך עריכה ידני טוב מכסה 200 פריטים ביומיים.

---

## 9. ההמלצה (עודכנה לפי ההחלטה על מאגר פרטי — פרק 12)

1. **לך על Google TV, לא על סמסונג.** ההפרש בעמידות ובכלים לא מצדיק את סמסונג, אלא אם זו הטלוויזיה שיש לך בבית וזו הסיבה היחידה.
2. **תתחיל מהקטלוג, לא מהאפליקציה.** מודל הישויות והשאילתות השמורות שייכים לשרת ולטלפון — הם משרתים גם את ה־PWA הקיימת מהיום הראשון. אפליקציית ה־TV היא לקוח נוסף מעליהם, לא פרויקט נפרד.
3. **ארכיטקטורה אחת, שני ממשקים:** `:core:*` משותף, `:app:mobile` ו־`:app:tv` נפרדים, application ID אחד. דפוס Silo, בלי החלק של Play.
4. **החיפוש בכתוביות הוא המוצר.** כל השאר קיים אצל Jellyfin, Plex ויוטיוב. זה לא.
5. **קטלוג מרכזי אצל הבעלים, קריאה בלבד לחברים** (פרק 12). המדיה ב־R2, כתובות חתומות קצרות־מועד, ביטול מיידי. ‏Drive נשאר גיבוי אישי של הבעלים ולא נוגע בנתיב של החברים.
6. **שדה `rights` לכל פריט כבר בגל 1** — `own`/`licensed`/`fair-use-claim`/`unclear`. זה לא נוסף בדיעבד.
7. **בלי כסף, בלי קישור ציבורי, בלי הזמנה מחבר לחבר.** שלושת אלה שומרים גם על התנאים של Vercel Hobby ו־Pages (לא־מסחרי) וגם על פרופיל הסיכון.

**מה אני צריך ממך כדי להתחיל:** החלטה על שאלת יוטיוב (סעיפים 6.3 ו־12.7), כמה חברים בערך, והאם יש סטרימר/טלוויזיית Google TV ביד לגל 0.

---

## 12. מאגר פרטי לבעלים ולחברים — ההחלטה וההשלכות (13/12/2026)

**ההחלטה של המשתמש:** מאגר פרטי לו ולחברים. לא מוצר מסחרי, לא משתמשים בתשלום, לא פתוח לכולם. זה משנה שישה דברים מהותיים.

### 12.1 מה יורד — ורוב זה היה עבודה

| מה | למה יורד |
|---|---|
| **כל צ'קליסט האיכות של Play** (פרק 7) | אין הגשה לחנות |
| Android App Bundle, באנר 320×180, צילומי מסך, `minSdk` ≤ 31 | דרישות של החנות בלבד |
| 32/64 סיביות + 16KB page size (TV‑G6, מ־1/8/2026) | דרישת Play; APK ישיר לא כפוף לה |
| ביקורת form factor נפרדת (Pending/Approved) | — |
| Engage SDK, Tier 1 | — |
| תמיכה רחבה בדגמים ובגרסאות | רק המכשירים של החברים |
| ממשק באנגלית / i18n מלא | עברית מספיקה |

**זה מוחק את גל 6 כמעט כולו.**

### 12.2 מה נכנס — שכבת גישה

הארכיטקטורה מתהפכת: במקום "קונטיינר ריק שכל משתמש ממלא" — **קטלוג מרכזי אחד אצל הבעלים, והחברים קוראים ממנו.**

```
הבעלים:                         החברים:
  הסטודיו → תרגום → R2            אפליקציית TV / PWA
  מסך הקטלוג (טלפון/מחשב)          ↓ קוראים את הקטלוג (קריאה בלבד)
  ניהול חברים והזמנות              ↓ מקבלים כתובת חתומה קצרת־מועד
                                   ↓ מנגנים — ישירות מ־R2
```

מה שצריך להוסיף מעל `lib/accounts.js` הקיים:

| רכיב | מה |
|---|---|
| **תפקיד** | `owner` (עורך הכול) / `friend` (צופה בלבד). שום כתיבה מחשבון חבר — לא לקטלוג, לא לישויות, לא לרשימות |
| **הזמנה** | קוד חד־פעמי שהבעלים מייצר, פג אחרי שימוש או אחרי זמן. בלי הרשמה פתוחה, בלי "שכחתי סיסמה" ציבורי |
| **ביטול מיידי** | הסרת חבר = הקישורים החתומים שלו מפסיקים לעבוד מיד (כמו `shareView` שבוטל → 403) |
| **מכסת חבר** | תקרת תעבורה ובקשות לחבר, שלא יישבר על משתמש אחד |
| **מה חבר רואה** | רק מה שהבעלים סימן כמשותף. ברירת מחדל: פרטי |
| **העדפות אישיות** | "ממשיכים לצפות" וההיסטוריה — לכל חבר בנפרד, לא משותפות |

**נקודת אבטחה קריטית:** האפליקציה אף פעם לא מחזיקה את מפתחות ה־R2. החבר מקבל רק כתובת חתומה לקובץ אחד, לזמן קצר — בדיוק המנגנון של `share.js`/`mapUrl`/`fresh()` שכבר עובד. חשבון חבר שנפרץ חושף את מה שהוא ראה, לא את הדלי.

### 12.3 האחסון: R2, לא Drive — ולמה

| | Drive | **R2** |
|---|---|---|
| מכסה | 15GB חינם, משותף עם Gmail ו־Photos | ללא תקרה, לפי שימוש |
| שיתוף | `drive.file` פותח את **כל** קבצי הסטודיו של הבעלים → חייבים פרוקסי בשרת | כתובת חתומה לקובץ אחד |
| תעבורה | נספרת במכסת הפרויקט (1TB/יום) | **ללא דמי egress, ללא תקרה ותנאים** |
| מתאים ל־ | גיבוי אישי של הבעלים | **מאגר שחברים צורכים** |

**ל־Drive אין מקום בנתיב של החברים.** הוא נשאר כמו שהוא — גיבוי אישי של הבעלים.

### 12.4 העלות — המספרים

R2: אחסון **$0.015 ל־GB לחודש** (עולה ל־**$0.0185 מ־1/1/2027**); **egress חינם, בלי תנאים ובלי תקרה**; Class A (כתיבות) $4.50 למיליון, Class B (קריאות) $0.36 למיליון. חינם בחודש: 10GB אחסון, מיליון Class A, 10 מיליון Class B.

| גודל המאגר | ‏GB בערך | היום | מ־1/2027 |
|---|---|---|---|
| 100 שעות 1080p | ~150GB | **~$2.3 לחודש** | ~$2.8 |
| 300 שעות | ~450GB | **~$6.8 לחודש** | ~$8.3 |
| 500 שעות | ~750GB | **~$11.3 לחודש** | ~$13.9 |
| 1000 שעות | ~1.5TB | **~$22.5 לחודש** | ~$27.8 |

**הצפייה עצמה — אפס.** זה מה שהופך את כל הרעיון לבר־ביצוע: 10 חברים שצופים 20 שעות בחודש כל אחד = ~300GB תעבורה, ועולה **$0**. הקריאות: שעת HLS עם טווחי בתים ≈ כמה מאות בקשות, כלומר ~60 אלף Class B לחודש לעשרה חברים — פחות מאחוז מהמכסה החינמית.

רכיבים אחרים: שרת Hetzner כולל **20TB תעבורה יוצאת בחודש ועדיין לא נוצלה** (`docs/studio-library-research.md`), ולכן פרוקסי או API לא עולים כסף. **Vercel Hobby ו־Cloudflare Pages מותרים רק לשימוש לא־מסחרי** (`docs/storage.md`) — ההחלטה על מאגר לא־מסחרי שומרת אותנו בתוך התנאים, ומסחור היה שובר אותם.

**המסקנה הכספית:** מאגר של 300 שעות ל־10 חברים עולה בערך **7$ לחודש**. אין בזה החלטת כסף שדורשת אישור — זה פחות מהתוספת של שעת שרת.

### 12.5 התמונה המשפטית — מה שחשוב להגיד

"פרטי לחברים" הוא **לא** שימוש אישי. ברגע שחבר רואה דרך המאגר תרגום של תוכן CNBC/Berkshire — זו הפצה של יצירה נגזרת, גם בלי כסף ובלי פרסום. אין "פטור לחוג חברים" בדיני זכויות יוצרים.

**מצד שני, בפועל:** מעגל סגור וקטן, בלי כסף, בלי פרסום ובלי אינדוקס, הוא בדיוק מה שעושים אלפי שרתי Jellyfin/Plex משפחתיים. פרופיל הסיכון המעשי נמוך מאוד, אבל הוא לא אפס, והוא גדל עם כל אחד מאלה: מספר החברים, פרסום הקישור, גביית כסף, ואינדוקס במנועי חיפוש.

**חמישה קווים שמחזיקים את זה במקום הנכון:**
1. **בלי כסף.** לא מנוי, לא תרומה, לא פרסומות. כסף הופך את זה למסחרי ומשנה הכול.
2. **בלי קישור ציבורי.** הזמנה בלבד; `noindex`; הקטלוג לא נגיש בלי התחברות.
3. **מעגל קטן ומוגדר.** עשרות, לא מאות. רשימה שמית שהבעלים מתחזק.
4. **בלי הפצה הלאה.** צפייה בלבד; בלי הורדה לחברים; כתובות חתומות קצרות־מועד.
5. **הסרה לפי בקשה.** אם בעל זכויות פונה — הפריט יורד. לכן צריך כפתור "הסר פריט" שעובד.

**מה כן נקי לגמרי:** תוכן שהבעלים הפיק או צילם בעצמו, הרצאות בנחלת הכלל, מסמכי SEC, ותוכן שהרישיון שלו מתיר שיתוף (Creative Commons). שווה לסמן כל פריט בקטלוג בשדה `rights` — `own` / `licensed` / `fair-use-claim` / `unclear` — כדי שתמיד יהיה ברור מה אפשר לשתף ומה רק לצפייה אישית. **זה שדה במודל הנתונים, ולכן הוא שייך לגל 1 ולא לדיעבד.**

### 12.6 ההערכה המעודכנת

| גל | מה | הערכה | שינוי |
|---|---|---|---|
| **0 — היתכנות** | סטרימר, `adb connect`, HLS מ־R2 ב־Media3 | 1–2 ימים | — |
| **1 — מודל הקטלוג** | ישויות, שאילתות שמורות, עריכה ידנית, FTS5, **+ שדה `rights` לכל פריט** | שבוע–שבועיים | +יום |
| **1ב — שכבת החברים** | תפקידים ב־`lib/accounts.js`, הזמנה בקוד, ביטול מיידי, מכסה לחבר, "מה משותף" | **3–5 ימים (חדש)** | +גל |
| **2 — אפליקציית TV** | שורות, כרטיסים, דף פריט, D‑pad, נגן Media3 | שבועיים | — |
| **3 — החיפוש בכתוביות** | אינדקס cues, "משפט + זמן", קפיצה מדויקת | שבוע | — |
| **4 — חילוץ ישויות** | מהתמלול: דוברים, חברות, נושאים | שבוע | — |
| **5 — מסך הבית** | ערוץ `PreviewProgram`, Play Next, Cast Connect | 3–5 ימים | — |
| ~~6 — דרישות Play~~ | ~~App Bundle, באנרים, 16KB/64‑bit, QA לחנות~~ | **בוטל** | **−שבוע** |
| **6' — הפצה לחברים** | APK ל־GitHub Releases (כמו Studio DM), מסך "הזמנת חבר", הוראות התקנה | **1–2 ימים** | −5 ימים |

**סה"כ: 6.5–8.5 שבועות** (במקום 7–9). שכבת החברים נכנסת, דרישות החנות יוצאות, והמאזן כמעט זהה — אבל **בלי ביקורת חיצונית, בלי לוחות זמנים של אישור, ובלי תלות בגוגל.**

### 12.7 שתי החלטות שנותרו פתוחות

1. **יוטיוב — embed או רק מה שכבר אצלך?** embed חוקי אבל מביא את הנגן של יוטיוב, בלי התרגומים ובלי החיפוש בכתוביות. **ההמלצה: רק מה שכבר ב־R2 שלך.** זה גם הנכון משפטית וגם היחיד שנותן את היכולות.
2. **כמה חברים, ומי מזמין?** אם רק הבעלים מזמין — פשוט. אם חבר יכול להזמין חבר — זה כבר לא מעגל סגור, וכל חמשת הקווים בסעיף 12.5 נחלשים. **ההמלצה: רק הבעלים.**

---

## 10. מה לא אומת — לבדוק לפני שמסתמכים

1. **אימות מפתחים של Google ב־2027** — ההמתנה של 24 שעות ומסלול ADB: דיווחים בלבד, לא תיעוד רשמי.
2. **Engage SDK מול Watch Next API** — דיווחי קהילה סותרים על אובדן תמיכה ב־2027. אין הודעה רשמית.
3. **מצב `tv-foundation`** — האם הוקפא ו־`TvLazyRow` התמזג ללאזי הרגיל. הדף הרשמי שותק.
4. **גרסת HDMI, Wi‑Fi ו־Bluetooth של ה־Streamer** — מקורות סותרים; דף המפרט של Google לא נקרא (JavaScript).
5. **ה־SoC MT8696** — מדווח רחב, **לא אושר רשמית ע"י Google**.
6. **תמיכת Media3 ב־IMSC/TTML** — מקורות סותרים.
7. **עלות `search.list` ב־YouTube API אחרי המעבר למכסה גרנולרית (1/6/2026)** — המקורות נותנים מספרים שונים.
8. **"Target API 34 מ־יולי 2026" ל־Android TV** — מקור משני אחד בלבד; לא אומת מול Google.

---

## 11. מקורות

**רשמי (developer.android.com):**
- [Use Jetpack Compose on Android TV](https://developer.android.com/training/tv/playback/compose) · [Using the Leanback UI toolkit (מיושן)](https://developer.android.com/training/tv/playback/leanback) · [Create and run a TV app](https://developer.android.com/training/tv/get-started/create)
- [TV app quality](https://developer.android.com/docs/quality-guidelines/tv-app-quality) · [Android multi-platform app quality guidelines](https://support.google.com/googleplay/android-developer/answer/18058043)
- [Channels on the home screen](https://developer.android.com/training/tv/discovery/recommendations-channel) · [Improve Engagement on Watch Next (codelab)](https://developer.android.com/codelabs/watchnext-for-movie-tv-episodes)
- [HLS in Media3](https://developer.android.com/media/media3/exoplayer/hls) · [Kotlin Multiplatform](https://developer.android.com/kotlin/multiplatform)
- דוגמאות: [android/tv-samples](https://github.com/android/tv-samples) (TvMaterialCatalog, JetStreamCompose)

**חומרה:**
- [FlatpanelsHD — Google TV Streamer review](https://www.flatpanelshd.com/review.php?subaction=showfull&id=1729233401) · [Android TV Guide — Google TV Streamer 4K](https://www.androidtv-guide.com/streaming-gaming/google-tv-streamer/) · [Android Police — ה־SoC](https://www.androidpolice.com/new-google-tv-streamer-sports-a-mediatek-chip/) · [AndroidPCTV review](https://androidpctv.com/google-tv-streamer-4k-review/) · [Wikipedia — Chromecast](https://en.wikipedia.org/wiki/Chromecast)

**התקנה מחוץ לחנות:**
- [All About Chromecast — ADB on Google TV Streamer](https://allaboutchromecast.com/using-adb-on-google-tv-streamer/) · [DEV — Sideloading and traffic inspection](https://dev.to/yugp/sideloading-and-traffic-inspection-on-google-tv-streamer-a-qa-setup-guide-4bfe) · [TapTap — install APK on Android TV](https://taptapgo.tv/articles/install-apk-on-android-tv) · [Sideloading on Android TV in 2026](https://tuneline.app/blog/sideloading-on-android-tv-in-2026-what-still-works)

**ארכיטקטורה ושיתוף קוד:**
- [Silo-Server/silo-android — טלפון + TV בקוד משותף](https://github.com/Silo-Server/silo-android) · [Sharing content in Compose Multiplatform](https://kotlinlang.org/docs/multiplatform/compose-share-feature.html) · [Jellyfin — Metadata Management](https://deepwiki.com/jellyfin/jellyfin/2.2-metadata-management) · [Kometa — Jellyfin differences (smart playlists)](https://kometa.wiki/en/nightly/config/jellyfin_differences/)

**תוכן וזכויות:**
- [CNBC Warren Buffett Archive FAQs](https://buffett.cnbc.com/2018/05/04/warren-buffett-archive-faqs.html) · [CNBC Launches the Warren Buffett Archive](https://www.cnbc.com/2018/05/05/cnbc-launches-the-warren-buffett-archive.html) · [Berkshire annual meeting transcripts 1994–2026](https://www.good-investing.net/berkshire-hathaway-annual-meeting/transcripts/)
- [YouTube — Embed videos & playlists](https://support.google.com/youtube/answer/171780) · [Complying with YouTube's Developer Policies](https://developers.google.com/youtube/terms/developer-policies-guide) · [YouTube API Services ToS — revision history](https://developers.google.com/youtube/terms/revision-history)
- [Swatch Group v. Bloomberg — fair use בשיחות משקיעים](https://natlawreview.com/article/release-earnings-call-audio-recording-qualifies-fair-use-news-reporting-swatch-group)

**עלויות (סוכנויות — כיווני בלבד):**
- [Forasoft — Video streaming app development cost](https://www.forasoft.com/blog/article/video-streaming-app-development-cost-how-much) · [Appinventiv — Custom OTT development cost](https://appinventiv.com/blog/ott-app-development-cost/) · [OTT Engine — Publish an Android TV app](https://www.ottengine.com/blog/how-to-publish-android-tv-app-google-play)

# אפליקציית הזרמת וידאו לטלוויזיות סמסונג (Tizen) — והתקנה מחוץ לחנות

מחקר 13/12/2026. כל העובדות כאן נבדקו מול המקורות הרשמיים של סמסונג או מול מימושים אמיתיים (Jellyfin‑Tizen, Apps2Samsung/TizenBrew, hls.js, Shaka). היכן שמקור רשמי וניסיון השטח סותרים — מסומן במפורש.

## 0. התשובה בשורה

כן — אפשר, וזה נתיב מתועד ורשמי של סמסונג: אפליקציית **web** ארוזה כ־`.wgt`, מותקנת דרך **Developer Mode** ברשת המקומית. אבל "מחוץ לחנות" אצל סמסונג **אינו** כמו APK באנדרואיד: החבילה חייבת להיות חתומה, והחתימה **נעולה למספר הסידורי של כל טלוויזיה ספציפית (DUID)** — עד 50 טלוויזיות לתעודה. כלומר: שימוש אישי/צוותי/לקוחות ספורים — פשוט. הפצה פתוחה — לא קיימת בלי חנות, אלא אם כל משתמש חותם לעצמו עם חשבון סמסונג שלו.

---

## 1. הפלטפורמה

### 1.1 גרסאות Tizen לפי שנת דגם (מקור: Web Engine Specifications הרשמי)

| שנה | Tizen | מנוע דפדפן |
|---|---|---|
| 2026 | 10.0 | Chromium M130 |
| 2025 | 9.0 | Chromium M120 |
| 2024 | 8.0 | Chromium M108 |
| 2023 | 7.0 | Chromium M94 |
| 2022 | 6.5 | Chromium M85 |
| 2021 | 6.0 | Chromium M76 |
| 2020 | 5.5 | Chromium M69 |
| 2019 | 5.0 | Chromium M63 |
| 2018 | 4.0 | Chromium M56 |
| 2017 | 3.0 | Chromium M47 |
| 2016 | 2.4 | WebKit |
| 2015 | 2.3 | WebKit (חלק מהדגמים — Orsay/Legacy) |

- מ־2023 ואילך סמסונג מספקת **שדרוגי מערכת הפעלה** לטלוויזיות, כך שה־user agent של אותו דגם משתנה עם הזמן. אסור להסיק יכולות משנת הדגם בלבד — לקרוא בזמן ריצה.
- דגמי 2014 ומטה (Orsay) — פלטפורמה אחרת לגמרי, לא Tizen, לא רלוונטית.
- זיהוי בזמן ריצה: `navigator.userAgent`, `webapis.productinfo.getFirmware()`, `webapis.productinfo.getModel()`, `tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version')`.

### 1.2 סוג האפליקציה

- **רק אפליקציית Web, ארוזה כ־`.wgt`.** ה־FAQ הרשמי (Application Testing Q25) אומר מפורשות ש־`.tpk` (נייטיב/‏.NET) **אינו נתמך** בטלוויזיות. גם Tizen .NET לטלוויזיה כבר לא נתיב.
- מעשית: HTML+CSS+JS רגילים, עם `config.xml` (W3C Widget) + ה־API של סמסונג (`webapis.*`) ושל Tizen (`tizen.*`).
- רזולוציית עבודה: **1920×1080** בדגמי UHD, **1280×720** בדגמי FHD.

---

## 2. כלי הפיתוח — מצב 2026 (השתנה!)

**Tizen Studio (ה־IDE מבוסס Eclipse) הוכרז כמיושן.** ההכרזה הגיעה עם Tizen 9.0 במרץ 2025; תחזוקה נמשכה עד סוף 2025; גרסה **6.1** הוסיפה פופ־אפ שמודיע על ההוצאה משימוש בגרסה הבאה; הפסקת התמיכה הרשמית מתחילה ב־Platform 10 / SDK 6.5. גם **Dynamic Analyzer** נסגר, בלי יורש.

| כלי | מצב | הערה |
|---|---|---|
| **Tizen Extension for VS Code** (`samsungtvsdk` / `tizen.vscode-tizen-csharp`) | היורש הרשמי | יצירת פרויקט, תעודות, בניית `.wgt`, חיבור לטלוויזיה ופריסה. מפתחי Jellyfin דיווחו שזה עבד להם "בפעם הראשונה" |
| **Tizen Core CLI (`tz`)** / `tizen` CLI | פעיל | `tz install` של `.wgt` לטלוויזיה עובד |
| **`sdb`** | פעיל | גשר ההתקנים, זהה ב־Studio וב־VS Code |
| **Tizen Studio 6.1 + TV Extension** | עובד, מיושן | **TV Extension Image 10.0.0 (26/2/2026) עדיין יוצא כתוסף ל־Tizen Studio**, וכך גם אימג׳י האמולטור — צד ה־TV טרם השלים את המעבר |
| **Samsung/tizen-agent-skills** (GitHub) | חדש | אוסף skills רשמי של סמסונג לסוכני AI: התקנת SDK, בניית `.wgt`, אמולטורים, `sdb`, תעודות, Web Inspector, Playwright. כולל CLI בשם `tizen-sdk` עם 36 פקודות |

**מסקנה מעשית:** VS Code + CLI הוא הנתיב להתחיל בו היום, אבל צריך עדיין את ה־TV SDK/TV Extension מתשתית Tizen Studio כדי לקבל אמולטור וספציפיקציות TV. התיעוד עבר מ־`docs.tizen.org`/`developer.tizen.org` ל־`samsungtizenos.com` — קישורים שמורים עלולים להישבר.

---

## 3. ההתקנה מחוץ לחנות — Developer Mode

### 3.1 השלבים הרשמיים (developer.samsung.com)

1. קושחה עדכנית בטלוויזיה; המחשב והטלוויזיה באותה רשת.
2. Smart Hub ← לוח **Apps** ← גלילה ל־**App Settings**.
3. להקליד **`12345`** בשלט או במקלדת שעל המסך (ב־Tizen 10 — תחת App Settings).
4. בחלון שנפתח: Developer mode ← **On**.
5. להזין את **כתובת ה־IP של המחשב** שיתחבר לטלוויזיה (לא של הטלוויזיה!) ← OK.
6. **לאתחל את הטלוויזיה.** אם "Samsung Instant On" דלוק — לנתק מהחשמל ולא רק לכבות; מצב המתנה אינו אתחול.
7. אחרי האתחול מופיע "Develop Mode" בראש לוח ה־Apps.

חיבור: `sdb connect <IP-של-הטלוויזיה>` ואז `sdb devices`, או דרך Remote Device Manager.

### 3.2 פרטים טכניים שחשוב לדעת

- **פורט `26101`** — גשר הפיתוח. סמסונג: "לא ניתן לפתוח אותו בנפרד"; הטלוויזיה פותחת אותו בעצמה כשמצב המפתח עולה כמו שצריך.
- **מארח אחד בלבד.** הטלוויזיה מקבלת חיבורי פיתוח מכתובת IP אחת. מחשב שני באותה רשת לא יתחבר, ואם ה־IP של המארח השתנה (DHCP!) — הטלוויזיה פשוט מפסיקה לקבל, בלי הודעה. **להקצות IP קבוע למחשב.**
- בדיקת מצב: `http://<tv>:8001/api/v2/` מציג את דגל מצב המפתח ואת כתובת המארח השמורה. ערכים ריקים = מצב המפתח מעולם לא הוגדר.
- אם הפורט סגור למרות שהכול נראה תקין — **אתחול קר**: לנתק מהחשמל ~30 שניות.
- **התקנה מ־USB בטלוויזיות ביתיות כבר לא נתמכת** ("for security reasons"). קיים "USB Demo Packaging Tool" דרך Seller Office, אבל הוא מגיע עם **טיימר של 30 יום** (מצב הדגמה).
- `tizen install-permit -t <target>` — צריך לאשר התקנות כשמשתמשים בתעודת Samsung.

### 3.3 מה שמסתירים באותיות הקטנות

| מגבלה | מקור | משמעות |
|---|---|---|
| **מגבלת זיכרון 120MB** | FAQ רשמי, Other Features Q8: אפליקציה שהותקנה דרך Tizen Studio לבדיקות מוגבלת ל־"maximum 120 MB of memory" | **זו המגבלה הקשה ביותר ל־sideload.** אפליקציית וידאו עם DOM גדול + hls.js + buffer נוגעת בתקרה הזאת בקלות |
| **מנטר יציבות** | FAQ רשמי, Other Features Q8: מדגמי 2017 ואילך הטלוויזיה סוגרת תהליכים אוטומטית כדי לפנות זיכרון | קריסות "בלי סיבה" תחת עומס |
| **"האפליקציה נמחקת בכיבוי"** | FAQ רשמי, Application Testing Q7: "apps installed through Tizen Studio are uninstalled when the TV is switched off or disconnected" — ומוגדר כהתנהגות מכוונת | ראו 3.4 |
| **אין root, אין לוגי מערכת, אין פרופיילינג זיכרון** | FAQ רשמי Q21/Q22/Q20 | דיבוג רק דרך Web Inspector |
| **אין לוגי קריסה** | FAQ רשמי Q16 — ממליצים על watchdog משלכם | |
| **DRM רק במכשיר אמיתי** | FAQ רשמי Q10 | אין לבדוק DRM באמולטור |
| **אין בדיקות אוטומטיות, אין proxy** | FAQ רשמי Q15/Q26 | QA ידני בלבד |
| **Web Inspector מתנתק כשאין אפליקציה רצה** | FAQ רשמי Q14, ויש בעיות עם Chrome חדש (Q19) | |
| **-12 / "Invalid certificate chain"** | שגיאת DUID לא תואם — ההודעה לא מזכירה DUID בכלל | ראו פרק 4 |
| **שגיאה 205** | צריך פרופיל תעודה חדש עם רמת ההרשאה הנכונה, ואז לבנות מחדש | |
| **שגיאה 118** | נגרמת מעריכת ה־`.wgt` אחרי האריזה | לא לגעת בקובץ אחרי `tizen package` |

### 3.4 האם האפליקציה שורדת כיבוי? — הסתירה המרכזית

- **הרשמי:** ה־FAQ של סמסונג (Q7) אומר שאפליקציות מותקנות־Studio נמחקות בכיבוי/ניתוק, וזו התנהגות מכוונת.
- **בשטח:** מעבדת בדיקות שסקרה את זה דיווחה שלסמסונג **אין שעון פקיעה** למצב המפתח (בניגוד ל־LG, שם יש שעון סשן שמוחק אפליקציות כשהוא נגמר), וההגדרות נשמרות עד שמשנים אותן. קהילות Jellyfin/TizenBrew מתקינות ומשתמשות לאורך זמן; מדריך TizenBrew מתאר התקנה "קבועה (בלי פקיעה של 30 יום)" — להבדיל מנתיב ה־USB demo.
- **מה כן ידוע שמוחק:** כיבוי מצב המפתח מסיר את האפליקציות (לא רק מנטרל אותן), ועדכוני קושחה / שדרוג Tizen ידועים כמעיפים אפליקציות שהוזרקו.
- **ההמלצה:** להשאיר את מצב המפתח דלוק, IP קבוע למחשב, ולהחזיק סקריפט חתימה+התקנה מוכן להרצה חוזרת. לתכנן התקנה מחדש **אחרי כל עדכון קושחה** ולפחות פעם בשנה (חידוש תעודה).

---

## 4. תעודות וחתימה — זה הלב, וזה מה שחוסם הפצה

**אין התקנה של חבילה לא חתומה. בשום מצב, כולל מצב מפתח.**

### 4.1 מבנה

פרופיל תעודה = **תעודת מחבר אחת (author)** + **תעודת מפיץ אחת או יותר (distributor)**.

- **Author** — מזהה אתכם. דורש **חשבון מפתח של סמסונג**. חובה לגבות: עדכון לאפליקציה שפורסמה חייב להיחתם באותה תעודת author, אחרת הפלטפורמה רואה אפליקציה אחרת.
- **Distributor** — זו ה"פסאודו־מפיץ" שמגביל התקנה. **רושמים בה את ה־DUID של כל טלוויזיית יעד.** בהגשה לחנות היא מוחלפת בתעודת המפיץ האמיתית של סמסונג.

### 4.2 DUID — המגבלה שמכריעה את כל השאלה

- **עד 50 DUID לתעודת distributor** (מתועד רשמית; כלי צד שלישי מגבילים לפעמים ל־10 מסיבות שלהם).
- החבילה **תתקין רק** בטלוויזיות שה־DUID שלהן רשום בתעודה.
- איפה מוצאים: Menu ← Support ← Contact Samsung ← Unique Device ID. דרך CLI: `sdb shell 0 getduid`. טלוויזיה מחוברת מתווספת אוטומטית.
- **טלוויזיה חדשה = בנייה חדשה.** אי־התאמה נותנת שגיאת "Invalid certificate chain" שלא מזכירה DUID.

זאת המשמעות האמיתית של "התקנה מחוץ לחנות" בסמסונג: זה **לא** ערוץ הפצה. זה ערוץ פיתוח/שימוש־עצמי/פיילוט.

### 4.3 שני סוגי תעודות

| | Samsung certificate | Tizen certificate |
|---|---|---|
| חשבון | דורש חשבון סמסונג | לא דורש כלום, נוצרת מקומית |
| קבלה בטלוויזיות | כל הטלוויזיות מקבלות | חלק מקבלות, חלק מסרבות |
| שימוש | הנתיב הנכון | נפילה אחורה |

**שימו לב ל־2027:** רשות ה־author של Tizen SDK (`Tizen Developers CA`) **מסתיימת ב־1/1/2027**, וכל תעודת Tizen שנוצרת מהכלים הללו מסתיימת באותו יום. רשויות ה־Samsung תקפות עד 2040 ו־2029. לא ידוע בוודאות אם טלוויזיות יסרבו — יש להן קוד שגיאת "expired", אבל הן עדיין מקבלות חותמי distributor ישנים מ־2012 ו־2022. **המסקנה: ללכת על Samsung certificate, לא על Tizen.**

### 4.4 תוקף וחידוש

- סמסונג **לא מפרסמת** את תקופת התוקף. דיווחי שטח מדברים על **שנה** ל־author ול־distributor.
- אין דרך "להאריך" תעודה קיימת. חידוש = **פרופיל חדש** עם ה־author הקיים (`author.p12` + סיסמה): ב"Author Certificate" בוחרים "Select an existing author certificate". סמסונג מנפיקה author חדש **עם אותו מפתח RSA**.
- אם ה־author פג — יש להסיר את האפליקציה מהטלוויזיה לפני התקנת החבילה החדשה (הטלוויזיה מקבלת עדכון רק מאותו author).
- חידוש distributor בלבד (להוספת DUID) — שומר על יכולת העדכון.

### 4.5 רמות הרשאה

- **Public** — לכל מפתח. זה מה שמשתמשים בו ל־sideload.
- **Partner** — שותפי סמסונג; נותנת גם את ה־API ברמת public.
- **Platform** — פנימי בסמסונג.

### 4.6 איך מנפיקים בלי GUI (לאוטומציה/CI)

ה־API האמיתי תועד (reverse engineering, נכון ל־אוקטובר 2025):

- Author: `POST https://svdca.samsungqbe.com/apis/v3/authors` — שדות `access_token`, `user_id`, `platform=VD`, `csr`.
- Distributor: `POST .../apis/v3/distributors` + קריאה ל־`v1` שמחזירה `device-profile.xml`. שדות: `privilege_level`, `developer_type=Individual`, `platform=VD`, `csr`.
- CSR: RSA‑2048, `SHA512withRSA`. ה־SAN מכיל `URI:URN:tizen:packageid=` ו־`URI:URN:tizen:deviceid=<DUID>` לכל מכשיר.
- רשויות ל־TV: `vd_tizen_dev_public2.crt` / `partner2` / `platform2`.
- נקודות הקצה הישנות ב־`dev.tizen.samsung.com/apis/v2` הוחלפו ב־10/2025.

---

## 5. הזרמת וידאו — הליבה הטכנית

### 5.1 שלוש דרכים לנגן, וההבדל קריטי

| | `<video>` רגיל | MSE (hls.js / Shaka / dash.js) | **AVPlay** (`webapis.avplay`) |
|---|---|---|---|
| מה זה | תג HTML5 | הנגן שלכם מעל Media Source Extensions | הנגן הנייטיב של סמסונג |
| הזרמה אדפטיבית | לא באמת | כן | כן (HLS, DASH, Smooth) |
| **H.264 מעל FHD** | — | **לא! MSE מוגבל ל־1920×1080 ב־H.264 גם בדגמי UHD/8K** | כן |
| 4K/8K | לא | רק VP9/WebM (עד 4K60) ו־HEVC/AV1 בדגמים מתאימים | כן, עם `SET_MODE_4K` / `FIXED_MAX_RESOLUTION` |
| DRM | EME | EME (Widevine/PlayReady) | `setDrm()` |
| יציבות בדגמים ישנים | נמוכה | בעייתית | הכי טובה |

**הממצא הכי חשוב כאן:** Shaka Player הוסיף במפורש (PR #11074, נובמבר 2026) **פילטר שמונע בחירת מסלולי H.264 מעל FHD ב־Tizen**, כי MSE שם לא תומך בזה — גם בטלוויזיות 4K. כלומר: **אם רוצים 4K ב־H.264 — חייבים AVPlay.** אם התוכן ב־VP9 או HEVC/AV1 — MSE יכול.

### 5.2 בעיות ידועות של hls.js על Tizen

- **Issue 8248** — נתקעות ההשמעה כש־hls.js מפנה את ה־IDR של הסגמנט המתנגן אחרי `QuotaExceededError`. צוות אחד ראה **18 תקיעות בסשן של 4:45 דקות** אחרי שדרוג ל־1.7.4.
- **Issue 7106** — התדרדרות ביצועים בזרמים ארוכים; זמן ה־"appending" מטפס מעל 5000ms והאפליקציה "נטחנת" וקורסת (Tizen 7.0).
- **Issue 8146** — השמעה מוצפנת נתקעת בלי שגיאה כש־CDM לא יורה `keystatuseschange` (Tizen 3.0 / Chrome 47).
- **Issue 6562** — קריסות וידאו בטלוויזיות 2023.
- פרויקטי TV אמיתיים (KaashDev/TVapp, NuvioTVSmart) עברו ל־**AVPlay כמנוע ראשי ו־hls.js כנפילה אחורה**, אחרי שגילו ש־`<video>`+MSE לא אמין ל־HLS חי בקושחות ישנות.
- Shaka: Tizen 2017 **נבדק ונתמך רשמית** ע"י הצוות; 2016 — תמיכת קהילה. זה כנראה האופציה הטובה ביותר אם הולכים על MSE.

### 5.3 AVPlay — ה־API בפועל

מחזור חיים: `open` → `setStreamingProperty` / `setDrm` (ב־IDLE) → `prepareAsync` (עדיף על `prepare`) → `play` / `pause` / `stop` → `close`. בנוסף: `suspend`/`restore(Async)` למולטיטסקינג, `seekTo`, `jumpForward/Backward`, `setSpeed`, `setLooping`, `setSeamlessLooping`.

תצוגה: `setDisplayRect`, `setDisplayMethod`, `setDisplayRotation`, `setVideoRoi`, `setVideoStillMode`.
מסלולים וכתוביות: `setSelectTrack`, `getCurrentStreamInfo`, `getTotalTrackInfo`, `setSilentSubtitle`, `setExternalSubtitlePath`, `setSubtitlePosition`, `enableAudioStream`/`disableAudioStream`.
חדש: `getSubState` (מ־9.0, מוסיף מצב PRELOAD), `getVideoSize` ו־`getCodecInfo` (מ־10.0).

**מאפייני הזרמה** (`setStreamingProperty`):
- לכתיבה: `COOKIE`, `USER_AGENT`, `PREBUFFER_MODE`, `ADAPTIVE_INFO`, `SET_MODE_4K`, `LISTEN_SPARSE_TRACK`
- לקריאה: `IS_LIVE`, `AVAILABLE_BITRATE`, `GET_LIVE_DURATION`, `CURRENT_BANDWIDTH`

`ADAPTIVE_INFO` — מחרוזת מופרדת ב־`|`:

```js
var s = 'BITRATES=5000~10000|STARTBITRATE=HIGHEST|SKIPBITRATE=LOWEST';
webapis.avplay.setStreamingProperty('ADAPTIVE_INFO', s);
webapis.avplay.prepare();
```

פרמטרים: `BITRATES` (טווח `5000~50000` או ערך קבוע), `FIXED_MAX_RESOLUTION` (ל־4K/8K כשה־manifest לא מגדיר רזולוציות), `STARTBITRATE`/`SKIPBITRATE` (`LOWEST`/`HIGHEST`/`AVERAGE`/מספר), `START_TIME` (חידוש בשידור חי, במילישניות). חייב להיקרא במצב IDLE.

`COOKIE` ו־`USER_AGENT` חשובים במיוחד — כך מעבירים אימות ל־CDN כשהסגמנטים מאחורי הרשאה.

### 5.4 DRM

- `setDrm()` דורש את ההרשאה `drmplay` ונקרא במצב IDLE. פעולות: `SetProperties`, `InstallLicense`, `ProcessInitiator`, `widevine_license_data`.
- סוגים: `PLAYREADY` (מצב GenChallenge מ־4.0), `WIDEVINE_CDM` (מ־5.0 — להשתמש ב־`EME_WIDEVINE_CDM`). `VERIMATRIX` לא נתמך מ־7.0. המאפיין `WIDEVINE` **מיושן מ־Tizen 4.0**.
- ב־Tizen 10.0 (2026): **PlayReady v4.5 (SL3000)** ו־**Widevine Modular v18.5**. יש דיווחים (לא רשמיים) שסמסונג מסמנת PlayReady כמיושן בדגמים חדשים ושצריך להוביל עם Widevine — **לא אומת מול release notes רשמיים**, צריך לבדוק פר דגם.
- **הצפנה לפי פרוטוקול:** DASH — PlayReady + CENC (CTR), ו־CBCS מדגמי 2019. HLS — AES‑128, PlayReady בפורמט CMAF מדגמי 2020, CENC (CTR), CBCS מ־2019. **HLS ב־MPEG‑TS תומך רק ב־AES‑128/SAMPLE‑AES/ClearKey — ל־PlayReady או Widevine צריך סגמנטי fMP4.**

### 5.5 קודקים (מה שמופיע רשמית)

- H.264 — **עד FHD בלבד** במסלול ה־MSE.
- VP9/WebM דרך MSE: Tizen 10.0 — 4K/60fps/80Mbps; 2.4 — 4K/60/60Mbps; 2.3 — 4K/60/20Mbps.
- אודיו: MP3, AAC, FLAC, Vorbis, WAV, APE, AIFF, ALAC. WMA עד 10 Pro 5.1 (לא lossless; לא נתמך מ־2025+). RealAudio לא נתמך מדגמי 2026.
- לפרטי HEVC/AV1 ורזולוציות מלאות — דפי "TV Video Specifications" הנפרדים לכל שנה.

### 5.6 שידור חי

`jumpForward()`, `jumpBackward()` ו־`seekTo()` מוגבלים בשידור חי — צריך שהשרת ישמור סגמנטים מהעבר ומהעתיד, והטווח מוגבל אליהם. בטבלת סמסונג, live seek מסומן כנתמך ב־MPEG‑DASH; ל־HLS ול־Smooth אין סימון.

---

## 6. ממשק: שלט ומסך

- הרשאה נדרשת: `http://tizen.org/privilege/tv.inputdevice`.
- גילוי מקשים: `tizen.tvinputdevice.getSupportedKeys()`; רישום: `registerKey('Name')` או `registerKeyBatch([...])` (מ־2016, מקצר זמן עלייה).
- **לא צריך לרשום**: ArrowLeft/Up/Right/Down, Enter, Back.
- קודים מרכזיים: Back **10009**, Enter 13, חיצים 37–40, צבעוניים 403–406 (אדום/ירוק/צהוב/כחול), MediaPlayPause 10252, MediaRewind 412, MediaFastForward 417, MediaPlay 415, MediaPause 19, MediaStop 413, MediaTrackPrevious 10232, MediaTrackNext 10233, Exit 10182, Tools 10135, Info 457.
- **לחיצה מול לחיצה ארוכה:** Rewind קצר = `MediaRewind`, ארוך = `MediaTrackPrevious`. Back קצר = `Back`, ארוך = `Exit` (בשלט החכם).
- `MediaTrackPrevious`/`Next` לא נתמכים באמולטור.
- מולטיטסקינג (Q1 ב־FAQ): חובה לשמור ולשחזר מצב כשהמשתמש עובר אפליקציה — תנאי לפרסום בחנות. `background-support` חייב להישאר `disable`; האפליקציה נעצרת כשהיא מוסתרת, ולכן `getTime()` לא אמין אחרי חזרה — להביא זמן מהשרת (Q7).
- אין צילום מסך (Q18), אין שליטה קולית בתוך אפליקציה (Q4), אין overlay (Q10). PiP דרך TVWindow API.
- שומר מסך: AppCommon API. ביטול חשוב באפליקציית וידאו.

---

## 7. כל נתיבי ההפצה — טבלת השוואה

| נתיב | למי | עלות | מגבלת מכשירים | עמידות |
|---|---|---|---|---|
| **Developer Mode + `.wgt` חתום** | פיתוח, שימוש עצמי, פיילוט | חינם | **עד 50 DUID לתעודה** | מצב מפתח חייב להישאר דלוק; חידוש תעודה ~שנתי; עדכון קושחה עלול למחוק |
| **Samsung Apps TV Seller Office** (החנות) | הפצה אמיתית | חינם, אבל אישור ידני לחשבון + הסמכה (certification) לכל גרסה | ללא | מלאה |
| ↳ **Public seller** | | | | משיק **בארה"ב** |
| ↳ **Partner seller** | | | | מדינות אחרות דורשות הסכם שותפות עם סמסונג — תהליך נפרד ואיטי |
| **Hosted app** (ה־`.wgt` רק מצביע ל־URL) | | | | **פתוח רק לשותפי Seller Office** — צריך לפנות ל־Content Manager |
| **URL Launcher / Custom App** | **רק מסכים מסחריים (SSSP/Signage/Hospitality)** | חינם | ללא | רשמי ויציב — אבל **לא קיים בטלוויזיה ביתית** |
| **USB Demo Packaging Tool** | הדגמות בחנות | | | **טיימר 30 יום** |
| **כלי קהילה** (Apps2Samsung, TizenBrew, jellyfin-tizen-builds) | משתמשי קצה טכניים | חינם | כל משתמש חותם לעצמו | לא רשמי; תלוי בקושחה |
| **הדפדפן של הטלוויזיה / PWA** | הכי פשוט | חינם | ללא | אין AVPlay, אין DRM, UX של דפדפן |
| **Cast / AirPlay 2 / Miracast** | הזרמה מהטלפון | חינם | — | AirPlay 2 מדגמי 2018+; Google Cast ב־2026 ובהדרגה ל־2023–2025; Smart View הוחלף ב־SmartThings ב־10/2020 |

### 7.1 הערה על כלי הקהילה

`Apps2Samsung` / `TizenBrew` פותרים בדיוק את חסם ה־DUID: הם מריצים אצל המשתמש את תהליך החתימה (עם חשבון הסמסונג שלו או עם תעודת Tizen מקומית) ומתקינים `.wgt` או מאגר GitHub ישירות. הם תומכים בטלוויזיות **מ־2015 ואילך** כולל מקרנים ומסכים חכמים; תוספי Jellyfin דורשים Tizen 4+. **אלה כלים לא רשמיים** — סמסונג לא מתחייבת להם, ועדכון קושחה עלול לשנות התנהגות. אם רוצים להפיץ לקהל רחב בלי חנות, זה הדפוס שעובד בפועל: **מפיצים קוד/`.wgt` + מתקין שחותם מקומית**, לא קובץ חתום מראש.

---

## 8. מה זה אומר ל־THE SNOWBALL

הסטודיו כבר מייצר HLS ב־R2 ויש לנו נגן מעל hls.js (`docs/studio-player-research.md`). הנה התרגום לטלוויזיה:

### מה מתגלגל כמו שהוא
- כל שכבת ה־HTML/CSS/JS. אפליקציית Tizen היא אתר ארוז.
- HLS מ־R2 — נתמך, גם ב־AVPlay וגם ב־MSE.
- הזכוכית, הטיפוגרפיה והתקנים — עובדים ב־Chromium M94+ (2023 ומעלה). בדגמים ישנים יותר צריך בדיקה.

### מה חייב להשתנות
1. **הנגן.** הטוען שלנו מעל hls.js יעבוד — אבל עם סיכון התקיעות המתועד, ובלי 4K ב־H.264. **ההמלצה: AVPlay כמנוע ראשי בטלוויזיה, הנגן הקיים כנפילה אחורה.** זה אומר שכבת הפשטה מעל הנגן — שכבר קיימת אצלנו בחלקה.
2. **120MB.** זו המגבלה שתכאיב. `studio.js` הוא 630KB והליבה גדולה. צריך בנייה ייעודית לטלוויזיה: רק המסכים הדרושים, בלי העורכים, בלי מגדל הפיקוח.
3. **ניווט בשלט.** כל המסכים צריכים מיקוד D‑pad: `ArrowUp/Down/Left/Right` + Enter + Back (10009) ← ממופה ל"חזור" שלנו. זה דווקא משתלב טוב עם `modalPush`/`modalDone` ועם ה־CloseWatcher.
4. **אין `confirm/alert/prompt`** — כבר הכלל שלנו, מתאים.
5. **COOKIE / USER_AGENT ב־AVPlay** — כך מעבירים הרשאה ל־R2 אם הסגמנטים חתומים. חשוב: AVPlay הוא תהליך נפרד, הוא **לא** יורש עוגיות מה־WebView.
6. **פרטיות:** ה־DUID הוא מזהה מכשיר ייחודי. אם הוא נכנס אי־פעם לקוד/לוג/יומן — זה מידע אישי לפי `docs/privacy.md`. להתייחס אליו כמו ל־Query ID.
7. **CSP**: מקור הרשת של R2/`api.thesnowball.app` צריך להיכנס ל־`config.xml` (`<access origin>` / `<tizen:allow-navigation>`), לא רק ל־meta.

### הנתיב הזול ביותר (אם המטרה היא רק "לראות את הסרטונים שלי בטלוויזיה")
1. **היום, אפס עבודה:** לפתוח את `studio.thesnowball.app` בדפדפן של הטלוויזיה. עובד, מכוער, בלי AVPlay.
2. **מחר, יום עבודה:** `.wgt` דק שעוטף את האתר (`<content src="https://studio.thesnowball.app">` + `allow-navigation`) + ניווט שלט. **אבל:** hosted app רשמי שמור לשותפים, וב־sideload זה עובד בפועל אבל עם דיווחים לא פתורים על URL־ים שלא נטענים בהתקן. צריך בדיקה.
3. **הנכון, שבוע–שבועיים:** אפליקציית TV ייעודית — ספרייה + נגן AVPlay, בנייה מצומצמת, D‑pad.

---

## 9. סדר עבודה מוצע (אם מחליטים ללכת על זה)

| גל | מה | למה קודם |
|---|---|---|
| **0** | לוודא שיש טלוויזיית סמסונג 2019+ בבית, לקרוא את ה־DUID, להדליק מצב מפתח, IP קבוע למחשב, `sdb connect` מוצלח | בלי זה אין כלום, וזו גם הנקודה שבה רוב הפרויקטים נתקעים |
| **1** | VS Code + Tizen extension + TV SDK; חשבון מפתח סמסונג; פרופיל תעודה **Samsung / Public** עם ה־DUID; "Hello World" `.wgt` שמותקן ועולה | מאמת את כל שרשרת החתימה לפני שכותבים קוד |
| **2** | הוכחת היתכנות לנגן: קליפ HLS אמיתי מ־R2, AVPlay מול hls.js, מדידת זיכרון ב־Web Inspector מול תקרת 120MB | כאן מתגלה אם הרעיון בכלל עומד |
| **3** | ניווט D‑pad + מסך ספרייה מצומצם | |
| **4** | כתוביות (`setExternalSubtitlePath` / מסלולים פנימיים), חידוש השמעה, מולטיטסקינג (`suspend`/`restore`) | |
| **5** | סקריפט חתימה+התקנה אוטומטי לחידוש שנתי ואחרי עדכון קושחה | החוב התפעולי האמיתי |

**שעת עבודה מול תועלת:** גל 0–2 הם ~יום–יומיים ומגלים 90% מהסיכון. אני לא ממליץ לכתוב שורת קוד לפני שגל 0 עבר על טלוויזיה אמיתית.

---

## 10. מה לא אומת — לבדוק לפני שמסתמכים

1. **האם אפליקציה שהוזרקה שורדת כיבוי חשמל.** הרשמי אומר שלא, השטח אומר שכן. **לבדוק על הטלוויזיה שלכם** לפני שבונים על זה.
2. **תקופת התוקף המדויקת** של author/distributor ל־TV. סמסונג לא מפרסמת; דיווחים אומרים שנה.
3. **האם טלוויזיות יסרבו ל־Tizen CA אחרי 1/1/2027.** לא ידוע. (לא רלוונטי אם משתמשים ב־Samsung certificate.)
4. **האם PlayReady באמת מיושן** בדגמים חדשים. מקורות משניים בלבד.
5. **מגבלת 120MB** — מנוסחת כ"apps installed through Tizen Studio for testing". לא ברור אם היא חלה גם על התקנה דרך VS Code/`tz`, ואם היא חלה על אפליקציה מהחנות.
6. **hosted app ב־sideload** — יש דיווחי שטח על URL־ים שלא נטענים בהתקן למרות `access origin="*"` ו־`allow-navigation`; לא נפתר בפורום.
7. **Google Cast בסמסונג** — מקורות סותרים לגבי אילו דגמים ובאילו אזורים.

---

## 11. מקורות

**רשמי (developer.samsung.com):**
- [Connecting to a TV device](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html) · [Creating certificates (TV)](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html) · [Creating certificate (Tizen)](https://developer.samsung.com/tizen/certificate-signing/creating-certificate.html)
- [Quick Start Guide](https://developer.samsung.com/smarttv/develop/getting-started/quick-start-guide.html) · [VS Code Extension](https://developer.samsung.com/smarttv/develop/tools/additional-tools/vscode-extension-new.html)
- [Application Testing Q&A](https://developer.samsung.com/smarttv/develop/faq/application-testing.html) · [Other Features Q&A](https://developer.samsung.com/smarttv/develop/faq/other-features.html) · [Tizen Studio Q&A](https://developer.samsung.com/smarttv/develop/faq/tizen-studio.html)
- [AVPlay API](https://developer.samsung.com/smarttv/develop/api-references/samsung-product-api-references/avplay-api.html) · [Adaptive Streaming](https://developer.samsung.com/smarttv/develop/guides/multimedia/adaptive-streaming.html) · [Media Specifications](https://developer.samsung.com/smarttv/develop/specifications/media-specifications.html) · [Web Engine Specifications](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html)
- [Remote Control](https://developer.samsung.com/smarttv/develop/guides/user-interaction/remote-control.html) · [Retrieving Platform Information](https://developer.samsung.com/smarttv/develop/guides/fundamentals/retrieving-platform-information.html) · [Configuring Web Applications](https://developer.samsung.com/SmartTV/develop/guides/fundamentals/configuring-tv-applications.html)

**כלים ומעבר מ־Tizen Studio:**
- [Tizen Studio 6.1 release notes](https://www.tizen.org/blogs/Tizen/2025/announcing-the-tizen-studio-6-1-release/) · [Samsung/tizen-agent-skills](https://github.com/Samsung/tizen-agent-skills) · [tizen-docs PR #2421 — declare deprecation](https://github.com/Samsung/tizen-docs/pull/2421) · [Tizen Studio Is Deprecated — ניתוח](https://webdevstream.com/tizen-development/tizen-studio-is-deprecated-what-samsung-tv-developers-need-to-know/) · [jellyfin-tizen #389](https://github.com/jellyfin/jellyfin-tizen/issues/389)

**מימושים אמיתיים ותעודות:**
- [jellyfin/jellyfin-tizen](https://github.com/jellyfin/jellyfin-tizen) · [Apps2Samsung FAQ](https://github.com/Apps2Samsung/Apps2Samsung/wiki/FAQ) · [Apps2Samsung #1153 — Tizen CA 2027](https://github.com/Apps2Samsung/Apps2Samsung/issues/1153) · [tizen-cert-cli — Samsung cert API spec](https://github.com/gifflet/tizen-cert-cli/blob/main/docs/SAMSUNG-CERT-API-SPEC.md) · [TizenBrew](https://tizentubecobalt.com/tizenbrew/)

**נגנים ובעיות שטח:**
- [hls.js #8248](https://github.com/video-dev/hls.js/issues/8248) · [#7106](https://github.com/video-dev/hls.js/issues/7106) · [#8146](https://github.com/video-dev/hls.js/issues/8146) · [#6562](https://github.com/video-dev/hls.js/issues/6562) · [shaka-player PR #11074 — H.264 מעל FHD ב־Tizen](https://github.com/shaka-project/shaka-player/pull/11074) · [KaashDev/TVapp PR #10 — AVPlay כמנוע ראשי](https://github.com/KaashDev/TVapp/pull/10) · [Dolby/Optiview — AVPlay limitations](https://optiview.dolby.com/resources/blog/playback/going-big-screen-exhaustive-list-of-samsung-tizens-avplay-limitations/) · [castlabs AVPlay DRM demo](https://github.com/castlabs/drmtoday-tizen-avplay-demo)

**ניתוחי שטח:**
- [RobusTest — Tizen Developer Mode field guide](https://robustest.com/blog/tizen-developer-mode-field-guide) · [RobusTest — Chromium by model year](https://robustest.com/blog/smart-tv-chromium-version-by-model-year) · [Fora Soft — Tizen/webOS 2026](https://www.forasoft.com/learn/ott/articles-ott/smart-tv-apps-tizen-webos) · [FloatLeft — Tizen best practices](https://floatleftinteractive.com/guides/samsung-tizen-tv-development-new-features-and-best-practices/) · [OTT Engine — Seller Office](https://www.ottengine.com/blog/samsung-tizen-app-submission-seller-office)

**מסכים מסחריים (URL Launcher):**
- [EasySignage — Samsung signage](https://easysignage.com/help/installation/samsung-digital-signage/) · [FyreSign — MagicInfo ל־Custom App](https://fyresign.com/en/helpcenter/connect-to-a-screen/samsung-public-display/switching-from-magicinfo-to-custom-app)

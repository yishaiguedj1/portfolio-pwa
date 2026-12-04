> 4/12/2026 · מחקר רשת

# חוות עיבוד וידאו ומתזמני עבודות — מה עושים המקצוענים

## תקציר
1. **מכנה משותף בחוות וידאו**: פירוק עבודה לחלקים בלתי־תלויים (Map), הרכבה (Reduce), וכל משימה קטנה ובעלת טביעת משאבים קבועה. הזיכרון לכל משימה אינו תלוי באורך הסרטון, ולכן אפשר לשריין לפי משימה ולא לפי עבודה.
2. **גודל חלק**: בדיווחים על Netflix — כ־30 שניות עד כמה דקות. ב־Bitmovin גודל החלק משתנה לפי קודק ומורכבות ("Smart Chunking").
3. **שלבי ML כמו תמלול/יישור/דוברים** בפועל אינם נחתכים בקלות כמו קידוד (הקשר, דוברים). לכן השלבים הכבדים בזיכרון צריכים תקרת מקביליות לפי סוג שלב (pool), לא לפי עבודה שלמה.
4. **מתזמני אשכולות** (Kubernetes, Borg, Slurm, Nomad, Ray, HTCondor) משתמשים כולם בצמד: **שריון (request/reservation) שמבוסס על שימוש בפועל** + **גבול קשיח (limit) שחריגה ממנו הורגת רק את המשימה החורגת** — לא את כל המכונה.
5. **Autopilot של Google**: קביעת מגבלה לפי היסטוריית שימוש הורידה את ה־slack מ־46% ל־23% והפחיתה פי 10 עבודות שנפגעו מ־OOM.
6. **Nomad ו־Kubernetes** מפרידים בין "שריון" (לתזמון) ל"תקרה" (לאכיפה) — יתר־הקצאה מבוקרת, עם הסיכון שהמארח ייגמר מזיכרון.
7. **cgroup v2**: `memory.high` הוא מצערת ולא קורבן (לעולם לא מפעיל OOM killer); `memory.max` קשיח; `memory.oom.group` הורג קבוצה כיחידה. מתאים לשכבת בלם לפני הקריסה.
8. **Ray** הורג עבודה מתוך מדיניות (מעדיף משימות שניתן לנסות שוב) ומנסה שוב עם backoff; HTCondor — מחזיק (hold) עבודה שחרגה ומשחרר עם בקשה גדולה יותר.
9. **תורת התזמון**: SRPT/SJF מביאים זמן תגובה ממוצע מינימלי, ובהתפלגות כבדת־זנב אי־ההגינות כלפי עבודות גדולות קטנה מהצפוי; aging ו־backfilling מונעים הרעבה ומנצלים חורים.
10. **המלצה לשרת יחיד**: "בקר קבלה" לפי זיכרון *נמדד לפי שלב* (לא שיא שמור לכל המשך), תורים/מאגרים לפי סוג משאב, שכבת הגנה ב־`memory.high` בתוך הקונטיינר, ניסיון חוזר מחולק לחלקים (checkpoint), ותעדוף SRPT-עם-aging והוגנות בין משתמשים.

> **תיקון מהערה 02:** בתוך gVisor ה־cgroup מדומה ולא אוכף, ולכן `memory.high` (סעיף 10 בתקציר) אפשרי רק על ה־cgroup של הקונטיינר **במארח** — ושם הוא מאט את כל העבודות יחד.

> דרגות אימות: **[אומת]** נקרא ממקור ראשוני/רשמי; **[משני]** דרך סיכום/שיקוף; **[לא אומת]** לא נמצא מקור ראשוני.

---

## 1. פלטפורמות וידאו בקנה מידה

| פלטפורמה | מה מתואר | רמת אימות |
|---|---|---|
| Netflix (Cosmos, VES) | VES מבצע קידוד מקבילי של חלקי וידאו בגלל דרישות השהיה ועמידות. התהליך: חלוקה לחלקים, קידוד עצמאי של כל חלק, חישוב ציון איכות (VMAF) לכל חלק, הרכבה, ואיחוד ציונים. צומת Encoder הוא "Map", צומת Assembler הוא "Reduce". | [משני] מראה של בלוג Netflix: https://noise.getoto.net/2024/04/10/the-making-of-ves-the-cosmos-microservice-for-netflix-video-encoding/ ; https://noise.getoto.net/2024/01/11/rebuilding-netflix-video-processing-pipeline-with-microservices/ (המקור netflixtechblog.com החזיר 403 בסביבה) |
| Netflix — גודל חלק | בהרצאה ב־InfoQ: חלק הוא בדרך כלל כ־30 שניות עד כמה דקות; קידוד מקבילי מאסיבי; בשיא מאות אלפי ליבות במקביל. | [משני] https://www.infoq.com/presentations/video-encoding-netflix |
| Netflix — Archer | פלטפורמת חישוב מבוזרת לעיבוד מדיה. הקשר המדויק ל־Cosmos לא אומת. | [לא אומת] https://atscaleconference.com/videos/archer-a-distributed-computing-platform-for-media-processing/ |
| YouTube / Google | פטנטים מתארים "מקמד" מאסטר שמפצל זרם לחלקי קידוד ושולח למקודדים מקביליים; חלקים שונים במורכבות, ופיצול באמצע סצנה יוצר אי־רציפות בגבולות. לא נמצא מאמר ציבורי שמתאר את הצנרת עצמה. | [משני, פטנטים] https://patents.google.com/patent/US9338467 ; https://patents.justia.com/patent/20150189222 |
| Google — שבב VCU | חומרה ייעודית; דווח על שיפור של 20–33 בניצול חישוב מול שרתים רגילים. | [משני] https://9to5google.com/2021/04/22/youtube-google-custom-chip/ |
| AWS MediaConvert | Accelerated transcoding מיועד לעבודות ארוכות/כבדות (מ־10 דקות ומעלה), עד פי 25 מהירות; מצב Enabled נכשל אם העבודה לא תואמת, Preferred נופל חזרה לרגיל; ממליצים **תור ייעודי** לעבודות מואצות. מנגנון הפיצול הפנימי אינו מפורסם. | [אומת] https://docs.aws.amazon.com/mediaconvert/latest/ug/accelerated-transcoding.html |
| Bitmovin | Split-and-stitch: פיצול, קידוד מקבילי, הרכבה (מעל פי 92 זמן אמת). Smart Chunking: גודל חלק משתנה לפי קודק ומורכבות. חלוקה ישנה גרמה לקפיצות איכות בגבולות. | [אומת חלקית] https://bitmovin.com/blog/split-and-stitch-encoding/ ; https://community.bitmovin.com/t/bitmovin-s-smart-chunking-the-evolution-of-the-split-and-stitch-algorithm/1752 |
| ExCamera (מחקר) | קידוד חלקים זעירים במקביל על Lambda ואז הדבקה סדרתית שמעבירה מצב מקודד בין החלקים. | [אומת] https://www.usenix.org/conference/nsdi17/technical-sessions/presentation/fouladi |
| Mux, Vimeo, מערכות תמלול בענן | לא נמצא מקור ראשוני עם פרטי תזמון/זיכרון. | [לא אומת] |

### מסקנות לשרת שלנו
- **חלקים קטנים ובעלי גודל קבוע** הם המנגנון שהופך זיכרון מ"פונקציה של אורך הסרטון" ל"קבוע למשימה". זה ההבדל המרכזי מהמודל הנוכחי (22MB לדקה).
- **תור ייעודי לסוג עבודה** (המלצת AWS) הוא תקדים לתורים לפי סוג משאב.
- פיצול משפיע על איכות בגבולות. בתמלול זה מקביל לחיתוך באמצע משפט/דובר, ולכן חיתוך בגבולות שקט (VAD) ועם חפיפה.
- לא נמצא ברשת מידע ציבורי על כיצד Mux/Vimeo/שירותי תמלול מתזמנים. אין להניח.

---

## 2. מתזמנים — זיכרון וקריסות

### 2.1 Kubernetes
- **מחלקות QoS**: Guaranteed (request=limit), Burstable, BestEffort. בלחץ משאבים הפינוי הוא BestEffort ראשון, אחר כך Burstable, ו־Guaranteed אחרון; רק Pods החורגים מה־request הם מועמדים. [אומת] https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/
- **Memory QoS (cgroup v2)**: לפי עמוד התיעוד שנקרא, Beta ומופעל כברירת מחדל, אך kubelet **לא** קובע `memory.high` כל עוד `memoryThrottlingFactor` לא הוגדר. נוסחה: `memory.high = request + factor × (limit − request)`. עם `memoryReservationPolicy: TieredReservation` — Guaranteed מקבל `memory.min`, Burstable מקבל `memory.low`. [אומת, לפי הטקסט הנוכחי בעמוד; גרסת ה־KEP וההיסטוריה (KEP-2570) לא נבדקו ישירות] https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/
- **VPA**: ה־recommender מחשב המלצות לפי שימוש היסטורי ונוכחי ושומר מודל פר־קונטיינר. אחוזונים, מרווח ביטחון והתנהגות אחרי OOM — לא אומתו מהעמוד שנקרא. https://github.com/kubernetes/autoscaler/blob/master/vertical-pod-autoscaler/docs/components.md

### 2.2 cgroup v2 (הליבה)
| קובץ | התנהגות | מקור |
|---|---|---|
| `memory.min` | הגנה קשיחה; אם אין מה לשחזר — OOM. | https://docs.kernel.org/admin-guide/cgroup-v2.html |
| `memory.low` | הגנה במאמץ; נשחזר רק כשאין אחר. | שם |
| `memory.high` | **מצערת**: מעל הסף התהליכים מואטים ובלחץ שחזור; "Going over the high limit never invokes the OOM killer"; מומלץ כשיש **מנטר חיצוני** שמגיב. | שם |
| `memory.max` | גבול קשיח; OOM killer בתוך הקבוצה. | שם |
| `memory.oom.group` | הקבוצה היא יחידה אחת: או כולם נהרגים או אף אחד. | שם |
| `memory.pressure` | PSI לזיכרון. | שם |

**משמעות לנו**: ב־gVisor לא אומת באיזו מידה הקבצים האלה משתקפים בתוך ה־sandbox. יש לבדוק בפועל מה מוצג ב־`/sys/fs/cgroup` בתוך הקונטיינר, ואיפה ה־memory.max של המארח נאכף (בקונטיינר החיצוני). [לא אומת]

### 2.3 Google Borg ו־Autopilot
- Borg: ניצולת גבוהה באמצעות admission control, אריזת משימות, **over-commitment** ושיתוף מכונות עם בידוד. [אומת בתקציר] https://research.google/pubs/large-scale-cluster-management-at-google-with-borg/ (פרטי reclamation ו־OOM לא נקראו מהעמוד).
- Autopilot (EuroSys 2020): למידה מהיסטוריית ריצות + היוריסטיקות; ה־slack הממוצע 23% מול 46% בניהול ידני; פי 10 פחות עבודות שנפגעו מ־OOM; מעל 48% מהשימוש. [אומת] https://research.google/pubs/autopilot-workload-autoscaling-at-google-scale/

**לקח**: שריון לפי **ערך מדוד מהיסטוריה** (אחוזון גבוה) עדיף על נוסחה ידנית, וחוסך כמחצית מהבזבוז.

### 2.4 Slurm
- זיכרון הוא משאב נצרך (CR_*_Memory). עם `ConstrainRAMSpace=yes` הגבול הקשיח = הזיכרון שהוקצה × `AllowedRAMSpace`; חריגה מפעילה OOM בליבה שהורג תהליכים בשלב, והשלב מסומן OOM. ב־cgroup v2 Slurm מציב רק `memory.max` (ולא `memory.high`, שלדבריהם מאט גם כשיש זיכרון פנוי). [אומת] https://slurm.schedmd.com/cgroup.conf.html
- **עדיפות מרובת גורמים**: סכום משוקלל של fair-share (תצרוכת היסטורית מול חלק מובטח), age (עד `PriorityMaxAge`, ברירת מחדל 7 ימים), גודל עבודה. [אומת] https://slurm.schedmd.com/priority_multifactor.html
- **Backfill**: עבודה יכולה לרוץ מוקדם אם אינה מעכבת את זמן ההתחלה הצפוי של עבודה בעדיפות גבוהה; תלוי ב**הערכות זמן ריצה** סבירות; `bf_window` לפחות כגבול הזמן המרבי כדי למנוע הרעבה. [אומת] https://slurm.schedmd.com/sched_config.html

### 2.5 HTCondor
- פרקטיקה מתועדת בדיוני הרשימה (לא במדריך): מדיניות hold כש־`MemoryUsage > RequestMemory`, ושחרור עם בקשה מוגדלת עד תקרה (למשל עד פי 2 מההתחלתית). `request_memory` הוא ביטוי. [משני — רשימת תפוצה] https://www-auth.cs.wisc.edu/lists/htcondor-users/2013-December/msg00126.shtml ; https://www-auth.cs.wisc.edu/lists/htcondor-users/2018-January/msg00137.shtml
- Partitionable slots: לא נבדקו בסבב זה. [לא אומת]

### 2.6 Nomad
- `memory` הוא שריון לתזמון; עם `memory_max` הוא הופך לשריון ו־`memory_max` לגבול קשיח (דורש הפעלה ברמת המתזמן). הסיכון: סכום המגבלות הרכות עולה על המארח; בלחץ ממושך Nomad עלול להרוג משימות שחרגו ולתזמן מחדש; ממליצים לשמור `reserved` למארח ו־`oom_score_adj` לשירותי מארח. [אומת] https://developer.hashicorp.com/nomad/docs/job-specification/resources

### 2.7 Ray
- ה־memory monitor הורג עובדים לפי מדיניות. בגרסאות נוכחיות: עובדים סרק קודם (הגדול ביותר), ובין הפעילים מעדיפים משימות שניתן לנסות שוב. במדיניות הישנה: קבוצה לפי caller והנהרגת היא ההתחלה האחרונה. משימה נהרגת מנוסה שוב עם backoff מעריכי עד 60 שניות; אם היא האחרונה של ה־caller — העבודה נכשלת. [משני — סיכום חיפוש של https://docs.ray.io/en/latest/ray-core/scheduling/ray-oom-prevention.html; הדף עצמו החזיר 429 ולא נקרא ישירות]
- תזמון מודע־זיכרון ו"אופטימי": https://www.anyscale.com/blog/automatic-and-optimistic-memory-scheduling-for-ml-workloads-in-ray [לא נקרא]

### 2.8 Airflow ו־Celery
- Airflow pools: מספר סלוטים קבוע לקבוצת משימות; משימה יכולה לתפוס כמה סלוטים (`pool_slots`); מלאה — משימות ממתינות לפי `priority_weight`. [אומת] https://airflow.apache.org/docs/apache-airflow/stable/administration-and-deployment/pools.html
- Celery: לעבודות ארוכות `worker_prefetch_multiplier=1` + `task_acks_late` (המשימה חייבת להיות אידמפוטנטית); לתערובת ארוכות/קצרות — הגדרות עובדים נפרדות, ניתוב לפי זמן ריצה. [אומת] https://docs.celeryq.dev/en/stable/userguide/optimizing.html

### טבלת השוואה
| מערכת | יחידת שריון | אכיפה | בחריגה | אחרי כשל |
|---|---|---|---|---|
| Kubernetes | request | limit (`memory.max`), אופציונלית `memory.high` | OOM לקונטיינר בלבד | אתחול/תזמון מחדש |
| Slurm | זיכרון שהוקצה | `memory.max` | OOM לתהליכי השלב | משתמש מגיש מחדש |
| Nomad | `memory` | `memory_max` | הרג משימה | תזמון מחדש |
| HTCondor | `request_memory` | hold | עבודה מוחזקת | שחרור עם יותר זיכרון |
| Ray | משימה/מונה | memory monitor | הרג מועדף: ניתן-לניסיון | retry עם backoff |
| Autopilot | היסטוריה | limit דינמי | נדיר (פי 10 פחות) | — |

---

## 3. תורת התזמון לכמה משתמשים

| מדיניות | תכונה | מקור |
|---|---|---|
| FCFS | פשוט; עבודה קצרה נתקעת מאחורי ארוכה (convoy). | ידע כללי, לא אומת בסבב זה |
| Processor Sharing | שוויון; אותו slowdown לכולם. | https://www.cs.cmu.edu/~harchol/Papers/abstract-srpt-starvation.html |
| SRPT/SJF | מינימום זמן תגובה ממוצע; הטענה הרווחת — פגיעה בגדולות. בניתוח M/G/1 עם התפלגות כבדת־זנב "אי־ההגינות קטנה באופן מפתיע" מול PS. | [אומת, ברמת תקציר] https://www.cs.cmu.edu/~harchol/Papers/unfairness.pdf |
| DRF | הכללת max-min לכמה משאבים: ממקסם את מינימום ה"חלק הדומיננטי"; sharing incentive, strategy-proofness, envy-freeness, Pareto. | [אומת בתקציר] https://www.cs.berkeley.edu/%7Ealig/papers/drf.pdf ; https://mwhittaker.github.io/papers/html/ghodsi2011dominant.html |
| Fair-share (Slurm) | נסיגת העדיפות לפי צריכה מצטברת. | https://slurm.schedmd.com/priority_multifactor.html |
| Aging | עדיפות עולה עם ההמתנה; מונע הרעבה. | שם |
| Backfill | ניצול חורים בלי לעכב את הראשון בתור; דורש הערכת משך. | https://slurm.schedmd.com/sched_config.html |

**למשימות 10 דקות מול 5 שעות על שרת אחד** — בסיס מומלץ (מסקנה שלי, לא ציטוט): SRPT/SJF לפי *זמן שנותר משוער* עם aging חזק, ובנוסף תקרת הוגנות לכל משתמש (חלק דומיננטי) כדי שמשתמש אחד עם הרבה סרטונים לא יחסום אחרים. כיוון שהעבודה היא pipeline בעל שלבים, אפשר ליישם SRPT **ברמת השלב** (חלקים קצרים נכנסים בין שלבי עבודות ארוכות).

---

## 4. סיכום מעשי לשרת יחיד (16 ליבות, 32GB, gVisor)

### מכנה משותף
1. יחידת תזמון קטנה וקבועה (משימה/חלק) ולא "עבודה שלמה".
2. שריון **נמדד** (היסטוריה/אחוזון), לא אומדן סטטי.
3. אכיפה היררכית: מצערת לפני קריסה, וקריסה רק של הקורבן הנכון.
4. ניסיון חוזר עם ערך מוגדל וקורבן "ניתן לניסיון חוזר" (Ray, HTCondor).
5. תורים/מאגרים לפי סוג משאב (Airflow, Celery, AWS).
6. הוגנות + aging + backfill.

### מנגנונים מומלצים (לפי חשיבות)
| # | מנגנון | למה מתאים | ביטחון |
|---|---|---|---|
| 1 | **שריון לפי שלב** (stage-aware): כל שלב (הורדה, תמלול, דוברים, יישור, תרגום, צריבה) מחזיק שריון משלו ומשחרר אותו בסיומו. שלב התרגום (רשת) כמעט בלי שריון ולכן עבודה ארוכה אינה חוסמת. | נובע ישירות מ־Nomad/Slurm (שריון כמשאב נצרך) ו־Autopilot; מבטל את הצוואר הנוכחי | גבוה |
| 2 | **מאגרים (pools) לפי סוג משאב**: מאגר זיכרון־כבד (תמלול/דוברים/יישור), מאגר CPU (x264), מאגר רשת (הורדה/Claude) עם סלוטים משוקללים (`pool_slots`). | Airflow pools; המלצת AWS לתור ייעודי | גבוה |
| 3 | **שריון מדוד מהיסטוריה**: לשמור שיא RSS לכל שלב כפונקציה של אורך, ולהשתמש באחוזון גבוה (למשל 95) + מרווח; לעדכן במדידה. | Autopilot: slack 23% מול 46%, פי 10 פחות OOM | בינוני–גבוה (האחוזון המדויק לבחור לפי נתונים משלנו) |
| 4 | **קבלה שמרנית עם מרווח**: סכום השריונות ≤ ~80–85% מתקרת ה־cgroup; יתר־הקצאה (כמו `memory_max`) רק לשלבים מנוסים. | Nomad: סיכון חריגה במארח; המלצה לשמור `reserved` | גבוה |
| 5 | **בלם לפני הקריסה**: מנטר שקורא `memory.current`/PSI וכשמתקרב לתקרה — עוצר קבלה, ואם צריך משהה/מוציא שלב אחד (קורבן שניתן לנסות שוב) לפני שליבת ה־OOM הורגת את הכול. | תיעוד הליבה ממליץ על `memory.high` עם מנטר חיצוני; Ray בוחר קורבן ניתן־לניסיון. תלוי בכך ש־gVisor חושף את הבקרות הללו | בינוני (דורש בדיקה ב־gVisor) |
| 6 | **תהליך בן לכל שלב כבד עם `RLIMIT_AS`/הגבלה פנימית** כדי שחריגה תהרוג רק את התהליך הבן ולא את הקונטיינר. | Slurm: OOM הורג תהליכי שלב ולא את הצומת | בינוני (בדיקה מעשית; לא אומת ב־gVisor) |
| 7 | **חלוקה לחלקים ל־checkpoint**: תמלול/דוברים/יישור בחלקים (חיתוך ב־VAD, חפיפה), תוצאות ביניים נשמרות; ניסיון חוזר מתחיל מהחלק האחרון. זיכרון קבוע לחלק. | Netflix/Bitmovin/AWS; ExCamera | גבוה לקידוד, בינוני לתמלול (תלוי בדוברים והקשר) |
| 8 | **ניסיון חוזר חכם**: אחרי OOM של שלב — לנסות שוב עם שריון מוגדל (עד פי 2) וב־backoff, ולא יותר מ־N פעמים (HTCondor, Ray). | מתועד | גבוה |
| 9 | **תעדוף**: SRPT ברמת השלב + aging (גם Slurm מסתמך על age) + תקרה לכל משתמש לפי חלק דומיננטי (DRF פשוט: זיכרון וליבות). | תורת SRPT/DRF; Slurm | בינוני–גבוה |
| 10 | **Backfill**: אם הראשון בתור צריך זיכרון שעדיין לא פנוי, לתת לעבודות קצרות לרוץ בחור כל עוד אינן מעכבות אותו. דורש הערכת משך שלב — נגזרת מהיסטוריה. | Slurm | בינוני |
| 11 | **הפרדת CPU**: הגבלת threads ל־ONNX/ffmpeg לפי מאגר (למשל 16 ליבות מתחלקות), כדי למנוע עומס־יתר שמאריך כל עבודה. | AWS ו־Celery ממליצים על הפרדה ועל prefetch=1 | בינוני |
| 12 | **אידמפוטנטיות** של כל שלב (Celery `acks_late`): אפשר להריץ שוב בבטחה אחרי קריסה, והמצב נשמר מחוץ לתהליך. | Celery | גבוה |

### מה לא מתאים
- **Kubernetes VPA/QoS כמות שהם**: צריך אשכול; הרעיון (אחוזונים, מחלקות) מתאים, המימוש לא.
- **Memory QoS עם `memory.high` בלי מנטר**: מצערת בלבד מאטה אך לא מונעת קריסה, ו־Slurm מצהיר שהיא מאטה גם כשיש זיכרון פנוי. [אומת] https://slurm.schedmd.com/cgroup.conf.html
- **יתר־הקצאה רחבה של זיכרון** בלי swap ועם הרג של כל הקונטיינר בחריגה: הסיכון גבוה מהרווח.
- **Fair-share מבוסס היסטוריה ארוכה (Slurm)**: כבד ליחידה אחת עם מעט משתמשים; מספיק aging וכמות מוגבלת פר־משתמש.

### שאלות פתוחות לבדיקה מקומית
1. מה gVisor (runsc/systrap) מציג ב־`memory.current` ו־PSI, ואיך נספר זיכרון ה־sentry ו־page cache מול `memory.max` של המארח?
2. עקומת שיא ה־RSS לכל שלב כפונקציה של אורך הסרטון (למדוד, לא להניח 22MB/דקה).
3. האם תמלול/דוברים ניתנים לחלוקה לחלקים בלי פגיעה באיכות (ההשפעה על זיהוי דוברים וגבולות).
4. פרטים שלא אומתו: Ray ישירות מהדף הרשמי, אחוזוני ה־VPA, partitionable slots של HTCondor, ופרטי Borg על reclamation.

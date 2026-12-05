# זיכרון בטוח על מארח לינוקס אחד, ובמיוחד תחת gVisor

> 4/12/2026 · מחקר רשת

## תקציר

- **PSI לא קיים בתוך ה־sandbox של gVisor.** ברשימת הקבצים של `/proc` ב־sentry אין `pressure`, וב־cgroupfs הפנימי יש רק `memory.pressure_level` סטטי. הבלם מבוסס PSI בתוך הקונטיינר לא יעבוד. נבדק בקוד (ענף master, דצמבר 2026).
- **אין cgroup v2 פנימי שאוכף.** ה־cgroupfs של ה־sentry הוא v1, ו־`memory.limit_in_bytes` הוא קובץ "stub" ששומר ערך ולא אוכף כלום. אי אפשר לתחום תת־קבוצה מבפנים.
- **`RLIMIT_AS` נאכף ב־sentry** (mmap, mremap, brk מחזירים ENOMEM) ולכן `setrlimit` על תהליך בן ב־Python הוא הגנה אמיתית שמחזירה שגיאה נקייה במקום להפיל את הקונטיינר. `RLIMIT_DATA` נאכף רק על brk. `RLIMIT_RSS` אינו נאכף (גם בלינוקס עצמו).
- **זיכרון האפליקציה כולו נשמר ב־memfd אחד** (`runsc-memory`). במארח הוא נספר כ־shmem בקבוצת הקונטיינר. חריגה מ־`memory.max` = OOM של המארח על כל ה־sandbox, כלומר כל העבודות.
- **`/proc/meminfo`: `MemAvailable = MemFree`**, בלי מושג של זיכרון שניתן לפנות. `MemTotal` נגזר מגבול ה־cgroup (דגל `--total-memory` שרק `runsc` מעביר). מותר לסמוך עליו כמדד של זיכרון שהאפליקציה הקצתה, אבל הוא לא מכסה את הזיכרון של ה־sentry עצמו.
- **ה־page cache של ה־sentry בפועל כבוי בהגדרות ברירת המחדל.** `ShouldCacheEvictable` מחזיר false (אין `UseHostMemcgPressure` ב־boot), ולכן קריאת קובץ וידאו של 6GB לא ממלאת זיכרון של ה־sentry. במיפוי `shared` (ברירת מחדל לנפחים) הקריאה עוברת ישר ל־host fd, ו־page cache של המארח נספר ב־cgroup אך ניתן לפינוי.
- **swap הוא רשת ביטחון תיאורטית בלבד:** memfd הוא shmem וניתן להחלפה במארח אם `memory.swap.max` > 0. בתצורה שלנו (`memswap_limit = mem_limit`) swap מבוטל. לא נמצא תיעוד או בדיקה של gVisor עם swap/zswap (לא אומת).
- **ההמלצה:** שכבות הגנה. (1) `RLIMIT_AS` לכל תהליך בן כתקרה קשיחה ופרטית, (2) מדיניות קבלה (admission) לפי הערכת זיכרון לעבודה, (3) דגימת RSS וגבול ריכוך בתוך הסוכן, (4) `memory.high` על cgroup של המארח ל־docker, (5) swap קטן עם zswap בתור כרית, (6) הגדרות malloc.

## 1. gVisor וזיכרון

### 1.1 איך הזיכרון מוחזק ונספר

| עובדה | מקור |
|---|---|
| כל זיכרון האפליקציה מגובה ב־memfd יחיד; ה־sentry מנהל page cache פנימי לקבצים שלא ניתן להשתמש בהם ישירות | [Resource Model](https://gvisor.dev/docs/architecture_guide/resources/) |
| ה־memfd נוצר ב־`createMemoryFile` בשם `runsc-memory` | [runsc/boot/loader.go](https://github.com/google/gvisor/blob/master/runsc/boot/loader.go) (פונקציה `createMemoryFile`) |
| כל חוטי ה־sentry וזיכרונו כפופים ל־cgroup של הקונטיינר; זיכרון האפליקציה נספר כ־shmem ולא כ־anon, כך ש־`anon` ב־`memory.stat` נשאר נמוך | [Resource Model, "Limits"](https://gvisor.dev/docs/architecture_guide/resources/) |
| לפירוט מבפנים: `memory.current` לסך הכל, או `runsc usage <id>` | אותו עמוד |
| הקובץ ממופה בחתיכות של 1GB עם `MAP_SHARED`; דפים משוחררים עוברים מצב Waste ואז decommit על ידי goroutine "releaser" (fallocate PUNCH_HOLE) | [pkg/sentry/pgalloc/pgalloc.go](https://github.com/google/gvisor/blob/master/pkg/sentry/pgalloc/pgalloc.go) (שורה ~1148, `FALLOC_FL_PUNCH_HOLE`) |
| ספירת הזיכרון הפנימית (`usage.MemoryAccounting`) מתעדכנת בסריקה מוגבלת בקצב, ולכן יכולה לפגר | אותו קובץ, `commitScanIntervalRatio` ו־`UpdateUsage` |
| מגבלה לא נאכפת על ידי gVisor אלא על ידי הליבה במארח: חריגה = OOM killer של המארח על ה־sandbox | [issue 10264](https://github.com/google/gvisor/issues/10264), [issue 8047](https://github.com/google/gvisor/issues/8047) (מתחזק: gVisor מצרף את ה־sandbox ל־cgroup ולא אוכף מגבלות ברמת קונטיינר בפנים) |
| `runsc` מעביר ל־boot `--total-memory` = המינימום בין זיכרון המארח לגבול ה־cgroup | [runsc/sandbox/sandbox.go](https://github.com/google/gvisor/blob/master/runsc/sandbox/sandbox.go) (סביב שורה 1664–1672) |

**מסקנה:** חריגה מהתקרה אינה ניתנת לתפיסה ב־sandbox. מבחינת המארח זו חריגה של קבוצה אחת, ו־OOM-kill הורג את תהליך ה־sentry (וכולם איתו). לכן ההגנה חייבת לפעול לפני החריגה. לא נמצא בקוד או בתיעוד מנגנון ש"בוחר קורבן" בתוך ה־sandbox. אם `memory.oom.group` מופעל או לא — התוצאה זהה כי יש תהליך sentry אחד; הדבר נוגע לתהליכי ה־gofer ול־stubs. לא אומת האם ה־OOM-killer יבחר ב־sentry או בתהליך אחר בקבוצה (תלוי ב־`oom_score_adj`).

### 1.2 `/proc/meminfo` ו־`--total-memory`

מקור: [pkg/sentry/fsimpl/proc/tasks_files.go](https://github.com/google/gvisor/blob/master/pkg/sentry/fsimpl/proc/tasks_files.go) (`meminfoData.Generate`) ו־[pkg/sentry/usage/memory.go](https://github.com/google/gvisor/blob/master/pkg/sentry/usage/memory.go) (`TotalMemory`).

- `MemTotal` = `TotalMemory(...)`: לפחות 2GB, ובתקרה של `--total-memory` אם הוגדר.
- `MemFree = MemTotal - totalUsage`, ו־**`MemAvailable` מודפס כ־`MemFree`**. בקוד הערה: "We use MemFree as MemAvailable because we don't swap. TODO: When reclaim is implemented the value of MemAvailable should change".
- `Cached` = page cache + קבצים ממופים + tmpfs; `Shmem` = tmpfs; `SwapTotal/SwapFree` = 0 תמיד.
- משמעות: תחת gVisor `MemAvailable` מכסה רק מה שה־sentry מייחס לאפליקציה. זיכרון ה־sentry עצמו (ערימת Go, מבני נתונים, ה־gofer) לא בפנים, אבל כן נספר ב־cgroup. הפער ניתן למדידה רק מהמארח (`memory.current` של הקונטיינר) או `runsc usage`. לכן נדרש מרווח ביטחון (מומלץ 8–12% מהתקרה).
- המשתמשים ב־tmpfs: `tmpfs` נספר ב־`Shmem`/`Cached` ובזיכרון (אותו memfd). ה־tmpfs של 2GB ל־/tmp הוא חלק מהתקרה.

### 1.3 page cache של ה־sentry, gofer ו־`--file-access`

- בשורה של המסמכים: [Filesystem](https://gvisor.dev/docs/user_guide/filesystem/): `--file-access-mounts` ברירת מחדל `shared` (בדיקה מחדש מול המארח), `exclusive` (מטמון אגרסיבי, רק אם אף תהליך חיצוני לא משנה); לשורש `--file-access` (ברירת מחדל exclusive, לפי הקוד של `runsc`). לא נמצא בעמוד תיאור של page cache.
- בקוד: [pkg/sentry/fsimpl/gofer/regular_file.go](https://github.com/google/gvisor/blob/master/pkg/sentry/fsimpl/gofer/regular_file.go), פונקציית הקריאה (שורות ~370–450): אם `interop == InteropModeShared` או קובץ ממופה או `O_DIRECT` — **קריאה ישירה מה־host fd בלי מטמון**. אחרת, `fillCache := mf.ShouldCacheEvictable()`, ו־`ShouldCacheEvictable` מחזיר true רק אם `DelayedEvictionManual` או `UseHostMemcgPressure` ([pgalloc.go, ~שורה 1661](https://github.com/google/gvisor/blob/master/pkg/sentry/pgalloc/pgalloc.go)).
- ב־`createMemoryFile` נאמר במפורש: "We can't enable `UseHostMemcgPressure` ... because ... in a mount namespace in which the relevant cgroupfs is not visible". לכן במצב ברירת מחדל `fillCache = false`, כלומר **ה־sentry לא ממלא page cache בקריאות רגילות**.
- ההשלכה על וידאו של 6GB ב־volume: הקריאה עוברת ל־host fd, ו־**page cache של המארח** נספר ב־`memory.current` של הקונטיינר כ־`file`, אבל הוא ניתן לפינוי בלחץ (לא גורם OOM). הערה: mmap של הקובץ (למשל `mmap` של ffmpeg/onnx על מודל) יוצר מיפוי וגורם למסלול אחר; מודלים ממופים נשארים גם כן כ־cache של המארח. תחת gVisor לא נבדק אם דפי mmap של קובץ נספרים ב־memfd; לא אומת.
- מנגנון ה־eviction עצמו קיים (`EvictableMemoryUser`, `MarkEvictable`) אך מופעל רק בלחץ cgroup שה־sentry לא יכול להאזין לו בהגדרה הרגילה (ראה למעלה). **אין "פינוי בלחץ" בפועל של זיכרון אפליקציה**, ורק זיכרון שסומן evictable ומולא (לא קורה בברירת מחדל).

### 1.4 overlay ו־tmpfs

- [עמוד Filesystem](https://gvisor.dev/docs/user_guide/filesystem/): ב־`medium=memory` כל נתוני הקבצים נספרים כזיכרון קונטיינר; ב־`self` (ברירת המחדל לשורש) הקובץ מוסתר בתוך ה־rootfs ונספר כאחסון זמני, לא כזיכרון. `size=` מגביל את השכבה. `--overlay2=none` מבטל.
- בקוד ברירת המחדל ([runsc/config/config.go](https://github.com/google/gvisor/blob/master/runsc/config/config.go), `defaultOverlay2`): `root:self`. הערה: ב־Docker עם `read_only: true` השורש לא ניתן לכתיבה בכלל, ולכן השכבה כמעט לא בשימוש; כתיבות הולכות ל־tmpfs/volumes.
- **tmpfs בתוך ה־sandbox נספר כזיכרון** (`Shmem` ב־meminfo, אותו memfd) — לכן ה־/tmp של 2GB חלק מהתקרה, ויש להפחית אותו מתקציב העבודות.
- volumes של Docker (`/work`, `/cache`) הם bind mounts במצב shared: כתיבה ישירה לדיסק המארח, page cache של המארח, בלי חיוב זיכרון sentry.

### 1.5 cgroupfs ו־PSI בתוך ה־sandbox

| נושא | ממצא | מקור |
|---|---|---|
| גרסה | `cgroupfs` פנימי הוא v1 (קבצים כמו `memory.limit_in_bytes`) | [pkg/sentry/fsimpl/cgroupfs/memory.go](https://github.com/google/gvisor/blob/master/pkg/sentry/fsimpl/cgroupfs/memory.go) |
| אכיפה | `memory.limit_in_bytes` ו־`soft_limit_in_bytes` הם `newStubControllerFile` — ערך נשמר ונקרא, **לא נאכף** | אותו קובץ, שורות 86–89 |
| קבצי PSI | אין `/proc/pressure/*` ברשימת ה־`/proc` של ה־sentry; ב־cgroup רק `memory.pressure_level` סטטי | [tasks.go](https://github.com/google/gvisor/blob/master/pkg/sentry/fsimpl/proc/tasks.go) (מפת הערכים, ~שורות 81–98); `memory.go` שורה 90 |
| `memory.max`/`memory.high` v2 | לא נמצא בקוד של cgroupfs (חיפוש בקבצים שהורדו) | לא נמצא; **לא אומת במלואו** מול כל ספריית cgroupfs |
| cgroup מבחוץ | ה־sandbox עצמו שייך ל־cgroup במארח וכן שם PSI אמיתי (`memory.pressure` של הקונטיינר במארח) | [Resource Model](https://gvisor.dev/docs/architecture_guide/resources/): "cgroups can be monitored for standard signals: pressure indicators, threshold notifiers" (הכוונה למארח) |

**מסקנה:** PSI אפשרי רק מהמארח (תהליך על המארח שקורא `/sys/fs/cgroup/system.slice/docker-<id>.scope/memory.pressure`). הסוכן בתוך הקונטיינר חייב לסמוך על RSS שלו ועל `MemAvailable` (שמשקף usage של ה־sentry, ולא לחץ). לא בדקנו ריצה אמיתית על ה־CX53 — **מומלץ בדיקה של 5 דקות**: `ls /proc/pressure; cat /sys/fs/cgroup/memory.pressure` בתוך הקונטיינר.

### 1.6 rlimits

מהקוד ([pkg/sentry/mm/vma.go](https://github.com/google/gvisor/blob/master/pkg/sentry/mm/vma.go) שורות ~68–73; [pkg/sentry/mm/syscalls.go](https://github.com/google/gvisor/blob/master/pkg/sentry/mm/syscalls.go) שורות ~614–618, ~842–850):

| rlimit | התנהגות ב־gVisor |
|---|---|
| `RLIMIT_AS` | **נאכף** ביצירת vma (mmap) וב־mremap: `usageAS + new > limit` → `ENOMEM` |
| `RLIMIT_DATA` | נאכף ב־brk בלבד (גודל הערימה, לא data+bss; TODO ידוע, issue 156) |
| `RLIMIT_RSS` | לא נמצא אכיפה (ולא בלינוקס מודרני) |
| `RLIMIT_MEMLOCK` | נאכף ל־mlock |
| `RLIMIT_STACK` | משמש לגודל מחסנית (מוגבל פנימית) |

חשוב: ב־gVisor `usageAS` סופר מיפויים וירטואליים כמו בלינוקס. כלומר מיפוי memfd/ מודל גדול וירטואלי נספר; זיכרון שהוקצה ועדיין לא נגע בו נספר. לכן `RLIMIT_AS` חייב להיות גדול מתקציב ה־RSS (ראה סעיף 4).

### 1.7 swap, `--total-memory`, checkpoint

- **swap:** `SwapTotal` תמיד 0 בתוך ה־sandbox. במארח: זיכרון ה־memfd הוא shmem, ו־shmem ניתן ל־swap-out אם יש swap והגבלת `memory.swap.max` מאפשרת (תיעוד גרעין: [cgroup-v2](https://docs.kernel.org/admin-guide/cgroup-v2.html)). לא נמצא issue/מסמך של gVisor שמאשר או שולל זאת, ולא מדדנו. **לא אומת** בפועל. השפעה צפויה: דפים קרים של האפליקציה יעברו ל־swap/zswap ויחזרו בעת מגע — ה־sentry לא מודע לכך, אבל נראה כמו האטה בלבד.
- **`--total-memory`:** קיים כדגל פנימי של `boot`, `runsc` מחשב אותו אוטומטית (מינימום בין זיכרון המערכת לגבול ה־cgroup). אין הוכחה שמפעילים אותו ידנית.
- **checkpoint/restore:** [עמוד התיעוד](https://gvisor.dev/docs/user_guide/checkpoint_restore/) קיים; הוא שומר את כל הקונטיינר, לא עבודה בודדת, ולכן **לא מתאים** להשהיית עבודה אחת. לא נבדק לעומק (לא אומת מעבר לקיום הפיצ'ר).

## 2. cgroup v2 על המארח

מקור כללי: [Control Group v2](https://docs.kernel.org/admin-guide/cgroup-v2.html) (נטען מהידע, לא נפתח בסשן הזה), [PSI](https://docs.kernel.org/accounting/psi.html).

| קובץ | משמעות | שימוש מומלץ אצלנו |
|---|---|---|
| `memory.max` | תקרה קשיחה; חריגה בלי אפשרות reclaim = OOM kill | התקרה האחרונה. Docker `mem_limit` |
| `memory.high` | תקרה רכה: מעליה ה־allocator של הקבוצה נחנק (throttle) ומפעיל reclaim אגרסיבי, בלי הריגה | **הדרך להחליף "קריסה" ב"האטה"**; לשים ~85–90% מ־max |
| `memory.low` / `memory.min` | הגנה על זיכרון מפני reclaim (soft/hard) | `mem_reservation` של Docker = `memory.low`; שימושי כדי לא לפנות דפים חמים של העבודות |
| `memory.oom.group` | הריגת כל הקבוצה כיחידה | כבר המצב בפועל תחת gVisor (sentry יחיד) |
| `memory.swap.max` | תקרת swap לקבוצה (0 = בלי) | Docker `memswap_limit` = mem → 0 |
| `memory.zswap.max` | תקרת מאגר zswap לקבוצה | לקבוע כשמפעילים zswap |
| PSI | `memory.pressure` ב־cgroup; `some`/`full` ב־avg10/60/300 + trigger (poll על קובץ, `<some|full> <stall_us> <window_us>`) | טריגר בצד המארח |

**נקודה קריטית:** `memory.high` בלבד אינו מגן אם התהליך מקצה מהר מהקצב שה־reclaim מפנה, כי throttle קורה בנקודות הקצאה ובדף־fault; אך `memory.high` מאט את כל הקבוצה (כל העבודות), לא רק את הגורם. תיעוד הגרעין מדגיש שהוא "הגבול לשימוש בטוח" ושאפשר לנהל עליו מדיניות מצד משתמש.

**oomd / senpai / systemd-oomd:**
- [oomd](https://github.com/facebookincubator/oomd) ו־[systemd-oomd](https://www.freedesktop.org/software/systemd/man/latest/systemd-oomd.service.html): דמונים שמנטרים PSI/שימוש ב־cgroup ומחסלים cgroup שלם לפני ש־OOM של הליבה (איטי, לעיתים בלי תוצאה) מגיב. תואם: הקונטיינר הוא cgroup אחד — הם יהרגו את כולו, כלומר **לא מועילים לבחירת קורבן בתוך ה־sandbox**.
- [senpai](https://github.com/facebookincubator/senpai) והמאמר [TMO (ASPLOS 2022)](https://www.pdl.cmu.edu/PDL-FTP/NVM/tmo_asplos22.pdf): בקרה בלולאה סגורה על `memory.high` לפי PSI כך שהקבוצה מצטמצמת לזיכרון העבודה שלה ושאר הזיכרון נדחף ל־swap/zswap. המאמר מדווח על חיסכון משמעותי בזיכרון בצי השרתים, תוך דגש על zswap ל־offload. (נטען מדף תוצאות החיפוש; המספרים המדויקים לא אומתו.)
- המלצה לעבודות batch: `memory.high` מתחת ל־`memory.max`, swap/zswap קטן, ובקרת PSI מבחוץ.

## 3. swap / zram / zswap כרשת ביטחון

מקור: [zswap](https://docs.kernel.org/admin-guide/mm/zswap.html) (מנוע חיפוש: zswap דוחס דפים לפני swap-out למאגר RAM דינמי ומפנה בצורת LRU לדיסק כשהמאגר מלא; shrinker כבוי כברירת מחדל; `memory.zswap.writeback` ב־cgroup).

| אפשרות | יתרון | חיסרון |
|---|---|---|
| בלי swap (המצב שלנו) | ביצועים צפויים | כל חריגה = OOM על ה־sandbox |
| swap על SSD | רשת ביטחון גדולה | thrashing קשה בעבודות ML; ה־SSD המקומי נשחק |
| zram | דחיסה ב־RAM, בלי דיסק | תופס RAM אמיתי; אין דחיסה ל־float32 אקראי (משקולות) — יחס דחיסה נמוך; אין offload |
| zswap + swap קטן | דחיסה, ודפים קרים נדחפים לדיסק | דורש swap; מוסיף CPU; ליחס דחיסה גרוע — מעט תועלת |

דברים שחשוב לדעת:
- ב־Docker `memswap_limit` = `mem_limit` מבטל swap לקונטיינר ([Docker resource constraints](https://docs.docker.com/engine/containers/resource_constraints/), נטען מהידע). כדי לאפשר swap צריך `memswap_limit` > `mem_limit` (ומארח עם swap). `--memory-swappiness` נתמך רק ב־cgroup v1 ולכן לא רלוונטי ב־v2 (נטען מהידע; לא אומת בסשן).
- **תחת gVisor:** ההשפעה על הסנטרי היא שקופה (ראה 1.7), אך לא נבדקה. נדרש ניסוי במארח: לבצע ריצה מבוקרת ולמדוד.
- לעבודות ML על CPU: משקולות מודל ממופות (read-only) נשארות כ־file cache וניתנות לפינוי בלי swap; ה־anonymous (activations) הוא שנכנס ל־swap, וזה אטי. לכן swap הוא **רק כרית לקפיצות קצרות**, בגודל קטן (4–8GB) ועם zswap, ולא תחליף לתכנון.

## 4. הגבלה לתהליך בודד בלי root

- `resource.setrlimit(resource.RLIMIT_AS, (soft, hard))` ב־`preexec_fn` או בתחילת תהליך הבן. מותר להוריד בלי root; החזרה למעלה אסורה לאחר הורדת hard. תחת gVisor נאכף (סעיף 1.6) והקריאה נכשלת עם ENOMEM.
- התנהגות כלים (**לא נבדקה בסשן; ידע כללי, לא אומת**):
  - numpy: `MemoryError` נקי בהקצאות גדולות.
  - onnxruntime: מחזיר חריגת הקצאה (`std::bad_alloc` שנעטפת כשגיאת runtime) לעיתים; לעיתים תהליך נופל. ה־arena allocator עלול להקצות בגושים גדולים.
  - ffmpeg: מחזיר "Cannot allocate memory" ונגמר בשגיאה — בדרך כלל יציאה נקייה של התהליך.
  - בעיה ידועה: `RLIMIT_AS` סופר זיכרון **וירטואלי** — ערימות תהליכונים (glibc נותן arena של 64MB virtual לכל thread), מיפויי מודלים (mmap) ו־`MAP_NORESERVE`. לכן הגבול חייב להיות 1.5–3 מ־RSS הצפוי, ולבדוק מדידה לכל סוג עבודה.
- glibc: [Memory Allocation Tunables](https://sourceware.org/glibc/manual/latest/html_node/Memory-Allocation-Tunables.html) (נטען מהידע): `MALLOC_ARENA_MAX=2` (או `GLIBC_TUNABLES=glibc.malloc.arena_max=2`) מצמצם ריבוי arenas בתהליכים רבי־חוטים; `MALLOC_TRIM_THRESHOLD_`/`malloc_trim(0)` מחזיר זיכרון ללימיט; jemalloc/mimalloc מפחיתים פרגמנטציה. גודל התרומה לא נמדד כאן; בעבודות ארוכות הוא יכול להיות עשרות אחוזים (לא אומת מספרית).
- חשוב תחת gVisor: החזרת זיכרון (`free` → `madvise(DONTNEED)`) מגיעה ל־sentry, והוא מפנה דרך ה־releaser — כך ש־`malloc_trim` אכן מקטין את שימוש ה־memfd. עיכוב ההחזרה קיים (דפי Waste ממוחזרים קודם).

## 5. מניעת OOM ברמת המשתמש

- **דגימה:** onnxruntime יכול להקצות GB בפחות משנייה; אין דגימה אמינה שתגיב בזמן. לכן **מונעים בכניסה (admission control)** — לא מתחילים עבודה שהערכתה לא נכנסת בתקציב — ומשתמשים ב־`RLIMIT_AS` לתהליך שחורג ממה שהוצהר.
- **תקציב:** סכום (הערכת שיא לעבודה) ≤ תקרה × 0.85 פחות tmpfs פחות עלות sentry (~1–2GB, מדידה נדרשת).
- **בחירת קורבן:** הצעירה ביותר / הזולה לחזור; שליחת SIGTERM ואז SIGKILL לעץ התהליכים מהסוכן לפני שהקונטיינר מגיע לתקרה (ההגנה הפנימית אפשרית רק עם מדד ש־sentry מספק: `MemAvailable` ו־RSS מ־/proc).
- **SIGSTOP / cgroup.freeze:** משהים CPU אבל **לא משחרר זיכרון**; ולכן לא פותר OOM. עדיפות (`nice`) משפיעה רק על CPU.
- דגימה בתדירות: RSS לכל התהליכים מ־`/proc/<pid>/status` ו־`MemAvailable` כל 0.2–0.5 שנייה, כי הגל של הקצאה אחת יכול להיות גדול; בכל מקרה ללא `RLIMIT_AS` — אין הבטחה.

## 6. תצורה מומלצת (לפי סדר חשיבות)

| # | צעד | ביטחון | מחיר ביצועים |
|---|---|---|---|
| 1 | `RLIMIT_AS` לכל תהליך בן (מבוסס הערכה לסוג עבודה, פי 1.5–3 מ־RSS); כישלון = ENOMEM נקי | גבוה (נאכף בקוד gVisor) | זניח; סיכון: false-positive אם נמוך מדי |
| 2 | Admission: תקציב זיכרון לכל עבודה לפי מדידה קודמת, ודחיית עבודה שלא נכנסת; השאר 12–15% מרווח לסנטרי ול־tmpfs | גבוה | פחות מקביליות, צפוי |
| 3 | בקרה על המארח: תהליך חיצוני (systemd service) שקורא `memory.pressure` ו־`memory.current` של cgroup הקונטיינר ומעביר סימן לסוכן (קובץ ב־volume משותף) להאטה או להפסקת קבלת עבודות | בינוני (PSI אמיתי רק במארח) | זניח |
| 4 | `memory.high` ≈ 88% מ־`memory.max` על cgroup הקונטיינר (דרך `docker update` או systemd drop-in; נדרש לבדוק ש־Docker עם `runsc` מאפשר) | בינוני-נמוך: נתמך בגרעין, אך לא נבדק תחת gVisor, והוא מאט את **כל** העבודות | האטה בזמן לחץ במקום קריסה |
| 5 | swap קטן (4–8GB) + zswap על המארח, `memswap_limit` > `mem_limit` בכמות זו | נמוך-בינוני (לא אומת עם gVisor) | רק כשנוגע ב־swap; דחיסה = CPU |
| 6 | `MALLOC_ARENA_MAX=2`, `malloc_trim` בין שלבים, אולי jemalloc | בינוני | מעט האטה בהקצאות |
| 7 | הקטנת `/tmp` tmpfs למינימום; פלט זמני ל־volume | גבוה | I/O |
| 8 | לא להסתמך על PSI, `memory.max` פנימי או checkpoint בתוך ה־sandbox | גבוה | — |

**פער מחקר שנשאר פתוח:** (א) האם דפי mmap של קבצים (מודלים) נספרים ב־memfd או ב־page cache של המארח תחת gVisor; (ב) התנהגות swap/`memory.high` בפועל עם `runsc`; (ג) כיצד OOM-killer בוחר בין sentry ל־gofer; (ד) התנהגות onnxruntime/ffmpeg מול `RLIMIT_AS`. כולם ניתנים לבדיקה ישירה על השרת.

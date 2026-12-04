> 4/12/2026 · מחקר רשת

# זיכרון בשלבי ה־ML של העובד — onnxruntime, תמלול, יישור, דוברים, הפרדת קול

## תקציר

1. **ה־arena של onnxruntime על CPU הוא BFC allocator שגדל לשיא ולא מחזיר** (אלא אם מבקשים כיווץ מפורש). עם צורות דינמיות ה־RSS מתייצב סביב השיא של הקלט הגדול ביותר שנראה — ולכן "השיא גדל עם אורך הסרטון" הוא התנהגות צפויה, לא דליפה.
2. **ניסוי שלי (ORT 1.32, מודל צעצוע, אורכים אקראיים 100–20000):** ברירת מחדל 511MB; `enable_cpu_mem_arena=False` ‏146MB; כיווץ ב־RunOptions (`memory.enable_memory_arena_shrinkage`=`cpu:0`) ‏274MB; `kSameAsRequested` דרך allocator משותף בסביבה ‏**1155MB (גרוע יותר)**; ריפוד ל־buckets של 2048 — 527MB (לא עוזר, כי השיא נקבע לפי הקלט הגדול).
3. **כיווץ ה־arena עובד מ־Python** (`run_options.add_run_config_entry("memory.enable_memory_arena_shrinkage","cpu:0")`, הערך הוא רשימת מכשירים ולא "1"), בתנאי שה־arena פעיל. מחירו: הקצאה מחדש בכל ריצה — בניסוי ההרצה הייתה איטית בבירור, אך הזמן לא נמדד בנקי (סעיף 1.6).
4. **`InferenceSession.run` ניתן להרצה מכמה תהליכונים על אותו session** (נבדק אמפירית: 4 תהליכונים על session אחד רצו מהר יותר מרצף ⇒ ה־GIL משוחרר). בתיעוד הרשמי שמצאתי אין הצהרה מפורשת — "לא אומת בתיעוד".
5. **Python חושף:** `OrtArenaCfg`, `create_and_register_allocator`, `set_global_thread_pool_sizes` ו־`SessionOptions.use_per_session_threads` (אומת מול ORT 1.32). **לא נחשף:** `PrepackedWeightsContainer`.
6. **שיתוף משקולות בין תהליכים אינו נתמך באופן פשוט** — המסלול הנכון לריבוי עבודות הוא **תהליך מודל אחד (או N קטן) עם תור**, לא תהליך לכל עבודה.
7. **onnx-asr:** ה־VAD (Silero) רץ פריים־פריים (512 דגימות) על `sliding_window_view` (תצוגה, בלי העתקה) ⇒ זיכרון קבוע לפי אורך; ההגבלה היחידה היא טעינת כל הקול למערך אחד.
8. **Parakeet TDT v2:** מאומן עם full attention; NVIDIA מצהירה על עד 24 דקות בריצה אחת (A100 80GB) — קטעי 40 שנ׳ שלנו רחוקים מכך.
9. **Qwen3-ForcedAligner:** תיעוד רשמי — עד 5 דקות; חלקי 90 שנ׳ בטוחים. **אשכול דוברים:** pyannote ו־scipy בונים מטריצת מרחקים מלאה (O(n²)); NeMo מציעה מצב long-form דו־שלבי (ברירת מחדל: 10000 הטמעות לחלק, 50 אשכולות לחלק).
10. **סדר רווח/מאמץ** בסעיף 7.

---

## 1. onnxruntime על CPU — זיכרון

### 1.1 ה־arena והתנהגותו

| טענה | מקור / מצב |
|---|---|
| קיים arena (BFC) ל־CPU, מופעל כברירת מחדל: "Enable memory arena on CPU. Default is true." | [Python API summary](https://onnxruntime.ai/docs/api/python/api_summary.html) |
| `ArenaCfg(max_mem, arena_extend_strategy, initial_chunk_size_bytes, max_dead_bytes_per_chunk)`; `arena_extend_strategy`: ‏-1 ברירת מחדל, 0=kNextPowerOfTwo, 1=kSameAsRequested | [Ort::ArenaCfg](https://onnxruntime.ai/docs/api/c/struct_ort_1_1_arena_cfg.html) |
| ברירת המחדל היא kNextPowerOfTwo (0). בניסוי שלי ‏`OrtArenaCfg(0,0,-1,-1)` נתן תוצאה זהה לברירת המחדל (511MB) | מדידה שלי (סעיף 1.6) |
| ב־Python: `OrtArenaCfg` בעל 4 ארגומנטים או `dict`; שדות: `max_mem`, `arena_extend_strategy`, `initial_chunk_size_bytes`, `max_dead_bytes_per_chunk`, `initial_growth_chunk_size_bytes`, `max_power_of_two_extend_bytes` | נבדק ב־`onnxruntime==1.32.0` (`dir(OrtArenaCfg)`) |
| אין הגדרת `arena_extend_strategy` ל־CPU ברמת SessionOptions ב־Python; הדרך היחידה: allocator משותף בסביבה (`create_and_register_allocator`) + `session.use_env_allocators="1"` | [Share allocator(s) between sessions](https://onnxruntime.ai/docs/get-started/with-c.html) (סעיף בתיעוד), [מפתחות session options](https://huggingface.co/csukuangfj/ios-onnxruntime/blob/main/1.22.2/onnxruntime.xcframework/Headers/onnxruntime_session_options_config_keys.h) |

**פרגמנטציה עם צורות דינמיות:** לא מצאתי מקור רשמי שמכמת פרגמנטציה של ה־BFC. בניסוי שלי (סעיף 1.6) ה־RSS התייצב על השיא, לא המשיך לגדול — כלומר בעומס אורכים אקראי ה־arena מתכנס, ו־"השיא" נקבע לפי הקלט הגדול ביותר. ‏`kSameAsRequested` עם צורות משתנות נתן **הרבה יותר** זיכרון (בלוקים בגדלים מדויקים לא נמצאים שוב לשימוש) — לכן **לא** להמליץ עליו לעומס דינמי.

### 1.2 כיווץ ה־arena אחרי ריצה

- המפתח `memory.enable_memory_arena_shrinkage` ב־RunOptions. הערה מהכותרת: "Expects a list of semi-colon separated key value pairs separated by colon... `device_0:device_id_0;device_1:device_id_1`... Currently, the only supported devices are: "cpu", "gpu" (case sensitive). If "cpu" is included in the list, DisableCpuMemArena() API must not be called... Example usage: "cpu:0;gpu:0"... By default... empty (no memory arenas are shrunk)". מקור: [onnxruntime_run_options_config_keys.h](https://huggingface.co/csukuangfj/android-onnxruntime-libs/blob/main/v1.22.0/headers/onnxruntime_run_options_config_keys.h).
- **ב־Python עובד** (אומת): `ro = ort.RunOptions(); ro.add_run_config_entry("memory.enable_memory_arena_shrinkage", "cpu:0"); sess.run(None, feeds, ro)`. תיעוד של צד שלישי מציג בטעות את הערך `"1"` ([mintlify](https://www.mintlify.com/microsoft/onnxruntime/api/python/run-options)) — לא תואם לכותרת.
- מחיר: כל ריצה משחררת ואז מקצה מחדש; בניסוי הוא האט (ראו 1.6). **המלצה:** להפעיל רק על ריצות שמסיימות שלב ארוך (לא בכל קריאה בלולאה פנימית), או להפעיל על ריצה אחת בסוף כל חלק.

### 1.3 `enable_cpu_mem_arena=False`, `enable_mem_pattern`, `enable_mem_reuse`

- `enable_cpu_mem_arena` — [Python API](https://onnxruntime.ai/docs/api/python/api_summary.html). בלי arena כל הקצאה היא malloc/free של המערכת; בניסוי שלי RSS ירד ל־146MB. המדידה שלכם: ‏2.8GB מול 5.0GB, ‏+32% זמן — עקבית עם הכיוון.
- `enable_mem_pattern` ו־`enable_mem_reuse` קיימים ב־SessionOptions (נבדק). לא מצאתי מקור רשמי שמכמת את השפעתם; השערה כללית: `enable_mem_pattern` מועיל רק לצורות קבועות ומתחמק מהקצאות — עם צורות דינמיות כדאי לכבות (**לא אומת בתיעוד**, מדידה נדרשת).
- המפתח `session.use_device_allocator_for_initializers` ("1" = משקולות מוקצות ב־allocator של ההתקן, לא ב־arena) מפורט ב־[config keys](https://huggingface.co/csukuangfj/ios-onnxruntime/blob/main/1.22.2/onnxruntime.xcframework/Headers/onnxruntime_session_options_config_keys.h) — מונע שה־arena "תופס" את המשקולות ושומר את הבלוקים המדורגים.

### 1.4 Buckets (ריפוד לצורות קבועות)

בניסוי שלי ריפוד האורך לכפולות של 2048 **לא הוריד** את ה־RSS (527MB מול 511MB), כי השיא נקבע לפי הצורה הגדולה ביותר. היתרון האמיתי של buckets הוא מניעת הקצאות בגדלים חדשים (פחות churn) ו־`enable_mem_pattern` — לא תקרת זיכרון. **תקרת הזיכרון נקבעת רק על ידי מגבלת אורך החלק** (סעיף 7).

### 1.5 שיתוף בין sessions ובין תהליכים

| מנגנון | זמין ב־Python? | מקור / הערות |
|---|---|---|
| allocator משותף בסביבה (`create_and_register_allocator` + `session.use_env_allocators=1`) | כן (אומת) | "allows multiple sessions in the same process to use the same allocator(s)" — [C API guide mirror](https://skottmckay.github.io/onnxruntime/docs/reference/api/c-api); תהליך אחד בלבד |
| `PrepackedWeightsContainer` (שיתוף משקולות ארוזות בין sessions) | **לא נחשף** (נבדק: אין סמל ב־pybind) | [C++ API](https://onnxruntime.ai/docs/api/c/struct_ort_1_1_prepacked_weights_container.html); תהליך אחד |
| `SessionOptions.add_initializer` / שיתוף initializers בין sessions עם אותו SessionOptions | כן | [C API: "use the same instance of session options to create several sessions allowing the initializer(s) to be shared"](https://skottmckay.github.io/onnxruntime/docs/reference/api/c-api) |
| `session.use_ort_model_bytes_directly` / `use_ort_model_bytes_for_initializers` (פורמט ORT) | כן, כמפתחות session | "avoids copying the bytes and reduces peak memory usage during model loading" — [config keys](https://huggingface.co/csukuangfj/ios-onnxruntime/blob/main/1.22.2/onnxruntime.xcframework/Headers/onnxruntime_session_options_config_keys.h). דורש שה־bytes יישארו בחיים |
| mmap של המודל לשיתוף בין תהליכים | חלקי / עבודה חדשה | commit: mmap בלבד "לא נותן חיסכון מתמשך" כי הבתים מועתקים אחר כך; ב־4 תהליכים זיכרון פרטי ‏~462MB בשני המקרים; mmap + initializers ישירים ‏~98MB — [commit 9d1492a](https://app.semanticdiff.com/gh/microsoft/onnxruntime/commit/9d1492a44972f2d4b6415b49811db0034bae7f75). **מצב הגרסה המשוחררת לא אומת** |
| INT8 prepacking מכפיל זיכרון? | — | commit: "prepack will use extra memory on heap, omit prepack process can save this part of memory" — [commit 00b262d](https://app.semanticdiff.com/gh/microsoft/onnxruntime/commit/00b262dbb4328173bf0e11cbcd1d62e18df3d686). כלומר כן, תוספת בערך בגודל המשקולות; ‏`session.disable_prepacking="1"` מכבה ([config keys](https://huggingface.co/csukuangfj/ios-onnxruntime/blob/main/1.22.2/onnxruntime.xcframework/Headers/onnxruntime_session_options_config_keys.h)) — **במחיר מהירות, לא נמדד** |

**מסקנה:** בין **תהליכים** אין שיתוף משקולות מוכן; בין sessions באותו תהליך יש. לכן — תהליך מודל יחיד.

### 1.6 מדידה שלי (לשחזור)

מודל: `x[1,L,512] → MatMul(512×2048) → Relu → MatMul(2048×512)`, L אקראי ב־[100,20000], ‏300 ריצות, `intra_op=2`, ORT 1.32.0, 4 ליבות. RSS סופי (MB) מתוך base=83:

| תצורה | RSS סופי | RSS שיא |
|---|---|---|
| ברירת מחדל (kNextPowerOfTwo) | 511 | 632 |
| `OrtArenaCfg(strategy=0)` כ־allocator של הסביבה | 511 | 632 |
| `enable_cpu_mem_arena=False` | **146** | 403 |
| כיווץ RunOptions `cpu:0` | 274 | 466 |
| `OrtArenaCfg(strategy=1)` (SameAsRequested) כ־allocator של הסביבה | **1155** | 1271 |
| ריפוד ל־buckets של 2048 | 527 | 655 |

זמן קיר ל־300 ריצות (4 ליבות, עמוס חלקית): ברירת מחדל 62 שנ׳, buckets ‏67 שנ׳, בלי arena ‏70 שנ׳ (‏+13%; ב־RSS 117MB בהרצה חוזרת, 146MB בראשונה). זמן ה־`shrink` לא נמדד בנקי (ההרצה הראשונה חפפה לריצות אחרות והייתה איטית בבירור). הערה: מודל צעצוע; ב־Parakeet/Qwen יש הרבה יותר צורות ביניים, והמספרים אינם מייצגים אותם.

---

## 2. הרצה מקבילית נכונה

- **תהליכונים על session אחד:** נבדק — 4 תהליכונים × 2 ריצות על session יחיד (intra_op=1) ‏1.17 שנ׳ מול 1.51 שנ׳ ל־8 ריצות ברצף (מכונת בדיקה עמוסה; כיוון בלבד) ⇒ ה־GIL משוחרר במהלך `run`. תיעוד רשמי מפורש על thread-safety — **לא אומת** בגישה שהייתה לי. תיעוד ORT מציג דוגמת `ThreadPoolExecutor` של צד שלישי ([mintlify](https://www.mintlify.com/microsoft/onnxruntime/performance/threading)) — לא רשמי.
- **Oversubscription:** תיעוד ORT: ‏`intra_op_num_threads` ברירת מחדל 0 = ליבה פיזית לכל תהליכון; ‏"Spinning ... consumes more CPU cycles"; ‏`allow_spinning=0` מכבה; ‏global intra-op pool "prevent overheated contentions among session thread pools"; הדוגמה לבריכה גלובלית רק ב־C/C++ — [Thread management](https://onnxruntime.ai/docs/performance/tune-performance/threading.html). לא מצאתי המלצה מספרית ל"N תהליכים × כל הליבות". מהמדידה שלכם: 3–4 תהליכים × 16 תהליכונים על 16 ליבות = oversubscription ×3–4 (לא נמדד על ידי).
- **בריכה גלובלית ב־Python:** קיימת — `ort.set_global_thread_pool_sizes(intra, inter)` ו־`SessionOptions.use_per_session_threads = False` (אומת ב־1.32.0). מאפשרת למספר sessions **באותו תהליך** לחלוק בריכה אחת. חיבור בין תהליכים — אין.
- **מבנה מומלץ:** שרת מודל בתהליך אחד, תור בקשות (מכמה עבודות), ו־2–4 תהליכוני עבודה, כל אחד `intra_op = ליבות / תהליכונים`. כך מספר העבודות לא מכפיל לא מודלים ולא תהליכוני חישוב.
- **Dynamic batching:** מקובל ב־Triton ([dynamic batcher, queue delay](https://docs.nvidia.com/deeplearning/triton-inference-server/user-guide/docs/tutorials/Conceptual_Guide/Part_2-improving_resource_utilization/README.html)); בדוגמת פרודקשן של צד שלישי: השהיית 50ms ([AWS/NVIDIA](https://aws.amazon.com/blogs/machine-learning/reduce-asr-inference-costs-by-75-with-nvidia-mps-on-amazon-ec2/)). ב־CPU עם ‏INT8 הרווח מ־batching קטן מאשר ב־GPU — **לא נמדד**.

---

## 3. תמלול ארוך

### 3.1 איך שרתים מטפלים בהרבה קבצים

| מערכת | מודל אחד? | תור/batching | מקור |
|---|---|---|---|
| Triton / Riva | כן, מופע(י) מודל מוגדרים | dynamic batcher לבקשות בלתי תלויות; sequence batcher לזרמים עם מצב (correlation ID) | [Triton batching](https://docs.nvidia.com/deeplearning/triton-inference-server/archives/triton-inference-server-2570/user-guide/docs/user_guide/batcher.html) |
| sherpa-onnx שרת WebSocket לא־זרמי | דגלים `--num-work-threads`, `--max-batch-size` (ברירת מחדל 5) | batch בין לקוחות | [תיעוד](https://k2-fsa.github.io/sherpa/onnx/websocket/offline-websocket.html); שיתוף recognizer בפועל — **לא אומת** |
| whisper.cpp server | הקשר (context) אחד ב־mutex, או בריכת contexts | `--workers` ב־PR 3257 (סטטוס מיזוג לא אומת) | [PR 3257](https://mygithub.libinneed.workers.dev/ggml-org/whisper.cpp/pull/3257/), [PR 3181](https://github.yxlr123.workers.dev/ggml-org/whisper.cpp/pull/3181) |
| faster-whisper | `BatchedInferencePipeline` — batch בין קטעים של קובץ אחד | thread-safety — מקורות לא רשמיים סותרים | [README](https://raw.githubusercontent.com/SYSTRAN/faster-whisper/master/README.md) |

**הוגנות בין עבודות:** לא מצאתי מקור מוסמך. הנוהג: תור לפי **חלקים** (לא לפי קובץ) — כל עבודה מגישה חלק של 40 שנ׳ ואז חוזרת לסוף התור (round-robin) ⇒ עבודה של 5 שעות לא חוסמת עבודה של דקה. זו המלצה שלי, לא ממקור.

### 3.2 Parakeet TDT על אודיו ארוך

- Model card: "transcription of audio segments up to 24 minutes in a single pass"; "trained with full attention" — [HF](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2). ב־[build.nvidia.com](https://build.nvidia.com/nvidia/parakeet-tdt-0_6b-v2/modelcard) מצוין: עד 24 דקות ב־A100 80GB, ועד 3 שעות ב־local attention. הייחוס ל־v2 דווקא — **לא אומת** (הדף מציג גם v3).
- ל־ONNX/INT8 הייצוא הוא full attention; מורכבות הקשב ריבועית באורך הקטע ⇒ **40 שנ׳ נשארים רחוק מהגבול**; אל תעלו את התקרה.

### 3.3 onnx-asr: ה־VAD והזיכרון (נבדק בקוד, גרסה 0.12.0)

מקור: `onnx_asr/models/silero.py`, `onnx_asr/vad.py` (מחבילת PyPI [onnx-asr](https://pypi.org/project/onnx-asr/)).

- `_encode`: `np.lib.stride_tricks.sliding_window_view(waveforms, context+hop, axis=-1)[:, hop-context::hop]` — **תצוגה** (בלי העתקה); בכל פריים `self._model.run` על 512 דגימות + `state` קבוע (2×batch×128). **זיכרון: O(1) לפי אורך** מעבר למערך הקול עצמו.
- כשה־batch הוא 1 — הפלט generator עצל (`probs[0] for probs in encoding`). כש־batch>1: `zip(*encoding)` — **מחזיק בזיכרון** את כל ההסתברויות (4 בתים לפריים ≈ 31 פריימים/שנ׳ ⇒ זניח).
- `max_speech_duration_s=20` כברירת מחדל ב־`_merge_segments` (שימו לב: קטעים עד 20 שנ׳, לא 40).
- המחיר האמיתי של ה־VAD הוא **זמן** (קריאת session לכל 32ms קול), לא זיכרון.
- אפשר להזריק `sess_options` ל־`load_model`/`load_vad` ([loader.py](https://pypi.org/project/onnx-asr/)) ⇒ ניתן להעביר session options משותפים וקבועי arena.
- `recognize_batch` של VAD משתמש ב־`pad_list` שמרפד כל batch לאורך המקסימלי ⇒ מערך `(batch, max_len)`; עם batch=4 ו־40 שנ׳ זה ~10MB — זניח.

### 3.4 קריאת קול בחלקים

- `soundfile.blocks(file, blocksize, overlap=...)` ו־`SoundFile.seek`/`read(frames)` — [תיעוד](https://python-soundfile.readthedocs.io/en/latest/): "Sound files can also be read in short, optionally overlapping blocks with blocks()". מחליף את `soundfile.read(wav)` של הקובץ כולו (1GB ל־4.5 שעות).
- ה־VAD של onnx-asr צריך את הצורה `(batch, samples)`; אפשר להזין אותו **בלוק אחר בלוק** תוך העברת `state` ביניהם (ה־API הציבורי לא מעביר state בין קריאות — נדרש עטיפה או קריאה ל־`_encode` פנימי; **לא אומת שזה יציב בין גרסאות**).
- חלופה: `np.memmap` על WAV של int16 (מחצית הגודל, עם המרה ל־float32 לפי קטע) — **לא נמדד**.

---

## 4. יישור כפוי ארוך

| כלי | גישה | מקור |
|---|---|---|
| Qwen3-ForcedAligner-0.6B | "up to 5 minutes of speech in 11 languages"; בלי הנחיית chunking רשמית; מקור צד שלישי: אמינות עד ~270 שנ׳ | [HF card](https://huggingface.co/Qwen/Qwen3-ForcedAligner-0.6B), [soniqo](https://soniqo.audio/zh/guides/align) |
| WhisperX | מיישר **לכל קטע ASR** (חיתוך `audio[:, f1:f2]`) ⇒ זיכרון לפי אורך הקטע | `whisperx/alignment.py` (נבדק בחבילה 3.8.6) |
| ctc-forced-aligner | חלונות: `window_size` 30 שנ׳, `context_size` 2 שנ׳ חפיפה; טוען "5X פחות זיכרון" מ־torchaudio (טענת המחבר, ללא benchmark) | [README](https://github.com/MahmoudAshraf97/ctc-forced-aligner) |
| torchaudio `forced_align` | batch=1; דרישת אורך log_probs; אין הערת זיכרון | [תיעוד](https://docs.pytorch.org/audio/stable/generated/torchaudio.functional.forced_align.html) |

**מסקנה:** כל הכלים מחלקים לחלקים; זיכרון קבוע מושג אם החלק קבוע. החלק של 90 שנ׳ אצלכם בטוח (פחות מ־5 דק׳).

**הבעיה הנקודתית ב־ORT:** צורות דינמיות לכל חלק ⇒ arena מתנפח לשיא. פתרון: **אורך חלק קבוע ומרופד** (למשל תמיד 90 שנ׳ עם ריפוד באפסים — מוסיף חישוב) או `shrink` בין חלקים. כיוון שמדידה: ללא arena ‏2.8GB (שלכם).

---

## 5. זיהוי דוברים ארוך

| מערכת | התמודדות | מקור |
|---|---|---|
| pyannote (נבדק בגרסה 4.2.0) | `scipy.cluster.hierarchy.linkage` על **כל** ההטמעות הפעילות (centroid, metric אוקלידי אחרי נרמול); אין דגימה/חלוקה בקוד האשכול ⇒ O(n²) זיכרון ל־n ההטמעות | `pyannote/audio/pipelines/clustering.py` (חבילת [pyannote.audio](https://pypi.org/project/pyannote.audio/)) |
| NeMo | מצב long-form: `embeddings_per_chunk` (ברירת מחדל 10000) ו־`chunk_cluster_count` (50): מחלקים ל־chunks, מאשכלים כל chunk ל־50, ואז מאשכלים את המייצגים | `nemo/collections/asr/parts/utils/longform_clustering.py` ([nemo_toolkit](https://pypi.org/project/nemo-toolkit/)) |
| spectral (3D-Speaker/DKU) | מטריצת affinity ‏N×N; עבודות long-form גורזות (top-p%) | [arXiv 2410.00023](https://arxiv.org/html/2410.00023v1) |

**אומדן זיכרון (חישוב שלי, לא מקור):** לממוצע־קשר על `n` קטעים: מטריצה מלאה ב־float64 = `8·n²` בתים; ל־n=5000 ‏≈200MB; ל־n=20000 ‏≈3.2GB; scipy משתמשת במטריצה מרוכזת (`n(n-1)/2`) = חצי. שני עותקים (מלאה + עבודה) ⇒ קל להגיע ל־GB.

**המלצה:** (א) `float32` במקום float64 (חצי); (ב) מצב דו־שלבי כמו NeMo: אשכול בתוך חלונות של ~2000–3000 קטעים (≈ 10–20 אשכולות לחלון), ואז אשכול על המייצגים ושיוך מחדש; (ג) מיזוג קטעים סמוכים של אותו דובר לפני האשכול (מקטין n פי כמה). **השפעה על הדיוק של דו־שלבי** — ראו עבודות NeMo; מספר מדוד לא נמצא בגישה שהייתה לי: **לא אומת**.

---

## 6. הפרדת קול (Roformer)

- המסגרת המקובלת: חלקים באורך קבוע `chunk_size` עם `num_overlap` וחפיפה; ערכים לדוגמה: `chunk_size: 588800` (≈13.3 שנ׳ ב־44.1kHz), ‏`num_overlap: 2` — [MSST](https://arxiv.org/pdf/2607.23395), [config](https://huggingface.co/ChanTrail/BS-RoFormer/blob/main/BS-Rofo-SW-Fixed.yaml). ‏Overlap-add עם fade ([דוגמת UVR](https://huggingface.co/spaces/aiqcamp/Polaroid/raw/4fdacdf017730711e88528aa797adabc32d0b7cd/tools/uvr5/bsroformer.py)).
- זיכרון ההסקה לפי **אורך החלק** ולא אורך הסרטון — אם הקלט נחתך ל־`chunk_size` קבוע (כלומר ל־ONNX צורה קבועה אחרי הריפוד). **אך** חישוב הפלט המצטבר (stem מלא ב־float32 לכל הסרטון) הוא O(אורך): 4.5 שעות × 44.1kHz × 2 ערוצים × 4 בתים ≈ 5.7GB לכל stem — **כתבו כל חלק ישירות לקובץ (soundfile במצב append) ועשו חפיפה רק על הזנב של 1–2 שנ׳**. זה חישוב שלי; ב־MSST לא ראיתי מקור שמטפל בכך.
- אין בידי מקור על זיכרון בפועל; "הקטנת chunk_size/batch_size" היא המנוף (המסקנה של חיפוש הרשת עצמו, לא מקור רשמי).

---

## 7. סיכום מעשי — לפי רווח/מאמץ

| # | פעולה | שלב | רווח זיכרון צפוי | מחיר מהירות | מאמץ | ביטחון |
|---|---|---|---|---|---|---|
| 1 | **חתיכת כל קלט לחלקים בגודל קבוע** (קריאה בבלוקים מהדיסק; VAD בבלוקים; יישור 90 שנ׳ ללא שינוי; הפרדה כתיבה־לקובץ) | כולם | מוריד את התלות באורך מהמערכים הגדולים (1GB לקול, מטריצות) | אפסי | נמוך־בינוני | גבוה |
| 2 | **מגבלת n באשכול**: איחוד קטעים סמוכים + `float32` + אשכול דו־שלבי | דוברים | מ־GB ל־מאות MB | קטן | בינוני | בינוני (דיוק לא נמדד) |
| 3 | **תהליך מודל יחיד + תור חלקים** (round-robin) במקום תהליך לכל עבודה | כל ה־ML | מונע שכפול מודלים (פי 3–4) ו־oversubscription | משפר עקב פחות הקשרי־החלפה | בינוני־גבוה | גבוה לגבי הכיוון; כמות לא נמדדה |
| 4 | **`enable_cpu_mem_arena=False` רק לגרפי יישור/קוד דינמיים** (Qwen), שמירת arena ל־Parakeet | יישור | 5.0→2.8GB (מדידה שלכם) | ‏+32% ביישור בלבד | נמוך | גבוה |
| 5 | `RunOptions` כיווץ (`cpu:0`) בין חלקים ארוכים, או אחרי כל חלק יישור | יישור/הפרדה | חזרה ל־~50% בבדיקה שלי | לא נמדד אצלכם | נמוך | בינוני |
| 6 | `use_per_session_threads=False` + `set_global_thread_pool_sizes(16,1)` בתהליך מודל יחיד | כל ה־ML | מבטל N×16 תהליכוני spinning | חיובי כשיש הרבה sessions | נמוך | בינוני |
| 7 | `use_env_allocators` עם `OrtArenaCfg` **בלי** kSameAsRequested | כל ה־ML | שיתוף arena בין sessions של אותו תהליך | — | נמוך | בינוני |
| 8 | `session.use_ort_model_bytes_directly`/פורמט ORT; `disable_prepacking` | טעינה | ‏עד גודל המשקולות (INT8) לכל session | prepacking כבוי עלול להאט | בינוני | נמוך־בינוני |
| 9 | לא: `kSameAsRequested` (נבדק: ‏×2.3 זיכרון), לא buckets כדי להוריד תקרה | — | — | — | — | נמדד |

**איך הופכים כל שלב לזיכרון קבוע לפי אורך:**
- *תמלול:* קריאה בבלוקים (`soundfile.blocks`) + VAD בבלוקים עם העברת state + קטעי 20–40 שנ׳ בלבד.
- *יישור:* חלקים קבועים (90 שנ׳), שמירת פלטים בקובץ ולא בזיכרון.
- *דוברים:* טביעות לפי חלון 2 שנ׳ נכתבות לדיסק (n×256 float32 = ‏~5MB ל־5000 קטעים — זניח), והאשכול דו־שלבי.
- *הפרדה:* חלק קבוע, פלט ישירות לקובץ.

**מה נשאר לא מאומת / דורש מדידה בעובד האמיתי:**
1. thread-safety הרשמי של `run` (נבדק רק אמפירית על מודל צעצוע).
2. השפעת ה־shrink על מהירות Qwen ו־Parakeet בפועל.
3. ‏mmap של משקולות בין תהליכים בגרסה המשוחררת.
4. דיוק האשכול הדו־שלבי מול מלא על סרטונים בעברית.
5. ‏המספרים בטבלה 1.6 הם ממודל צעצוע על 4 ליבות, ORT 1.32.0.

## מקורות נוספים שנבדקו

- [Thread management — ORT](https://onnxruntime.ai/docs/performance/tune-performance/threading.html), [Reduce memory consumption — ORT](https://onnxruntime.ai/docs/performance/tune-performance/memory.html)
- [Qwen3-ForcedAligner ONNX](https://huggingface.co/valoomba/Qwen3-ForcedAligner-0.6B-ONNX) — צורות דינמיות (batch, text, audio) ונוסח q4 קטן
- [NeMo diarization config](https://docs.nvidia.com/nemo/speech/nightly/asr/speaker_diarization/configs.html)

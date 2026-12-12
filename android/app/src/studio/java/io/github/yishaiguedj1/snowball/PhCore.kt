package io.github.yishaiguedj1.snowball

import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * 24/10/2026 — תרגום בטלפון, שלב 1 (הסרטון לא עוזב את הטלפון): הליבה בלי אנדרואיד (נבדקת ב־JVM — PhCoreTest).
 * Studio לאנדרואיד מחלץ את הקול (בלי קידוד), מודד את הסרטון (ffprobe) ואת חילופי השוטים (אותה פקודת scdet של vt shots),
 * מעלה רק אותם, ובסוף צורב את הכתוביות שהשרת בנה (he.ass) במקודד החומרה של הטלפון.
 *
 * קובץ המדידות = הצורה ש־translator/job.py ‏ph_meta_check מקבל (PH_V זהה בשני הצדדים):
 *   {"v":1, "probe": פלט ffprobe ‏-show_format -show_streams, "shots": {"threshold": 10, "shots": [{"t","score"}]}}
 */
object PhCore {
    const val PH_V = 1
    const val SHOT_TH = 10.0                       // ברירת המחדל של vt (settings.shot_threshold)
    const val SMALL_MB = 28                        // העותק לוואטסאפ — כמו SMALL_MB בעובד ובטופס

    /** השרתונים שהאפליקציה מדברת איתם — רשימה סגורה (הכתובת מגיעה מהאתר ב־intent). הראשון — גם גיבוי חם ל־Vercel */
    val HOSTS = listOf("https://api.thesnowball.app", "https://api-staging.thesnowball.app", "https://ibkr-proxy-wine.vercel.app")
    private const val VERCEL = "https://ibkr-proxy-wine.vercel.app"

    val JOB_RE = Regex("^j[A-Za-z0-9_-]{20}$")
    val KEY_RE = Regex("^[A-Za-z0-9_-]{43}$")
    val PID_RE = Regex("^p[0-9a-f]{16}$")

    fun hostOk(b: String?): Boolean = b != null && b in HOSTS

    /** השרתון לא ענה (לא קוד שגיאה — אין תשובה): השרתון של הייצור ← Vercel, כמו installFailover באתר */
    fun fallback(b: String): String? = if (b == HOSTS[0]) VERCEL else null

    // ---------------------------------------------------------------- המדידות
    private val SCD = Regex("""lavfi\.scd\.score:\s*([\d.]+),\s*lavfi\.scd\.time:\s*([\d.]+)""")

    /** הפלט של scdet (stderr של ffmpeg) → [(זמן, ציון)] — כמו vt/media.py ‏detect_shots */
    fun shots(stderr: String): List<Pair<Double, Double>> =
        SCD.findAll(stderr).mapNotNull { m ->
            val sc = m.groupValues[1].toDoubleOrNull(); val t = m.groupValues[2].toDoubleOrNull()
            if (sc == null || t == null) null else t to sc
        }.distinctBy { it.first }.sortedBy { it.first }.toList()  // ‏PhFf.run מצרף גם את 12 השורות האחרונות — אותו שוט פעמיים (ניתוח 25/10/2026)

    fun meta(probe: JSONObject, shots: List<Pair<Double, Double>>, th: Double = SHOT_TH): JSONObject {
        val arr = JSONArray()
        for ((t, s) in shots) arr.put(JSONObject().put("t", t).put("score", s))
        return JSONObject().put("v", PH_V).put("probe", probe).put("shots", JSONObject().put("threshold", th).put("shots", arr))
    }

    class Info(val w: Int, val h: Int, val fpsNum: Long, val fpsDen: Long, val dur: Double, val base: Double,
               val vt0: Double, val at0: Double, val aCodec: String, val hasAudio: Boolean) {
        val fps: Double get() = fpsNum.toDouble() / fpsDen
        val fpsStr: String get() = "$fpsNum/$fpsDen"
    }

    private fun num(o: JSONObject?, k: String): Double = o?.optString(k, "")?.toDoubleOrNull() ?: 0.0

    private fun rational(s: String?): Pair<Long, Long>? {
        val p = (s ?: "").split('/')
        val n = p.getOrNull(0)?.toLongOrNull() ?: return null
        val d = if (p.size > 1) p[1].toLongOrNull() ?: return null else 1L
        return if (n > 0 && d > 0) n to d else null
    }

    /** מה שהצריבה צריכה מה־ffprobe — אותם כללים של vt/media.py ‏summarize (הסרטון הראשון שאינו תמונה מצורפת, הקול הראשון,
     *  ציר הזמן = ההתחלה המוקדמת ביותר) */
    fun info(probe: JSONObject): Info? {
        val st = probe.optJSONArray("streams") ?: return null
        var v: JSONObject? = null; var a: JSONObject? = null
        for (i in 0 until st.length()) {
            val s = st.optJSONObject(i) ?: continue
            if (v == null && s.optString("codec_type") == "video" && s.optJSONObject("disposition")?.optInt("attached_pic", 0) != 1) v = s
            if (a == null && s.optString("codec_type") == "audio") a = s
        }
        v ?: return null
        val w = v.optInt("width", 0); val h = v.optInt("height", 0)
        if (w < 16 || h < 16) return null
        val fr = rational(v.optString("avg_frame_rate")) ?: rational(v.optString("r_frame_rate")) ?: (25L to 1L)
        val fmt = probe.optJSONObject("format")
        val starts = listOfNotNull(num(fmt, "start_time"), num(v, "start_time"), a?.let { num(it, "start_time") })
        val base = starts.minOrNull() ?: 0.0
        return Info(w, h, fr.first, fr.second, num(fmt, "duration"), base, num(v, "start_time") - base,
            a?.let { num(it, "start_time") - base } ?: 0.0, a?.optString("codec_name") ?: "", a != null)
    }

    // ---------------------------------------------------------------- פקודות ffmpeg
    fun probeArgs(src: String) = listOf("-v", "error", "-print_format", "json", "-show_format", "-show_streams", src)

    /** הקול כמו שהוא (בלי קידוד) — Matroska מקבל כל קודק; הזמנים נשמרים יחסית לציר של הסרטון (העובד מתקן לפי t0) */
    fun audioArgs(src: String, out: String) =
        listOf("-hide_banner", "-nostdin", "-y", "-loglevel", "error", "-i", src, "-map", "0:a:0", "-vn", "-sn", "-dn", "-c:a", "copy", "-f", "matroska", out)

    /** 25/10/2026 (שלב 2): הקול לתמלול וליישור בטלפון — בדיוק vt/media.py extract_audio (זמן 0 = תחילת ציר הסרטון) */
    fun wav16Args(src: String, out: String) =
        listOf("-hide_banner", "-loglevel", "error", "-y", "-nostdin", "-i", src, "-map", "0:a:0",
            "-af", "aresample=async=1:first_pts=0", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", out)

    /** חילופי השוטים — בדיוק הפקודה של vt (scale=320 + scdet=10) */
    fun shotsArgs(src: String, th: Double = SHOT_TH) =
        listOf("-hide_banner", "-nostats", "-nostdin", "-loglevel", "info", "-i", src, "-map", "0:v:0", "-vf", "scale=320:-2,scdet=threshold=${fmt(th)}", "-an", "-f", "null", "-")

    /** גודל הצריבה: המקור, או לוואטסאפ — עד 720p (צד קצר), זוגי */
    fun outSize(i: Info, small: Boolean): Pair<Int, Int> {
        if (!small || minOf(i.w, i.h) <= 720) return (i.w and 1.inv()) to (i.h and 1.inv())
        val k = 720.0 / minOf(i.w, i.h)
        return ((i.w * k).toInt() and 1.inv()) to ((i.h * k).toInt() and 1.inv())
    }

    /** קצב הווידאו: כמו המקור (‏90%, 2–20Mbps); לוואטסאפ — מה שנכנס ב־SMALL_MB פחות הקול (96k), לפחות 300k */
    fun bitrate(size: Long, dur: Double, small: Boolean): Int {
        val d = maxOf(1.0, dur)
        return if (small) ((SMALL_MB * 1_000_000.0 * 8 * 0.92 / d) - 96_000).toInt().coerceIn(300_000, 8_000_000)
        else (size * 8 / d * 0.9).toLong().coerceIn(2_000_000, 20_000_000).toInt()
    }

    /** ffmpeg מפענח וצורב את הכתוביות (libass) ומוציא פריימים nv12 בקצב קבוע — MediaCodec של האפליקציה מקודד.
     *  ציר הזמן: ffmpeg כבר מזיז הכל לפי ההתחלה של הקובץ (format.start_time = הבסיס של media.summarize), ו־cfr משלים
     *  בפריים הראשון את הזמן עד שהווידאו מתחיל — פריים i = הבסיס + i/fps, כמו זמני ה־ASS.
     *  24/10/2026 (בטלפון: הווידאו איחר ב־5 שנ׳): עד עכשיו גם setpts=PTS-base (הבסיס הוחסר פעמיים — בקובץ שמתחיל
     *  אחרי 0 נחתך ההתחלה) וגם ‎-itsoffset vt0‎ באריזה (הפער שכבר הושלם נוסף שוב). שניהם הוסרו. */
    fun burnArgs(src: String, ass: String, fonts: String, i: Info, w: Int, h: Int): List<String> {
        val vf = buildList {
            add("subtitles=filename=${esc(ass)}:fontsdir=${esc(fonts)}")
            add("scale=$w:$h")
            add("format=nv12")
        }.joinToString(",")
        return listOf("-hide_banner", "-nostdin", "-loglevel", "error", "-i", src, "-map", "0:v:0", "-vf", vf,
            "-fps_mode", "cfr", "-r", i.fpsStr, "-an", "-sn", "-f", "rawvideo", "-pix_fmt", "nv12", "pipe:1")
    }

    /** הווידאו שקודד (מתחיל בבסיס — burnArgs) + הקול מהמקור, שנשאר במקומו יחסית לבסיס (ffmpeg מזיז כל קלט לפי ההתחלה שלו).
     *  בלי ‎-itsoffset‎. copy כשאפשר; לוואטסאפ (או כשהעתקה נכשלה) — AAC.
     *  25/10/2026 (בקשת המשתמש — בחירת קול בנגן): כל רצועות הקול של המקור (בשפות שלהן), לא רק הראשונה; לוואטסאפ — רק הראשונה */
    fun muxArgs(video: String, src: String, out: String, i: Info, aac: Boolean, all: Boolean = true): List<String> = buildList {
        addAll(listOf("-hide_banner", "-nostdin", "-y", "-loglevel", "error"))
        addAll(listOf("-i", video, "-i", src, "-map", "0:v:0"))
        if (i.hasAudio) addAll(listOf("-map", if (all) "1:a" else "1:a:0"))
        addAll(listOf("-c:v", "copy"))
        if (i.hasAudio) addAll(if (aac) listOf("-c:a", "aac", "-b:a", "96k") else listOf("-c:a", "copy"))
        addAll(listOf("-movflags", "+faststart", out))
    }

    /** קודק קול שנכנס ל־MP4 בלי קידוד (אחרת — AAC) */
    fun mp4Audio(codec: String) = codec in setOf("aac", "mp3", "opus", "flac", "alac", "ac3", "eac3")

    private fun esc(p: String) = p.replace("\\", "/").replace(":", "\\:").replace("'", "\\'").replace(",", "\\,")
    fun fmt(x: Double): String = String.format(Locale.ROOT, "%.6f", x).trimEnd('0').trimEnd('.').ifEmpty { "0" }

    /** שם התוצר ב־Movies/Studio */
    fun outName(name: String, small: Boolean): String {
        val base = name.substringBeforeLast('.').ifBlank { "video" }.replace(Regex("""[\\/:*?"<>|\u0000-\u001f]"""), "_").take(90).trim()
        return base + (if (small) " — עברית קטן" else " — עברית") + ".mp4"
    }

    // ---------------------------------------------------------------- העלאה בחלקים (R2 — studior2.js)
    /** חלק n (מ־1) של קובץ בגודל size בחלקים של ps */
    fun part(n: Int, ps: Long, size: Long): LongRange {
        val a = (n - 1) * ps
        return a until minOf(size, a + ps)
    }

    fun parts(size: Long, ps: Long): Int = ((size + ps - 1) / ps).toInt()

    // ---------------------------------------------------------------- מסירה לאתר
    /** ‎#phpick=<pid>.<base64url של JSON> — מה שהטופס צריך כדי ליצור את העבודה (השם, הגודל, האורך, המידות) */
    /** מה Studio הזה יודע — האתר קובע לפיו את העבודה (studio.js PH_CAP_PT, PH_CAP_VC). 3 = גם שלבי הטקסט בטלפון (שלב 3) */
    const val Q_MAX = 40   // 20/11/2026: phq — עד כמה עבודות בפתיחה אחת (= QU_MAX ההיסטורי בדף)
    const val CAP = 9   // 12/12/2026: 9 = טיוטה בתור בשרת — phStart עונה 'draft' והעבודה מחכה ל"להתחיל" (isDraftWait, studio.js PH_CAP_DR). 20/11/2026: 8 = phq2 — בתור גם קישורים שיורדים בטלפון (PhYt, studio.js PH_CAP_YD), ובחירה מרובה (‎#phpicks=). 7 = phq — תור עבודות בפתיחה אחת (PH_CAP_Q). 30/10/2026: 4 = גם הסרטון לענן (vc, studio.js PH_CAP_VC). 1/11/2026: 5 = בחירה בלי עותק לתרגום רגיל בשרת (nu=1, PH_CAP_NU). 5/11/2026: 6 = phpv — הסרטון לתצוגה בעורך (PH_CAP_PV)
    /** 20/11/2026: פריט בתור (phq / phq2): "pid.עבודה.מפתח" (בחירה קיימת) או "pid.עבודה.מפתח.<base64url של קישור>" (phq2 —
     *  להוריד כאן, PhYt). כל ערך נבדק כאילו הגיע מכל אפליקציה; null = לדלג */
    /** 12/12/2026 (שלב ג): התשובה של phStart לטיוטה בתור — הקובץ בשרת, וההתחלה רק מהדף (qgo) */
    fun isDraftWait(r: JSONObject): Boolean = !r.optBoolean("ok") && r.optString("error") == "draft"
    data class QItem(val pid: String, val j: String, val k: String, val u: String)
    fun qItem(x: String, links: Boolean): QItem? {
        val p = x.split('.')
        if (p.size != 3 && !(links && p.size == 4)) return null
        if (!PID_RE.matches(p[0]) || !JOB_RE.matches(p[1]) || !KEY_RE.matches(p[2])) return null
        val u = if (p.size == 4) (try { String(java.util.Base64.getUrlDecoder().decode(p[3]), Charsets.UTF_8) } catch (e: Throwable) { return null }) else ""
        if (p.size == 4 && !ytOk(u)) return null
        return QItem(p[0], p[1], p[2], u)
    }
    /** קישור להורדה בטלפון: http(s) בלבד, בלי רווחים ותווי בקרה, עד 2048 */
    fun ytOk(u: String): Boolean = u.length in 10..2048 && Regex("^https?://[^\\s\\u0000-\\u001f]+$", RegexOption.IGNORE_CASE).matches(u)
    fun pickJson(pid: String, name: String, size: Long, i: Info?, oh: String = ""): JSONObject = JSONObject().put("pid", pid).put("name", name.take(200)).put("size", size).put("cap", CAP).put("oh", oh)
        .put("dur", i?.dur ?: 0.0).put("w", i?.w ?: 0).put("h", i?.h ?: 0).put("fps", i?.fps ?: 0.0).put("a", i?.hasAudio ?: false)

    // ---------------------------------------------------------------- כתוביות (30/10/2026)
    /* בקשת המשתמש: גם בבחירה דרך האפליקציה — כתוביות מהרשת ומהקובץ, כמו בבחירה מהדפדפן. הדף לא קורא את הקובץ, לכן
     * האפליקציה מחשבת את טביעת האצבע של OpenSubtitles (oh — זהה ל־studionet.js osHash) ומחלצת את רצועות הטקסט שבקובץ
     * למקטע שלישי ב־‎#phpick=<pid>.<json>.<z> — JSON של [{i,l,t,f,x}] דחוס (deflate בלי כותרת) ב־base64url */
    private const val NS_CH = 65536
    fun osHash(f: java.io.File): String {
        val size = f.length()
        if (size < NS_CH) return ""
        var h = size
        java.io.RandomAccessFile(f, "r").use { r ->
            val b = ByteArray(NS_CH)
            for (at in longArrayOf(0, size - NS_CH)) {
                r.seek(at); r.readFully(b)
                val bb = java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN)
                while (bb.remaining() >= 8) h += bb.long
            }
        }
        return String.format(Locale.ROOT, "%016x", h)
    }

    val SUB_TEXT = setOf("subrip", "srt", "ass", "ssa", "mov_text", "webvtt", "text")
    class Sub(val idx: Int, val lang: String, val name: String, val forced: Boolean)
    /** רצועות הטקסט מ־ffprobe (תמונה — PGS/VobSub — לא; עד 16) */
    fun subs(probe: JSONObject): List<Sub> {
        val st = probe.optJSONArray("streams") ?: return emptyList()
        val out = ArrayList<Sub>()
        for (k in 0 until st.length()) {
            val s = st.optJSONObject(k) ?: continue
            if (s.optString("codec_type") != "subtitle" || s.optString("codec_name") !in SUB_TEXT) continue
            val tg = s.optJSONObject("tags")
            out.add(Sub(s.optInt("index", k), tg?.optString("language", "").orEmpty().take(12), tg?.optString("title", "").orEmpty().take(80),
                s.optJSONObject("disposition")?.optInt("forced", 0) == 1))
            if (out.size >= 16) break
        }
        return out
    }
    /** מעבר אחד על הקובץ: כל רצועה → srt בתיקייה */
    fun subsArgs(src: String, subs: List<Sub>, dir: String): List<String> =
        listOf("-v", "error", "-nostdin", "-y", "-i", src) + subs.flatMap { listOf("-map", "0:${it.idx}", "-c:s", "srt", "-f", "srt", "$dir/sub${it.idx}.srt") }
    /** הטקסטים → המקטע לדף. מעל max (דחוס) — הרצועות האחרונות יורדות (הגבול של כתובת ב־Intent) */
    const val SUBS_MAX = 400_000
    fun packSubs(subs: List<Pair<Sub, String>>, max: Int = SUBS_MAX): String {
        var n = subs.size
        while (n > 0) {
            val a = JSONArray()
            for ((s, x) in subs.take(n)) a.put(JSONObject().put("i", s.idx).put("l", s.lang).put("t", s.name).put("f", s.forced).put("x", x))
            val d = java.util.zip.Deflater(9, true)
            d.setInput(a.toString().toByteArray(Charsets.UTF_8)); d.finish()
            val o = java.io.ByteArrayOutputStream(); val buf = ByteArray(65536)
            while (!d.finished()) o.write(buf, 0, d.deflate(buf))
            d.end()
            if (o.size() <= max) return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(o.toByteArray())
            n--
        }
        return ""
    }

    /* ---------------------------------------------------------------- gr (1/12/2026) */
    /** "עובר דרך הטלפון": זרם אחד מהאתר — כתובת חתומה (לכתובת של הטלפון), הכותרות ש־yt-dlp דורש, הגודל המדויק (0 = לא ידוע,
     *  PhGr שואל את האתר), הסיומת והגובה. רק https ישיר — בלי HLS/DASH בחלקים (אי אפשר לקרוא בטווחים בלי קובץ) */
    data class GrFmt(val id: String, val url: String, val hdr: JSONObject, val size: Long, val ext: String, val h: Int)

    private const val GR_H = 1080   // = DlProbe.DEFAULT_H — "הכי טוב עד 1080p" כשהעבודה נוצרה בלי בדיקה (pick.h = 0)
    private val CLEN = Regex("[?&]clen=(\\d{1,15})(&|$)")
    private val GR_EXT = Regex("^[a-z0-9]{2,5}$")
    private fun codec(f: JSONObject, k: String): String = if (f.has(k) && !f.isNull(k)) f.optString(k, "") else ""
    private fun grSize(f: JSONObject): Long {
        val s = f.optLong("filesize", 0L)
        if (s > 0) return s
        return CLEN.find(f.optString("url", ""))?.groupValues?.get(1)?.toLongOrNull() ?: 0L
    }
    private fun grUsable(f: JSONObject): Boolean {
        val u = f.optString("url", "")
        val pr = f.optString("protocol", "https")
        return u.startsWith("https://") && u.length < 8192 && (pr == "https" || pr == "http") && !f.has("fragments")
            && GR_EXT.matches(f.optString("ext", "")) && f.optString("ext") != "mhtml"
    }
    private fun grOf(f: JSONObject): GrFmt = GrFmt(f.optString("format_id").take(40), f.optString("url"), f.optJSONObject("http_headers") ?: JSONObject(),
        grSize(f), f.optString("ext").lowercase(Locale.ROOT), f.optInt("height", 0))
    private fun vRank(f: JSONObject): Int = codec(f, "vcodec").let { c -> when { c.startsWith("vp09") || c.startsWith("vp9") -> 3; c.startsWith("avc1") -> 2; c.startsWith("av01") -> 1; else -> 0 } }

    /** הבחירה מתוך ‎-J‎ (info): וידאו בלי קול + קול בלי וידאו (העובד מחבר), ואם אין זוג כזה — קובץ אחד עם שניהם.
     *  הבחירה של העבודה (pick.v / pick.a, מהבדיקה בדף) קודמת; אחרת הגובה הכי גבוה עד pick.h (ברירת מחדל 1080), ואם אין
     *  כזה — הנמוך ביותר מעליו. קול: השפה המקורית (language_preference), בלי drc, הקצב הגבוה */
    fun grPick(info: JSONObject, pick: JSONObject): Triple<GrFmt?, GrFmt?, GrFmt?> {
        val all = info.optJSONArray("formats") ?: JSONArray().apply { if (info.optString("url").isNotEmpty()) put(info) }
        val fs = (0 until all.length()).mapNotNull { all.optJSONObject(it) }.filter { grUsable(it) }
        val vo = fs.filter { codec(it, "vcodec").let { c -> c.isNotEmpty() && c != "none" } && codec(it, "acodec") == "none" }
        val ao = fs.filter { codec(it, "acodec").let { c -> c.isNotEmpty() && c != "none" } && codec(it, "vcodec") == "none" }
        val av = fs.filter { codec(it, "vcodec") != "none" && codec(it, "acodec") != "none" && !(vo.contains(it) || ao.contains(it)) }
        val hMax = pick.optInt("h", 0).takeIf { it > 0 } ?: GR_H
        fun byH(l: List<JSONObject>): JSONObject? {
            val ok = l.filter { it.optInt("height", 0) in 1..hMax }
            return if (ok.isNotEmpty()) ok.maxWithOrNull(compareBy<JSONObject>({ it.optInt("height", 0) }, { vRank(it) }, { it.optDouble("tbr", 0.0) }))
            else l.filter { it.optInt("height", 0) > hMax }.minByOrNull { it.optInt("height", 0) } ?: l.maxByOrNull { it.optDouble("tbr", 0.0) }
        }
        val v = vo.firstOrNull { it.optString("format_id") == pick.optString("v") && pick.optString("v").isNotEmpty() } ?: byH(vo)
        val a = ao.firstOrNull { it.optString("format_id") == pick.optString("a") && pick.optString("a").isNotEmpty() }
            ?: ao.maxWithOrNull(compareBy<JSONObject>({ it.optInt("language_preference", -1) }, { if (it.optString("format_id").contains("drc")) 0 else 1 },
                { it.optDouble("abr", it.optDouble("tbr", 0.0)) }, { if (it.optString("ext") == "m4a") 1 else 0 }))
        val c = byH(av)
        return Triple(v?.let { grOf(it) }, a?.let { grOf(it) }, c?.let { grOf(it) })
    }

    /** השם בתיקייה של העבודה: וידאו בלי קול — ‎<שם>.gr.<סיומת>‎, הקול — ‎<שם>.gr.audio.<סיומת>‎ (העובד מזהה אותם: GR_RAW_RE
     *  ב־job.py — "הגיע שלם מהטלפון"), קובץ אחד עם הכל — שם רגיל */
    fun grName(title: String, ext: String, kind: Char): String {
        val base = title.replace(Regex("""[\\/:*?"<>|\u0000-\u001f]"""), " ").replace(Regex("\\s+"), " ").trim().take(120).ifEmpty { "video" }
        val e = ext.lowercase(Locale.ROOT).takeIf { GR_EXT.matches(it) } ?: if (kind == 'a') "m4a" else "mp4"
        return when (kind) { 'a' -> "$base.gr.audio.$e"; 'v' -> "$base.gr.$e"; else -> "$base.$e" }
    }

    fun grMime(ext: String, audio: Boolean): String = when (ext.lowercase(Locale.ROOT)) {
        "m4a" -> "audio/mp4"; "mp4" -> if (audio) "audio/mp4" else "video/mp4"; "webm" -> if (audio) "audio/webm" else "video/webm"
        "mkv" -> "video/x-matroska"; "opus", "ogg" -> "audio/ogg"; "mp3" -> "audio/mpeg"
        else -> "application/octet-stream"
    }

    /** הכותרת מהאתר (העבודה נוצרה בלי בדיקה — השם מהכתובת); ריקה — מה שבעבודה */
    fun grTitle(site: String, job: String): String = site.replace(Regex("[\\u0000-\\u001f\\u007f]"), " ").replace(Regex("\\s+"), " ").trim().take(200).ifEmpty { job.take(200) }

    /** ‎Content-Range: bytes 0-0/12345‎ → 12345 (0 = לא ידוע) */
    fun crTotal(h: String?): Long = Regex("/(\\d{1,15})\\s*$").find(h ?: "")?.groupValues?.get(1)?.toLongOrNull() ?: 0L

    /** ‎Range‎ לחלק הבא: עד CHUNK בתים (‎yt-dlp‎ — ‎http_chunk_size‎ 10MB: יוטיוב מאט בקשה אחת ארוכה) */
    const val GR_CHUNK = 10L shl 20
    fun grRange(pos: Long, size: Long, chunk: Long = GR_CHUNK): LongRange = pos until minOf(size, pos + chunk)
}

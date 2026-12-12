package io.github.yishaiguedj1.snowball

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.security.SecureRandom

/**
 * 24/10/2026 — תרגום בטלפון: רשומה לכל סרטון שנבחר (filesDir/ph/<pid>.json) — כך העבודה ממשיכה אחרי שהמערכת עצרה את
 * האפליקציה, מאותו שלב ומאותו בייט בהעלאה. העותק של הסרטון (ffmpeg לא פותח content://) — ב־noBackupFilesDir/ph/<pid>,
 * ונשמר עד שהפרויקט נמחק באתר (לצריבה נוספת — gcRemote), או אחרי שבוע כשלא נוצרה לו עבודה.
 *
 * שלבים (st): picked → audio → upa → start → shots → upm → wait → burn → done; err = נעצר עם קוד (e)
 * תרגום רגיל בשרת (pu, 1/11/2026 — uri במקום src, בלי עותק): picked → audio → upa → start → wait; הסרטון ב־PhUpJob
 * "עובר דרך הטלפון" (gr, 1/12/2026 — בלי קובץ ובלי URI, המקור הוא האתר): picked → gr → upa → start → wait; הווידאו ב־PhUpJob
 * "הכל בטלפון" (pw): picked → models → wav → asr → diar → align → upw → shots → upm → start → wait → burn → done
 */
object PhStore {
    const val KEEP_MS = 7 * 24 * 3600_000L
    const val KEEP_PU_MS = 30 * 24 * 3600_000L   // 20/11/2026: בחירת nu (רק URI, בלי עותק) — מחכה בתור עבודות עד "להתחיל"

    private fun dir(ctx: Context) = File(ctx.filesDir, "ph").apply { mkdirs() }
    fun work(ctx: Context, pid: String) = File(ctx.noBackupFilesDir, "ph/$pid").apply { mkdirs() }

    fun newPid(): String {
        val b = ByteArray(8); SecureRandom().nextBytes(b)
        return "p" + b.joinToString("") { "%02x".format(it) }
    }

    @Synchronized fun get(ctx: Context, pid: String): JSONObject? {
        if (!PhCore.PID_RE.matches(pid)) return null
        val f = File(dir(ctx), "$pid.json")
        return try { if (f.isFile) JSONObject(f.readText()) else null } catch (e: Throwable) { null }
    }

    @Synchronized fun put(ctx: Context, r: JSONObject) {
        val pid = r.optString("pid")
        if (!PhCore.PID_RE.matches(pid)) return
        val f = File(dir(ctx), "$pid.json"); val t = File(dir(ctx), "$pid.json.tmp")
        t.writeText(r.toString()); t.renameTo(f)
    }

    // 29/10/2026: synchronized — שני תהליכונים כותבים לאותה רשומה (הקול ב־PhService והסרטון ב־PhUpJob); בלי זה אחד דורס את השני
    @Synchronized fun update(ctx: Context, pid: String, fn: (JSONObject) -> Unit): JSONObject? {
        val r = get(ctx, pid) ?: return null
        fn(r); put(ctx, r); return r
    }

    fun drop(ctx: Context, pid: String) {
        // 1/11/2026 (pu): הסרטון נקרא במקומו — משחררים את ההרשאה הקבועה ל־URI (אין עותק למחוק)
        get(ctx, pid)?.optString("uri")?.takeIf { it.startsWith("content://") }?.let { u ->
            try { ctx.contentResolver.releasePersistableUriPermission(android.net.Uri.parse(u), android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (e: Throwable) {} }
        work(ctx, pid).deleteRecursively()
        DlEngine.dirOf(ctx, "ph$pid").deleteRecursively()   // 20/11/2026: הורדה מקישור (PhYt) שלא הסתיימה
        File(dir(ctx), "$pid.json").delete()
    }

    /** 6/12/2026: העותק הפרטי של סרטון ששותף (cp) — נמחק כשהסרטון בענן והעבודה התחילה (או שאין קול נפרד): לא צריך אותו
     *  יותר, ו־3–4GB לא נשארים בטלפון עד שהפרויקט נמחק */
    fun cpDone(ctx: Context, pid: String) {
        val r = get(ctx, pid) ?: return
        if (!r.optBoolean("cp") || r.optBoolean("cpGone") || r.optString("vId").isEmpty() || !(r.optBoolean("started") || r.optBoolean("noA"))) return
        val p = try { android.net.Uri.parse(r.optString("uri")).path } catch (e: Throwable) { null } ?: return
        val f = File(p)
        if (f.absolutePath.startsWith(work(ctx, pid).absolutePath + "/")) f.delete()
        update(ctx, pid) { it.put("cpGone", true) }
    }

    /** ניקוי מקומי (בלי רשת): סרטון שנבחר ולא נוצרה לו עבודה — אחרי שבוע. סרטון של עבודה נשמר עד שהפרויקט נמחק
     *  (25/10/2026, בקשת המשתמש — לצריבה נוספת): gcRemote שואל את השרתון */
    fun gc(ctx: Context, now: Long = System.currentTimeMillis()) {
        for (f in dir(ctx).listFiles() ?: emptyArray()) {
            if (!f.name.endsWith(".json")) continue
            val r = try { JSONObject(f.readText()) } catch (e: Throwable) { f.delete(); continue }
            if (r.optString("job").isEmpty() && now - r.optLong("at") > (if (r.optBoolean("pu")) KEEP_PU_MS else KEEP_MS)) drop(ctx, r.optString("pid"))
        }
    }

    const val CHK_MS = 6 * 3600_000L

    /** הפרויקט נמחק באתר (גם ממכשיר אחר) → הסרטון והרשומה נמחקים מהטלפון. רק כשהשרתון ענה במפורש "gone" (‏404 של
     *  Firestore); בלי רשת / תקלה — לא נוגעים. כל רשומה נבדקת לכל היותר פעם ב־6 שעות. ברקע — לא מהתהליכון הראשי */
    fun gcRemote(ctx: Context, now: Long = System.currentTimeMillis()) {
        for (f in dir(ctx).listFiles() ?: emptyArray()) {
            if (!f.name.endsWith(".json")) continue
            val r = try { JSONObject(f.readText()) } catch (e: Throwable) { continue }
            val pid = r.optString("pid"); val job = r.optString("job")
            if (job.isEmpty() || now - r.optLong("chk") < CHK_MS || PhService.busy) continue
            val gone = try {
                val j = PhNet(r.optString("base"), job, r.optString("key")).call("phAlive")
                !j.optBoolean("ok") && j.optString("error") == "gone"
            } catch (e: Throwable) { update(ctx, pid) { it.put("chk", now) }; continue }
            if (gone) drop(ctx, pid) else update(ctx, pid) { it.put("chk", now) }
        }
    }

    /** 20/11/2026: סרטונים של עבודות שעוד לא עלו לענן ושמשימת ההעלאה שלהם (vJob) כבר לא קיימת — עד התיקון, תזמון חדש
     *  החליף את הקודם (JOB_ID קבוע), ותור של כמה פרקים נתקע. לפי סדר הבחירה (at) */
    fun lostVideos(ctx: Context): List<String> = (dir(ctx).listFiles() ?: emptyArray()).mapNotNull { f ->
        if (!f.name.endsWith(".json")) null else try { JSONObject(f.readText()) } catch (e: Throwable) { null } }
        .filter { it.optString("job").isNotEmpty() && it.optBoolean("vc") && it.optBoolean("vJob") && it.optString("vId").isEmpty() && it.optString("vE").isEmpty() && it.optString("st") != "err" }
        .sortedBy { it.optLong("at") }.map { it.optString("pid") }

    /** 1/12/2026 (gr): הרשומה של עבודה (פתיחה חוזרת מהדף ממשיכה אותה) */
    fun byJob(ctx: Context, job: String): String? = (dir(ctx).listFiles() ?: emptyArray()).firstNotNullOfOrNull { f ->
        if (!f.name.endsWith(".json")) null else try { JSONObject(f.readText()).takeIf { it.optString("job") == job }?.optString("pid") } catch (e: Throwable) { null } }

    fun hasJobs(ctx: Context): Boolean = (dir(ctx).listFiles() ?: emptyArray()).any { f ->
        f.name.endsWith(".json") && try { JSONObject(f.readText()).optString("job").isNotEmpty() } catch (e: Throwable) { false } }

    fun gcRemoteAsync(ctx: Context) {
        val app = ctx.applicationContext
        Thread { try { gcRemote(app) } catch (e: Throwable) {} }.start()
    }
}

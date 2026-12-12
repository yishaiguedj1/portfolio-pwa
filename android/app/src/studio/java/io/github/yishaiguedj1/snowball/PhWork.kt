package io.github.yishaiguedj1.snowball

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONObject
import java.io.File

/**
 * 24/10/2026 — תרגום בטלפון, שלב 1: העבודה בטלפון. שני חלקים, כל אחד בשירות בחזית (PhService):
 *  up    — הקול בלי קידוד → העלאה → רישום → התחלת העבודה בשרת → השוטים וה־ffprobe → העלאת קובץ המדידות.
 *          השרת מתמלל ומתרגם בינתיים; הסרטון לא עוזב את הטלפון.
 *          שלב 2 (pw, 25/10/2026): המודלים → תמלול, דוברים ויישור בטלפון (PhLocal) → קובץ המילים → המדידות → התחלה.
 *          גם הקול לא עוזב את הטלפון.
 *  burn  — כשהתרגום מוכן: he.ass מהשרתון → ffmpeg (libass) → MediaCodec (חומרה) → הקול מהמקור → Movies/Studio.
 * כל שלב נשמר ברשומה (PhStore) — עצירה של המערכת באמצע = ממשיכים מאותו שלב (וההעלאה מאותו חלק).
 */
object PhWork {
    const val N_ID = 43
    const val N_DONE = 44
    private const val CH = "ph"

    class Stop(val code: String) : Exception(code)

    /** דיווח התקדמות לשרתון: רק הערך האחרון נשלח, קריאה אחת בכל רגע. עד 25/10/2026 כל דיווח נכנס לתור — כשקריאה לקחה
     *  יותר מ־5 שנ׳ התור גדל, ודף העבודה פיגר אחרי ההתראה (35% מול 51%, דיווח המשתמש) */
    class Latest(private val send: (JSONObject) -> Unit) {
        private val pending = java.util.concurrent.atomic.AtomicReference<JSONObject?>(null)
        private val q = java.util.concurrent.Executors.newSingleThreadExecutor()
        fun post(o: JSONObject) {
            if (pending.getAndSet(o) == null) try { q.execute { while (true) { val x = pending.getAndSet(null) ?: break; try { send(x) } catch (e: Throwable) {} } } } catch (e: Throwable) {}
        }
        /** ההודעה האחרונה ("הסתיים"/"נכשל") — אחרי כל מה שבדרך, ומחכים לה */
        fun last(o: JSONObject) { pending.set(null); try { q.execute { try { send(o) } catch (e: Throwable) {} } } catch (e: Throwable) {}; q.shutdown(); try { q.awaitTermination(30, java.util.concurrent.TimeUnit.SECONDS) } catch (e: Throwable) {} }
        fun stop() { pending.set(null); q.shutdown() }
    }

    /** קוד לכשל: שלנו כמו שהוא; כל חריגה אחרת — ‎x_<סוג החריגה>‎ (עד 25/10/2026 "fail" לכולן, ולא היה אפשר לדעת מה קרה) */
    fun codeOf(e: Throwable): String = (e as? Stop)?.code ?: (e as? PhNet.Err)?.code
        ?: ("x_" + e.javaClass.simpleName.lowercase().filter { it in 'a'..'z' || it in '0'..'9' }).take(32).let { if (it == "x_") "fail" else it }
            .also { android.util.Log.e("PhWork", "fail", e) }

    private fun net(r: JSONObject) = PhNet(r.getString("base"), r.getString("job"), r.getString("key"))
    private fun src(ctx: Context, r: JSONObject): File {
        val f = File(r.optString("src"))
        if (!f.isFile || !f.absolutePath.startsWith(ctx.noBackupFilesDir.absolutePath)) throw Stop("src_gone")
        return f
    }

    /* ---------------------------------------------------------------- up */
    fun up(ctx: Context, pid: String, stopped: () -> Boolean) {
        var r = PhStore.get(ctx, pid) ?: return
        if (r.optBoolean("gr")) return upGr(ctx, pid, stopped)   // 1/12/2026: עובר דרך הטלפון — מהאתר ל־R2 בלי קובץ
        if (r.optBoolean("pu")) return upPu(ctx, pid, stopped)
        val title = r.optString("name")
        val n = net(r)
        val work = PhStore.work(ctx, pid)
        // שלב 2: מה הטלפון עושה — גם לדף העבודה (op:'phProg', לפני שהעבודה מתחילה; בתור — בלי לעכב את העבודה)
        val pw0 = r.optBoolean("pw")
        val q = Latest { o -> n.call("phProg", JSONObject().put("ppr", o)) }
        var repAt = 0L; var repSt = ""
        fun rep(st: String, p: Float, e: String? = null) {
            if (!pw0 || r.optBoolean("started")) return
            val now = System.currentTimeMillis()
            if (st == repSt && e == null && now - repAt < 3000) return
            repAt = now; repSt = st
            val o = JSONObject().put("s", st).put("p", p.toDouble()); if (e != null) o.put("e", e)
            if (e != null) q.last(o) else q.post(o)
        }
        fun stage(st: String, text: Int, p: Float = -1f) {
            r = PhStore.update(ctx, pid) { it.put("st", st) } ?: r
            notify(ctx, progress(ctx, title, s(ctx, text), p))
            rep(st, p)
        }
        try {
            val f = src(ctx, r)
            val pw = r.optBoolean("pw")
            // 0. שלב 2 ("הכל בטלפון"): המודלים, ואז התמלול, הדוברים והיישור כאן — עולה רק קובץ המילים (בלי קול)
            if (pw && r.optString("wId").isEmpty()) {
                if (!PhModels.ready(ctx)) {
                    // גם בחבילת גלישה (בקשת המשתמש 25/10/2026 — עד היום רק ב־Wi‑Fi)
                    stage("models", R.string.phModels, 0f)
                    PhModels.fetch(ctx, stopped) { done, total ->
                        notify(ctx, progress(ctx, title, s(ctx, R.string.phModelsP, done shr 20, total shr 20), done.toFloat() / total))
                        rep("models", done.toFloat() / total) }
                }
                var lastSt = ""
                val wf = PhLocal.run(ctx, work, f, stopped) { st, p ->
                    if (st != lastSt) { lastSt = st; r = PhStore.update(ctx, pid) { it.put("st", st) } ?: r }
                    val txt = when (st) { "wav" -> R.string.phWav; "asr" -> R.string.phAsr; "diar" -> R.string.phDiar; else -> R.string.phAlign }
                    notify(ctx, progress(ctx, title, s(ctx, txt), p))
                    rep(st, p)
                }
                stage("upw", R.string.phUpW, 0f)
                val id = n.upload(wf, "application/json", "words.json", r.optString("wUp0"), r.optString("wUp"),
                    { id, up -> PhStore.update(ctx, pid) { it.put("wUp0", id).put("wUp", up) } }, stopped) {}
                val fr = n.call("phFile", JSONObject().put("which", "w").put("id", id))
                if (!fr.optBoolean("ok")) throw Stop(fr.optString("error", "file"))
                r = PhStore.update(ctx, pid) { it.put("wId", id) } ?: r
            }
            // 1. הקול כמו שהוא (שניות)
            if (!pw && r.optString("aId").isEmpty()) {
                val a = File(work, "audio.mka")
                if (!a.isFile || a.length() == 0L) {
                    stage("audio", R.string.phAudio)
                    val o = PhFf.run(ctx, PhCore.audioArgs(f.absolutePath, a.absolutePath), stop = stopped)
                    if (stopped()) throw Stop("stopped")
                    if (o.code != 0 || !a.isFile || a.length() == 0L) { a.delete(); throw Stop("no_audio") }
                }
                stage("upa", R.string.phUpA, 0f)
                val id = n.upload(a, "audio/x-matroska", title.substringBeforeLast('.') + ".audio.mka", r.optString("aUp0"), r.optString("aUp"),
                    { id, up -> PhStore.update(ctx, pid) { it.put("aUp0", id).put("aUp", up) } }, stopped) { p ->
                    notify(ctx, progress(ctx, title, s(ctx, R.string.phUpA), p)) }
                val fr = n.call("phFile", JSONObject().put("which", "a").put("id", id))
                if (!fr.optBoolean("ok")) throw Stop(fr.optString("error", "file"))
                r = PhStore.update(ctx, pid) { it.put("aId", id) } ?: r
                a.delete()
            }
            // 2. העבודה מתחילה בשרת (התמלול והתרגום רצים בזמן שהטלפון מודד את השוטים). "הכל בטלפון" — אחרי המדידות
            if (!pw && !r.optBoolean("started")) {
                stage("start", R.string.phStart)
                val sr = n.call("phStart", JSONObject().put("ov", r.optBoolean("ov")))
                if (!sr.optBoolean("ok")) throw Stop(sr.optString("error", "start"))
                r = PhStore.update(ctx, pid) { it.put("started", true) } ?: r
            }
            // 3. המדידות: ffprobe (נשמר בבחירה) + השוטים (כ־3 דק׳ לשעת סרטון)
            if (r.optString("mId").isEmpty()) {
                val m = File(work, "meta.json")
                if (!m.isFile) {
                    stage("shots", R.string.phShots)
                    val o = PhFf.run(ctx, PhCore.shotsArgs(f.absolutePath), stop = stopped) { it.contains("lavfi.scd") }
                    if (stopped()) throw Stop("stopped")
                    if (o.code != 0) throw Stop("shots")
                    val probe = r.optJSONObject("probe") ?: throw Stop("probe")
                    m.writeText(PhCore.meta(probe, PhCore.shots(o.err)).toString())
                }
                stage("upm", R.string.phUpM)
                val id = n.upload(m, "application/json", "meta.json", r.optString("mUp0"), r.optString("mUp"),
                    { id, up -> PhStore.update(ctx, pid) { it.put("mUp0", id).put("mUp", up) } }, stopped) {}
                val fr = n.call("phFile", JSONObject().put("which", "m").put("id", id))
                if (!fr.optBoolean("ok")) throw Stop(fr.optString("error", "file"))
                r = PhStore.update(ctx, pid) { it.put("mId", id) } ?: r
            }
            if (pw && !r.optBoolean("started")) {
                stage("start", R.string.phStartPw)
                val sr = n.call("phStart", JSONObject().put("ov", r.optBoolean("ov")))
                if (!sr.optBoolean("ok")) throw Stop(sr.optString("error", "start"))
                r = PhStore.update(ctx, pid) { it.put("started", true) } ?: r
            }
            // 4. שלב 3: גם שלבי הטקסט כאן (job.py בפייתון של האפליקציה) — השרת רק מעביר את הקריאות ל־Claude
            val pt = pw && r.optBoolean("pt")
            if (pt && !r.optBoolean("ptDone")) {
                q.stop()
                stage("text", R.string.phText)
                text(ctx, r, n, work, title, stopped)
                r = PhStore.update(ctx, pid) { it.put("ptDone", true) } ?: r
            }
            PhStore.update(ctx, pid) { it.put("st", "wait") }
            q.stop()
            nm(ctx).cancel(N_ID)
            nm(ctx).notify(N_DONE, if (pt) simple(ctx, s(ctx, R.string.phTextDone), s(ctx, R.string.phTextDoneS), webIntent(ctx, r, ""))
                else simple(ctx, s(ctx, R.string.phSent), s(ctx, R.string.phSentS), webIntent(ctx, r, "")))
        } catch (e: Throwable) {
            val code = codeOf(e)
            if (code == "stopped" || stopped()) { q.stop(); return }   // המערכת עצרה — ממשיכים בפעם הבאה מאותו שלב
            if (pw0 && !r.optBoolean("started")) rep("err", -1f, code.lowercase().filter { it in 'a'..'z' || it in '0'..'9' || it == '_' }.take(32).padEnd(2, '_')) else q.stop()
            PhStore.update(ctx, pid) { it.put("e", code).put("st", "err").put("est", r.optString("st")) }
            nm(ctx).cancel(N_ID)
            nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phFailed), title, webIntent(ctx, r, code)))
        }
    }

    /* ---------------------------------------------------------------- pu (1/11/2026) */
    /** תרגום רגיל בשרת (spec.pu): הקול מה־URI (PhPu.audio, בלי עותק ובלי קידוד) → העלאה → phStart. השרת מתמלל מהקול
     *  ומצרף את הסרטון כשהוא מגיע (PhUpJob, במקביל). קודק שאי אפשר להעתיק — noA: בלי קול, ו־video() מתחיל אחרי הסרטון */
    private fun upPu(ctx: Context, pid: String, stopped: () -> Boolean) {
        var r = PhStore.get(ctx, pid) ?: return
        var title = r.optString("name")
        val n = net(r)
        val work = PhStore.work(ctx, pid)
        fun stage(st: String, text: Int, p: Float = -1f) {
            r = PhStore.update(ctx, pid) { it.put("st", st) } ?: r
            notify(ctx, progress(ctx, title, s(ctx, text), p))
        }
        try {
            // 20/11/2026: קישור מהתור (phq2) — קודם ההורדה כאן (PhYt), ואז הכל כמו סרטון שנבחר
            if (r.optString("yu").isNotEmpty() && r.optString("uri").isEmpty()) {
                notify(ctx, progress(ctx, s(ctx, R.string.phYtT), s(ctx, R.string.phYtS), -1f))
                r = PhYt.fetch(ctx, pid, r, stopped) { p -> notify(ctx, progress(ctx, s(ctx, R.string.phYtT), s(ctx, R.string.phYtS), p)) }
                title = r.optString("name")
            }
            if (!r.optBoolean("cpGone")) PhPu.src(ctx, r)   // ההרשאה ל־URI עדיין בתוקף (אחרת src_gone). cpGone — העותק כבר נמחק: הכל עלה
            if (r.optString("aId").isEmpty() && !r.optBoolean("noA")) {
                stage("audio", R.string.phAudio, 0f)
                val a = PhPu.audio(ctx, Uri.parse(r.optString("uri")), work, stopped) { p -> notify(ctx, progress(ctx, title, s(ctx, R.string.phAudio), p)) }
                if (stopped()) throw Stop("stopped")
                if (a == null) r = PhStore.update(ctx, pid) { it.put("noA", true) } ?: r
                else {
                    stage("upa", R.string.phUpA, 0f)
                    val id = n.upload(a.f, a.mime, title.substringBeforeLast('.') + ".audio." + a.f.extension, r.optString("aUp0"), r.optString("aUp"),
                        { id, up -> PhStore.update(ctx, pid) { it.put("aUp0", id).put("aUp", up) } }, stopped) { p ->
                        notify(ctx, progress(ctx, title, s(ctx, R.string.phUpA), p)) }
                    val fr = n.call("phFile", JSONObject().put("which", "a").put("id", id))
                    if (!fr.optBoolean("ok")) throw Stop(fr.optString("error", "file"))
                    r = PhStore.update(ctx, pid) { it.put("aId", id) } ?: r
                    a.f.delete()
                }
            }
            if (!r.optBoolean("noA") && !r.optBoolean("started")) {
                stage("start", R.string.phStart)
                // ydur — האורך של מה שירד (PhYt): השרתון רושם אותו בעבודה (spec.yd) לפני הבדיקות של ההתחלה (התקציב והחוקים)
                val sr = n.call("phStart", JSONObject().put("ov", r.optBoolean("ov")).apply { if (r.optDouble("ydur", 0.0) > 0) put("dur", r.optDouble("ydur")) })
                // 12/12/2026 (שלב ג): טיוטה בתור בשרת — הקול עלה, וההתחלה רק ב"להתחיל" מהדף (qgo). זו לא תקלה
                if (PhCore.isDraftWait(sr)) r = PhStore.update(ctx, pid) { it.put("dr", true) } ?: r
                else {
                    if (!sr.optBoolean("ok")) throw Stop(sr.optString("error", "start"))
                    r = PhStore.update(ctx, pid) { it.put("started", true) } ?: r
                }
            }
            PhStore.update(ctx, pid) { it.put("st", "wait") }
            PhStore.cpDone(ctx, pid)   // 6/12/2026: הסרטון כבר בענן (UIDT סיים קודם) — העותק הפרטי לא נחוץ
            nm(ctx).cancel(N_ID)
            if (r.optBoolean("started")) nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phPuSent), s(ctx, R.string.phPuSentS), webIntent(ctx, r, "")))
            else if (r.optBoolean("dr")) nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phDrSaved), s(ctx, R.string.phDrSavedS), webIntent(ctx, r, "")))
        } catch (e: Throwable) {
            val code = codeOf(e)
            if (code == "stopped" || stopped()) return
            PhStore.update(ctx, pid) { it.put("e", code).put("st", "err").put("est", r.optString("st")) }
            nm(ctx).cancel(N_ID)
            nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phFailed), title, webIntent(ctx, r, code)))
        }
    }

    /* ---------------------------------------------------------------- gr (1/12/2026) */
    /** "עובר דרך הטלפון" (spec.gr — בקשת המשתמש: "הסרטון חסום במדינה של השרת שלנו"): האתר חוסם את השרת, לא את הטלפון.
     *  yt-dlp כאן מוצא את הזרמים, וכל חלק נקרא מהאתר ונשלח ישר ל־R2 (PhGr.Src — בלי קובץ בטלפון). קודם הקול → phStart
     *  (חדשה — מתחילה; נכשלה בחסימה — "המשך" בשרתון), והווידאו (בלי קול) ב־PhUpJob; העובד מחבר ביניהם בלי קידוד.
     *  אין זוג וידאו/קול נפרד — קובץ אחד עם הכל עולה כסרטון (noA), וההתחלה אחריו (video1) */
    private fun upGr(ctx: Context, pid: String, stopped: () -> Boolean) {
        var r = PhStore.get(ctx, pid) ?: return
        var title = r.optString("name").ifEmpty { s(ctx, R.string.phGrT) }
        val n = net(r)
        fun stage(st: String, text: Int, p: Float = -1f) {
            r = PhStore.update(ctx, pid) { it.put("st", st) } ?: r
            notify(ctx, progress(ctx, title, s(ctx, text), p))
        }
        try {
            stage("gr", R.string.phGrFind)
            val g = n.call("phGr")
            if (!g.optBoolean("ok")) throw Stop(g.optString("error", "gr"))
            val jj = n.call("phJob")
            val j = jj.optJSONObject("job") ?: throw Stop(jj.optString("error", "gr"))
            if (r.optJSONObject("gv") == null) {
                val u = j.optString("u")
                if (!PhCore.ytOk(u)) throw Stop("bad_url")
                val info = try { DlEngine.info(ctx, u, "gr$pid") } catch (e: IllegalArgumentException) {
                    throw Stop(if (e.message == "cancel" || stopped()) "stopped" else "dl_" + (e.message ?: "fail").take(16)) }
                if (stopped()) throw Stop("stopped")
                val (v, a, c) = PhCore.grPick(info, j.optJSONObject("pk") ?: JSONObject())
                val one = v == null || a == null
                val vv = PhGr.sized((if (one) c else v) ?: throw Stop("gr_fmt"))
                val aa = if (one) null else PhGr.sized(a!!)
                title = PhCore.grTitle(info.optString("title"), j.optString("nm"))
                r = PhStore.update(ctx, pid) { x -> x.put("u", u).put("gv", PhGr.toJson(vv)).put("gm", one).put("name", title).put("size", vv.size)
                    .put("ydur", info.optDouble("duration", 0.0)); if (aa != null) x.put("ga", PhGr.toJson(aa)) } ?: r
            }
            // נכשלה אחרי שהשרת כבר הוריד את הקול / הסרטון — לא מעבירים שוב
            if (j.optBoolean("v") && r.optString("vId").isEmpty()) r = PhStore.update(ctx, pid) { it.put("vId", "srv") } ?: r
            if ((j.optBoolean("a") || j.optBoolean("v")) && r.optString("aId").isEmpty()) r = PhStore.update(ctx, pid) { it.put("aId", "srv") } ?: r
            if (r.optBoolean("gm") && r.optString("aId").isEmpty()) r = PhStore.update(ctx, pid) { it.put("noA", true) } ?: r
            else if (r.optString("aId").isEmpty()) {
                stage("upa", R.string.phUpA, 0f)
                val ga = PhGr.fmt(r.getJSONObject("ga"))
                val id = n.uploadPar(PhGr.Src(ctx, pid, "ga", ga), PhCore.grMime(ga.ext, true), PhCore.grName(title, ga.ext, 'a'), JSONObject(),
                    r.optString("aUp0"), r.optString("aUp"), { id, up -> PhStore.update(ctx, pid) { it.put("aUp0", id).put("aUp", up) } }, stopped) { b ->
                    notify(ctx, progress(ctx, title, s(ctx, R.string.phUpA), b.toFloat() / maxOf(1L, ga.size))) }
                val fr = n.call("phFile", JSONObject().put("which", "a").put("id", id))
                if (!fr.optBoolean("ok")) throw Stop(fr.optString("error", "file"))
                r = PhStore.update(ctx, pid) { it.put("aId", id) } ?: r
            }
            if (!r.optBoolean("noA") && !r.optBoolean("started")) {
                stage("start", R.string.phStart)
                val sr = n.call("phStart", JSONObject().put("ov", r.optBoolean("ov")).put("nm", title).apply { if (r.optDouble("ydur", 0.0) > 0) put("dur", r.optDouble("ydur")) })
                if (!sr.optBoolean("ok")) throw Stop(sr.optString("error", "start"))
                r = PhStore.update(ctx, pid) { it.put("started", true) } ?: r
            }
            PhStore.update(ctx, pid) { it.put("st", "wait") }
            nm(ctx).cancel(N_ID)
            if (r.optBoolean("started")) nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phGrSent), s(ctx, R.string.phGrSentS), webIntent(ctx, r, "")))
        } catch (e: Throwable) {
            val code = codeOf(e)
            if (code == "stopped" || stopped()) return
            PhStore.update(ctx, pid) { it.put("e", code).put("st", "err").put("est", r.optString("st")) }
            nm(ctx).cancel(N_ID)
            nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phFailed), title, webIntent(ctx, r, code)))
        }
    }

    /* ---------------------------------------------------------------- burn */
    /** שלב 3: הטלפון לוקח את העבודה (phClaim — מפתח עבודה חדש) ומריץ job.py run ואז auto. כשל — job.py כבר דיווח
     *  לשרתון (קוד 1); קריסה של התהליך — מדווחים כאן (worker_crash), כמו agent.py בשרת */
    private fun text(ctx: Context, r: JSONObject, n: PhNet, work: File, title: String, stopped: () -> Boolean) {
        val cl = n.call("phClaim", JSONObject())
        if (!cl.optBoolean("ok")) throw Stop(cl.optString("error", "claim"))
        val jb = cl.getJSONObject("job")
        val job = File(PhPy.dir(ctx), "job.py").absolutePath
        val (rc0, t0) = PhPy.run(ctx, work, listOf("-u", job, "run", "--job", jb.getString("id"), "--key", jb.getString("key"), "--server", r.getString("base")), stopped)
        if (stopped()) throw Stop("stopped")
        if (rc0 != 0) throw Stop(if (rc0 == 2) "stopped_srv" else "pt_run")
        var last = ""
        val (rc, tail) = PhPy.run(ctx, work, listOf("-u", job, "auto"), stopped) {
            val (st, p) = PhPy.prog(work)
            if (st.isNotEmpty() && st != last) { last = st; notify(ctx, progress(ctx, title, s(ctx, textLabel(st)), p)) }
        }
        if (stopped()) throw Stop("stopped")
        when (rc) {
            0, 3 -> return
            1 -> throw Stop("pt_fail")           // job.py דיווח את הכשל לשרתון — הדף מציג אותו
            2 -> throw Stop("stopped_srv")       // השרתון ביקש לעצור (בוטלה / מתג החירום)
        }
        PhPy.run(ctx, work, listOf("-c", "import sys; sys.path.insert(0, " + JSONObject.quote(PhPy.dir(ctx).absolutePath) + ")\nimport job as J\n" +
            "J.Ctx(J.load_state()).report(fail=True, err='worker_crash', msg='התהליך בטלפון נעצר (קוד $rc)', force=True, usage=J.usage_safe())"), { false })
        throw Stop("pt_crash")
    }

    private fun textLabel(st: String) = when (st) {
        "tr" -> R.string.phTextTr; "al", "tl" -> R.string.phTextTl; "rv" -> R.string.phTextRv; else -> R.string.phTextSv
    }

    /* ---------------------------------------------------------------- video (29/10/2026) */
    /** הסרטון לענן (spec.vc) — בצילום של המשתמש העבודה חיכתה 1:20 ש׳ להעלאה מהדפדפן, שקופא כשהמסך כבוי. כאן: משימת UIDT
     *  (PhUpJob, אנדרואיד 14+) או השירות בחזית (מתחת ל־14), CONC חלקים במקביל, ממשיכה מהחלקים שכבר ב־R2. העבודה לא מחכה לה
     *  (המדידות במקום הסרטון) — היא לנגן מכל מכשיר, לשמירה ב־Drive ולהפקה מחדש בענן. מתחילה אחרי הקול (שלא יתחרו על הקו).
     *  true = נגמר (עלה / אין מה לעשות / שגיאה קבועה — מדווחת לדף), false = לנסות שוב (רשת, נעצר, הקול עוד לא עלה) */
    /** 29/10/2026: "ביטול" בהתראה של הסרטון (PhService.ACT_VCANCEL, אותו תהליך :ph) — עוצר את ההעלאה לענן בלבד; הכתוביות
     *  והצריבה בטלפון לא תלויות בה. נרשם vE = "cancel", כך שהמשימה לא חוזרת */
    @Volatile var vCancel = false

    fun video(ctx: Context, pid: String, stopped0: () -> Boolean, show: (Notification) -> Unit): Boolean {
        vCancel = false
        val stopped = { stopped0() || vCancel }
        var r = PhStore.get(ctx, pid) ?: return true
        if (!r.optBoolean("vc") || r.optString("vId").isNotEmpty() || r.optString("vE").isNotEmpty()) return true
        val t0 = System.currentTimeMillis()
        val pu = r.optBoolean("pu") || r.optBoolean("gr")   // 1/12/2026: gr — כמו pu (קובץ אחד בלי קול נפרד: noA)
        while (!r.optBoolean("pw") && r.optString("aId").isEmpty() && !(pu && r.optBoolean("noA"))) {
            if (r.optString("st") == "err") return true                  // הקול נעצר — "להמשיך" באתר (phgo) מתזמן שוב
            if (stopped() || System.currentTimeMillis() - t0 > VC_WAIT) return false
            Thread.sleep(3000)
            r = PhStore.get(ctx, pid) ?: return true
        }
        // 20/11/2026: תור עבודות — כל סרטון במשימה משלו (PhUpJob לפי pid), אבל עולים אחד אחרי השני (כל אחד כבר בחלקים במקביל)
        while (!vLock.tryAcquire(2, java.util.concurrent.TimeUnit.SECONDS)) if (stopped0()) return false
        vCancel = false   // "ביטול" בהתראה עוצר רק את הסרטון שעולה עכשיו — הבא בתור ממשיך
        try { return video1(ctx, pid, r, stopped, show) } finally { vLock.release() }
    }
    private val vLock = java.util.concurrent.Semaphore(1)

    private fun video1(ctx: Context, pid: String, r0: JSONObject, stopped: () -> Boolean, show: (Notification) -> Unit): Boolean {
        var r = PhStore.get(ctx, pid) ?: r0
        val gr = r.optBoolean("gr")
        val pu = r.optBoolean("pu") || gr
        if (r.optString("vId").isNotEmpty() || r.optString("vE").isNotEmpty()) return true
        // 1/11/2026 (pu): הסרטון נקרא במקומו (URI), בלי העותק הפרטי. 1/12/2026 (gr): ישר מהאתר, בטווחים — בלי קובץ בטלפון
        val gv = if (gr) r.optJSONObject("gv")?.let { PhGr.fmt(it) } else null
        val f: PhNet.Src = try { if (gr) PhGr.Src(ctx, pid, "gv", gv ?: throw Stop("gr_fmt")) else if (pu) PhPu.src(ctx, r) else PhNet.FileSrc(src(ctx, r)) } catch (e: Stop) {
            PhStore.update(ctx, pid) { it.put("vE", e.code) }
            try { net(r).call("phVp", JSONObject().put("p", 0).put("e", e.code)) } catch (x: Throwable) {}
            return true
        }
        val title = r.optString("name")
        val n = net(r)
        val size = maxOf(1L, f.size)
        val sr = r.optInt("vSr")   // למה המערכת עצרה את המשימה בפעם הקודמת (PhUpJob.onStopJob) — מדידה
        val q = Latest { o -> n.call("phVp", o.apply { if (sr > 0) put("sr", sr) }) }
        var shownAt = 0L; var repP = -1f; var repAt = 0L
        // הקצב: ממוצע נע של כ־3 שנ׳ — בהתראה ("1.2GB מתוך 4.1GB · 3.4MB לשנייה") ובדף העבודה (vcp.r)
        var rateB = -1L; var rateT = 0L; var rate = 0.0
        show(vprogress(ctx, title, 0f))
        return try {
            val id = n.uploadPar(f, if (gv != null) PhCore.grMime(gv.ext, false) else if (pu) vmimeOf(r.optString("name")) else vmime(File(r.optString("src"))),
                if (gv != null) PhCore.grName(title, gv.ext, if (r.optBoolean("gm")) 'f' else 'v') else title, JSONObject().put("v", true), r.optString("vUp0"), r.optString("vUp"),
                { id, up -> PhStore.update(ctx, pid) { it.put("vUp0", id).put("vUp", up) } }, stopped) { b ->
                val p = b.toFloat() / size
                val now = System.currentTimeMillis()
                if (rateB < 0 || b < rateB) { rateB = b; rateT = now }
                else if (now - rateT >= 1000) { val v = (b - rateB) * 1000.0 / (now - rateT); rate = if (rate > 0) rate * 0.6 + v * 0.4 else v; rateB = b; rateT = now }
                if (now - shownAt >= 1000) { shownAt = now; show(vprogress(ctx, title, p, b, size, rate)) }
                if (p - repP >= 0.03f || now - repAt > 15_000L) { repP = p; repAt = now; q.post(JSONObject().put("p", p.toDouble()).apply { if (rate > 0) put("r", rate.toLong()) }) }
            }
            q.stop()
            val fr = n.call("phFile", JSONObject().put("which", "v").put("id", id).put("v", true))
            if (!fr.optBoolean("ok")) throw Stop(fr.optString("error", "file"))
            r = PhStore.update(ctx, pid) { it.put("vId", id) } ?: r
            PhStore.cpDone(ctx, pid)   // 6/12/2026: העותק הפרטי של סרטון ששותף — אם גם הקול כבר עלה
            // pu בלי קול (קודק שאי אפשר להעתיק): העבודה מתחילה עכשיו, מהסרטון
            if (pu && r.optBoolean("noA") && !r.optBoolean("started")) {
                val st = n.call("phStart", JSONObject().put("ov", r.optBoolean("ov")).apply { if (r.optDouble("ydur", 0.0) > 0) put("dur", r.optDouble("ydur")); if (gr) put("nm", title) })
                if (st.optBoolean("ok")) {
                    PhStore.update(ctx, pid) { it.put("started", true) }
                    PhStore.cpDone(ctx, pid)
                    nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phSent), s(ctx, R.string.phPuSentS), webIntent(ctx, r, "")))
                } else nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phFailed), title, webIntent(ctx, r, st.optString("error", "start"))))
            }
            true
        } catch (e: Throwable) {
            q.stop()
            if (vCancel) {
                PhStore.update(ctx, pid) { it.put("vE", "cancel") }
                try { n.call("phVp", JSONObject().put("p", 0).put("e", "cancel")) } catch (x: Throwable) {}
                return true
            }
            val code = codeOf(e)
            if (code == "stopped" || stopped() || code in VC_RETRY) return false
            PhStore.update(ctx, pid) { it.put("vE", code) }
            try { n.call("phVp", JSONObject().put("p", 0).put("e", code.lowercase().filter { it in 'a'..'z' || it in '0'..'9' || it == '_' }.take(32).padEnd(2, '_'))) } catch (x: Throwable) {}
            true
        }
    }
    private const val VC_WAIT = 20 * 60_000L    // כמה מחכים לקול לפני שמשחררים את המשימה (היא מתוזמנת שוב)
    private val VC_RETRY = setOf("net", "rate_limited", "store", "up", "r2_nourls", "r2_none")   // חולפות — מנסים שוב
    private fun vmime(f: File) = vmimeOf(f.name)
    private fun vmimeOf(name: String) = when (name.substringAfterLast('.', "").lowercase()) {
        "mp4", "m4v" -> "video/mp4"; "mov" -> "video/quicktime"; "mkv" -> "video/x-matroska"; "webm" -> "video/webm"; "avi" -> "video/x-msvideo"
        else -> "application/octet-stream"
    }
    const val N_VID = 45
    /** גודל קצר כמו fmtSize באתר: 820KB / 14.2MB / 1.24GB */
    fun mb(b: Long): String = when {
        b >= 1L shl 30 -> String.format(java.util.Locale.ROOT, "%.2fGB", b / 1073741824.0)
        b >= 1L shl 20 -> String.format(java.util.Locale.ROOT, if (b >= 100L shl 20) "%.0fMB" else "%.1fMB", b / 1048576.0)
        else -> String.format(java.util.Locale.ROOT, "%.0fKB", b / 1024.0)
    }
    /** 1/11/2026 (בקשת המשתמש — "MB ומהירות, כמו בדף העבודה"): עם הבתים — "1.2GB מתוך 4.1GB · 3.4MB לשנייה" */
    fun vprogress(ctx: Context, title: String, p: Float, b: Long = 0, size: Long = 0, rate: Double = 0.0): Notification {
        val cancel = PendingIntent.getService(ctx, 13, Intent(ctx, PhService::class.java).setAction(PhService.ACT_VCANCEL), PendingIntent.FLAG_IMMUTABLE)
        val pc = (p * 100).toInt().coerceIn(0, 100)
        val txt = if (size > 0 && b > 0) s(ctx, R.string.phUpV, pc) + "\n" + s(ctx, R.string.phUpVB, mb(b), mb(size), if (rate > 0) mb(rate.toLong()) else "—") else s(ctx, R.string.phUpV, pc)
        return builder(ctx).setSmallIcon(android.R.drawable.stat_sys_upload).setContentTitle(title.ifEmpty { s(ctx, R.string.phTitle) })
            .setContentText(txt).setStyle(Notification.BigTextStyle().bigText(txt)).setOngoing(true).setOnlyAlertOnce(true)
            .setProgress(100, (p * 100).toInt().coerceIn(0, 100), false)
            .addAction(Notification.Action.Builder(null, s(ctx, R.string.dlCancel), cancel).build()).build()
    }

    fun burn(ctx: Context, pid: String, stopped: () -> Boolean) {
        var r = PhStore.get(ctx, pid) ?: return
        val title = r.optString("name")
        val n = net(r)
        val work = PhStore.work(ctx, pid)
        val small = r.optString("pb") == "small"
        val t0 = System.currentTimeMillis()
        // ההתקדמות נשלחת בתהליכון אחד (רק הערך האחרון) — קריאה לרשת לא עוצרת את הקידוד, ו"הסתיים" לא נדרס ע"י אחוז שהגיע אחריו
        val q = Latest { o -> n.call("phBurn", JSONObject().put("pbn", o)) }
        fun rep(o: JSONObject) = q.post(o)
        fun repDone(o: JSONObject) = q.last(o)
        try {
            val f = src(ctx, r)
            r = PhStore.update(ctx, pid) { it.put("st", "burn").remove("e") } ?: r
            notify(ctx, progress(ctx, title, s(ctx, R.string.phBurnPrep), -1f))
            val j = n.call("phJob").optJSONObject("job") ?: throw Stop("job")
            if (j.optString("state") != "done") throw Stop("not_ready")
            val outs = j.optJSONArray("out")
            var assId = ""
            for (i in 0 until (outs?.length() ?: 0)) outs!!.getJSONObject(i).let { if (it.optString("k") == "ass") assId = it.optString("id") }
            if (assId.isEmpty()) throw Stop("no_ass")
            val g = n.call("phGet", JSONObject().put("id", assId))
            val ass = File(work, "he.ass")
            n.get(g.optString("url"), ass)
            val fonts = File(work, "fonts").apply { mkdirs() }
            for (fn in listOf("Arimo-Bold.ttf", "Assistant-SemiBold.ttf"))
                ctx.assets.open(fn).use { i -> File(fonts, fn).outputStream().use { i.copyTo(it) } }
            val info = PhCore.info(r.optJSONObject("probe") ?: throw Stop("probe")) ?: throw Stop("probe")
            val (w, h) = PhCore.outSize(info, small)
            val (mime, codecName) = PhCodec.pick(w, h, small) ?: throw Stop("no_codec")
            rep(JSONObject().put("s", "run").put("p", 0))
            val v = File(work, "v.mp4")
            var lastRep = 0L
            val res = PhCodec.encode(ctx, PhCore.burnArgs(f.absolutePath, ass.absolutePath, fonts.absolutePath, info, w, h), w, h, info.fps, mime, codecName,
                PhCore.bitrate(f.length(), info.dur, small), v, File(work, "ff.err"), (info.dur * info.fps).toInt(), stopped) { p ->
                notify(ctx, progress(ctx, title, s(ctx, R.string.phBurning, (p * 100).toInt().coerceIn(0, 100)), p))
                val now = System.currentTimeMillis()
                // כל 2 שנ׳ (רק האחרון נשלח) — דף העבודה מציג אותו אחוז של ההתראה
                if (now - lastRep > 2_000) { lastRep = now; rep(JSONObject().put("s", "run").put("p", p.coerceIn(0f, 1f).toDouble())) }
            }
            if (stopped()) throw Stop("stopped")
            if (!res.ok) throw Stop(res.err ?: "encode")
            notify(ctx, progress(ctx, title, s(ctx, R.string.phSaving), -1f))
            val outDir = File(work, "out").apply { deleteRecursively(); mkdirs() }
            val out = File(outDir, PhCore.outName(title, small))
            val aac = small || !PhCore.mp4Audio(info.aCodec)
            var mx = PhFf.run(ctx, PhCore.muxArgs(v.absolutePath, f.absolutePath, out.absolutePath, info, aac, !small), stop = stopped)
            if ((mx.code != 0 || !out.isFile) && !aac) mx = PhFf.run(ctx, PhCore.muxArgs(v.absolutePath, f.absolutePath, out.absolutePath, info, true, !small), stop = stopped)
            if (mx.code != 0 || !out.isFile) throw Stop("mux")
            val sz = out.length()
            val uri = DlEngine.publish(ctx, out)                 // Movies/Studio (מוחק את התיקייה הזמנית)
            v.delete()
            repDone(JSONObject().put("s", "done").put("sz", sz).put("ms", System.currentTimeMillis() - t0))
            PhStore.update(ctx, pid) { it.put("st", "done").put("out", uri.toString()) }
            // העותק של הסרטון נשמר לצריבה נוספת — עד שהפרויקט נמחק באתר (PhStore.gcRemote, בקשת המשתמש 25/10/2026)
            nm(ctx).cancel(N_ID)
            nm(ctx).notify(N_DONE, savedNotif(ctx, title, uri))
        } catch (e: Throwable) {
            val code = codeOf(e)
            if (code == "stopped" || stopped()) { q.stop(); return }
            repDone(JSONObject().put("s", "fail").put("e", code))
            PhStore.update(ctx, pid) { it.put("e", code).put("st", "err").put("est", "burn") }
            nm(ctx).cancel(N_ID)
            nm(ctx).notify(N_DONE, simple(ctx, s(ctx, R.string.phBurnFailed), title, webIntent(ctx, r, code)))
        }
    }

    /* ---------------------------------------------------------------- התראות */
    fun s(ctx: Context, id: Int, vararg a: Any): String = DlLang.of(ctx).getString(id, *a)
    fun nm(ctx: Context) = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    private fun notify(ctx: Context, n: Notification) = nm(ctx).notify(N_ID, n)

    private fun builder(ctx: Context): Notification.Builder {
        if (Build.VERSION.SDK_INT >= 26) nm(ctx).createNotificationChannel(NotificationChannel(CH, s(ctx, R.string.phChannel), NotificationManager.IMPORTANCE_LOW))
        return if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, CH) else Notification.Builder(ctx)
    }

    fun progress(ctx: Context, title: String, text: String, p: Float): Notification {
        val cancel = PendingIntent.getService(ctx, 12, Intent(ctx, PhService::class.java).setAction(PhService.ACT_CANCEL), PendingIntent.FLAG_IMMUTABLE)
        return builder(ctx).setSmallIcon(android.R.drawable.stat_sys_upload).setContentTitle(title.ifEmpty { s(ctx, R.string.phTitle) })
            .setContentText(text).setOngoing(true).setOnlyAlertOnce(true)
            .setProgress(100, if (p < 0) 0 else (p * 100).toInt().coerceIn(0, 100), p < 0)
            .addAction(Notification.Action.Builder(null, s(ctx, R.string.dlCancel), cancel).build()).build()
    }

    private fun simple(ctx: Context, title: String, text: String, open: Intent): Notification =
        builder(ctx).setSmallIcon(android.R.drawable.stat_sys_upload_done).setContentTitle(title).setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text)).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(ctx, 13, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)).build()

    private fun savedNotif(ctx: Context, title: String, uri: Uri): Notification {
        val pi = PendingIntent.getActivity(ctx, 14, DlState.viewIntent(uri), PendingIntent.FLAG_IMMUTABLE)
        val share = PendingIntent.getActivity(ctx, 15, DlState.shareIntent(ctx, uri), PendingIntent.FLAG_IMMUTABLE)
        return builder(ctx).setSmallIcon(android.R.drawable.stat_sys_download_done).setContentTitle(s(ctx, R.string.phBurned))
            .setContentText(title).setStyle(Notification.BigTextStyle().bigText(title + "\n" + s(ctx, R.string.dlSavedS)))
            .addAction(Notification.Action.Builder(null, s(ctx, R.string.dlOpen), pi).build())
            .addAction(Notification.Action.Builder(null, s(ctx, R.string.dlShare), share).build())
            .setAutoCancel(true).setContentIntent(pi).build()
    }

    /** חזרה לאתר — לדף העבודה (‎#studio=<מזהה>), ועם שגיאה מהטלפון (‎&phe=<קוד>) */
    fun webIntent(ctx: Context, r: JSONObject, code: String): Intent {
        val web = r.optString("web").ifEmpty { s(ctx, R.string.launchUrl) }
        val h = "#studio=" + r.optString("job") + (if (code.isNotEmpty()) "&phe=" + code.filter { it.isLetterOrDigit() || it == '_' }.take(24) else "")
        return Intent(Intent.ACTION_VIEW, Uri.parse(web + h), ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
}

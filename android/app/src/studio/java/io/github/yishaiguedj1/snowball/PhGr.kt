package io.github.yishaiguedj1.snowball

import android.content.Context
import org.json.JSONObject
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * 1/12/2026 (בקשת המשתמש — "הסרטון חסום במדינה של השרת שלנו"): "עובר דרך הטלפון" (spec.gr). האתר חוסם את השרת לפי
 * הכתובת שלו (גרמניה), לא את הטלפון. yt-dlp בטלפון פותר את הכתובות (הן חתומות לכתובת של הטלפון — לכן השרת לא יכול להשתמש
 * בהן), וכל חלק של ההעלאה ל־R2 נקרא ישר מהאתר בטווחים (Range, עד 10MB — PhCore.GR_CHUNK) ונשלח הלאה. שום דבר לא נשמר
 * בטלפון: Src כאן הוא מקור של PhNet.uploadPar כמו קובץ, רק שהבתים מגיעים מהרשת.
 * הכתובת פגה (שעות) או שהטלפון החליף רשת — 403: yt-dlp שוב, אותו format_id ובדיוק אותו גודל (אחרת — gr_changed).
 */
object PhGr {
    private const val TRIES = 4

    fun toJson(f: PhCore.GrFmt): JSONObject = JSONObject().put("id", f.id).put("u", f.url).put("hd", f.hdr).put("s", f.size).put("e", f.ext).put("ht", f.h)
    fun fmt(o: JSONObject): PhCore.GrFmt = PhCore.GrFmt(o.optString("id"), o.optString("u"), o.optJSONObject("hd") ?: JSONObject(), o.optLong("s"), o.optString("e"), o.optInt("ht"))

    private fun conn(f: PhCore.GrFmt, from: Long, to: Long): HttpURLConnection {
        require(f.url.startsWith("https://"))
        val c = URL(f.url).openConnection() as HttpURLConnection
        c.connectTimeout = 20_000; c.readTimeout = 60_000
        c.instanceFollowRedirects = true
        for (k in f.hdr.keys()) {
            val v = f.hdr.optString(k)
            if (k.isNotEmpty() && k.length < 64 && v.length < 1024 && k.all { it.isLetterOrDigit() || it == '-' } && v.none { it < ' ' }) c.setRequestProperty(k, v)
        }
        c.setRequestProperty("Range", "bytes=$from-$to")
        c.setRequestProperty("Accept-Encoding", "identity")   // הבתים כמו שהם — הגודל וההיסט נכונים
        return c
    }

    /** הגודל המדויק כשהמידע של yt-dlp לא כולל אותו: בקשה לבית הראשון (‎Content-Range: bytes 0-0/<גודל>‎) */
    fun sized(f: PhCore.GrFmt): PhCore.GrFmt {
        if (f.size > 0) return f
        val c = try { conn(f, 0, 0) } catch (e: Throwable) { throw PhWork.Stop("gr_size") }
        try {
            val code = c.responseCode
            val n = if (code == 206) PhCore.crTotal(c.getHeaderField("Content-Range")) else if (code == 200) c.contentLengthLong else 0L
            if (n <= 0) throw PhWork.Stop(if (code == 403) "gr_403" else "gr_size")
            return f.copy(size = n)
        } catch (e: IOException) { throw PhWork.Stop("gr_size") } finally { c.disconnect() }
    }

    /** yt-dlp שוב (הכתובת פגה / הטלפון החליף רשת) — אותו format_id, ובדיוק אותו גודל: חלקים שכבר ב־R2 חייבים להתאים */
    fun renew(ctx: Context, pid: String, k: String, old: PhCore.GrFmt): PhCore.GrFmt {
        val r = PhStore.get(ctx, pid) ?: throw IOException("gone")
        val u = r.optString("u")
        if (!PhCore.ytOk(u)) throw IOException("url")
        val info = try { DlEngine.info(ctx, u, "grr$pid") } catch (e: Throwable) { throw IOException("renew") }
        val all = info.optJSONArray("formats") ?: throw IOException("renew")
        val o = (0 until all.length()).mapNotNull { all.optJSONObject(it) }.firstOrNull { it.optString("format_id") == old.id } ?: throw IOException("gr_changed")
        val f = sized(PhCore.GrFmt(old.id, o.optString("url"), o.optJSONObject("http_headers") ?: JSONObject(), o.optLong("filesize", 0L), old.ext, old.h))
        if (f.size != old.size || !f.url.startsWith("https://")) throw IOException("gr_changed")
        PhStore.update(ctx, pid) { it.put(k, toJson(f)) }
        return f
    }

    /** המקור להעלאה: k = "gv" (הווידאו) / "ga" (הקול) ברשומה. כמה חלקים במקביל — כל אחד זרם משלו; חידוש הכתובת פעם אחת לכולם */
    class Src(private val ctx: Context, private val pid: String, private val k: String, f0: PhCore.GrFmt) : PhNet.Src {
        @Volatile private var cur = f0
        private val lock = Any()
        override val size: Long = f0.size

        private fun fresh(seen: PhCore.GrFmt): PhCore.GrFmt = synchronized(lock) { if (cur !== seen) cur else renew(ctx, pid, k, seen).also { cur = it } }

        override fun open(off: Long): InputStream = object : InputStream() {
            private var pos = off
            private var end = off            // סוף הטווח הנוכחי (לא כולל)
            private var c: HttpURLConnection? = null
            private var ins: InputStream? = null

            private fun drop() { try { ins?.close() } catch (e: Throwable) {}; c?.disconnect(); ins = null; c = null }

            private fun next() {
                drop()
                val g = PhCore.grRange(pos, size)
                var f = cur; var tries = 0; var renewed = false
                while (true) {
                    val x = conn(f, g.first, g.last)
                    val code = try { x.responseCode } catch (e: IOException) { -1 }
                    if (code == 206 || (code == 200 && g.first == 0L && g.last == size - 1)) { c = x; ins = x.inputStream; end = g.last + 1; return }
                    x.disconnect()
                    if ((code == 403 || code == 410 || code == 404) && !renewed) { renewed = true; f = fresh(f); continue }
                    if (++tries >= TRIES) throw IOException("gv_$code")
                    Thread.sleep(1500L * tries)
                }
            }

            override fun read(): Int { val b = ByteArray(1); val n = read(b, 0, 1); return if (n < 0) -1 else b[0].toInt() and 0xff }

            override fun read(b: ByteArray, o: Int, len: Int): Int {
                if (len == 0) return 0
                var cut = 0
                while (true) {
                    if (pos >= size) return -1
                    if (ins == null || pos >= end) next()
                    val n = try { ins!!.read(b, o, minOf(len.toLong(), end - pos).toInt()) } catch (e: IOException) { -1 }
                    if (n > 0) { pos += n; return n }
                    drop()                       // החיבור נסגר באמצע הטווח — ממשיכים מאותו בייט
                    if (++cut >= TRIES) throw IOException("gv_cut")
                }
            }

            override fun close() = drop()
        }
    }
}

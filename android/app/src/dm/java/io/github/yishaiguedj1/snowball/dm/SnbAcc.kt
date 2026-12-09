package io.github.yishaiguedj1.snowball.dm

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import io.github.yishaiguedj1.snowball.R
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * החשבון המשותף ב־Studio DM וב־Studio Browser (7/12/2026, בקשת המשתמש). **החריג השני ל"בלי השרת שלנו" ב־DM** (אחרי
 * DmSync), ורק לחשבון: /api/session (nat / nwho / nout) והכניסה של Firebase. בלי עוגיות, בלי כתובות, בלי נתוני הורדות.
 *  - Studio פותח את האפליקציה עם קוד חד־פעמי (snbsso://sso?c=…) → nat → טוקן מותאם → Firebase. חשבון שונה מהנוכחי →
 *    קודם אישור עם המייל (קוד מדף זר לא מחבר בשקט).
 *  - בכל חזרה לאפליקציה (לכל היותר פעם בחמש דקות) nwho: המכשיר התנתק → מתנתקים כאן; החליף משתמש → עוברים אליו.
 *  - "התנתק" כאן → nout: גם Invest/Academy/Studio במכשיר והאפליקציה השנייה.
 *  - 8/12/2026 — הקישור הראשון (בקשת המשתמש: "סנכרון מלא גם בלי האפליקציות, רק עם Chrome — ובלי לעבור דרך Studio"):
 *    בפתיחה הראשונה (ובכל "התחברות") לשונית Chrome לשנייה על /api/session?op=link — שם העוגייה של Chrome. השרתון
 *    מחזיר אותנו (intent עם החבילה שלנו) עם קוד שקשור לסוד שרק אנחנו מחזיקים (PKCE) ול־st. יש חיבור באתר → החשבון;
 *    אין → אסימון "משפחה" בלי חשבון, ו־nwho יחזיר את החשבון כשיתחברו במכשיר. בלי Chrome — דרך Studio כמו קודם.
 *  - "התחברות" כאן → הקישור הראשון; אין חיבור באתר → Studio (#hand=<האפליקציה>) — שם מתחברים, וחוזרים עם קוד.
 * הדפדפן מוסיף את הסנכרון שלו (BrCloud) דרך onAdopt / onOut. האסימון nt — ב־SharedPreferences הפרטיות של האפליקציה.
 */
object SnbAcc {
    private const val API = "https://api.thesnowball.app/api/session"
    private const val STUDIO = "https://studio.thesnowball.app/"
    private const val CHECK_GAP = 5 * 60_000L
    private val ex = Executors.newSingleThreadExecutor()
    private val ui = Handler(Looper.getMainLooper())
    @Volatile private var lastCheck = 0L

    /** הדפדפן: החיבור לסנכרון שלו (Drive) עם אותו חשבון / ניתוק שלו. a = null כשאין מסך פתוח */
    var onAdopt: ((Activity?, Got) -> Unit)? = null
    var onOut: ((Context) -> Unit)? = null
    var onChange: (() -> Unit)? = null

    data class Got(val u: String, val nt: String, val it: String, val rt: String, val exp: String, val email: String)

    private fun p(ctx: Context) = ctx.applicationContext.getSharedPreferences("snb-acc", Context.MODE_PRIVATE)
    private fun app(ctx: Context) = SnbAccCore.appOf(ctx.packageName)
    fun linked(ctx: Context) = p(ctx).getString("nt", "").orEmpty().isNotEmpty()
    private const val CHROME = "com.android.chrome"

    /** intent מ־Studio. true = היה שלנו (גם אם הקוד נדחה) */
    fun handle(a: Activity, i: Intent?): Boolean {
        val d = i?.data ?: return false
        if (d.scheme != "snbsso") return false
        val code = SnbAccCore.code(d.scheme, d.host, d.getQueryParameter("c")) ?: return true   // ‎open — רק פתיחה
        val aid = app(a) ?: return true
        i.data = null
        if (d.host == "link") { linkBack(a, aid, d.getQueryParameter("st"), code); return true }
        ex.execute {
            val got = runCatching { redeem(a, aid, code) }.getOrNull()
            ui.post {
                if (a.isFinishing || a.isDestroyed) return@post
                if (got == null) { android.widget.Toast.makeText(a, R.string.snbAccFail, android.widget.Toast.LENGTH_LONG).show(); return@post }
                if (got.u == p(a).getString("u", "")) { apply(a, a, got); return@post }
                ask(a, got)
            }
        }
        return true
    }

    /** הקישור הראשון: לשונית Chrome לשנייה (העוגייה של Chrome נמצאת שם). ui = המשתמש לחץ "התחברות" — אין חיבור באתר →
        ממשיכים ל־Studio. false = אין Chrome */
    fun link(a: Activity, ui: Boolean): Boolean {
        val aid = app(a) ?: return false
        val cv = SnbAccCore.secret(); val st = SnbAccCore.secret(18)
        val lg = if (a.resources.configuration.locales[0].language == "en") "en" else "he"
        val uri = Uri.parse("$API?op=link&a=$aid&st=$st&cc=${SnbAccCore.challenge(cv)}&l=$lg")
        p(a).edit().putString("lk_st", st).putString("lk_cv", cv).putLong("lk_t", System.currentTimeMillis()).putBoolean("lk_ui", ui).putBoolean("lk_tried", true).apply()
        val tab = androidx.browser.customtabs.CustomTabsIntent.Builder()
            .setShowTitle(false).setUrlBarHidingEnabled(true)
            .setShareState(androidx.browser.customtabs.CustomTabsIntent.SHARE_STATE_OFF).build()
        tab.intent.setPackage(CHROME)
        return runCatching { tab.launchUrl(a, uri) }.isSuccess
    }

    /** חזרנו מהלשונית: st שלנו → nat עם הסוד */
    private fun linkBack(a: Activity, aid: String, st: String?, code: String) {
        val pr = p(a)
        val want = pr.getString("lk_st", "").orEmpty(); val cv = pr.getString("lk_cv", "").orEmpty()
        val at = pr.getLong("lk_t", 0); val asked = pr.getBoolean("lk_ui", false)
        pr.edit().remove("lk_st").remove("lk_cv").apply()   // חד־פעמי
        if (!SnbAccCore.linkOk(st, want, at, System.currentTimeMillis()) || cv.isEmpty()) {
            if (asked) android.widget.Toast.makeText(a, R.string.snbAccFail, android.widget.Toast.LENGTH_LONG).show()
            return
        }
        ex.execute {
            val r = runCatching { post(API, JSONObject().put("op", "nat").put("a", aid).put("c", code).put("cv", cv).toString()) }.getOrNull()
            val l = if (r == null) SnbAccCore.Link.Fail else SnbAccCore.link(r.first, r.second)
            val got = (l as? SnbAccCore.Link.Acc)?.let { runCatching { firebase(it.u, it.nt, it.ct) }.getOrNull() }
            ui.post {
                if (a.isFinishing || a.isDestroyed) return@post
                when {
                    got != null -> {
                        // מחוברים כאן בעצמנו לחשבון אחר — שואלים; אחרת (לא מחוברים / אותו חשבון) — בשקט: זו העוגייה של Chrome במכשיר
                        val curU = pr.getString("u", "").orEmpty()
                        val localOther = curU.isNotEmpty() && curU != got.u && !pr.getBoolean("out", false)
                        if (!localOther) apply(a, a, got) else ask(a, got)
                    }
                    l is SnbAccCore.Link.Family -> {
                        pr.edit().putString("nt", l.nt).putString("u", "").putBoolean("out", true).apply()
                        if (asked) studio(a, aid)   // ביקשו להתחבר, ובאתר אין חיבור — מתחברים ב־Studio
                    }
                    else -> if (asked) android.widget.Toast.makeText(a, R.string.snbAccFail, android.widget.Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    private fun ask(a: Activity, got: Got) {
        AlertDialog.Builder(a)
            .setTitle(a.getString(R.string.snbAccAskT, a.getString(R.string.app_name)))
            .setMessage(a.getString(R.string.snbAccAsk, got.email.ifEmpty { "—" }))
            .setPositiveButton(R.string.snbAccYes) { _, _ -> apply(a, a, got) }
            .setNegativeButton(R.string.snbAccNo, null)
            .show()
    }

    private fun redeem(ctx: Context, aid: String, code: String): Got? {
        val (st, j) = post(API, JSONObject().put("op", "nat").put("a", aid).put("c", code).toString())
        if (st != 200 || j.optInt("s") != 1) return null
        return firebase(j.optString("u"), j.optString("nt"), j.optString("ct"))
    }

    /** טוקן מותאם → Firebase (אותו חשבון בכל האפליקציות) */
    private fun firebase(u: String, nt: String, ct: String): Got? {
        if (u.isEmpty() || nt.isEmpty() || ct.isEmpty()) return null
        val (st, j) = post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${DmSync.FB_KEY}",
            JSONObject().put("token", ct).put("returnSecureToken", true).toString())
        if (st != 200 || !j.has("refreshToken")) return null
        val it = j.getString("idToken")
        return Got(u, nt, it, j.getString("refreshToken"), j.optString("expiresIn", "3600"), SnbAccCore.emailOf(it))
    }

    /** החשבון החדש: האסימונים, DM (DmSync) והדפדפן (onAdopt — עם מסך, לחלון ההרשאה של Drive) */
    private fun apply(ctx: Context, a: Activity?, g: Got) {
        p(ctx).edit().putString("nt", g.nt).putString("u", g.u).putString("em", g.email).putBoolean("out", false).apply()
        DmSync.adopt(ctx, g.it, g.rt, g.exp, g.email)
        runCatching { onAdopt?.invoke(a?.takeUnless { it.isFinishing || it.isDestroyed }, g) }
        onChange?.invoke()
    }

    /** בחזרה לאפליקציה: מה קרה בחשבון במכשיר (לכל היותר פעם בחמש דקות) */
    fun check(a: Activity, force: Boolean = false) {
        val ctx = a.applicationContext
        val nt = p(ctx).getString("nt", "").orEmpty()
        val aid = app(ctx) ?: return
        // 8/12/2026: עוד לא קושרנו למכשיר — הקישור הראשון, פעם אחת להתקנה (אחר כך — רק מ"התחברות")
        if (nt.isEmpty() && !p(ctx).getBoolean("lk_tried", false)) { link(a, false); return }
        if (nt.isEmpty() || (!force && System.currentTimeMillis() - lastCheck < CHECK_GAP)) return
        lastCheck = System.currentTimeMillis()
        val wasOut = p(ctx).getBoolean("out", false)
        ex.execute {
            // מנותקים כאן — מבקשים גם טוקן מותאם, למקרה שהמכשיר חזר לאותו חשבון
            val r = runCatching { post(API, JSONObject().put("op", "nwho").put("a", aid).put("nt", nt).put("ct", if (wasOut) 1 else 0).toString()) }.getOrNull() ?: return@execute
            when (val w = SnbAccCore.who(r.first, r.second, p(ctx).getString("u", "").orEmpty())) {
                is SnbAccCore.Who.Same -> {
                    w.nt?.let { p(ctx).edit().putString("nt", it).apply() }
                    if (wasOut) {
                        val g = firebase(r.second.optString("u"), w.nt ?: nt, r.second.optString("ct")) ?: return@execute
                        ui.post { apply(ctx, a, g) }
                    }
                }
                is SnbAccCore.Who.Switch -> {
                    val g = firebase(w.u, w.nt, w.ct) ?: return@execute
                    ui.post { apply(ctx, a, g) }
                }
                SnbAccCore.Who.Out -> if (!wasOut) {
                    p(ctx).edit().putBoolean("out", true).apply()
                    ui.post { local(ctx) }
                }
                SnbAccCore.Who.Drop -> p(ctx).edit().remove("nt").remove("u").remove("em").apply()
                SnbAccCore.Who.Keep -> {}
            }
        }
    }

    /** ניתוק כאן בלבד (המכשיר כבר התנתק) */
    private fun local(ctx: Context) {
        DmSync.clear(ctx)
        runCatching { onOut?.invoke(ctx) }
        onChange?.invoke()
    }

    /** "התנתק" כאן → המכשיר כולו (all = מכל המכשירים). ברקע; בלי חיבור משותף — כלום */
    fun out(ctx: Context, all: Boolean = false) {
        val c = ctx.applicationContext
        val nt = p(c).getString("nt", "").orEmpty()
        val aid = app(c) ?: return
        if (nt.isEmpty()) return
        p(c).edit().putBoolean("out", true).apply()
        ex.execute { runCatching { post(API, JSONObject().put("op", "nout").put("a", aid).put("nt", nt).put("all", all).toString()) } }
    }

    /** "התחברות": קודם הקישור הראשון (אם באתר כבר מחוברים — מיד, בלי מסך כניסה); בלי Chrome — Studio. false = אין דרך */
    fun signIn(a: Activity): Boolean {
        val aid = app(a) ?: return false
        return link(a, true) || studio(a, aid)
    }

    /** Studio (#hand=): מתחברים שם, וחוזרים עם קוד */
    private fun studio(a: Activity, aid: String): Boolean {
        val uri = Uri.parse("$STUDIO#hand=$aid")
        for (pkg in listOf("app.thesnowball.studio", "com.android.chrome")) {
            val i = Intent(Intent.ACTION_VIEW, uri).setPackage(pkg).addCategory(Intent.CATEGORY_BROWSABLE)
            if (runCatching { a.startActivity(i) }.isSuccess) return true
        }
        return false
    }

    private fun post(url: String, body: String): Pair<Int, JSONObject> {
        val c = URL(url).openConnection() as HttpURLConnection
        try {
            c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 15000; c.readTimeout = 20000
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
            val st = c.responseCode
            val txt = (if (st < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: "{}"
            return st to (runCatching { JSONObject(txt) }.getOrDefault(JSONObject()))
        } finally { c.disconnect() }
    }
}

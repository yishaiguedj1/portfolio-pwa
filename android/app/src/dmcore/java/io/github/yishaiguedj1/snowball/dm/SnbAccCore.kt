package io.github.yishaiguedj1.snowball.dm

import org.json.JSONObject
import java.util.Base64

/**
 * הליבה הטהורה של החשבון המשותף (7/12/2026, בקשת המשתמש: "שהחשבון שמחובר ב־Studio יהיה מסונכרן גם לדפדפן ולמנהל
 * ההורדות — מתחברים באחת, כולן מחוברות; מתנתקים או מחליפים משתמש — זה משפיע על כולן"). בלי Android — נבדקת ב־testDm.
 * השרתון: ibkr-proxy/lib/session.js (nat / nwho / nout, "משפחת המכשיר"); הדף: nativeapps.js (intent ל־snbsso).
 */
object SnbAccCore {
    /** המזהה של האפליקציה בשרתון — לפי החבילה (= NATIVE ב־session.js) */
    fun appOf(pkg: String): String? = when (pkg) {
        "app.thesnowball.browser" -> "browser"
        "app.thesnowball.studiodm" -> "dm"
        else -> null
    }

    private val CODE = Regex("^h1\\.[A-Za-z0-9_-]{20,600}\\.[A-Za-z0-9_-]{20,90}$")

    /** הקוד מה־intent ‏snbsso://sso?c=… — רק בצורה של הקוד של השרתון (h1.<גוף>.<חתימה>); אחרת null */
    fun code(scheme: String?, host: String?, c: String?): String? {
        if (scheme != "snbsso" || host != "sso" || c == null) return null
        return c.takeIf { CODE.matches(it) }
    }

    /** המייל מתוך אסימון Firebase (החלק האמצעי של ה־JWT) — רק להצגה באישור. לא בודק חתימה (הוא הגיע מ־Google עכשיו) */
    fun emailOf(idToken: String): String = runCatching {
        val p = idToken.split(".")[1]
        JSONObject(String(Base64.getUrlDecoder().decode(p.padEnd((p.length + 3) / 4 * 4, '=')))).optString("email", "")
    }.getOrDefault("")

    /** מה עושים עם תשובת nwho */
    sealed class Who {
        /** אותו חשבון; nt = אסימון חדש (אם הונפק) */
        data class Same(val nt: String?) : Who()
        /** המכשיר עבר לחשבון אחר (או חזר אחרי התנתקות) — להתחבר בשקט עם הטוקן המותאם */
        data class Switch(val u: String, val nt: String, val ct: String) : Who()
        /** המכשיר התנתק — מתנתקים כאן, האסימון נשמר (כניסה הבאה במכשיר תחזיר את האפליקציה) */
        object Out : Who()
        /** האסימון לא תקף — למחוק אותו */
        object Drop : Who()
        /** תקלה / תשובה לא מוכרת — לא משנים כלום */
        object Keep : Who()
    }

    fun who(status: Int, j: JSONObject, curU: String): Who {
        if (status != 200 || !j.optBoolean("ok")) return Who.Keep
        return when (j.optInt("s", -1)) {
            0 -> if (j.optInt("bad") == 1) Who.Drop else Who.Out
            1 -> {
                val u = j.optString("u"); val nt = j.optString("nt"); val ct = j.optString("ct")
                when {
                    u.isEmpty() -> Who.Keep
                    u != curU || j.optInt("sw") == 1 -> if (nt.isNotEmpty() && ct.isNotEmpty()) Who.Switch(u, nt, ct) else Who.Keep
                    else -> Who.Same(nt.ifEmpty { null })
                }
            }
            else -> Who.Keep
        }
    }
}

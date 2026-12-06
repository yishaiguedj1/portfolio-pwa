package io.github.yishaiguedj1.snowball

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.browser.trusted.TrustedWebActivityIntentBuilder
import androidx.browser.trusted.sharing.ShareData
import androidx.browser.trusted.sharing.ShareTarget
import com.google.androidbrowserhelper.trusted.TwaLauncher
import io.github.yishaiguedj1.snowball.upd.Upd
import com.google.androidbrowserhelper.trusted.splashscreens.PwaWrapperSplashScreenStrategy

/**
 * פותח את האתר כאפליקציה (Trusted Web Activity) — תמיד ב־Chrome (לא בדפדפן ברירת המחדל: דפדפן היצרן
 * לפעמים נכשל), עם מסך לוגו בזמן הטעינה, והודעת שגיאה על המסך במקום להיסגר בשקט.
 *
 * v254 — קישור (‎#stock=SYM מהווידג'ט) כשהאפליקציה כבר פתוחה: כמו LauncherActivity הרשמי — מופע חדש לכל
 * קישור (בלי singleTask), מעל ה־TWA ובאותה משימה. Chrome מזהה את הסשן במשימה ומעביר את הכתובת ללשונית הקיימת
 * (CLEAR_TOP → onNewIntent → ניווט; LaunchIntentDispatcher.createCustomTabActivityIntent). המופע החדש נסגר
 * מיד אחרי ההעברה; רק מופע השורש נשאר מתחת ל־TWA (בשביל "אחורה" → רענון הווידג'ט).
 * עד v253 (singleTask): נגיעה בווידג'ט הביאה את המופע הישן קדימה — זה סגר את ה־TWA שמעליו, ו־onRestart
 * (launched=true) סגר גם אותו לפני שהחיבור ל־Chrome הושלם, והפתיחה של הכתובת החדשה בוטלה.
 */
class MainActivity : Activity() {
    private var launcher: TwaLauncher? = null
    private var launched = false
    private var splash: PwaWrapperSplashScreenStrategy? = null
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // נוצרנו מחדש אחרי שהתהליך נהרג ברקע, כשה־TWA מעלינו נסגר ("אחורה") — יוצאים, לא פותחים שוב
        if (savedInstanceState?.getBoolean(KEY_LAUNCHED) == true) { finish(); return }
        if (restartInOwnTask()) { finish(); return }
        if (toPh(intent)) { finish(); noAnim(); return }
        setContentView(buildSplash())
        Upd.schedule(this)   // 08/11/2026: הבדיקה היומית של עדכון התוכנה (פעם אחת — לא מחליף ג'וב קיים)
        open(urlFor(intent), shareOf(intent), isBook(intent))
    }

    // R8: מסך הפתיחה של ה־TWA מחכה לסוף אנימציית הכניסה (חובה לפי PwaWrapperSplashScreenStrategy)
    override fun onEnterAnimationComplete() {
        super.onEnterAnimationComplete()
        splash?.onActivityEnterAnimationComplete()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (toPh(intent)) return
        open(urlFor(intent), shareOf(intent), isBook(intent))
    }

    // חזרה מהאתר (כפתור "אחורה") — סוגרים, במקום להשאיר מסך לוגו ריק
    override fun onRestart() {
        super.onRestart()
        Flavor.onReturn(this) // חוזרים מהאפליקציה למסך הבית — ב־Invest הווידג'ט מתרענן
        if (launched) finish()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean(KEY_LAUNCHED, launched)
    }

    override fun onDestroy() {
        launcher?.destroy()
        super.onDestroy()
    }

    /* קישור מאפליקציה אחרת נפתח במשימה שלה — מפעילים את עצמנו מחדש במשימה של האפליקציה, שבה רץ ה־TWA
       (כמו LauncherActivity.restartInNewTask). מהווידג'ט (הטרמפולינה של Glance, שלנו) — כבר במשימה שלנו. */
    private fun restartInOwnTask(): Boolean {
        val f = intent.flags
        if (f and Intent.FLAG_ACTIVITY_NEW_TASK != 0 && f and Intent.FLAG_ACTIVITY_NEW_DOCUMENT == 0) return false
        if (referrer?.host == packageName) return false
        startActivity(Intent(intent).setFlags((f or Intent.FLAG_ACTIVITY_NEW_TASK) and Intent.FLAG_ACTIVITY_NEW_DOCUMENT.inv()))
        noAnim()
        return true
    }

    /* 03/11/2026 (סבב קפיצות 10, הקלטת Studio 0.27–0.47 שנ׳ — פתיחה מהתפריט של Invest: לוגו דהוי, ואז פס אפור מחליק):
       ה־TWA נכנס מעל מסך הפתיחה באנימציית הפתיחה של המערכת (החלקה עם הכהיה של מה שמתחת). מסך הפתיחה שעובר ל־Chrome זהה
       לגמרי לשלנו (אותו לוגו, אותו גודל, אותו רקע) — לכן כניסה מיידית בלי אנימציה, והמעבר לא נראה בכלל */
    @Suppress("DEPRECATION")
    private fun noAnim() { overridePendingTransition(0, 0) }

    /* הכתובת לפתיחה + ‎app=<חתימת רשימת הווידג'ט> ב־hash: האתר יודע שהוא בתוך האפליקציה ומה הווידג'ט כבר מכיר,
       ומסנכרן רשימה רק כשיש הבדל (app.js → appWidgetSync). hash — לא משנה את הכתובת במטמון של ה־SW */
    private fun urlFor(i: Intent?): Uri {
        // 22/10/2026: "שיתוף ← Studio" (רק ב־Studio יש intent-filter של SEND — src/studio/AndroidManifest.xml):
        // הטקסט ששותף עובר לאתר ב־hash (לא בכתובת עצמה — לא נשמר במטמון של ה־SW ולא נשלח לשרת)
        if (i?.action == Intent.ACTION_SEND && shareOf(i) != null)   // סרטון (הקובץ עובר ב־POST — shareOf), הכתובת = הבית
            return Uri.parse(getString(R.string.launchUrl).substringBefore('#') + "#app=" + Flavor.appSig(this) + "&n=" +
                java.lang.Long.toString(System.currentTimeMillis(), 36))
        if (i?.action == Intent.ACTION_SEND) {
            val t = (i.getStringExtra(Intent.EXTRA_TEXT) ?: "").take(4096)
            val app = "app=" + Flavor.appSig(this) + "&" + Upd.hashParam(this) + "&n=" + java.lang.Long.toString(System.currentTimeMillis(), 36)
            // שלב 2: קובץ שנמצא בדף (דפדפן הציד / אפליקציה ששולחת כמו ל־1DM: extra_referer) — הדף, בשביל ה־Referer
            val ref = (i.getStringExtra("snb_ref") ?: i.getStringExtra("extra_referer") ?: "").take(2048)
            return Uri.parse(getString(R.string.launchUrl).substringBefore('#') + "#share=" + Uri.encode(t) +
                (if (ref.startsWith("http")) "&ref=" + Uri.encode(ref) else "") +
                (if (i.getStringExtra("snb_to") == "cloud") "&to=cloud" else "") + "&" + app)   // 24/10: מ־Studio DM — ישר לענן
        }
        val d = i?.data
        // 2.0.0: הכתובת החדשה (invest.thesnowball.app), והישנה נשארת מוכרת בשביל קישורים ישנים (האתר הישן מעביר לחדשה)
        val ours = d != null && d.scheme == "https" &&
            (d.host == getString(R.string.siteHost) || (d.host == OLD_HOST && (d.path ?: "").startsWith(OLD_PATH)))
        val base = if (ours) d.toString()
        else getString(R.string.launchUrl)
        // v353: ‎n=<זמן> — כתובת שונה בכל פתיחה. הלוגו בווידג'ט שולח תמיד אותה כתובת (‎#tab=stocks), ונגיעה חוזרת
        // לא תמיד הגיעה לדף ("לפעמים לא עובד"); כרטיס מניה — כתובת שונה לכל מניה. האתר מוחק את ‎n= (appSessionFromHash)
        val app = "app=" + Flavor.appSig(this) + "&" + Upd.hashParam(this) + "&n=" + java.lang.Long.toString(System.currentTimeMillis(), 36)
        return Uri.parse(if (base.contains('#')) "$base&$app" else "$base#$app")
    }

    /* 22/10/2026: סרטון ששותף ל־Studio (מהגלריה, או בסוף ההורדה בטלפון — DlState.handoffIntent): Chrome שולח את הקובץ
       ב־POST ל־/share-file באתר (Web Share Target), ו־sw.js שומר אותו ומעביר לדף. רק ב־Studio יש intent-filter כזה */
    private fun shareOf(i: Intent?): ShareData? {
        if (i?.action != Intent.ACTION_SEND || !((i.type ?: "").startsWith("video/") || isBook(i))) return null
        @Suppress("DEPRECATION")
        val u = (if (android.os.Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            else i.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri) ?: return null
        val t = (i.getStringExtra(Intent.EXTRA_TEXT) ?: "").take(200)
        return ShareData(null, t, listOf(u))
    }

    /* 6/12/2026 (בקשת המשתמש — "כשהמסך כבוי ההעלאה מואטת, באפליקציה זה אמור לעבוד בשיא המהירות"): סרטון ששותף ל־Studio
       (מהגלריה, ממנהל הקבצים, מ־Studio DM, או בסוף ההורדה בטלפון) כבר לא עולה מהדף — Chrome מקפיא דף מוסתר אחרי דקה. PhActivity
       (‏phshare) מקבל אותו כמו בחירה באפליקציה (nu): הקול עולה מיד, והסרטון במשימת UIDT — במהירות מלאה גם כשהמסך כבוי.
       snbpv: (תצוגה בעורך) ו־snbweb: (PhActivity / הדף ביקשו את הקובץ עצמו בדף) — לדף, כמו קודם. לא Studio — false */
    private fun toPh(i: Intent?): Boolean {
        if (i?.action != Intent.ACTION_SEND || !(i.type ?: "").startsWith("video/")) return false
        val t = i.getStringExtra(Intent.EXTRA_TEXT) ?: ""
        if (t.startsWith("snbpv:") || t.startsWith("snbweb:")) return false
        val u = streamOf(i)?.takeIf { it.scheme == "content" } ?: return false
        val ph = Intent(Intent.ACTION_VIEW, Uri.parse("snbstudio://phshare")).setPackage(packageName)
            .putExtra(Intent.EXTRA_STREAM, u).putExtra(Intent.EXTRA_TEXT, t.take(200))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).also { it.clipData = ClipData.newRawUri("", u) }
        if (ph.resolveActivity(packageManager) == null) return false
        return try { startActivity(ph); true } catch (e: Throwable) { false }
    }

    @Suppress("DEPRECATION")
    private fun streamOf(i: Intent): Uri? = if (android.os.Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else i.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri

    /* 02/11/2026 (Studio Browser, הגל השישי — 70 מאמר ל־Academy): ספר EPUB ששותף ל־Academy (רק ב־Academy יש intent-filter
       כזה — src/academy/AndroidManifest.xml). אותו מסלול של הסרטון ב־Studio: POST ל־/share-file עם השדה book, ו־sw.js מעביר לדף */
    private fun isBook(i: Intent?) = i?.action == Intent.ACTION_SEND && i.type == "application/epub+zip"

    private fun open(url: Uri, share: ShareData? = null, book: Boolean = false) {
        try {
            val pkg = CustomTabsClient.getPackageName(this, CHROME_PACKAGES, true)
            if (pkg == null) {
                openInAnyBrowser(url)
                return
            }
            // אותו מחבר (וסשן) גם לקישור נוסף באותו מופע — השמדה ויצירה מחדש ביטלו פתיחה שעוד חיכתה לחיבור
            val l = launcher ?: TwaLauncher(this, pkg).also { launcher = it }
            // שורת הסטטוס: בבהיר — הירוק של האפליקציה (#30D158, כמו theme-color של האתר מ־v217); בכהה — שחור.
            // נקבע לפי מצב המערכת (TWA לא יודע על מתג הערכה שבתוך האתר)
            val dark = CustomTabColorSchemeParams.Builder()
                .setToolbarColor(Color.BLACK).setNavigationBarColor(Color.BLACK).build()
            // 14/10/2026: לכל אפליקציה הצבע שלה (R.string.barColor — Invest ירוק, Academy כחול, Studio אדום)
            val light = CustomTabColorSchemeParams.Builder()
                .setToolbarColor(Color.parseColor(getString(R.string.barColor))).setNavigationBarColor(Color.BLACK).build()
            val builder = TrustedWebActivityIntentBuilder(url)
                .setColorScheme(CustomTabsIntent.COLOR_SCHEME_SYSTEM)
                .setDefaultColorSchemeParams(light)
                .setColorSchemeParams(CustomTabsIntent.COLOR_SCHEME_LIGHT, light)
                .setColorSchemeParams(CustomTabsIntent.COLOR_SCHEME_DARK, dark)
                // 14/10/2026: שתי האפליקציות האחרות — מקורות מאומתים (מעבר בתפריט כשהשנייה לא מותקנת נשאר במסך מלא)
                .setAdditionalTrustedOrigins(APP_ORIGINS.filter { !it.endsWith("//" + getString(R.string.siteHost)) })
            if (share != null) builder.setShareParams(ShareTarget(getString(R.string.launchUrl) + "share-file", ShareTarget.METHOD_POST,
                ShareTarget.ENCODING_TYPE_MULTIPART, ShareTarget.Params(null, "text", listOf(if (book) ShareTarget.FileFormField("book", listOf("application/epub+zip")) else ShareTarget.FileFormField("video", listOf("video/*"))))), share)
            // מופע שנפתח מעל ה־TWA (קישור כשהאפליקציה פתוחה) — נסגר אחרי ההעברה; השורש נשאר עד "אחורה"
            /* 30/10/2026 (סבב קפיצות 6, R8 — מעבר בין האפליקציות: מסך פתיחה ← לבן ← האפליקציה): מסך הפתיחה (הלוגו על
               צבע הדף, splash_bg) עובר ל־Chrome ונשאר עד הציור הראשון של האתר. דפדפן בלי תמיכה — כמו קודם */
            val sp = PwaWrapperSplashScreenStrategy(this, R.mipmap.ic_launcher_foreground, getColor(R.color.splash_bg),
                ImageView.ScaleType.CENTER, null, 200, "$packageName.twasplash", true).also { splash = it }
            l.launch(builder, null, sp, { launched = true; noAnim(); if (!isTaskRoot) { finish(); noAnim() } }, TwaLauncher.CCT_FALLBACK_STRATEGY)
        } catch (e: Throwable) {
            showError(e)
        }
    }

    // בלי Chrome: דפדפן רגיל (לא אנחנו — אחרת הקישור היה חוזר לאפליקציה)
    private fun openInAnyBrowser(url: Uri) {
        try {
            val probe = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/"))
            val browser = packageManager.resolveActivity(probe, 0)?.activityInfo?.packageName
            val i = Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)
            if (browser != null && browser != packageName && browser != "android") i.setPackage(browser)
            startActivity(i)
            launched = true
        } catch (e: ActivityNotFoundException) {
            status.text = getString(R.string.noBrowser)
        } catch (e: Throwable) {
            showError(e)
        }
    }

    private fun showError(e: Throwable) {
        status.text = getString(R.string.openFailed) + "\n" + e.javaClass.simpleName + ": " + (e.message ?: "")
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    /* 03/11/2026 (סבב קפיצות 10): הלוגו בדיוק כמו במסך הפתיחה של PwaWrapperSplashScreenStrategy — אותו ציור בגודל הטבעי
       (ScaleType.CENTER על כל המסך) ובמרכז. קודם: 180dp כאן ו־108dp שם, והלוגו "קפץ" כשהאסטרטגיה החליפה את התוכן.
       הטקסט (רק בתקלה) מתחת ללוגו, בלי להזיז אותו מהמרכז */
    private fun buildSplash(): FrameLayout {
        val root = FrameLayout(this).apply {
            setBackgroundColor(getColor(R.color.splash_bg))   // R8: צבע הדף, כמו מסך הפתיחה שעובר ל־Chrome
        }
        root.addView(ImageView(this).apply { setImageResource(R.mipmap.ic_launcher_foreground); scaleType = ImageView.ScaleType.CENTER },
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        status = TextView(this).apply {
            setTextColor(Color.parseColor("#A3A9A6"))
            textSize = 15f
            gravity = Gravity.CENTER
            setPadding(dp(24), 0, dp(24), 0)
            translationY = dp(78).toFloat()
            // 28/10/2026: רק הלוגו — "טוען…" הבהב לרגע לפני ש־Chrome כיסה את המסך. הטקסט מופיע רק בתקלה (showError)
            text = ""
        }
        root.addView(status, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
        return root
    }

    companion object {
        private val APP_ORIGINS = listOf("https://invest.thesnowball.app", "https://academy.thesnowball.app", "https://studio.thesnowball.app")
        private const val KEY_LAUNCHED = "snowball.launched"
        const val OLD_HOST = "yishaiguedj1.github.io"
        const val OLD_PATH = "/portfolio-pwa"
        val CHROME_PACKAGES = listOf("com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary")
    }
}

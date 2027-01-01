package io.github.yishaiguedj1.snowball

import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.RemoteViews
import android.widget.TextView
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.datastore.preferences.core.preferencesOf
import androidx.glance.appwidget.compose
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import android.appwidget.AppWidgetManager
import androidx.glance.appwidget.AppWidgetId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.Shadows
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * 30/12/2026 — ההנחות שעליהן עומד המסלול המהיר של נגיעה בטאב (WatchRv.kt):
 *  1. ‎`compose(state = …)` מצייר את הרשימה שביקשנו בלי לגעת ב־DataStore של הווידג'ט — אחרת אי אפשר
 *     להרכיב מראש טאב שעוד לא נבחר.
 *  2. שורות הרשימה יושבות **בתוך** ה־RemoteViews (‎RemoteCollectionItems, מ־Android 12L) ולא נמשכות
 *     מסשן חי — אחרת RemoteViews שמור היה מגיע ללאנצ'ר עם רשימה ריקה.
 * נתוני דמו בלבד. רץ ב־`gradle :app:testInvestDebugUnitTest --tests "*WatchRvTest*"`.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi")
class WatchRvTest {
    private fun card(sym: String, name: String) =
        """{"sym":"$sym","disp":"$sym","name":"$name","price":"${'$'}10.00","chg":"+${'$'}0.10 (+1.00%)","dir":"pos","src":"watch","q":{"session":"closed"}}"""

    private fun model(syms: List<Pair<String, String>>) =
        """{"ok":true,"model":{"header":{"lines":["דמו"],"live":false},"cards":[${syms.joinToString(",") { card(it.first, it.second) }}]}}"""

    private val lists = """[{"i":"a","n":"תוכנה","s":"MSFT"},{"i":"b","n":"שבבים","s":"AMD"},{"i":"c","n":"פיננסים","s":"JPM"},{"i":"d","n":"מדדים","s":"SPX"}]"""

    private fun seed(c: Context) {
        c.getSharedPreferences("snowball_widget", Context.MODE_PRIVATE).edit()
            .putString("l", "he").putString("w", lists).putLong("wt", 1_767_000_000_000L)
            .putString("wm_a", model(listOf("MSFT" to "Microsoft", "ORCL" to "Oracle")))
            .putString("wm_b", model(listOf("AMD" to "Advanced Micro", "NVDA" to "NVIDIA")))
            .putString("wm_c", model(listOf("JPM" to "JPMorgan")))
            .putString("wm_d", model(listOf("SPX" to "S&P 500")))
            .commit()
    }

    /** כל הטקסטים ב־RemoteViews — גם אלה שבתוך שורות הרשימה (RemoteCollectionItems) */
    private fun texts(c: Context, rv: RemoteViews): List<String> {
        val out = mutableListOf<String>()
        val host = FrameLayout(c)
        fun walk(v: View) {
            if (v is TextView) v.text?.toString()?.takeIf { it.isNotBlank() }?.let { out += it }
            if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i))
        }
        walk(rv.apply(c, host))
        for (col in collections(rv)) for (i in 0 until col.itemCount) walk(col.getItemView(i).apply(c, host))
        return out
    }

    /** שליפת אוספי השורות מעומק ה־RemoteViews (אותה רפלקציה כמו ב־WidgetShotTest) */
    private fun collections(rv: RemoteViews): List<RemoteViews.RemoteCollectionItems> {
        val out = mutableListOf<RemoteViews.RemoteCollectionItems>()
        val seen = java.util.IdentityHashMap<Any, Boolean>()
        fun dig(o: Any?) {
            if (o == null || seen.containsKey(o)) return
            seen[o] = true
            when (o) {
                is RemoteViews.RemoteCollectionItems -> { out += o; return }
                is Collection<*> -> { o.forEach { dig(it) }; return }
                is Map<*, *> -> { o.values.forEach { dig(it) }; return }
                is Array<*> -> { o.forEach { dig(it) }; return }
                is android.util.SparseArray<*> -> { for (i in 0 until o.size()) dig(o.valueAt(i)); return }
            }
            if (!o.javaClass.name.startsWith("android.widget.RemoteViews")) return
            var k: Class<*>? = o.javaClass
            while (k != null && k != Any::class.java) {
                for (f in k.declaredFields) {
                    if (java.lang.reflect.Modifier.isStatic(f.modifiers) || f.type.isPrimitive) continue
                    runCatching { f.isAccessible = true; dig(f.get(o)) }
                }
                k = k.superclass
            }
        }
        dig(rv)
        return out
    }

    private fun composeFor(c: Context, listId: String): RemoteViews = runBlocking {
        SnowballWatchWidget().compose(
            context = c,
            size = DpSize(358.dp, 588.dp),
            state = preferencesOf(SnowballWatchWidget.KEY_LIST to listId),
        )
    }

    @Test
    fun stateChoosesTheList() {
        val c = ApplicationProvider.getApplicationContext<Context>()
        seed(c)
        // הסימבולים מוקפים בתווי כיווניות (U+2066/U+2069) — השוואה לפי הכלה ולא לפי שוויון
        val a = texts(c, composeFor(c, "a"))
        val b = texts(c, composeFor(c, "b"))
        fun List<String>.has(x: String) = any { it.contains(x) }
        // הטאבים עצמם מופיעים בשתי ההרכבות; מה שמבדיל הוא התוכן
        assertTrue("הרכבה עם מצב 'a' לא הציגה את שורות הרשימה: $a", a.has("MSFT") && a.has("ORCL"))
        assertTrue("הרכבה עם מצב 'b' לא הציגה את שורות הרשימה: $b", b.has("AMD") && b.has("NVDA"))
        assertTrue("שורות של רשימה אחרת דלפו להרכבה: $a", !a.has("AMD") && !a.has("NVDA"))
        assertTrue("שורות של רשימה אחרת דלפו להרכבה: $b", !b.has("MSFT") && !b.has("ORCL"))
        // הטאב הנבחר מזיז את חלון שלושת הטאבים — 'd' האחרונה מזיזה אותו עד הסוף
        val d = texts(c, composeFor(c, "d"))
        assertTrue("חלון הטאבים לא זז לרשימה האחרונה: $d", d.has("מדדים") && !d.has("תוכנה"))
    }

    @Test
    fun rowsTravelInsideTheRemoteViews() {
        val c = ApplicationProvider.getApplicationContext<Context>()
        seed(c)
        // ההנחה של המטמון: ה־RemoteViews עומד בפני עצמו — השורות בתוכו, ולא נמשכות מסשן חי דרך RemoteViewsService
        // (ל־RemoteViews אחד יש וריאנט לכל פריסה, ולכן יותר מאוסף אחד — לכולם אותן שורות)
        val cols = collections(composeFor(c, "b"))
        assertTrue("לא נמצא אוסף שורות בתוך ה־RemoteViews — הרשימה נמשכת מסשן חי", cols.isNotEmpty())
        assertEquals("מספר השורות בכל אוסף", listOf<Int>(), cols.map { it.itemCount }.filter { it != 2 })
    }

    /**
     * 01/01/2027 — מה שהלאנצ'ר באמת יפעיל בנגיעה. שלוש הנחות של המסלול החדש (WatchTap.kt):
     *  • כל טאב נושא את מזהה הרשימה שלו, ובפרט שתי הרכבות מראש לא דורסות זו את זו: ‎createUniqueUri של
     *    Glance בונה את ה־data מ־appWidgetId+viewId+גודל בלבד, ולכן בלי ה־data שלנו שני טאבים באותו
     *    מקום על המסך היו חולקים PendingIntent אחד (‎requestCode קבוע 0 + ‎FLAG_UPDATE_CURRENT).
     *  • הנגיעה נושאת ‎FLAG_RECEIVER_FOREGROUND — תור הברודקאסטים המהיר ולא הרקעי.
     *  • היעד הוא ה־receiver שלנו, שמצייר סינכרונית, ולא מסלול ה־callback של Glance.
     */
    @Test
    fun everyTabCarriesItsOwnTarget() {
        val c = ApplicationProvider.getApplicationContext<Context>()
        seed(c)
        fun tapsOf(listId: String): List<Pair<String, Int>> {
            val out = mutableListOf<Pair<String, Int>>()
            val seen = java.util.IdentityHashMap<Any, Boolean>()
            fun dig(o: Any?) {
                if (o == null || seen.containsKey(o)) return
                seen[o] = true
                if (o is android.app.PendingIntent) {
                    val i = org.robolectric.Shadows.shadowOf(o).savedIntent ?: return
                    val wl = i.getStringExtra("snb.wl") ?: return
                    // ב־Robolectric appWidgetId מוגרל מחדש בכל הרכבה — משווים את מה שמבדיל בין טאבים
                    out += (wl + " @" + (i.dataString ?: "-").substringAfterLast("/")) to i.flags
                    return
                }
                when (o) {
                    is Collection<*> -> { o.forEach { dig(it) }; return }
                    is Map<*, *> -> { o.values.forEach { dig(it) }; return }
                    is Array<*> -> { o.forEach { dig(it) }; return }
                    is android.util.SparseArray<*> -> { for (k in 0 until o.size()) dig(o.valueAt(k)); return }
                }
                if (!o.javaClass.name.startsWith("android.")) return
                var k: Class<*>? = o.javaClass
                while (k != null && k != Any::class.java) {
                    k.declaredFields.forEach { f ->
                        if (!java.lang.reflect.Modifier.isStatic(f.modifiers)) runCatching { f.isAccessible = true; dig(f.get(o)) }
                    }
                    k = k.superclass
                }
            }
            dig(composeFor(c, listId))
            return out
        }
        val a = tapsOf("a")
        assertTrue("לא נמצאו נגיעות טאב ב־RemoteViews: $a", a.isNotEmpty())
        // ארבע רשימות, חלון של שלושה + חץ אחד: הטאבים שעל המסך הם a, b, c והחץ מוביל ל-d
        assertEquals("היעדים של הרכבת 'a'", listOf("a", "b", "c", "d"),
            a.map { it.first.substringBefore(" @") }.distinct().sorted())
        // ההנחה הקריטית נגד דריסה: ל־PendingIntent של כל רשימה data משלו. בלעדיו שני טאבים באותו
        // מקום על המסך חולקים PendingIntent אחד, וההרכבה מראש האחרונה קובעת לאן כולם מובילים.
        assertEquals("שתי רשימות חולקות data אחד — הרכבה מראש תדרוס", a.size, a.map { it.first }.distinct().size)
        assertTrue("נגיעה בלי FLAG_RECEIVER_FOREGROUND — הברודקאסט ייכנס לתור האיטי: $a",
            a.all { it.second and android.content.Intent.FLAG_RECEIVER_FOREGROUND != 0 })
        tapsOf("d")   // הרכבה מראש של רשימה אחרת
        assertEquals("הרכבה של רשימה אחרת דרסה את היעדים של זו שכבר הורכבה", a, tapsOf("a"))
    }

    @Test
    fun composingDoesNotTouchTheWidgetState() {
        val c = ApplicationProvider.getApplicationContext<Context>()
        seed(c)
        // הרכבה מראש של טאב שלא נבחר אסור שתשנה את מה שהווידג'ט יציג אחרי הפעלה מחדש
        val before = c.filesDir.walkTopDown().filter { it.isFile }.map { it.path to it.lastModified() }.toList()
        composeFor(c, "c")
        val after = c.filesDir.walkTopDown().filter { it.isFile }.map { it.path to it.lastModified() }.toList()
        assertEquals("ההרכבה מראש כתבה לקבצי המצב של הווידג'ט", before, after)
    }

    /**
     * ‏01/01/2027 — מטמון שרענון הפסיל (מחירים או דקה) חייב להיות ניתן לציור **מיד**: המשתמש רואה את
     * הרשימה הנכונה עם מחירים בני דקה, במקום מסך קפוא עד שההרכבה מסתיימת. שינוי במבנה (רשימות, שפה,
     * מצב כהה, מידות) חייב לפסול את המטמון לגמרי — שם ציור מהמטמון היה מציג מסך שגוי.
     */
    @Test
    fun staleCacheDrawsButStructuralChangeDoesNot() = runBlocking {
        val c: Context = ApplicationProvider.getApplicationContext()
        seed(c)
        // ‏updateAppWidget ב־Robolectric דורש ווידג׳ט רשום, אחרת widgetInfo הוא null
        val wid = Shadows.shadowOf(AppWidgetManager.getInstance(c))
            .createWidget(SnowballWatchWidgetReceiver::class.java, R.layout.widget_blank)
        val gid = AppWidgetId(wid)
        assertTrue("ציור ראשון מרכיב ושולח", WatchRv.draw(c, gid, wid, "a"))
        assertTrue("מיד אחריו המטמון טרי", WatchRv.drawCached(c, wid, "a"))

        // רענון: מחירים חדשים ודקה חדשה — המבנה לא השתנה
        val p = c.getSharedPreferences("snowball_widget", Context.MODE_PRIVATE)
        p.edit().putLong("wt", 1_767_000_600_000L)
            .putString("wm_a", model(listOf("MSFT" to "Microsoft Corp"))).commit()
        assertFalse("מטמון שהתיישן אינו טרי", WatchRv.drawCached(c, wid, "a"))
        assertTrue("אבל מותר לצייר אותו מיד", WatchRv.drawStale(c, wid, "a"))

        // שינוי מבנה: רשימה נמחקה
        p.edit().putString("w", """[{"i":"a","n":"גדולות"}]""").commit()
        assertFalse("שינוי מבנה פוסל גם ציור ממטמון ישן", WatchRv.drawStale(c, wid, "a"))
        Unit
    }
}

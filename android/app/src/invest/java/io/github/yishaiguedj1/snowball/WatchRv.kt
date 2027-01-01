package io.github.yishaiguedj1.snowball

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.widget.RemoteViews
import androidx.datastore.preferences.core.preferencesOf
import androidx.glance.GlanceId
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.compose
import androidx.glance.appwidget.state.getAppWidgetState
import androidx.glance.state.PreferencesGlanceStateDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.concurrent.ConcurrentHashMap

/**
 * 30/12/2026 (בקשת המשתמש — "למה יש דילאיי כל כך גדול בין הלחיצה על הטאבים"): נמדד מהסרטון ‎~1.6 שניות
 * מהנגיעה ועד שהרשימה מתחלפת, ובעשר הלחיצות ברצף אותו זמן בדיוק (±0.07) — כלומר מסלול קבוע, לא חישוב כבד.
 *
 * השורש הוא המסלול של Glance ולא הקוד שלנו: ‎`GlanceAppWidget.update()` צריך "סשן" חי, וכשאין —
 * ‎`SessionManager.startSession` פותח אותו דרך **WorkManager** (‎SessionWorker, OneTimeWorkRequest רגיל,
 * ‎ExistingWorkPolicy.REPLACE): כתיבה ל־DB של WorkManager, תזמון, הרצת עובד, אתחול Compose, הרכבה,
 * תרגום ל־RemoteViews ורק אז שליחה ללאנצ'ר. הסשן חי ‎45 שניות בלבד (‎TimeoutOptions.initialTimeout),
 * והרענון שלנו רץ כל ‎60 — כך שברוב הלחיצות אין סשן והנגיעה משלמת את כל המסלול. גם כשיש סשן, שעון
 * הפריימים של Glance רץ ב־5Hz עד שנכנסים ל"מצב אינטראקטיבי" (‎InteractiveFrameClock).
 *
 * כאן אין צורך בכלום מזה: אחרי הרענון הנתונים של **כל** הרשימות כבר בטלפון, והמסך של כל טאב ידוע מראש.
 * לכן מרכיבים ברקע ‎RemoteViews מוכן לכל רשימה שאפשר להגיע אליה בנגיעה אחת, ובנגיעה עצמה רק שולחים אותו:
 * ‎AppWidgetManager.updateAppWidget — בלי WorkManager, בלי Compose ובלי DataStore בדרך.
 * ‎`GlanceAppWidget.compose()` (ציבורי ב־glance-appwidget 1.2.0) מרכיב בתהליך שלנו עם ‎shouldPublish=false,
 * ולכן ההרכבה מראש לא נוגעת בווידג'ט שעל המסך.
 *
 * **רק מ־Android 12L (‎SDK_INT > S)**: עד שם פריטי ‎LazyColumn אינם יושבים בתוך ה־RemoteViews אלא נמשכים
 * דרך ‎GlanceRemoteViewsService מהסשן החי (‎setRemoteAdapter עם Intent), ו־RemoteViews שמור היה מצייר
 * רשימה ריקה. שם נשאר המסלול הישן.
 */
object WatchRv {
    /** האם המסלול המהיר אפשרי במכשיר הזה */
    val fast: Boolean = Build.VERSION.SDK_INT > Build.VERSION_CODES.S

    /** עד שלושה טאבים גלויים — אותו חלון כמו ב־WatchTabs */
    private const val WIN = 3

    /** כמה רשימות לכל צד מעבר לנגישות־בנגיעה־אחת מרכיבים מראש, ותקרת המטמון לווידג'ט (זיכרון) */
    private const val PRE = 3
    private const val MAX = 7

    /**
     * ‏01/01/2027 — החתימה מפוצלת לשתיים, כדי שנגיעה לא תמתין להרכבה:
     *  • `hard` — מה שמשנה את **מבנה** המסך: הרשימות, השפה, מצב כהה, מידות הווידג'ט. לא תואם = אסור לצייר.
     *  • `soft` — רק המחירים ודקת "עודכן". לא תואם = מותר לצייר **מיד** ולרענן אחרי רגע.
     * כך נגיעה על מטמון שהתיישן מציגה את הרשימה הנכונה מיד (עם מחירים בני דקה), במקום מסך קפוא.
     */
    private class Entry(val hard: String, val soft: String, val rv: RemoteViews)

    /** ההרכבה מראש שרצה כרגע — נגיעה מבטלת אותה, אחרת היא מחזיקה את הנעילה והנגיעה ממתינה בתור */
    @Volatile private var priming: Job? = null
    private val bg = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private val cache = ConcurrentHashMap<String, Entry>()
    /** הבחירה האחרונה לכל ווידג'ט — בזיכרון, כדי לדעת מה "שכן" עוד לפני שהבחירה נשמרה ב־DataStore */
    private val sel = ConcurrentHashMap<Int, String>()
    /** ‎compose() לאותו appWidgetId לא יכול לרוץ במקביל לעצמו (תיעוד Glance) — נעילה אחת לכולם */
    private val lock = Mutex()

    private fun key(widgetId: Int, listId: String) = widgetId.toString() + "|" + listId

    private fun options(c: Context, widgetId: Int) =
        runCatching { AppWidgetManager.getInstance(c).getAppWidgetOptions(widgetId) }.getOrNull()

    /** מה שמשנה את מבנה המסך: הרשימות, השפה, מצב כהה ומידות הווידג'ט */
    private fun sigHard(c: Context, widgetId: Int): String {
        val o = options(c, widgetId)
        // שמות השדות הם מחרוזות (OPTION_APPWIDGET_* ב־Bundle של הווידג'ט), לא מזהים מספריים
        val size = if (o == null) "-" else listOf(
            AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH,
            AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT,
        ).joinToString(",") { o.getInt(it, -1).toString() }
        val night = c.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        // "עודכן" מוצג כ־HH:mm (Header) — דקה ולא מילישנייה, אחרת כל רענון היה פוסל את כל המטמון
        return WidgetStore.watch(c).hashCode().toString() + "|" + WidgetStore.lang(c) + "|" + night + "|" + size
    }

    /** מה שמשנה רק ערכים על המסך: דקת "עודכן" (הכותרת מציגה HH:mm) והמודל של הרשימה */
    private fun sigSoft(c: Context, listId: String): String =
        (WidgetStore.watchUpdated(c) / 60_000L).toString() + "|" + (WidgetStore.watchModel(c, listId) ?: "").hashCode()

    /**
     * ה־RemoteViews המוכן לרשימה. `fresh=true` — רק אם הוא מתאר בדיוק את מה שצריך להיות על המסך;
     * `fresh=false` — גם אם המחירים או השעה התיישנו, ובלבד שהמבנה זהה.
     */
    private fun get(c: Context, widgetId: Int, listId: String, fresh: Boolean): RemoteViews? {
        if (!fast) return null
        val e = cache[key(widgetId, listId)] ?: return null
        if (e.hard != sigHard(c, widgetId)) return null
        return if (!fresh || e.soft == sigSoft(c, listId)) e.rv else null
    }

    /** הרכבה אחת בתהליך שלנו (shouldPublish=false — לא נוגעת בווידג'ט שעל המסך) */
    private suspend fun composeOne(c: Context, gid: GlanceId, widgetId: Int, listId: String): RemoteViews? =
        runCatching {
            lock.withLock {
                SnowballWatchWidget().compose(
                    context = c,
                    id = gid,
                    options = options(c, widgetId),   // SizeMode.Exact קורא מכאן את המידות (OPTION_APPWIDGET_SIZES)
                    state = preferencesOf(SnowballWatchWidget.KEY_LIST to listId),
                )
            }
        }.getOrNull()

    /**
     * מצייר עכשיו את הרשימה המבוקשת ומחזיר true אם הצליח. זה כל מה שנגיעה בטאב עושה:
     *  • יש RemoteViews מוכן → שליחה אחת ללאנצ'ר, אפס חישוב.
     *  • אין (התהליך עלה מחדש, או ששינו מידות/ערכת נושא) → הרכבה **כאן ועכשיו** ושליחה — עדיין בלי
     *    WorkManager ובלי סשן Glance, כלומר עשרות אלפיות במקום פתיחת SessionWorker.
     * false = צריך את המסלול הישן (מתחת ל־12L, אין עדיין נתונים לרשימה, או שההרכבה נכשלה).
     */
    suspend fun draw(c: Context, gid: GlanceId, widgetId: Int, listId: String): Boolean {
        if (!fast) return false
        if (drawCached(c, widgetId, listId)) return true
        if (WidgetStore.watchModel(c, listId) == null) return false   // אין נתונים — צריך רענון, לא ציור
        val h = sigHard(c, widgetId); val so = sigSoft(c, listId)
        val rv = composeOne(c, gid, widgetId, listId) ?: return false
        cache[key(widgetId, listId)] = Entry(h, so, rv)
        publish(c, widgetId, rv, listId)
        return true
    }

    /**
     * 01/01/2027 — הנתיב הקריטי של נגיעה בטאב, **סינכרוני בכוונה**: רק בדיקת מטמון ושליחה אחת ללאנצ'ר.
     * אין כאן suspend, אין I/O ואין הרכבה, ולכן ‎WatchTap יכול לקרוא לזה ישירות מ־onReceive ולחזור —
     * בלי ‎goAsync, כלומר הברודקאסט נסגר מיד ולא דוחק את הנגיעה הבאה. false = המטמון קר.
     */
    fun drawCached(c: Context, widgetId: Int, listId: String): Boolean {
        val rv = get(c, widgetId, listId, fresh = true) ?: return false
        publish(c, widgetId, rv, listId)
        return true
    }

    /**
     * ציור מיידי ממטמון שהתיישן: אותה רשימה ואותו מבנה, מחירים של לפני דקה. מחזיר true אם צויר —
     * ואז הקורא חייב לרענן ברקע (`draw`). עדיף על המתנה: המשתמש רואה את הרשימה הנכונה מיד.
     */
    fun drawStale(c: Context, widgetId: Int, listId: String): Boolean {
        val rv = get(c, widgetId, listId, fresh = false) ?: return false
        publish(c, widgetId, rv, listId)
        return true
    }

    /** נגיעה נכנסת: עוצרים את ההרכבה מראש, אחרת היא מחזיקה את הנעילה והנגיעה ממתינה לה */
    fun stopPriming() { priming?.cancel(); priming = null }

    /** הרכבה מראש ברקע, אחת בכל רגע — ה־Job נשמר כדי שנגיעה תוכל לעצור אותה */
    fun primeLater(c: Context) {
        if (!fast) return
        priming?.cancel()
        priming = bg.launch { runCatching { prime(c) } }
    }

    /** ה־GlanceId של appWidgetId — לשמירת הבחירה ולמסלול הישן; null כשהווידג'ט כבר לא קיים */
    fun glanceIdOf(c: Context, widgetId: Int): GlanceId? = runCatching {
        if (widgetId == 0) null else GlanceAppWidgetManager(c).getGlanceIdBy(widgetId)
    }.getOrNull()

    private fun publish(c: Context, widgetId: Int, rv: RemoteViews, listId: String) {
        AppWidgetManager.getInstance(c).updateAppWidget(widgetId, rv)
        remember(widgetId, listId)
    }

    /** הרשימה שמוצגת כרגע בווידג'ט: מהזיכרון, ואם התהליך עלה מחדש — מה־DataStore, ואחרת הראשונה */
    suspend fun current(c: Context, widgetId: Int, gid: GlanceId): String? {
        val lists = WidgetStore.watchLists(c)
        if (lists.isEmpty()) return null
        val cur = sel[widgetId] ?: runCatching {
            getAppWidgetState(c, PreferencesGlanceStateDefinition, gid)[SnowballWatchWidget.KEY_LIST]
        }.getOrNull()
        return if (cur != null && lists.any { it.id == cur }) cur else lists.first().id
    }

    /** הבחירה החדשה — נרשמת מיד, עוד לפני הכתיבה ל־DataStore, כדי שההרכבה מראש תדע מאיפה ממשיכים */
    fun remember(widgetId: Int, listId: String) { sel[widgetId] = listId }

    /** הרשימות שאפשר להגיע אליהן בנגיעה אחת: חלון שלושת הטאבים + שני יעדי החצים (אותו חישוב כמו WatchTabs) */
    private fun reachable(lists: List<WatchList>, selId: String?): Set<String> {
        if (lists.isEmpty()) return emptySet()
        val i = lists.indexOfFirst { it.id == selId }.coerceAtLeast(0)
        val start = (i - 1).coerceIn(0, maxOf(0, lists.size - WIN))
        val out = linkedSetOf<String>()
        if (start > 0) out += lists[start - 1].id
        for (k in start until minOf(lists.size, start + WIN)) out += lists[k].id
        if (start + WIN < lists.size) out += lists[start + WIN].id
        return out
    }

    /**
     * מה מרכיבים מראש. הנגישות בנגיעה אחת הן הקריטיות ולכן ראשונות בסדר, ואחריהן טבעת נוספת של ‎PRE
     * לכל צד — כך שגם נגיעה שנייה ושלישית ברצף פוגעת במטמון, ולא רק הראשונה.
     * 01/01/2027: ההקלטה השנייה הראתה שבדיוק אחרי שהחלון זז, ההרכבה מראש של השכן החדש עוד לא הספיקה.
     * הגבול ‎MAX שומר על הזיכרון: RemoteViews של רשימה נמדד ‎~137KB ב־20 שורות (‎Parcel.dataSize).
     */
    private fun preload(lists: List<WatchList>, selId: String?): Set<String> {
        if (lists.isEmpty()) return emptySet()
        val out = linkedSetOf<String>()
        out += reachable(lists, selId)
        val i = lists.indexOfFirst { it.id == selId }.coerceAtLeast(0)
        for (d in 1..PRE) {
            for (k in intArrayOf(i - d, i + d)) if (k in lists.indices) out += lists[k].id
            if (out.size >= MAX) break
        }
        return if (out.size <= MAX) out else out.take(MAX).toSet()
    }

    /**
     * מרכיב מראש את מה שחסר. רץ **רק ברקע** — בסוף רענון, ואחרי נגיעה רק מחוץ לברודקאסט (WatchTap).
     * מוגבל ל־MAX רשימות, כך שגם עם 20 רשימות העלות והזיכרון קבועים.
     */
    suspend fun prime(c: Context) {
        if (!fast) return
        val lists = WidgetStore.watchLists(c)
        if (lists.isEmpty()) return
        val gm = GlanceAppWidgetManager(c)
        val ids = runCatching { gm.getGlanceIds(SnowballWatchWidget::class.java) }.getOrDefault(emptyList())
        for (gid in ids) {
            val wid = runCatching { gm.getAppWidgetId(gid) }.getOrNull() ?: continue
            val cur = sel[wid] ?: runCatching {
                getAppWidgetState(c, PreferencesGlanceStateDefinition, gid)[SnowballWatchWidget.KEY_LIST]
            }.getOrNull() ?: lists.first().id
            val want = preload(lists, cur)
            val h = sigHard(c, wid)
            for (listId in want) {
                currentCoroutineContext().ensureActive()   // נגיעה ביטלה? לצאת מיד ולפנות את הנעילה
                val so = sigSoft(c, listId)
                if (cache[key(wid, listId)]?.let { it.hard == h && it.soft == so } == true) continue
                if (WidgetStore.watchModel(c, listId) == null) continue   // אין נתונים — אין מה להרכיב
                cache[key(wid, listId)] = Entry(h, so, composeOne(c, gid, wid, listId) ?: continue)
            }
            val keep = want.map { key(wid, it) }.toSet()
            cache.keys.removeAll { it.startsWith(wid.toString() + "|") && it !in keep }
        }
    }

    /** הווידג'ט ירד מהמסך */
    fun forget(widgetId: Int) {
        cache.keys.removeAll { it.startsWith(widgetId.toString() + "|") }
        sel.remove(widgetId)
    }
}

package io.github.yishaiguedj1.snowball

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.glance.GlanceId
import androidx.glance.appwidget.state.updateAppWidgetState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * 01/01/2027 (בקשת המשתמש — "יש שיפור משמעותי אבל עדיין לא עובד מושלם") — נגיעה בטאב בלי ברודקאסט
 * שנשאר פתוח. נמדד מההקלטה השנייה: 12 מתוך 19 הנגיעות ב־33–133 אלפיות, אבל 7 מהן ב־236–593, ובגרועה
 * שבהן נראה מסך קפוא לגמרי 530 אלפיות בין דעיכת הגוון להחלפה. שלושה שורשים, כולם במסלול ולא בחישוב:
 *
 *  1. **הברודקאסט של Glance נשאר "חי" עד סוף כל העבודה.** ‎ActionCallbackBroadcastReceiver עוטף את
 *     הקריאה ב־‎goAsync(), וה־PendingResult נסגר רק כשהפונקציה שלנו חוזרת — כלומר גם אחרי ההרכבה מראש
 *     של השכנים. נמדד (Robolectric, לשם יחס בלבד): הרכבה אחת ‎~290ms, חמש ‎~1.3 שניות. כל אותו זמן
 *     ה־AMS מחזיק את הברודקאסט כפעיל, והנגיעה הבאה לאותו תהליך נדחקת אחריו.
 *  2. **אין ‎FLAG_RECEIVER_FOREGROUND.** הדגל לא מופיע באף מקום במקורות ‎glance-appwidget 1.2.0, ולכן כל
 *     נגיעה נכנסת לתור הברודקאסטים הרקעי — התור שממתין לשירותי רקע (‎mDelayBehindServices) ו־timeout של
 *     60 שניות, במקום תור ה־foreground. גוגל ממליצה על הדגל הזה בדיוק לנגיעה בווידג'ט.
 *  3. **ה־PendingIntent של Glance לא מבדיל בין רשימות.** ‎createUniqueUri בונה את ה־data מ־appWidgetId,
 *     viewId וגודל הפריסה בלבד — לא מזהות הרשימה. ל־PendingIntent עם ‎FLAG_UPDATE_CURRENT ו־requestCode
 *     קבוע 0 זה אומר שהרכבה מראש של רשימה אחת עלולה לדרוס את ה־extras של זו שכבר אצל הלאנצ'ר. בהקלטה
 *     זה לא התבטא (כל 19 המעברים הגיעו לרשימה הנכונה), אבל ה־data הייחודי כאן מסיר את הסיכון לגמרי.
 *
 * לכן הנגיעה לא עוברת יותר דרך ‎actionRunCallback אלא דרך ‎actionSendBroadcast עם Intent משלנו:
 * Glance מעביר אותו כמו שהוא (‎SendBroadcastIntentAction -> action.intent), עם הדגל ועם ה־data שלנו.
 * וכאן, כשה־RemoteViews כבר מוכן — מה שנכון כמעט תמיד — הציור קורה **סינכרונית ב־onReceive** ואין
 * ‎goAsync בכלל: הברודקאסט נסגר באותה נשימה, וכל השאר (שמירת הבחירה, הרכבת השכנים) רץ אחריו בלי
 * להחזיק כלום. מטמון קר נשאר המקרה היחיד שמחזיק את הברודקאסט, ורק עד תום ההרכבה.
 */
class WatchTap : BroadcastReceiver() {

    override fun onReceive(context: Context?, intent: Intent?) {
        val c = context ?: return
        val id = intent?.getStringExtra(EXTRA_LIST) ?: return
        val wid = intent.getIntExtra(EXTRA_WID, 0)

        WatchRv.stopPriming()   // ההרכבה מראש מחזיקה את הנעילה — נגיעה גוברת עליה

        // המסלול המהיר: RemoteViews מוכן → שליחה אחת ללאנצ'ר, כאן ועכשיו, בלי goAsync.
        if (wid != 0 && WatchRv.drawCached(c, wid, id)) {
            after(c, wid, id, refresh = false)
            return
        }

        // מטמון שרענון הפסיל (המחירים או הדקה השתנו, המבנה לא): מציגים את הרשימה הנכונה **מיד**,
        // עם מחירים בני דקה, ומרכיבים את המעודכן ברקע. המתנה כאן הייתה משאירה מסך קפוא.
        if (wid != 0 && WatchRv.drawStale(c, wid, id)) {
            after(c, wid, id, refresh = true)
            return
        }

        // מטמון קר / מתחת ל־12L / אין עדיין נתונים — רק כאן מחזיקים את הברודקאסט, ורק עד הציור.
        val pending = goAsync()
        scope.launch {
            try {
                val gid = WatchRv.glanceIdOf(c, wid)
                if (!(gid != null && wid != 0 && WatchRv.draw(c, gid, wid, id))) {
                    slow(c, gid, wid, id)
                    return@launch
                }
            } catch (t: Throwable) {
                runCatching { slow(c, WatchRv.glanceIdOf(c, wid), wid, id) }
            } finally {
                runCatching { pending.finish() }     // הברודקאסט נסגר כאן, לפני ההרכבה מראש
            }
            WatchRv.primeLater(c)
        }
    }

    /** כל מה שאינו בנתיב הקריטי — רץ אחרי שהמסך כבר התחלף ובלי להחזיק את הברודקאסט */
    /** אחרי שהמסך כבר התחלף: שמירת הבחירה, ואם צויר ממטמון ישן — הרכבה מעודכנת ושליחה שנייה */
    private fun after(c: Context, wid: Int, id: String, refresh: Boolean) {
        scope.launch {
            val gid = runCatching { WatchRv.glanceIdOf(c, wid) }.getOrNull()
            runCatching {
                // חותמת הציור מבטיחה שסשן Glance חי (אם נשאר כזה) לא יחזיר מסך ישן מעל מה ששלחנו
                if (gid != null) updateAppWidgetState(c, gid) {
                    it[SnowballWatchWidget.KEY_LIST] = id
                    it[SnowballWidget.KEY_STAMP] = System.nanoTime()
                }
            }
            if (refresh && gid != null) runCatching { WatchRv.draw(c, gid, wid, id) }
            WatchRv.primeLater(c)
        }
    }

    /** המסלול הישן: סשן Glance דרך WorkManager. נשאר לאנדרואיד מתחת ל־12L ולרשימה שאין לה עוד נתונים. */
    private suspend fun slow(c: Context, gid: GlanceId?, wid: Int, id: String) {
        val g = gid ?: return
        updateAppWidgetState(c, g) {
            it[SnowballWatchWidget.KEY_LIST] = id
            it[SnowballWidget.KEY_STAMP] = System.nanoTime()
        }
        SnowballWatchWidget().update(c, g)
        if (WidgetStore.watchModel(c, id) == null) WidgetRefresh.now(c)
        WidgetRefresh.holdForDraw()
        if (wid != 0) WatchRv.remember(wid, id)
    }

    companion object {
        private const val EXTRA_LIST = "snb.wl"
        private const val EXTRA_WID = "snb.wid"

        /** הרכבה מראש בלי להחזיק את מי שקרא — לשימוש גם מהמסלול הישן (SelectListAction) */
        fun primeLater(c: Context) = WatchRv.primeLater(c)

        /** scope של האפליקציה — בכוונה לא קשור לברודקאסט, כדי שהעבודה שאחרי הציור לא תחזיק אותו */
        private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

        /**
         * ה־Intent שהנגיעה שולחת. שני הדברים שעושים כאן את ההבדל:
         *  • ‎FLAG_RECEIVER_FOREGROUND — תור הברודקאסטים המהיר במקום הרקעי.
         *  • ‎data ייחודי לכל (ווידג'ט, רשימה) — Glance מוסיף data משלו רק כשאין, וה־data שלו אינו מבחין
         *    בין רשימות. בלעדיו שני טאבים באותו מקום על המסך חולקים PendingIntent אחד.
         */
        fun intent(c: Context, widgetId: Int, listId: String): Intent =
            Intent(c, WatchTap::class.java).apply {
                addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
                data = Uri.parse("snb-watch://tap/$widgetId/" + Uri.encode(listId))
                putExtra(EXTRA_LIST, listId)
                putExtra(EXTRA_WID, widgetId)
            }
    }
}

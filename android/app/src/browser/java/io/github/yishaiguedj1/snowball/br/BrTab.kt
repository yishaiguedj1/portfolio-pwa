package io.github.yishaiguedj1.snowball.br

import android.graphics.Bitmap
import android.os.Bundle
import android.webkit.WebView
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.yishaiguedj1.snowball.HuntMedia
import io.github.yishaiguedj1.snowball.VideoUrl

/**
 * טאב אחד. ה־WebView נוצר רק כשהטאב נפתח, ונהרס כשיש יותר מדי טאבים חיים (BrowserActivity.LIVE_MAX) — אז נשמר
 * המצב (saveState) והוא חוזר בדיוק לאותו מקום כשבוחרים בו שוב. כל טאב — צייד משלו (HuntMedia.Found).
 */
class BrTab(val id: Long, url: String, title: String, val private: Boolean, var fromApp: Boolean = false) {
    var url by mutableStateOf(url)
    var title by mutableStateOf(title)
    var progress by mutableIntStateOf(0)
    var foundN by mutableIntStateOf(0)
    /** 11/12/2026: עולה כשהסרטון הראשי בדף מתחלף (HuntMedia.Found.main — פרק אחר באותו דף) — התפריט שעל הנגן מתעדכן */
    var mainRev by mutableIntStateOf(0)
    /** הסרטון שהתפריט שעל הנגן נבנה לו (pushDl) — בחירה מתפריט של סרטון אחר לא יורדת (menuPick) */
    @Volatile var menuMain = ""
    var canBack by mutableStateOf(false)
    var canFwd by mutableStateOf(false)
    var desktop by mutableStateOf(false)
    var icon by mutableStateOf<Bitmap?>(null)
    var thumb by mutableStateOf<Bitmap?>(null)
    /** הנגן שעל המסך (BrVideo): [x, y, רוחב, גובה] כחלקים מהדף הנראה; null = אין — הבועה נעלמת */
    var vid by mutableStateOf<FloatArray?>(null)
    /** שלב 3: כמה בקשות של פרסום/מעקב נחסמו בדף הזה, ואם משהו מתנגן בו עכשיו (BrShield.PLAY_JS) */
    var blocked by mutableIntStateOf(0)
    @Volatile var playing = false
    /** "חזור" לפי ת־עיצוב (27/10/2026): הכרטיסייה שממנה נפתחה מקישור (‎-1 = אין) — כשאין לאן לחזור, נסגרת וחוזרים אליה;
     *  ntpBack = הדף הראשון נפתח מהכרטיסייה החדשה (שם היא רשומה בהיסטוריה) — "חזור" מהדף הראשון חוזר אליה; ntpFwd = ומשם "קדימה" */
    var parent = -1L
    var ntpBack by mutableStateOf(false)
    var ntpFwd by mutableStateOf<String?>(null)

    /** הסנכרון בענן (BrCloud): מתי הייתה פעילה (זמן אמיתי), והמקום המדויק שנמדד בדף — כמה נגלל (0–1), המשפט שבראש
     *  המסך והזמן בסרטון; `restore` = לחזור למקום כזה כשהדף נטען (כרטיסייה שנפתחה ממכשיר אחר) */
    var la = System.currentTimeMillis()
    var sc = 0f
    var tx = ""
    var mt = 0f
    var restore: BrCloudCore.STab? = null

    /** יעילות (27/10): המצב האחרון אחרי טעינה — אם ה־renderer מת; מונה חסימות שמצטבר בין ציורים; מתי צולמה התמונה */
    var lastState: Bundle? = null
    val blkQ = java.util.concurrent.atomic.AtomicInteger()
    var snapAt = 0L

    var web: WebView? = null
    /** הגל החמישי (60): הסקריפט של ממשקי ה־AI לאתרים בכרטיסייה (כדי להסיר כשמכבים) */
    var aiH: androidx.webkit.ScriptHandler? = null
    var state: Bundle? = null
    var used = 0L
    /** הגל השישי (68/73): הכתוביות שחזרו מ־Studio לדף הזה (בטלפון בלבד), ולאיזה דף נטענו */
    var subs by mutableStateOf<List<BrOurs.Cue>?>(null)
    var subsKey = ""

    /** Pro (01/11/2026): כרטיסייה נעוצה — ראשונה, לא נסגרת ב"סגירת הכל"; והרשומות של כלי המפתחים (רק בזיכרון, נמחקות בדף חדש) */
    var pinned by mutableStateOf(false)
    /** הגל השני: מתי נפתחה (למחיקה המהירה — כרטיסייה שנפתחה בטווח נסגרת; שוחזרה מהפעם הקודמת = 0) */
    var born = System.currentTimeMillis()
    val logs = BrPro.Ring<BrPro.Log>(300)
    val net = BrPro.Ring<BrPro.Net>(400)
    /** הגל השלישי: התחזות למכשיר (BrDev.EMUS; "" = הטלפון), עריכת הדף, והרצת הקלטה (הצעדים ומאיפה ממשיכים בדף הבא) */
    var emu by mutableStateOf("")
    var editing by mutableStateOf(false)
    var replay: List<BrDev.Step>? = null
    var replayAt = 0

    val found = HuntMedia.Found()
    val headSeen = HashSet<String>()
    @Volatile var page = ""
    /** נפתח מהבועה ב־Chrome ("לצוד בדפדפן שלנו"): עד מתי לפתוח לבד את רשימת ההורדה כשנמצא משהו */
    var autoPick = 0L

    val isNtp get() = !url.startsWith("http") && web == null && state == null
    fun pageIsVideo() = VideoUrl.classify(page) is VideoUrl.Hit.Video
    /**
     * 03/11/2026 (דיווח המשתמש: סרטון שנפתח מהחיפוש של גוגל — בלי כפתור הורדה, ובאתר של יוטיוב כן): הדף עצמו אינו סרטון
     * (google.com/search), והנגן הוא מסגרת מוטמעת (youtube.com/embed/…) שמנגנת בקטעים (MSE) — הצייד לא מוצא בה זרם.
     * לכן כתובת הצפייה של הנגן המוטמע (BrVideo.embedOf) נחשבת "הסרטון בדף". מתאפס בכל מסמך חדש
     */
    var embed by mutableStateOf("")
    /**
     * 03/11/2026 (בקשת המשתמש: "תמיד כשמוצג וידאו על המסך — אופציה להוריד, חוץ מפרסומות"): על המסך נגן אמיתי שאינו פרסומת
     * (BrVideo — ‏"!k:1"). כשלא נמצא שום דבר אחר — הדף עצמו הוא המועמד, ו־yt-dlp (המחלץ הכללי) מחפש בו את הסרטון
     */
    var live by mutableStateOf(false)
    /** רק הנגן שעל המסך — בלי דף צפייה, בלי נגן מוטמע מוכר ובלי זרם שנמצא */
    fun liveOnly() = live && !pageIsVideo() && embed.isEmpty() && found.size == 0 && page.startsWith("http")
    /** הסרטון שבדף: הדף עצמו כשהוא דף צפייה, אחרת הנגן המוטמע, אחרת הדף כשיש נגן על המסך; null = אין */
    fun vidPage(): String? = if (pageIsVideo()) page else embed.ifEmpty { if (liveOnly()) page else null }
    fun recount() { foundN = found.size + (if (vidPage() != null) 1 else 0) }
}

package io.github.yishaiguedj1.snowball.br

import io.github.yishaiguedj1.snowball.dm.DmG
import io.github.yishaiguedj1.snowball.dm.GlassDark
import io.github.yishaiguedj1.snowball.dm.GlassLight
import io.github.yishaiguedj1.snowball.dm.StRed
import io.github.yishaiguedj1.snowball.dm.dmAmbient
import io.github.yishaiguedj1.snowball.dm.glassCard
import io.github.yishaiguedj1.snowball.dm.toneGlass
import android.graphics.Bitmap
import android.graphics.Color as AColor
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.text.format.DateUtils
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.positionOnScreen
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.ui.window.Dialog
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.offset
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import io.github.yishaiguedj1.snowball.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.withContext

/*
 * 27/10/2026 (בקשת המשתמש: "שיראה אחד לאחד לפי ת־עיצוב באנדרואיד", ואחר כך: "הצבעים והמראה כמו הממשק שלנו ושל Apple —
 * המבנה, המיקום והצורה של כל דבר נשארים זהים ל־Chrome"; התצוגה המקדימה שאושרה: claude.ai/artifact/RoCSRDZTkrSpthtkm7L7gk).
 * המבנה — Chrome 159 לאנדרואיד (נמדד מהקוד של Chromium): סרגל עליון של 56dp (דף הבית · גלולת הכתובת 40dp ברדיוס 24 ·
 * כרטיסייה חדשה 52dp · כרטיסיות · ⋮), תפריט ⋮ שנפתח מהפינה עם שורת חמישה כפתורים עגולים ואחריה הפריטים בסדר של Chrome,
 * מסך כרטיסיות עם "+" · מעבר רגיל/פרטי · ⋮ ושתי עמודות, הגדרות בכרטיסים מקובצים. הגימור — Apple (iOS 27, Liquid Glass):
 * האדום של כפתור ההורדה (#FF4656) כצבע הפעולה, הניטרליים של iOS, רקע רך עם גוונים מאחורי הזכוכית, כרטיסי זכוכית עם קו אור
 * בשפה העליונה וקו כהה דק סביב, והתפריט ⋮ חלון שמצייר את הדף שמאחוריו מטושטש (PixelCopy + boxBlur).
 */
private val Red = StRed
private val Green = Color(0xFF34C759)

/** הצבעים של מסך: page = הדף, bar = הסרגל, fill = גלולות ותיבות, card = כרטיס זכוכית, screen = הבסיס של הרקע הרך,
 *  fg/mute = טקסט ראשי ומשני, icon = סמלי הרשימות, line = קווים, tint = צבע הפעולה, dis = כבוי */
data class BrC(val page: Color, val bar: Color, val fill: Color, val card: Color, val screen: Color, val fg: Color,
               val mute: Color, val line: Color, val tint: Color, val dis: Color, val dark: Boolean, val icon: Color, val g: DmG)

/* 01/11/2026 (בקשת המשתמש: "כל הדפדפן בעיצוב הכי מעודכן של הסטודיו, שירגיש המשך של אותה אפליקציה — אבל אותה תבנית של Chrome"):
 * הצבעים והזכוכית באים מ־DmGlass (‏dm/DmGlass.kt) — אותו מקור של Studio DM, שמתרגם את --gl-* של styles.css. המבנה לא השתנה. */
private val Light = BrC(Color.White, GlassLight.panel, GlassLight.fill, GlassLight.card, GlassLight.bg, GlassLight.fg,
    GlassLight.mute, Color(0x4A3C3C43), StRed, Color(0x4D3C3C43), false, Color(0xFF3C3C43), GlassLight)
private val Dark = BrC(Color.Black, GlassDark.panel, GlassDark.fill, GlassDark.card, GlassDark.bg, GlassDark.fg,
    GlassDark.mute, Color(0x5C545458), Color(0xFFFF5A6A), Color(0x4DEBEBF5), true, Color(0xFFD1D1D6), GlassDark)
/** כרטיסייה פרטית — תמיד כהה, לפי ת־עיצוב */
private val Priv = BrC(Color(0xFF131314), GlassDark.panel, GlassDark.fill, GlassDark.card, Color(0xFF0B0B0D), Color.White,
    GlassDark.mute, Color(0x5C545458), Color(0xFFFF5A6A), Color(0x4DEBEBF5), true, Color(0xFFD1D1D6), GlassDark.copy(bg = Color(0xFF0B0B0D)))
private val LocalBr = staticCompositionLocalOf { Light }

@Composable
private fun BrTheme(content: @Composable () -> Unit) {
    val dark = isSystemInDarkTheme()
    val b = if (dark) Dark else Light
    val cs = if (dark) darkColorScheme(primary = b.tint, onPrimary = Color.White, surface = Color(0xFF1C1C1E), background = b.screen, surfaceContainerHigh = Color(0xFF2C2C2E))
    else lightColorScheme(primary = b.tint, onPrimary = Color.White, surface = Color.White, background = b.screen, surfaceContainerHigh = Color(0xFFF7F7FA))
    CompositionLocalProvider(LocalBr provides b) { MaterialTheme(colorScheme = cs, content = content) }
}

@Composable
fun BrApp(a: BrowserActivity) {
    BrTheme {
        val c = when {
            a.screen == BrowserActivity.Screen.SWITCHER && a.swPrivate -> Priv
            a.cur?.private == true && a.screen == BrowserActivity.Screen.PAGE -> Priv
            else -> LocalBr.current
        }.let { b ->
            // 37 צבע לכל משתמש: הסרגל מקבל גוון של הצבע שבחרת (לא בפרטי)
            val uc = BrPro.userColor(a.ucolor)
            if (uc == null || b === Priv) b else b.copy(bar = lerp(b.bar, Color(uc), if (b.dark) 0.22f else 0.14f))
        }
        // טאב פרטי על המסך — בלי צילומי מסך ובלי תמונה במסך האפליקציות האחרונות
        LaunchedEffect(a.screen, a.cur?.private, a.swPrivate, a.privLocked) { a.applySecure() }
        CompositionLocalProvider(LocalBr provides c) {
            Box(Modifier.fillMaxSize().background(if (a.screen == BrowserActivity.Screen.PAGE) c.page else c.screen)) {
                when (a.screen) {
                    BrowserActivity.Screen.PAGE -> PageScreen(a)
                    BrowserActivity.Screen.SWITCHER -> Switcher(a)
                    BrowserActivity.Screen.HISTORY -> HistoryScreen(a)
                    BrowserActivity.Screen.BOOKMARKS -> MarksScreen(a)
                    BrowserActivity.Screen.SETTINGS -> SettingsScreen(a)
                    BrowserActivity.Screen.ENGINE -> EngineScreen(a)
                    BrowserActivity.Screen.PASSWORDS -> PasswordsScreen(a)
                    BrowserActivity.Screen.PRIVACY -> PrivacyScreen(a)
                    BrowserActivity.Screen.BARPOS -> BarPosScreen(a)
                    BrowserActivity.Screen.IMPORT -> ImportScreen(a)
                    BrowserActivity.Screen.CHROME -> ChromeScreen(a)
                    BrowserActivity.Screen.SITES -> SitesScreen(a)
                    BrowserActivity.Screen.SITE -> SiteScreen(a)
                    BrowserActivity.Screen.ALLOW -> AllowScreen(a)
                    BrowserActivity.Screen.VIDEO -> VideoScreen(a)
                    BrowserActivity.Screen.CLOUD -> CloudScreen(a)
                    BrowserActivity.Screen.RECENT -> RecentScreen(a)
                    BrowserActivity.Screen.USERS -> UsersScreen(a)
                    BrowserActivity.Screen.LAB -> LabScreen(a)
                    BrowserActivity.Screen.TASKS -> TasksScreen(a)
                    BrowserActivity.Screen.GROUPS -> GroupsScreen(a)
                    BrowserActivity.Screen.TOOLBAR -> ToolbarScreen(a)
                    BrowserActivity.Screen.GESTURES -> GesturesScreen(a)
                    BrowserActivity.Screen.PERF -> PerfScreen(a)
                    BrowserActivity.Screen.NTPSET -> NtpSetScreen(a)
                    BrowserActivity.Screen.KEYS -> KeysScreen(a)
                    BrowserActivity.Screen.SCRIPTS -> ScriptsScreen(a)
                    BrowserActivity.Screen.WATCHES -> WatchesScreen(a)
                    BrowserActivity.Screen.MACROS -> MacrosScreen(a)
                    BrowserActivity.Screen.READER -> ReaderScreen(a)
                    BrowserActivity.Screen.READLIST -> ReadListScreen(a)
                    BrowserActivity.Screen.NOTES -> NotesScreen(a)
                }
                if (a.privLocked && a.showsPrivate()) LockScreen(a)
                a.customView?.let { v ->
                    AndroidView({ ctx -> FrameLayout(ctx).apply { setBackgroundColor(AColor.BLACK) } }, Modifier.fillMaxSize(),
                        update = { f -> if (v.parent !== f) { (v.parent as? ViewGroup)?.removeView(v); f.removeAllViews(); f.addView(v, FrameLayout.LayoutParams(-1, -1)) } },
                        onRelease = { it.removeAllViews() })
                }
                a.permAsk?.let { PermDialog(it) }
                if (a.clearAsk) ClearDialog(a)
                if (a.quickAsk) QuickDialog(a)
            }
        }
    }
}

/* ======================= אבני בניין: הרקע הרך, הזכוכית, הרשימות ======================= */

/** הרקע של Studio מאחורי הזכוכית (‏--gl-ambient) — אותו ציור של Studio DM */
private fun Modifier.ambient(c: BrC): Modifier = dmAmbient(c.g)

/** כרטיס זכוכית (‏--gl-card) — אותו ציור של Studio DM */
private fun Modifier.glass(c: BrC, shape: Shape, fill: Color = c.card): Modifier = glassCard(c.g, shape, fill)

/** זכוכית אדומה (סעיף 3 ב־glass-btn.css) — כפתור ההורדה, "+" במסך הכרטיסיות */
private fun Modifier.redGlass(shape: Shape): Modifier = toneGlass(GlassLight, shape)

private val FavPal = listOf(0xFF1A73E8, 0xFFEA4335, 0xFF34A853, 0xFFF29900, 0xFF9334E6, 0xFFE8710A, 0xFF129EAF, 0xFFD01884)

/** הסמל של אתר: הסמל שלו אם הדף פתוח בטאב, אחרת האות הראשונה על צבע שנגזר מהשם (קבוע לכל אתר) */
@Composable
private fun Fav(a: BrowserActivity, url: String, size: Dp, radius: Dp = size / 4, icon: Bitmap? = null) {
    val host = BrStore.hostOf(url)
    val ic = icon ?: remember(host, a.tabs.size) { a.tabs.firstOrNull { it.icon != null && BrStore.hostOf(it.url) == host }?.icon ?: BrPics.icon(host) }
    if (ic != null) { Image(ic.asImageBitmap(), null, Modifier.size(size).clip(RoundedCornerShape(radius))); return }
    val name = if (host.isEmpty()) "?" else BrStore.siteName(host)
    val col = Color(FavPal[(host.hashCode() and 0x7fffffff) % FavPal.size])
    Box(Modifier.size(size).clip(RoundedCornerShape(radius)).background(col), contentAlignment = Alignment.Center) {
        Text(name.take(1).uppercase(), color = Color.White, fontSize = (size.value * 0.48f).sp, fontWeight = FontWeight.Bold)
    }
}

/** סמל בתחילת שורה — לפי ת־עיצוב: 24dp בצבע הסמלים (האדום רק למה ששייך ל־Studio) */
@Composable
private fun Tile(icon: ImageVector, color: Color) {
    val c = LocalBr.current
    Icon(icon, null, Modifier.size(24.dp), tint = if (color == Red) Red else c.icon)
}

/** מתג — הצורה של Chrome (Material 3: מסילה 52×32, עיגול שגדל כשפועל), ירוק של Apple כשפועל */
@Composable
private fun IosSwitch(on: Boolean, onChange: (Boolean) -> Unit) {
    val c = LocalBr.current
    val p by animateFloatAsState(if (on) 1f else 0f, label = "sw")
    Box(Modifier.size(52.dp, 32.dp).clip(RoundedCornerShape(16.dp)).background(if (on) Green else Color.Transparent)
        .border(2.dp, if (on) Green else c.mute, RoundedCornerShape(16.dp)).clickable { onChange(!on) }.padding(horizontal = 4.dp)) {
        val d = (16 + 8 * p).dp
        Box(Modifier.align(BiasAlignment(-1f + 2f * p, 0f)).padding(horizontal = ((1 - p) * 4).dp).size(d).clip(CircleShape)
            .background(if (on) Color.White else c.mute))
    }
}

/** קבוצה של Chrome (כרטיסים מקובצים): כותרת קטנה, כרטיס זכוכית ברדיוס 16, הערה מתחת */
@Composable
private fun Group(header: String? = null, footer: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = LocalBr.current
    Column(Modifier.fillMaxWidth().padding(bottom = 16.dp)) {
        if (header != null) Text(header, Modifier.padding(start = 32.dp, end = 32.dp, top = 8.dp, bottom = 12.dp), color = c.mute, fontSize = 14.sp, fontWeight = FontWeight.Medium)
        Column(Modifier.padding(horizontal = 16.dp).fillMaxWidth().glass(c, RoundedCornerShape(16.dp)), content = content)
        if (footer != null) Text(footer, Modifier.padding(start = 32.dp, end = 32.dp, top = 8.dp), color = c.mute, fontSize = 14.sp, lineHeight = 20.sp)
    }
}

/** בין שורות בקבוצה — הרווח הדק של Chrome (2dp) */
@Composable
@Suppress("UNUSED_PARAMETER")
private fun Sep(inset: Dp = 0.dp) { HorizontalDivider(thickness = 2.dp, color = LocalBr.current.screen.copy(alpha = 0.85f)) }

/** שורה של Chrome: סמל 24dp בהתחלה, כותרת 16sp ותקציר 14sp מתחת (הערך — בתקציר), ומשהו בסוף (מתג, ✓) */
@Composable
@Suppress("UNUSED_PARAMETER")
private fun IRow(title: String, sub: String? = null, lead: (@Composable () -> Unit)? = null, value: String? = null, color: Color? = null,
                 chevron: Boolean = true, ltrSub: Boolean = false, trailing: (@Composable () -> Unit)? = null, onClick: (() -> Unit)? = null) {
    val c = LocalBr.current
    val line2 = sub?.takeIf { it.isNotEmpty() } ?: value
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 56.dp)
        .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(horizontal = 16.dp, vertical = if (line2 != null) 12.dp else 14.dp),
        verticalAlignment = Alignment.CenterVertically) {
        if (lead != null) { lead(); Spacer(Modifier.width(16.dp)) }
        Column(Modifier.weight(1f)) {
            Text(title, color = color ?: c.fg, fontSize = 16.sp, lineHeight = 24.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (line2 != null) Text(line2, Modifier.padding(top = 2.dp), color = c.mute, fontSize = 14.sp, lineHeight = 20.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                style = TextStyle(textDirection = if (ltrSub && sub != null) TextDirection.Ltr else TextDirection.Content))
        }
        if (trailing != null) { Spacer(Modifier.width(12.dp)); trailing() }
    }
}

/** כפתור עגול עם סמל (בסרגלים) — 48dp לפי ת־עיצוב, ההדגשה בלחיצה עיגול של 40dp */
@Composable
private fun IBtn(icon: ImageVector, desc: String, size: Dp = 48.dp, iconSize: Dp = 24.dp, enabled: Boolean = true, tint: Color? = null, on: () -> Unit) {
    val c = LocalBr.current
    Box(Modifier.size(size).clip(CircleShape).clickable(enabled = enabled, onClick = on), contentAlignment = Alignment.Center) {
        Icon(icon, desc, Modifier.size(iconSize), tint = if (enabled) (tint ?: c.fg) else c.dis)
    }
}

@Composable
private fun CloseCircle(on: () -> Unit) {
    val c = LocalBr.current
    Box(Modifier.size(32.dp).glass(c, CircleShape, c.fill).clickable(onClick = on), contentAlignment = Alignment.Center) {
        Icon(BrIcons.CClose, stringResource(R.string.brClose), Modifier.size(16.dp), tint = c.mute)
    }
}

/** עמוד של Chrome: סרגל 56dp — חץ חזרה וכותרת 22sp (ופעולות בסוף), על הרקע הרך; ותחתית קבועה אם יש */
@Composable
private fun SubPage(title: String, back: String? = null, onBack: () -> Unit = {}, done: Boolean = false, onDone: () -> Unit = {},
                    bottom: (@Composable () -> Unit)? = null, actions: (@Composable RowScope.() -> Unit)? = null, body: LazyListScope.() -> Unit) {
    val c = LocalBr.current
    Column(Modifier.fillMaxSize().ambient(c).statusBarsPadding().imePadding()) {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(start = 4.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IBtn(BrIcons.CBack, back ?: stringResource(R.string.brDone), tint = c.tint) { if (back != null) onBack() else if (done) onDone() else onBack() }
            Spacer(Modifier.width(12.dp))
            Text(title, Modifier.weight(1f), color = c.fg, fontSize = 22.sp, lineHeight = 28.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            actions?.invoke(this)
        }
        LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
            body()
            item { Spacer(Modifier.height(24.dp)) }
        }
        if (bottom != null) bottom() else Spacer(Modifier.navigationBarsPadding())
    }
}

/** תיבת חיפוש של Chrome (בהגדרות, בהיסטוריה, בסימניות): גלולה של 48dp מזכוכית */
@Composable
private fun SearchField(hint: String, q: String, setQ: (String) -> Unit) {
    val c = LocalBr.current
    Row(Modifier.padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 12.dp).fillMaxWidth().height(48.dp)
        .glass(c, RoundedCornerShape(24.dp), if (c.dark) Color(0x8C2C2C2E) else Color(0xB8FFFFFF)).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Icon(BrIcons.CSearch, null, Modifier.size(24.dp), tint = c.fg); Spacer(Modifier.width(12.dp))
        BasicTextField(q, setQ, Modifier.weight(1f), singleLine = true, textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Content),
            cursorBrush = SolidColor(c.tint), decorationBox = { inner -> Box { if (q.isEmpty()) Text(hint, color = c.mute, fontSize = 16.sp); inner() } })
        if (q.isNotEmpty()) Box(Modifier.size(28.dp).clip(CircleShape).clickable { setQ("") }, contentAlignment = Alignment.Center) {
            Icon(BrIcons.CClose, stringResource(R.string.brClear), Modifier.size(18.dp), tint = c.mute)
        }
    }
}

/* ======================= הדף ======================= */

@Composable
private fun PageScreen(a: BrowserActivity) {
    val c = LocalBr.current
    val t = a.cur
    val start = if (t?.url?.startsWith("http") == true) t.url else ""
    var q by remember(a.editing, t?.id) { mutableStateOf(TextFieldValue(start, TextRange(0, start.length))) }
    val ntp = t == null || t.isNtp
    // הסרגל למטה (הגדרה, לפי ת־עיצוב) — חוזר למעלה בכרטיסייה חדשה, בהקלדה ובחיפוש בדף
    val bottom = a.barBottom && !ntp && !a.editing && !a.finding
    val cfg = LocalConfiguration.current
    val deskOn = BrPro.desk(a.desk, cfg.screenWidthDp)
    val sp = a.split?.takeIf { it !== t && it in a.tabs }
    Column(Modifier.fillMaxSize().then(if (ntp || a.editing) Modifier.ambient(c) else Modifier.background(c.bar)).statusBarsPadding().imePadding()) {
        // 19 פס כרטיסיות עליון (הגדרה, ותמיד במצב שולחן)
        if ((a.strip || deskOn) && !a.editing && !a.finding) TabStrip(a)
        if (!bottom) { TopBar(a, q, { q = it }, ntp); if (!ntp && !a.editing) Line(t) }
        Box(Modifier.weight(1f).fillMaxWidth().background(if (ntp || a.editing) Color.Transparent else c.page)) {
            if (sp != null && t != null) SplitView(a, t, sp, deskOn || cfg.screenWidthDp > cfg.screenHeightDp) else Pane(a, t)
            if (a.editing) Suggest(a, q) { q = it }
            a.incoming?.let { (from, st) -> if (!a.editing) IncomingBar(a, from, st, Modifier.align(Alignment.TopCenter)) }
        }
        // 29 פאנל חצי מסך — מתחת לדף (הדף ממשיך לעבוד למעלה)
        if (a.panel != 0 && !a.editing && !a.finding && t != null && !ntp) PanelView(a, t, Modifier.weight(1f).fillMaxWidth())
        if (bottom) { Line(t); TopBar(a, q, { q = it }, false) }
        Spacer(Modifier.navigationBarsPadding())
    }
    if (a.menu) MenuSheet(a)
    if (a.pick && t != null) PickSheet(a, t)
    if (a.info && t != null) InfoSheet(a, t)
    if (a.zoomSheet) ZoomSheet(a)
    if (a.speedSheet) SpeedSheet(a)
    if (a.sendSheet) SendSheet(a)
    if (a.splitPick) SplitPickSheet(a)
    a.preview?.let { PreviewSheet(a, it) }
    a.ctx?.let { CtxSheet(a, it) }
    if (a.devSheet && t != null && !t.isNtp) DevSheet(a, t)
    if (t != null && !t.isNtp) ToolFloat(a, t)
    // הגל הרביעי
    if (a.readSheet && t != null && !t.isNtp) ReadSheet(a, t)
    if (a.notesSheet && t != null && !t.isNtp) NotesSheet(a, t)
    if (a.mediaSheet) MediaSheet(a)
    if (a.qrSheet && t != null) QrSheet(a, t)
    a.filesFound?.let { FilesSheet(a, it) }
    a.floatWin?.let { FloatWindow(a, it) }
    WaveFloat(a, t)
    // הגל החמישי
    if (a.localSheet && t != null && !t.isNtp) LocalSheet(a, t)
    if (a.langSheet) LangSheet(a)
    if (a.sumSheet) SumSheet(a)
    LocalFloat(a, t)
    // הגל השישי
    if (a.oursSheet) OursSheet(a, t)
    if (a.scanSheet) ScanSheet(a)
    if (a.chapSheet) ChapSheet(a)
    if (a.stockSheet) StockSheet(a)
}

/** החלון של הכרטיסייה הפעילה: הכרטיסייה החדשה, או הדף עם הכפתור שעל הנגן והבדיקה ברקע */
@Composable
private fun Pane(a: BrowserActivity, t: BrTab?, active: Boolean = true) {
    val c = LocalBr.current
    if (t == null || t.isNtp) {
        if (active) Ntp(a)
        else Box(Modifier.fillMaxSize().ambient(c).clickable { a.focusSplit() }, contentAlignment = Alignment.Center) {
            Text(stringResource(R.string.brNewTab), color = c.mute, fontSize = 16.sp)
        }
    } else {
        WebHost(a, t)
        // הכרטיסייה השנייה במסך מפוצל — רק הדף; הבדיקות ברקע רק לפעילה
        if (active)
        // הכפתור שעל הנגן חי בתוך הדף (BrVideo); כאן — המצב שלו, והבדיקה ברקע כדי שהאיכויות יהיו מוכנות (DmPre)
        // ואז, כשהבדיקה מסתיימת — התפריט עם האיכויות עובר לדף (עד שתי דקות וחצי)
        // 26/10/2026: גם הכתובת (t.url, מצב של Compose) — ביוטיוב מעבר לסרטון הבא הוא בלי טעינת דף, ומספר הממצאים נשאר 1; בלי זה הסרטון
        // החדש לא נבדק מראש והפרטים חיכו לנגיעה
        LaunchedEffect(t.id, t.foundN, t.mainRev, a.bubble, t.web, t.url, t.embed) {
            a.pushDl(t)
            if (t.foundN > 0) {
                delay(1500); a.prefetch(t); a.pushDl(t)
                var last = a.menuJson(t)
                repeat(150) {
                    delay(1000)
                    a.ytSeed(t)   // ביוטיוב: הנגן עלה — הרשימה מהדף, בלי לחכות ל־yt-dlp
                    val m = a.menuJson(t)
                    if (m != last) { last = m; a.pushDl(t) }
                    if (!m.startsWith("{\"w\"")) return@LaunchedEffect
                }
            }
        }
    }
}

/** קו ההתקדמות של Chrome (2dp, בצבע הפעולה) על שפת הסרגל — או הקו הדק שמתחת לסרגל */
@Composable
private fun Line(t: BrTab?) {
    val c = LocalBr.current
    val p = t?.progress ?: 0
    // 28/10/2026 (מעבר מקיף): גובה קבוע 2dp — ההחלפה בין הסרגל (2dp) לקו (0.5dp) הזיזה את כל הדף פעמיים בכל טעינה
    Box(Modifier.fillMaxWidth().height(2.dp), contentAlignment = Alignment.BottomCenter) {
        if (p in 1..99 && t?.url?.startsWith("http") == true)
            LinearProgressIndicator(progress = { p / 100f }, modifier = Modifier.fillMaxWidth().height(2.dp), color = c.tint, trackColor = c.tint.copy(alpha = 0.18f),
                gapSize = 0.dp, drawStopIndicator = {})
        else HorizontalDivider(thickness = 0.5.dp, color = c.line)
    }
}

/** הסרגל של Chrome לאנדרואיד: דף הבית · גלולת הכתובת · כרטיסייה חדשה · כרטיסיות · ⋮ (בעברית — מימין לשמאל) */
@Composable
private fun TopBar(a: BrowserActivity, q: TextFieldValue, setQ: (TextFieldValue) -> Unit, ntp: Boolean) {
    when {
        a.finding -> FindBar(a)
        a.editing -> Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) { EditField(a, q, setQ) }
        else -> Row(Modifier.fillMaxWidth().height(56.dp)
            // 39 מחוות: גרירה על הסרגל לכיוון הדף — מסך הכרטיסיות
            .pointerInput(a.gest, a.barBottom) {
                if ((a.gest and BrPro.G_SWITCHER) == 0) return@pointerInput
                var dy = 0f
                detectVerticalDragGestures(onDragStart = { dy = 0f }, onDragEnd = { if (BrPro.swipe(0f, dy, 60f * density, a.barBottom && !ntp) == 2) a.openSwitcher() }) { ch, d -> ch.consume(); dy += d }
            }, verticalAlignment = Alignment.CenterVertically) {
            if (a.homeBtn) IBtn(BrIcons.CHome, stringResource(R.string.brHome)) { a.goHome() } else Spacer(Modifier.width(16.dp))
            if (ntp) Spacer(Modifier.weight(1f)) else Omnibox(a)
            // 35 סרגל שמסדרים: הכפתורים שבחרת, בסדר שבחרת (ברירת המחדל — כרטיסייה חדשה, לפי ת־עיצוב)
            a.tools.forEach { id -> ToolBtn(a, id, ntp) }
            TabsBtn(a)
            IBtn(BrIcons.More, stringResource(R.string.brMenu)) { a.menu = true }
            Spacer(Modifier.width(8.dp))
        }
    }
}

/** כפתור הכרטיסיות: ריבוע מעוגל של 18dp עם המספר (לפי ת־עיצוב; מעל 99 — ":D"); לחיצה ארוכה — תפריט קצר */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TabsBtn(a: BrowserActivity) {
    val c = LocalBr.current
    val t = a.cur
    var tabMenu by remember { mutableStateOf(false) }
    val n = a.tabs.count { it.private == (t?.private == true) }
    Box {
        Box(Modifier.size(48.dp).clip(CircleShape).combinedClickable(onClick = { a.openSwitcher() }, onLongClick = { tabMenu = true }), contentAlignment = Alignment.Center) {
            val uc = BrPro.userColor(a.ucolor)?.takeIf { t?.private != true }?.let { Color(it) }
            Box(Modifier.size(18.dp).border(2.dp, uc ?: c.fg, RoundedCornerShape(4.dp)), contentAlignment = Alignment.Center) {
                Text(if (n > 99) (if (t?.private == true) ";)" else ":D") else "$n", color = c.fg, fontSize = if (n > 9) 9.sp else 11.sp, fontWeight = FontWeight.Bold,
                    lineHeight = 12.sp)
            }
        }
        DropdownMenu(tabMenu, { tabMenu = false }, shape = RoundedCornerShape(16.dp)) {
            DropdownMenuItem({ Text(stringResource(R.string.brNewTab)) }, { tabMenu = false; a.newTab("") }, leadingIcon = { Icon(BrIcons.CNewTab, null) })
            if (a.privOk) DropdownMenuItem({ Text(stringResource(R.string.brNewPrivate)) }, { tabMenu = false; a.newTab("", private = true) }, leadingIcon = { Icon(BrIcons.CIncognito, null) })
            if (t != null) DropdownMenuItem({ Text(stringResource(R.string.brCloseTab)) }, { tabMenu = false; a.close(t) }, leadingIcon = { Icon(BrIcons.CClose, null) })
        }
    }
}

/** הכתובת לפי ת־עיצוב: בלי https:// ובלי www., הדומיין בצבע הראשי והשאר בצבע המשני, משמאל לימין */
private fun urlParts(url: String): Pair<String, String> {
    var u = url.removePrefix("https://").removePrefix("http://")
    if (u.startsWith("www.")) u = u.removePrefix("www.")
    val i = u.indexOfFirst { it == '/' || it == '?' || it == '#' }
    val host = if (i < 0) u else u.substring(0, i)
    var rest = if (i < 0) "" else u.substring(i)
    if (rest == "/") rest = ""
    return host to rest
}

/** גלולת הכתובת במנוחה (40dp, רדיוס 24): בדף מאובטח — בלי סמל (לפי ת־עיצוב 159; פרטי האתר בתפריט ⋮), בדף לא מאובטח — "לא מאובטח".
 *  גרירה הצידה = הכרטיסייה הבאה, לפי ת־עיצוב; ⬇ של Studio בסוף כשיש מה להוריד */
@Composable
private fun RowScope.Omnibox(a: BrowserActivity) {
    val c = LocalBr.current
    val t = a.cur
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val web = t?.url?.startsWith("http") == true
    Row(
        Modifier.weight(1f).height(40.dp).glass(c, RoundedCornerShape(24.dp), c.fill)
            .pointerInput(t?.id) {
                var dx = 0f
                detectHorizontalDragGestures(onDragStart = { dx = 0f }, onDragEnd = {
                    if ((a.gest and BrPro.G_SWIPE) != 0 && kotlin.math.abs(dx) > 90f) a.swipeTab(if ((dx < 0) != rtl) 1 else -1)
                }) { ch, d -> ch.consume(); dx += d }
            }
            .clickable { a.editing = true }.padding(start = 12.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (web && !t!!.url.startsWith("https://")) {
            Row(Modifier.clip(RoundedCornerShape(12.dp)).clickable { a.info = true }, verticalAlignment = Alignment.CenterVertically) {
                Icon(BrIcons.Warn, stringResource(R.string.brInfo), Modifier.size(20.dp), tint = c.mute)
                Spacer(Modifier.width(4.dp))
                Text(stringResource(R.string.brNotSecureShort2), color = c.fg, fontSize = 16.sp, maxLines = 1)
            }
            Box(Modifier.padding(horizontal = 8.dp).width(1.dp).height(24.dp).background(c.line))
        }
        if (web) {
            val (host, rest) = urlParts(t!!.url)
            Text(buildAnnotatedString { append(host); withStyle(SpanStyle(color = c.mute)) { append(rest) } }, Modifier.weight(1f), color = c.fg, fontSize = 16.sp,
                maxLines = 1, overflow = TextOverflow.Clip, textAlign = TextAlign.Left, style = TextStyle(textDirection = TextDirection.Ltr))
        } else Text(hint(a), Modifier.weight(1f), color = c.mute, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        // יש מה להוריד — ⬇ אדום של Studio בסוף הגלולה (אותה בחירה של הכפתור שעל הנגן)
        when {
            web && (t!!.foundN > 0) -> IBtn(BrIcons.Dl, stringResource(R.string.brVideos), size = 36.dp, iconSize = 20.dp, tint = Red) { a.bubbleTap() }
            else -> Spacer(Modifier.width(8.dp))
        }
    }
}

@Composable
private fun hint(a: BrowserActivity): String {
    val eng = when (a.engine) { "ddg" -> "DuckDuckGo"; "bing" -> "Bing"; else -> "Google" }
    return stringResource(R.string.brHintEngine, eng)
}

/** שורת הכתובת בהקלדה (לפי ת־עיצוב): הגלולה מתרחבת עד 8dp מהשוליים, 48dp ברדיוס 16; G של Google (או זכוכית מגדלת) בהתחלה,
 *  ✕ לניקוי או 🎤 בסוף; "חזור" של המכשיר יוצא מההקלדה */
@Composable
private fun RowScope.EditField(a: BrowserActivity, q: TextFieldValue, setQ: (TextFieldValue) -> Unit) {
    val c = LocalBr.current
    val fr = remember { FocusRequester() }
    Row(Modifier.weight(1f).height(48.dp).glass(c, RoundedCornerShape(16.dp), if (c.dark) Color(0xD91C1C1E) else Color(0xE6FFFFFF)).padding(end = 0.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.width(48.dp), contentAlignment = Alignment.Center) {
            if (a.engine == "google") Image(BrIcons.GoogleG, null, Modifier.size(24.dp)) else Icon(BrIcons.CSearch, null, Modifier.size(24.dp), tint = c.mute)
        }
        BasicTextField(
            q, setQ, Modifier.weight(1f).focusRequester(fr), singleLine = true,
            textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Content),
            cursorBrush = SolidColor(c.tint),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go, autoCorrectEnabled = false),
            keyboardActions = KeyboardActions(onGo = { a.go(q.text) }),
            decorationBox = { inner -> Box { if (q.text.isEmpty()) Text(hint(a), color = c.mute, fontSize = 16.sp, maxLines = 1); inner() } }
        )
        if (q.text.isNotEmpty()) IBtn(BrIcons.CClose, stringResource(R.string.brClearInput)) { setQ(TextFieldValue("")) }
        else IBtn(BrIcons.CMic, stringResource(R.string.brVoiceSearch)) { a.voice() }
    }
    LaunchedEffect(Unit) { runCatching { fr.requestFocus() } }
}

/** חיפוש בדף — לפי ת־עיצוב: במקום הסרגל, שדה · "3/12" · קו · ▲ ▼ · ✕ */
@Composable
private fun FindBar(a: BrowserActivity) {
    val c = LocalBr.current
    val fr = remember { FocusRequester() }
    var q by remember { mutableStateOf("") }
    Row(Modifier.fillMaxWidth().height(56.dp).background(c.bar), verticalAlignment = Alignment.CenterVertically) {
        BasicTextField(q, { q = it; a.find(it) }, Modifier.weight(1f).padding(horizontal = 16.dp).focusRequester(fr), singleLine = true,
            textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Content), cursorBrush = SolidColor(c.tint),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { a.findNext(true) }),
            decorationBox = { inner -> Box { if (q.isEmpty()) Text(stringResource(R.string.brFind), color = c.mute, fontSize = 16.sp); inner() } })
        if (q.isNotEmpty()) Text("${a.findRes.first}/${a.findRes.second}", Modifier.padding(end = 16.dp), color = if (a.findRes.second == 0) Color(0xFFFF3B30) else c.mute,
            fontSize = 16.sp, style = TextStyle(textDirection = TextDirection.Ltr))
        Box(Modifier.padding(vertical = 8.dp).width(1.dp).height(40.dp).background(c.line))
        IBtn(BrIcons.CExpLess, stringResource(R.string.brFindPrev)) { a.findNext(false) }
        IBtn(BrIcons.CExpMore, stringResource(R.string.brFindNext)) { a.findNext(true) }
        IBtn(BrIcons.CClose, stringResource(R.string.brClose)) { a.stopFind() }
    }
    LaunchedEffect(Unit) { runCatching { fr.requestFocus() } }
}

/* ---------------- WebView ---------------- */

@Composable
private fun WebHost(a: BrowserActivity, t: BrTab) {
    AndroidView(
        factory = { ctx -> SwipeRefreshLayout(ctx).apply { setColorSchemeColors(0xFFFF4656.toInt()); setOnRefreshListener { t.web?.reload(); isRefreshing = false } } },
        modifier = Modifier.fillMaxSize(),
        update = { srl ->
            srl.isEnabled = (a.gest and BrPro.G_PULL) != 0   // 39: משיכה לרענון — אפשר לכבות
            val w = a.ensureWeb(t)
            if (srl.getChildAt(0) !== w) { (w.parent as? ViewGroup)?.removeView(w); srl.removeAllViews(); srl.addView(w, ViewGroup.LayoutParams(-1, -1)) }
        },
        onRelease = { it.removeAllViews() }
    )
}

/* ======================= כרטיסייה חדשה — לפי ת־עיצוב ======================= */

@Composable
private fun Ntp(a: BrowserActivity) {
    val c = LocalBr.current
    val t = a.cur
    val priv = t?.private == true
    val sites = remember(a.markRev) { BrStore.topSites(8) }
    val recent = remember(a.markRev) { BrStore.history.asReversed().distinctBy { it.url }.filter { it.title.isNotEmpty() }.take(3) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        if (priv) {
            Spacer(Modifier.height(48.dp))
            Icon(BrIcons.CIncognito, null, Modifier.size(56.dp), tint = c.fg)
            Spacer(Modifier.height(16.dp))
            Text(stringResource(R.string.brPrivateTitle), color = c.fg, fontSize = 22.sp, lineHeight = 28.sp, textAlign = TextAlign.Center)
            Spacer(Modifier.height(8.dp))
            Text(stringResource(R.string.brPrivateHint), color = c.mute, fontSize = 14.sp, textAlign = TextAlign.Center, lineHeight = 20.sp)
            Spacer(Modifier.height(24.dp))
            NtpSearch(a)
            return@Column
        }
        if (a.engineOld()) {
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth().glass(c, RoundedCornerShape(20.dp)).clickable { a.updateEngine() }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(BrIcons.Warn, null, Modifier.size(22.dp), tint = Color(0xFFFF9500))
                Spacer(Modifier.width(10.dp))
                Text(stringResource(R.string.brEngineOldNtp), Modifier.weight(1f), color = c.fg, fontSize = 14.sp, lineHeight = 19.sp)
                Text(stringResource(R.string.brEngineUpdate), color = c.tint, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
        }
        Spacer(Modifier.height(16.dp))
        // 36 דף כרטיסייה חדשה: מה מוצג בו — לפי הבחירה בהגדרות (NTP_*)
        if (a.engine == "google" && (a.ntpShow and NTP_LOGO) != 0) Image(BrIcons.GoogleLogo, "Google", Modifier.height(48.dp).width(158.dp))
        else Spacer(Modifier.height(24.dp))
        Spacer(Modifier.height(20.dp))
        NtpSearch(a)
        if (sites.isNotEmpty() && (a.ntpShow and NTP_SITES) != 0) {
            Spacer(Modifier.height(12.dp))
            // קיצורי הדרך: שורה אחת שגוללת הצידה, בכרטיס ברדיוס 24 (ב־Chrome — עד 8, ארבעה וחצי נראים)
            LazyRow(Modifier.fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(top = 16.dp, bottom = 18.dp),
                contentPadding = PaddingValues(horizontal = 8.dp), horizontalArrangement = Arrangement.spacedBy(0.dp)) {
                items(sites, key = { it.url }) { s -> SiteTile(a, s) { a.go(s.url) } }
            }
        }
        if ((a.ntpShow and NTP_RESUME) != 0) ResumeCard(a)
        if (recent.isNotEmpty() && (a.ntpShow and NTP_RECENT) != 0) {
            Spacer(Modifier.height(16.dp))
            Column(Modifier.fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.brContinue), Modifier.weight(1f), color = c.fg, fontSize = 16.sp, fontWeight = FontWeight.Medium)
                    Text(stringResource(R.string.brAll), Modifier.clip(RoundedCornerShape(8.dp)).clickable { a.screen = BrowserActivity.Screen.HISTORY }.padding(4.dp), color = c.tint, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                }
                recent.forEach { v ->
                    Row(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(12.dp)).clickable { a.go(v.url) }, verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(40.dp).glass(c, CircleShape, if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) { Fav(a, v.url, 20.dp, 10.dp) }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(v.title, color = c.fg, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(BrStore.hostOf(v.url) + " · " + DateUtils.getRelativeTimeSpanString(v.at).toString(), color = c.mute, fontSize = 14.sp, maxLines = 1)
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(30.dp))
    }
}

/** תיבת החיפוש של הכרטיסייה החדשה (לפי ת־עיצוב: 56dp, גלולה מלאה; G · הרמז 18sp · 🎤) — מזכוכית */
@Composable
private fun NtpSearch(a: BrowserActivity) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().height(56.dp).glass(c, RoundedCornerShape(28.dp), if (c.dark) Color(0x992C2C2E) else Color(0xB8FFFFFF))
        .clickable { a.editing = true }.padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        if (a.engine == "google" && a.cur?.private != true) Image(BrIcons.GoogleG, null, Modifier.size(24.dp)) else Icon(BrIcons.CSearch, null, Modifier.size(24.dp), tint = c.fg)
        Spacer(Modifier.width(16.dp))
        Text(hint(a), Modifier.weight(1f), color = c.fg, fontSize = 18.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
        IBtn(BrIcons.CMic, stringResource(R.string.brVoiceSearch)) { a.voice() }
    }
}

/** קיצור דרך: 80dp — עיגול של 48dp, סמל האתר 24dp, ושם בשתי שורות (12sp) */
@Composable
private fun SiteTile(a: BrowserActivity, s: BrMark, on: () -> Unit) {
    val c = LocalBr.current
    Column(Modifier.width(80.dp).clip(RoundedCornerShape(16.dp)).clickable(onClick = on).padding(vertical = 4.dp, horizontal = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(48.dp).glass(c, CircleShape, if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) {
            Fav(a, s.url, 24.dp, 12.dp)
        }
        Spacer(Modifier.height(8.dp))
        Text(s.title, color = c.mute, fontSize = 12.sp, lineHeight = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
    }
}

/* ======================= הצעות בשורת הכתובת — כרטיסים לפי ת־עיצוב ======================= */

@Composable
private fun Suggest(a: BrowserActivity, q: TextFieldValue, setQ: (TextFieldValue) -> Unit) {
    val c = LocalBr.current
    // כל הכתובת מסומנת (רק נכנסו לעריכה) = עוד לא הקלידו — מציגים את הדפים האחרונים
    val qq = if (q.text.isNotEmpty() && q.selection.length == q.text.length) "" else q.text.trim()
    var net by remember { mutableStateOf<List<String>>(emptyList()) }
    LaunchedEffect(qq, a.engine, a.suggestOn) {
        // 28/10/2026 (מעבר מקיף): ההצעות הקודמות נשארות עד שמגיעות החדשות — איפוס בכל הקשה כיווץ והרחיב את הרשימה (קפיצה)
        if (qq.isBlank()) { net = emptyList(); return@LaunchedEffect }
        delay(120); net = withContext(Dispatchers.IO) { a.fetchSuggest(qq) }
    }
    val list = remember(qq, a.markRev) {
        if (qq.isBlank()) BrStore.history.asReversed().distinctBy { it.url }.take(6).map { BrMark(it.url, it.title, it.at) } else BrStore.suggest(qq, 5)
    }
    val clip = remember(a.editing) { a.clipHasUrl() }
    val isUrl = qq.isNotEmpty() && BrStore.toUrl(qq, a.engine).let { it.isNotEmpty() && it != BrStore.searchUrl(a.engine, qq) }
    val eng = when (a.engine) { "ddg" -> "DuckDuckGo"; "bing" -> "Bing"; else -> "Google" }
    // Pro (01/11/2026): התשובה בשורה עצמה (חישוב / המרה), מילת קיצור ("yt …"), וכרטיסייה פתוחה שמתאימה — מעבר אליה במקום עוד עותק
    val calc = remember(qq) { BrPro.answer(qq) }
    // 23 חיפוש ממוקד ("@כרטיסיות …") ו־24 פעולה מהשורה ("מחיקת היסטוריה")
    val sc = remember(qq) { BrPro.scope(qq) }
    val hints = remember(qq) { BrPro.scopeHints(qq) }
    val act = remember(qq) { BrPro.action(qq) }
    val he = LocalLayoutDirection.current == LayoutDirection.Rtl
    val kw = remember(qq) { BrPro.keyword(qq) }
    val open = remember(qq, a.tabs.size) {
        val s = qq.lowercase()
        if (s.length < 2) emptyList() else a.tabs.filter { it !== a.cur && it.private == (a.cur?.private == true) && it.url.startsWith("http") &&
            (it.title.lowercase().contains(s) || it.url.lowercase().contains(s)) }.take(3)
    }
    // החומר של Apple (27/10/2026, בקשת המשתמש — הטקסט של הדף התערבב בהצעות): כל השטח שמתחת לשורת הכתובת = הדף מטושטש
    // ומעליו שכבה כמעט אטומה, כמו ב־Safari. הצילום נלקח לפני שההצעות מצוירות (עד אז השכבה לא מוצגת), ואז דהייה של 150ms
    var back by remember { mutableStateOf<androidx.compose.ui.graphics.ImageBitmap?>(null) }
    var ready by remember { mutableStateOf(false) }
    var at by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
    LaunchedEffect(Unit) {
        backdrop(a.window) { back = it.asImageBitmap(); ready = true }
        delay(120); ready = true
    }
    val k by animateFloatAsState(if (ready) 1f else 0f, tween(150), label = "sug")
    Box(Modifier.fillMaxSize()
        .onGloballyPositioned { at = it.positionInWindow() }
        .graphicsLayer { alpha = k }
        .drawBehind {
            val b = back
            if (b != null) drawImage(b, dstOffset = androidx.compose.ui.unit.IntOffset(-at.x.toInt(), -at.y.toInt()),
                dstSize = androidx.compose.ui.unit.IntSize(b.width * BACK_SCALE, b.height * BACK_SCALE))
            drawRect(if (c.dark) Color(0xFF000000).copy(alpha = if (b != null) 0.80f else 0.96f)
                     else Color(0xFFF2F2F7).copy(alpha = if (b != null) 0.84f else 0.97f))
        }) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 8.dp, end = 8.dp, top = 0.dp, bottom = 8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (sc != null) { scoped(a, sc.first, sc.second); return@LazyColumn }
        if (hints.isNotEmpty()) item {
            SugCard {
                hints.forEachIndexed { i, h ->
                    if (i > 0) SugSep()
                    val w = "@" + BrPro.scopeWord(h, he)
                    SugRow(scopeIcon(h), w, stringResource(scopeLabel(h)), null) { setQ(TextFieldValue("$w ", TextRange(w.length + 1))) }
                }
            }
        }
        if (act != null) item {
            SugCard { SugRow(actIcon(act), stringResource(actLabel(act)), stringResource(R.string.brActSub), null) { a.runAct(act) } }
        }
        if (clip) item {
            SugCard { SugRow(BrIcons.Paste, stringResource(R.string.brPasteGo), stringResource(R.string.brClipLink), null) { a.pasteGo() } }
        }
        if (calc != null) item {
            SugCard { SugRow(BrIcons.Calc, "= $calc", stringResource(R.string.brCalcSub), null) { a.copyText(calc, R.string.brCopiedText) } }
        }
        if (kw != null) item {
            SugCard { SugRow(BrIcons.CSearch, kw.second, stringResource(R.string.brSearchWith, kw.first.name), null) { a.go(qq) } }
        }
        if (open.isNotEmpty()) item {
            SugCard {
                open.forEachIndexed { i, t ->
                    if (i > 0) SugSep()
                    SugRow(BrIcons.OpenNew, t.title.ifEmpty { BrStore.hostOf(t.url) }, stringResource(R.string.brSwitchTab) + " · " + BrStore.hostOf(t.url), null) { a.switchTo(t) }
                }
            }
        }
        val searches = buildList { if (qq.isNotBlank()) add(qq); net.filter { !it.equals(qq, true) }.forEach { add(it) } }
        if (searches.isNotEmpty()) item {
            SugCard {
                searches.forEachIndexed { i, s ->
                    if (i > 0) SugSep()
                    if (i == 0 && s == qq) SugRow(if (isUrl) BrIcons.CGlobe else BrIcons.CSearch, qq, if (isUrl) null else stringResource(R.string.brSearchWith, eng), null) { a.go(qq) }
                    else SugRow(BrIcons.CSearch, s, null, { setQ(TextFieldValue("$s ", TextRange(s.length + 1))) }, bold = qq) { a.go(s) }
                }
            }
        }
        if (list.isNotEmpty()) item {
            SugCard {
                list.forEachIndexed { i, m ->
                    if (i > 0) SugSep()
                    SugRow(if (BrStore.isMarked(m.url)) BrIcons.CStarOn else BrIcons.CHistory, m.title.ifEmpty { m.url }, BrStore.hostOf(m.url).ifEmpty { m.url },
                        { setQ(TextFieldValue(m.url, TextRange(m.url.length))) }, ltrSub = true) { a.go(m.url) }
                }
            }
        }
    }
    }
}

@Composable
private fun SugCard(content: @Composable ColumnScope.() -> Unit) {
    val c = LocalBr.current
    Column(Modifier.fillMaxWidth().glass(c, RoundedCornerShape(16.dp), if (c.dark) Color(0xF21C1C1E) else Color(0xF7FFFFFF)), content = content)
}

@Composable
private fun SugSep() { HorizontalDivider(Modifier.padding(start = 56.dp), thickness = 0.5.dp, color = LocalBr.current.line) }

/** שורת הצעה של Chrome (56dp): סמל 24dp באזור של 56dp · הטקסט (מה שלא הוקלד — מודגש) · ↖ להעתקה לשדה בלי ללכת */
@Composable
private fun SugRow(icon: ImageVector, title: String, sub: String?, append: (() -> Unit)?, ltrSub: Boolean = false, bold: String? = null, on: () -> Unit) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 56.dp).clickable(onClick = on).padding(end = if (append == null) 12.dp else 0.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.width(56.dp), contentAlignment = Alignment.Center) { Icon(icon, null, Modifier.size(24.dp), tint = c.mute) }
        Column(Modifier.weight(1f).padding(vertical = 8.dp)) {
            val text = if (bold != null && bold.isNotEmpty() && title.startsWith(bold, ignoreCase = true)) buildAnnotatedString {
                append(title.substring(0, bold.length)); withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(title.substring(bold.length)) }
            } else buildAnnotatedString { append(title) }
            Text(text, color = c.fg, fontSize = 16.sp, lineHeight = 24.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, style = TextStyle(textDirection = TextDirection.Content))
            if (!sub.isNullOrEmpty()) Text(sub, color = c.mute, fontSize = 14.sp, lineHeight = 20.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                style = TextStyle(textDirection = if (ltrSub) TextDirection.Ltr else TextDirection.Content))
        }
        if (append != null) IBtn(BrIcons.CRefine, stringResource(R.string.brEdit), tint = c.mute, on = append)
    }
}

/* ======================= התפריט ⋮ — לפי ת־עיצוב לאנדרואיד, חלון זכוכית ======================= */

/** החלון של התפריט: בפינה של ⋮ (למעלה, ובעברית — משמאל), שקוף, בלי עמעום. הרקע מצויר בתוכו (backdrop) */
private fun glassWindow(w: android.view.Window?, rtl: Boolean, bottom: Boolean, topPx: Int, botPx: Int, dp: Float) {
    w ?: return
    w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
    w.setDimAmount(0f)
    w.setFormat(PixelFormat.TRANSLUCENT)
    w.setLayout(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
    w.setGravity((if (bottom) Gravity.BOTTOM else Gravity.TOP) or (if (rtl) Gravity.LEFT else Gravity.RIGHT))
    val p = w.attributes
    p.x = (4 * dp).toInt()
    p.y = if (bottom) botPx + (60 * dp).toInt() else topPx + (4 * dp).toInt()
    w.attributes = p
    w.setBackgroundDrawable(GradientDrawable().apply { cornerRadius = 24 * dp; setColor(AColor.TRANSPARENT) })
}

/** הדף שמאחורי התפריט, מטושטש — כמו החומר של Apple: מה שמאחור נראה רק כצבע ואור, אף פעם לא כטקסט.
 *  PixelCopy של חלון הדפדפן בשמינית מהגודל + טשטוש תיבה בשלושה מעברים. עד 27/10/2026 — הטשטוש בין חלונות של המערכת
 *, שבטלפון לא נדלק והדף נקרא דרך התפריט */
private const val BACK_SCALE = 8
private fun backdrop(w: android.view.Window, done: (Bitmap) -> Unit) {
    val v = w.decorView
    if (v.width < BACK_SCALE || v.height < BACK_SCALE) return
    val bmp = Bitmap.createBitmap(v.width / BACK_SCALE, v.height / BACK_SCALE, Bitmap.Config.ARGB_8888)
    runCatching {
        android.view.PixelCopy.request(w, bmp, { r -> if (r == android.view.PixelCopy.SUCCESS) { boxBlur(bmp, 4); done(bmp) } },
            android.os.Handler(android.os.Looper.getMainLooper()))
    }
}

/** טשטוש תיבה נפרד (אופקי ואז אנכי), שלוש פעמים ≈ גאוסיאני */
private fun boxBlur(b: Bitmap, r: Int) {
    val w = b.width; val h = b.height
    val px = IntArray(w * h); b.getPixels(px, 0, w, 0, 0, w, h)
    val tmp = IntArray(w * h)
    fun pass(src: IntArray, dst: IntArray, n: Int, lines: Int, step: Int, line: Int) {
        val d = 2 * r + 1
        for (l in 0 until lines) {
            val base = l * line
            var a = 0; var rr = 0; var g = 0; var bb = 0
            for (i in -r..r) { val c = src[base + i.coerceIn(0, n - 1) * step]
                a += c ushr 24; rr += (c shr 16) and 255; g += (c shr 8) and 255; bb += c and 255 }
            for (i in 0 until n) {
                dst[base + i * step] = ((a / d) shl 24) or ((rr / d) shl 16) or ((g / d) shl 8) or (bb / d)
                val o = src[base + (i - r).coerceIn(0, n - 1) * step]
                val ni = src[base + (i + r + 1).coerceIn(0, n - 1) * step]
                a += (ni ushr 24) - (o ushr 24); rr += ((ni shr 16) and 255) - ((o shr 16) and 255)
                g += ((ni shr 8) and 255) - ((o shr 8) and 255); bb += (ni and 255) - (o and 255)
            }
        }
    }
    repeat(3) { pass(px, tmp, w, h, 1, w); pass(tmp, px, h, w, w, 1) }
    b.setPixels(px, 0, w, 0, 0, w, h)
}

@Composable
private fun MenuSheet(a: BrowserActivity) {
    val c = LocalBr.current
    val t = a.cur
    val web = t?.url?.startsWith("http") == true
    val ntp = t == null || t.isNtp
    @Suppress("UNUSED_VARIABLE") val rev = a.markRev
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val dens = LocalDensity.current
    val topPx = WindowInsets.statusBars.getTop(dens)
    val botPx = WindowInsets.navigationBars.getBottom(dens)
    val maxH = LocalConfiguration.current.screenHeightDp.dp - with(dens) { topPx.toDp() } - 24.dp
    fun close() { a.menu = false }
    Dialog(onDismissRequest = { close() }, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        val view = LocalView.current
        val bottom = a.barBottom && !ntp
        remember { glassWindow((view.parent as? DialogWindowProvider)?.window, rtl, bottom, topPx, botPx, dens.density) }
        LaunchedEffect(Unit) { glassWindow((view.parent as? DialogWindowProvider)?.window, rtl, bottom, topPx, botPx, dens.density) }
        var back by remember { mutableStateOf<androidx.compose.ui.graphics.ImageBitmap?>(null) }
        LaunchedEffect(Unit) { backdrop(a.window) { back = it.asImageBitmap() } }
        var at by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
        // הכניסה של Chrome: גדל ונחשף מהפינה של ⋮ ב־250ms בעקומה "emphasized"
        val k = remember { Animatable(0f) }
        LaunchedEffect(Unit) { k.animateTo(1f, tween(250, easing = CubicBezierEasing(0.05f, 0.7f, 0.1f, 1f))) }
        val shape = RoundedCornerShape(24.dp)
        Column(Modifier
            .onGloballyPositioned { at = it.positionOnScreen() }
            .graphicsLayer { scaleX = 0.6f + 0.4f * k.value; scaleY = 0.6f + 0.4f * k.value; alpha = k.value
                transformOrigin = TransformOrigin(if (rtl) 0.05f else 0.95f, if (bottom) 0.95f else 0.05f) }
            .width(IntrinsicSize.Max).widthIn(min = 220.dp, max = 330.dp).heightIn(max = maxH)
            .clip(shape)
            .drawBehind {
                // החומר: הדף מאחור מטושטש במקום המדויק שמתחת לתפריט, ומעליו שכבה כמעט אטומה (בלי תמונה — אטומה לגמרי)
                val b = back
                if (b != null) drawImage(b, dstOffset = androidx.compose.ui.unit.IntOffset(-at.x.toInt(), -at.y.toInt()),
                    dstSize = androidx.compose.ui.unit.IntSize(b.width * BACK_SCALE, b.height * BACK_SCALE))
                drawRect(if (c.dark) Color(0xFF1C1C1E).copy(alpha = if (b != null) 0.78f else 0.97f)
                         else Color(0xFFF9F9FB).copy(alpha = if (b != null) 0.74f else 0.97f))
            }
            .border(0.5.dp, Brush.verticalGradient(if (c.dark) listOf(Color.White.copy(alpha = 0.3f), Color.White.copy(alpha = 0.06f)) else listOf(Color.White, Color.White.copy(alpha = 0.5f))), shape)
            .verticalScroll(rememberScrollState()).padding(bottom = 10.dp)) {
            // שורת הכפתורים: חזרה · קדימה · סימנייה · הורדה · רענון (לפי ת־עיצוב 159)
            Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                val loading = (t?.progress ?: 0) in 1..99 && web
                val marked = web && BrStore.isMarked(t!!.url)
                MBtn(BrIcons.CArrowBack, stringResource(R.string.brBack), a.canGoBackHere(t)) { a.goBack() }
                MBtn(BrIcons.CArrowFwd, stringResource(R.string.brForward), t?.canFwd == true || (t?.isNtp == true && t.ntpFwd != null)) { a.forward() }
                MBtn(if (marked) BrIcons.CStarOn else BrIcons.CStar, stringResource(if (marked) R.string.brStarOff else R.string.brStar), web, selected = marked) { a.toggleMark(); close() }
                // הורדה: בדף עם סרטונים — ההורדה של Studio (אותה בחירה של ⬇); אחרת אין מה להוריד
                val vids = (t?.foundN ?: 0) > 0
                MBtn(BrIcons.Dl, stringResource(if (vids) R.string.brVideos else R.string.brDownloadPage), vids) {
                    close(); val ps = a.picks(t!!); if (ps.size == 1 && ps[0].file) a.download(ps[0]) else a.pick = true
                }
                MBtn(if (loading) BrIcons.CClose else BrIcons.CRefresh, stringResource(if (loading) R.string.brStop else R.string.brRefresh), web) { a.reload() }
            }
            MItem(R.string.brNewTab, BrIcons.CNewTab) { close(); a.newTab("") }
            if (a.privOk) MItem(R.string.brNewPrivate, BrIcons.CIncognito) { close(); a.newTab("", private = true) }
            MDiv()
            MItem(R.string.brHistory, BrIcons.CHistory) { close(); a.screen = BrowserActivity.Screen.HISTORY }
            MItem(R.string.brRecentTabs, BrIcons.CDevices) { close(); a.screen = BrowserActivity.Screen.RECENT }
            if (t?.private != true) MItem(R.string.brClearData, BrIcons.CDelete) { close(); a.clearAsk = true }
            if (web) MItem(R.string.brInfo, BrIcons.CTune) { close(); a.info = true }
            MDiv()
            MItem(R.string.brDownloads, BrIcons.CDownloads) { a.openDownloads() }
            MItem(R.string.brBookmarks, BrIcons.CStarOn) { close(); a.markPath = ""; a.screen = BrowserActivity.Screen.BOOKMARKS }
            MItem(R.string.brSetPw, BrIcons.Key) { close(); a.screen = BrowserActivity.Screen.PASSWORDS }
            if (web) {
                MDiv()
                if (a.zoom != 100) { MItem(R.string.brTextSize, BrIcons.TextSize, badge = "${a.zoom}%") { close(); a.zoomSheet = true }; MDiv() }
                MItem(R.string.brMenuShare, BrIcons.CShare) { close(); a.share() }
                if (BrCloud.on && BrCloud.tTabs && !t!!.private) MItem(R.string.brSendDevices, BrIcons.Phone) { close(); a.sendSheet = true }
                MItem(R.string.brFind, BrIcons.CFind) { a.startFind() }
                MItem(R.string.brTranslate, BrIcons.CTranslate) { a.translate() }
                MItem(R.string.brDev, BrIcons.Code) { close(); a.devSheet = true }
                if (a.zoom == 100) MItem(R.string.brTextSize, BrIcons.TextSize) { close(); a.zoomSheet = true }
                MItem(R.string.brInstall, BrIcons.Install) { a.install() }
                MItem(R.string.brDesktop, BrIcons.CDesktop, check = t!!.desktop) { a.toggleDesktop() }
                if (t.vid != null || t.playing || a.speedOf(t) != 100) MItem(R.string.brSpeed, BrIcons.Speed, badge = speedLabel(a.speedOf(t))) { close(); a.speedSheet = true }
                if (t.foundN > 0) {
                    // התוספת של Studio: אותה בחירה של הכפתור שעל הנגן — ממצא אחד מוריד מיד, כמה — הרשימה
                    MItem(R.string.brVideos, BrIcons.Video, iconTint = Red, badge = "${t.foundN}") {
                        close(); val ps = a.picks(t); if (ps.size == 1 && ps[0].file) a.download(ps[0]) else a.pick = true
                    }
                }
            }
            // הגל השני — בקבוצת הכלים, מתחת לפריטים המוכרים
            MDiv()
            if (web || a.split != null) MItem(R.string.brSplit, BrIcons.Split, check = a.split != null) { a.toggleSplit() }
            MItem(R.string.brGroups, BrIcons.Tab) { close(); a.screen = BrowserActivity.Screen.GROUPS }
            MItem(R.string.brTasks, BrIcons.Memory) { close(); a.screen = BrowserActivity.Screen.TASKS }
            if (t?.private != true) MItem(R.string.brQuick, BrIcons.CDelete) { close(); a.quickAsk = true }
            // הגל השלישי — מחיקת רכיב (63), מעקב (65), הקלטה (66); השאר בכלי המפתחים
            if (web && a.toolsOk) MItem(R.string.brZap, BrIcons.Trash) { close(); a.startPick(BrDev.PICK_ZAP) }
            if (web && !t!!.private) MItem(R.string.brWatchAdd, BrIcons.Bell) { close(); a.addWatch(t) }
            if (web && a.toolsOk && !t!!.private) MItem(if (a.recTab != null) R.string.brRecStop else R.string.brRec, BrIcons.Rec, iconTint = if (a.recTab != null) Red else null) {
                close(); if (a.recTab != null) a.stopRec(true) else a.startRec()
            }
            // הגל הרביעי — כל הכלים בגיליון אחד
            if (web) MItem(R.string.brReadTools, BrIcons.Book) { close(); a.readSheet = true }
            // הגל החמישי — בטלפון, בלי ענן
            if (web) MItem(R.string.brLocal, BrIcons.Phone, badge = if (a.capTab != null) "CC" else null) { close(); a.localSheet = true }
            // הגל השישי — רק אצלנו (Studio, Academy, Invest)
            MItem(R.string.brOurs, BrIcons.Sparkle, badge = if (t?.subs != null) "CC" else null) { close(); a.oursSheet = true }
            // 03/11/2026 סריקת אתר — כל הסרטונים באתר, לפי הפרקים, ל־DM
            if (web || a.scanRun) MItem(R.string.brScan, BrIcons.Video, badge = if (a.scanRun) a.scanGroups.sumOf { it.items.size }.toString() else null) { close(); a.scanOpen() }
            MDiv()
            MItem(R.string.brSettings, BrIcons.CSettings) { close(); a.screen = BrowserActivity.Screen.SETTINGS }
        }
    }
}

/** כפתור עגול בשורה של התפריט — עיגול זכוכית של 40dp (סימנייה שמורה: אדום) בתוך 48dp */
@Composable
private fun RowScope.MBtn(icon: ImageVector, desc: String, enabled: Boolean, selected: Boolean = false, on: () -> Unit) {
    val c = LocalBr.current
    Box(Modifier.weight(1f).height(48.dp), contentAlignment = Alignment.Center) {
        Box(Modifier.size(40.dp)
            .then(if (selected) Modifier.redGlass(CircleShape) else Modifier.glass(c, CircleShape, if (c.dark) Color(0x593A3A3C) else Color(0x8CFFFFFF)))
            .clickable(enabled = enabled, onClick = on), contentAlignment = Alignment.Center) {
            Icon(icon, desc, Modifier.size(24.dp), tint = when { selected -> Color.White; enabled -> c.tint; else -> c.dis })
        }
    }
}

/** פריט בתפריט: 48dp, סמל 24dp בהתחלה ו־12dp עד הטקסט (16sp) — ובסוף ✓ / מספר */
@Composable
private fun MItem(label: Int, icon: ImageVector, iconTint: Color? = null, badge: String? = null, check: Boolean? = null, on: () -> Unit) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().height(48.dp).clickable(onClick = on).padding(start = 16.dp, end = if (check != null) 4.dp else 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(24.dp), tint = iconTint ?: c.icon)
        Spacer(Modifier.width(12.dp))
        Text(stringResource(label), Modifier.weight(1f), color = c.fg, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (badge != null) { Spacer(Modifier.width(12.dp)); Text(badge, color = c.mute, fontSize = 14.sp) }
        if (check != null) Box(Modifier.width(48.dp), contentAlignment = Alignment.Center) {
            Box(Modifier.size(18.dp).clip(RoundedCornerShape(4.dp)).background(if (check) c.tint else Color.Transparent)
                .border(2.dp, if (check) c.tint else c.mute, RoundedCornerShape(4.dp)), contentAlignment = Alignment.Center) {
                if (check) Icon(BrIcons.Check, null, Modifier.size(14.dp), tint = Color.White)
            }
        }
    }
}

@Composable
private fun MDiv() { HorizontalDivider(Modifier.padding(horizontal = 16.dp, vertical = 5.dp), thickness = 0.5.dp, color = LocalBr.current.line) }

/* ======================= גיליונות: מה להוריד · פרטי האתר · גודל הטקסט ======================= */

@Composable
private fun SheetHead(title: String, sub: String?, lead: (@Composable () -> Unit)? = null, ltrTitle: Boolean = false, close: () -> Unit) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        if (lead != null) { lead(); Spacer(Modifier.width(12.dp)) }
        Column(Modifier.weight(1f)) {
            Text(title, color = c.fg, fontSize = 20.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis,
                style = TextStyle(textDirection = if (ltrTitle) TextDirection.Ltr else TextDirection.Content))
            if (!sub.isNullOrEmpty()) Text(sub, color = c.mute, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        CloseCircle(close)
    }
}

/**
 * 26/10/2026 (בקשת המשתמש: "כמו ב־IDM — בחירת איכויות, בדיוק מה הקובץ, הסוג והמשקל, בלי פרסומות"): בראש הרשימה
 * הסרטון הראשי (BrowserActivity.mainOf — הדף או הזרם, מה שהצליח) כשורה לכל איכות: הרזולוציה, הקודקים והמשקל;
 * "שמע" — רק קול; ולהוריד ולתרגם ב־Studio. כל מה שהנגן ביקש בדרך (זרמים, קטעים) — מקופל תחת "קבצים נוספים".
 * בחירה = ההורדה מתחילה מיד (menuPick), בלי מסך נוסף
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PickSheet(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val ctx = LocalContext.current
    var tick by remember { mutableIntStateOf(0) }
    LaunchedEffect(t.id) { a.prefetch(t); while (true) { delay(700); tick++ } }
    @Suppress("UNUSED_VARIABLE") val tk = tick
    val m = a.mainOf(t)
    val ps = a.picks(t)
    // מה שלא הסרטון הראשי: בלי המועמד שנבחר, ובלי הדף כשהוא לא נקרא (נכשל) — אותו סרטון שכבר מוצג
    val extra = ps.filter { p -> p.url != m.p?.url && !(p.page && m.info != null) && !(p.page && io.github.yishaiguedj1.snowball.dm.DmPre.state(p.url) == 3) }
    var more by remember { mutableStateOf(false) }
    val showRaw = m.st == 0 || m.st == 3
    ModalBottomSheet(onDismissRequest = { a.pick = false }, containerColor = c.screen) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            SheetHead(stringResource(R.string.brPick), BrStore.hostOf(t.url), close = { a.pick = false })
            Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 24.dp).fillMaxWidth().glass(c, RoundedCornerShape(16.dp)).padding(10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(112.dp, 63.dp).clip(RoundedCornerShape(8.dp)).background(Brush.linearGradient(listOf(Color(0xFF3A3A3C), Color(0xFF1C1C1E)))),
                    contentAlignment = Alignment.Center) {
                    t.thumb?.let { Image(it.asImageBitmap(), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop) }
                        ?: Icon(BrIcons.Video, null, Modifier.size(26.dp), tint = Color.White.copy(alpha = 0.85f))
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(t.title.ifEmpty { BrStore.hostOf(t.url) }, color = c.fg, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 19.sp)
                    val d = m.info?.optInt("d") ?: 0
                    Text(if (d > 0) "%d:%02d".format(d / 60, d % 60) else BrStore.hostOf(t.url), color = c.mute, fontSize = 13.sp)
                }
            }
            if (m.info != null) {
                val (vs, au) = remember(m.info.toString()) { io.github.yishaiguedj1.snowball.dm.DmPre.quals(ctx, m.info) }
                @Composable fun SizeDl(sz: Long) = Row(verticalAlignment = Alignment.CenterVertically) {
                    if (sz > 0) Text(io.github.yishaiguedj1.snowball.dm.DmFmt.size(ctx, sz), color = c.mute, fontSize = 15.sp, modifier = Modifier.padding(end = 10.dp))
                    Icon(BrIcons.Dl, null, Modifier.size(22.dp), tint = c.tint)
                }
                if (vs.isNotEmpty()) Group(stringResource(R.string.dmMenuVideo)) {
                    vs.forEachIndexed { i, q ->
                        if (i > 0) Sep()
                        IRow(q.t, q.f.ifEmpty { null }, lead = { Tile(BrIcons.Video, Red) }, chevron = false, ltrSub = true, trailing = { SizeDl(q.sz) }) { a.menuPick(t, q.k) }
                    }
                }
                if (au != null) Group(stringResource(R.string.dmMenuAudio)) {
                    IRow(au.t, au.f.ifEmpty { null }, lead = { Tile(BrIcons.Headphones, Color(0xFFFF9500)) }, chevron = false, ltrSub = true, trailing = { SizeDl(au.sz) }) { a.menuPick(t, au.k) }
                }
                if (vs.isNotEmpty() && io.github.yishaiguedj1.snowball.AppRoute.studioInstalled(ctx)) Group {
                    IRow(stringResource(R.string.dmDlTr), color = Red, chevron = false) { a.menuPick(t, "t" + vs[0].k) }
                }
                // 02/11/2026 (המשתמש לא מצא "רק קטע"): הגיליון המלא של מנהל ההורדות — קטע, המרה, עד גודל, פרקים, פרטי
                m.p?.let { mp -> Group { IRow(stringResource(R.string.brMoreOpts), color = Red, chevron = true) { a.download(mp) } } }
            } else if (m.st == 1) Group {
                Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
                    CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = c.mute)
                    Spacer(Modifier.width(10.dp))
                    Text(stringResource(R.string.brPreparing), color = c.mute, fontSize = 15.sp)
                }
            }
            if (extra.isNotEmpty()) {
                val open = showRaw || more
                if (!showRaw) Group {
                    IRow(stringResource(R.string.brMoreFiles, extra.size), chevron = false,
                        trailing = { Icon(BrIcons.Down, null, Modifier.size(22.dp).rotate(if (more) 180f else 0f), tint = c.mute) }) { more = !more }
                }
                if (open) Group(if (showRaw) stringResource(R.string.brFoundInPage) else null) {
                    extra.forEachIndexed { i, p ->
                        if (i > 0) Sep()
                        IRow(stringResource(p.label), p.host, lead = { Tile(BrIcons.Video, if (p.page) Red else Color(0xFF007AFF)) }, chevron = false, ltrSub = true,
                            trailing = { Icon(BrIcons.Dl, null, Modifier.size(22.dp), tint = c.tint) }) { a.download(p) }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun InfoSheet(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val secure = t.url.startsWith("https://")
    var ask by remember { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = { a.info = false }, containerColor = c.screen) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            SheetHead(BrStore.hostOf(t.url), t.title, lead = { Fav(a, t.url, 40.dp, 10.dp, t.icon) }, ltrTitle = true, close = { a.info = false })
            Group {
                IRow(stringResource(if (secure) R.string.brSecure else R.string.brNotSecureShort), stringResource(if (secure) R.string.brSecureSub else R.string.brNotSecure),
                    lead = { Tile(if (secure) BrIcons.Lock else BrIcons.Warn, if (secure) Green else Color(0xFFFF3B30)) }, chevron = false)
            }
            // התעודה (לפי ת־עיצוב של "החיבור מאובטח" במחשב): למי, מי הנפיק, עד מתי — WebView נותן רק של המסגרת הראשית
            val cert = remember(t.url, t.progress) { if (secure) a.cert(t) else null }
            if (cert != null) Group(stringResource(R.string.brCert)) {
                IRow(stringResource(R.string.brCertTo), cert.first, chevron = false, ltrSub = true)
                Sep()
                IRow(stringResource(R.string.brCertBy), cert.second, chevron = false, ltrSub = true)
                if (cert.third > 0) { Sep(); IRow(stringResource(R.string.brCertUntil), java.text.DateFormat.getDateInstance().format(java.util.Date(cert.third)), chevron = false) }
            }
            @Suppress("UNUSED_VARIABLE") val rv = a.sitesRev
            val host = BrStore.hostOf(t.url)
            // חסימת הפרסומות (05/12/2026, הרשימה הלבנה): בכל הדפדפן, באתר הזה, בדף הזה — כל מתג דולק = חוסמים
            if (host.isNotEmpty()) {
                val siteOk = a.siteAllowed(t)
                val pageOk = !siteOk && a.pageAllowed(t)
                Group(stringResource(R.string.brShield), footer = when {
                    !a.shield -> stringResource(R.string.brShieldOffFoot)
                    siteOk -> stringResource(R.string.brAllowSiteFoot)
                    pageOk -> stringResource(R.string.brAllowPageFoot)
                    else -> stringResource(R.string.brShieldSiteOn, t.blocked)
                }) {
                    IRow(stringResource(R.string.brBlockAll), lead = { Tile(BrIcons.Shield, Color(0xFFFF9500)) }, chevron = false,
                        trailing = { IosSwitch(a.shield) { a.pickShield(it) } })
                    if (a.shield) {
                        Sep()
                        IRow(stringResource(R.string.brBlockSite), host, chevron = false, ltrSub = true, trailing = { IosSwitch(!siteOk) { a.setSiteBlock(t, it) } })
                        if (!siteOk) {
                            Sep()
                            IRow(stringResource(R.string.brBlockPage), chevron = false, trailing = { IosSwitch(!pageOk) { a.setPageBlock(t, it) } })
                        }
                    }
                }
            }
            if (!t.private) Group(footer = if (!a.siteJs(t)) stringResource(R.string.brSiteJsOff) else null) {
                IRow(stringResource(R.string.brSiteJs), lead = { Tile(BrIcons.Code, Color(0xFFFF9F0A)) }, chevron = false,
                    trailing = { IosSwitch(a.siteJs(t)) { a.setSiteJs(t, it) } })
                Sep()
                IRow(stringResource(R.string.brSiteMute), lead = { Tile(BrIcons.VolumeOff, Color(0xFFFF2D55)) }, chevron = false,
                    trailing = { IosSwitch(a.muted(t)) { a.setSiteMute(t, it) } })
            }
            if (!t.private) Group {
                IRow(stringResource(R.string.brSiteSettings), lead = { Tile(BrIcons.Tune, Color(0xFF5856D6)) }) {
                    a.info = false; a.siteHost = host; a.screen = BrowserActivity.Screen.SITE
                }
            }
            Group {
                IRow(stringResource(R.string.brCopyLink), lead = { Tile(BrIcons.Copy, Color(0xFF8E8E93)) }, chevron = false) { a.copyLink(); a.info = false }
                Sep()
                IRow(stringResource(R.string.brShare), lead = { Tile(BrIcons.Share, Color(0xFF007AFF)) }, chevron = false) { a.info = false; a.share() }
            }
            Group { IRow(stringResource(R.string.brSiteClear), color = Color(0xFFFF3B30), chevron = false) { ask = true } }
        }
    }
    if (ask) AlertDialog(onDismissRequest = { ask = false }, text = { Text(stringResource(R.string.brSiteClearQ, BrStore.hostOf(t.url))) },
        confirmButton = { TextButton({ ask = false; a.clearSite(t) }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) } },
        dismissButton = { TextButton({ ask = false }) { Text(stringResource(R.string.brCancel)) } })
}

private val ZOOMS = listOf(50, 67, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ZoomSheet(a: BrowserActivity) {
    val c = LocalBr.current
    ModalBottomSheet(onDismissRequest = { a.zoomSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 20.dp)) {
            SheetHead(stringResource(R.string.brTextSize), null, close = { a.zoomSheet = false })
            Row(Modifier.padding(horizontal = 16.dp).fillMaxWidth().glass(c, RoundedCornerShape(16.dp)).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                val down = ZOOMS.lastOrNull { it < a.zoom }; val up = ZOOMS.firstOrNull { it > a.zoom }
                ZoomBtn("A", 15, stringResource(R.string.brSmaller), down != null) { down?.let { a.pickZoom(it) } }
                Text("${a.zoom}%", Modifier.weight(1f), color = c.fg, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
                ZoomBtn("A", 24, stringResource(R.string.brBigger), up != null) { up?.let { a.pickZoom(it) } }
            }
            if (a.zoom != 100) Text(stringResource(R.string.brReset), Modifier.align(Alignment.CenterHorizontally).padding(top = 14.dp).clickable { a.pickZoom(100) },
                color = c.tint, fontSize = 17.sp)
        }
    }
}

@Composable
private fun ZoomBtn(label: String, size: Int, desc: String, enabled: Boolean, on: () -> Unit) {
    val c = LocalBr.current
    Box(Modifier.size(56.dp, 44.dp).clip(RoundedCornerShape(10.dp)).background(c.fill).clickable(enabled = enabled, onClick = on), contentAlignment = Alignment.Center) {
        Text(label, color = if (enabled) c.tint else c.dis, fontSize = size.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun PermDialog(p: BrowserActivity.PermAsk) {
    val what = when (p.kind) { 1 -> R.string.brPermCam; 2 -> R.string.brPermMic; 3 -> R.string.brPermCamMic; else -> R.string.brPermLoc }
    AlertDialog(
        onDismissRequest = { p.go(false) },
        text = { Text(stringResource(what, p.host)) },
        confirmButton = { TextButton({ p.go(true) }) { Text(stringResource(R.string.brAllow)) } },
        dismissButton = { TextButton({ p.go(false) }) { Text(stringResource(R.string.brDeny)) } }
    )
}

@Composable
private fun ClearDialog(a: BrowserActivity) {
    AlertDialog(onDismissRequest = { a.clearAsk = false }, title = { Text(stringResource(R.string.brClearData)) }, text = { Text(stringResource(R.string.brClearQ)) },
        confirmButton = { TextButton({ a.clearData(); a.clearAsk = false }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) } },
        dismissButton = { TextButton({ a.clearAsk = false }) { Text(stringResource(R.string.brCancel)) } })
}

/* ======================= מסך הכרטיסיות — לפי ת־עיצוב לאנדרואיד ======================= */

/** הסרגל: "+" (זכוכית אדומה, 40dp) · מעבר רגיל/פרטי באמצע · ⋮; תיבת "חיפוש בכרטיסיות"; ושתי עמודות של כרטיסים */
@Composable
private fun Switcher(a: BrowserActivity) {
    val c = LocalBr.current
    var more by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf(false) }
    var q by remember(a.swPrivate) { mutableStateOf("") }
    val all = a.tabs.filter { it.private == a.swPrivate }
    val list = q.trim().lowercase().let { s -> if (s.isEmpty()) all else all.filter { it.title.lowercase().contains(s) || it.url.lowercase().contains(s) } }
    Column(Modifier.fillMaxSize().ambient(c).statusBarsPadding()) {
        Box(Modifier.fillMaxWidth().height(56.dp)) {
            Box(Modifier.align(Alignment.CenterStart).padding(start = 16.dp).size(40.dp).redGlass(RoundedCornerShape(12.dp))
                .clickable { a.screen = BrowserActivity.Screen.PAGE; a.newTab("", private = a.swPrivate) }, contentAlignment = Alignment.Center) {
                Icon(BrIcons.CPlus, stringResource(R.string.brNewTab), Modifier.size(24.dp), tint = Color.White)
            }
            if (a.privOk) Row(Modifier.align(Alignment.Center).height(48.dp).glass(c, RoundedCornerShape(16.dp), c.fill).padding(horizontal = 2.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                PaneBtn(!a.swPrivate, stringResource(R.string.brRegularTabs), { a.swPrivate = false }) {
                    val n = a.tabs.count { !it.private }
                    Box(Modifier.size(18.dp).border(2.dp, c.fg, RoundedCornerShape(4.dp)), contentAlignment = Alignment.Center) {
                        Text(if (n > 99) ":D" else "$n", color = c.fg, fontSize = if (n > 9) 9.sp else 11.sp, fontWeight = FontWeight.Bold, lineHeight = 12.sp)
                    }
                }
                PaneBtn(a.swPrivate, stringResource(R.string.brPrivateTabs), { a.swPrivate = true }) { Icon(BrIcons.CIncognito, null, Modifier.size(24.dp), tint = c.fg) }
            }
            Box(Modifier.align(Alignment.CenterEnd).padding(end = 8.dp)) {
                IBtn(BrIcons.More, stringResource(R.string.brMenuTabs)) { more = true }
                DropdownMenu(more, { more = false }, shape = RoundedCornerShape(24.dp)) {
                    DropdownMenuItem({ Text(stringResource(R.string.brNewTab)) }, { more = false; a.screen = BrowserActivity.Screen.PAGE; a.newTab("") }, leadingIcon = { Icon(BrIcons.CNewTab, null) })
                    if (a.privOk) DropdownMenuItem({ Text(stringResource(R.string.brNewPrivate)) }, { more = false; a.screen = BrowserActivity.Screen.PAGE; a.newTab("", private = true) },
                        leadingIcon = { Icon(BrIcons.CIncognito, null) })
                    if (!a.swPrivate && a.closed.isNotEmpty()) DropdownMenuItem({ Text(stringResource(R.string.brReopen)) }, { more = false; a.reopen() },
                        leadingIcon = { Icon(BrIcons.CHistory, null) })
                    DropdownMenuItem({ Text(stringResource(if (a.swPrivate) R.string.brCloseAllPriv else R.string.brCloseAll)) }, { more = false; ask = true },
                        enabled = all.isNotEmpty(), leadingIcon = { Icon(BrIcons.CClose, null) })
                    if (!a.swPrivate) DropdownMenuItem({ Text(stringResource(R.string.brGroupSave)) }, { more = false; a.screen = BrowserActivity.Screen.GROUPS },
                        enabled = all.any { it.url.startsWith("http") }, leadingIcon = { Icon(BrIcons.Tab, null) })
                    DropdownMenuItem({ Text(stringResource(R.string.brTasks)) }, { more = false; a.screen = BrowserActivity.Screen.TASKS }, leadingIcon = { Icon(BrIcons.Memory, null) })
                    if (!a.swPrivate) DropdownMenuItem({ Text(stringResource(R.string.brQuick)) }, { more = false; a.quickAsk = true }, leadingIcon = { Icon(BrIcons.CDelete, null) })
                    if (!a.swPrivate) DropdownMenuItem({ Text(stringResource(R.string.brClearData)) }, { more = false; a.clearAsk = true }, leadingIcon = { Icon(BrIcons.CDelete, null) })
                    DropdownMenuItem({ Text(stringResource(R.string.brSettings)) }, { more = false; a.screen = BrowserActivity.Screen.SETTINGS }, leadingIcon = { Icon(BrIcons.CSettings, null) })
                }
            }
        }
        Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth().height(40.dp).glass(c, RoundedCornerShape(20.dp), c.fill).padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically) {
            BasicTextField(q, { q = it }, Modifier.weight(1f), singleLine = true, textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Content),
                cursorBrush = SolidColor(c.tint), decorationBox = { inner ->
                    Box { if (q.isEmpty()) Text(stringResource(if (a.swPrivate) R.string.brSearchTabsPriv else R.string.brSearchTabs), color = c.mute, fontSize = 16.sp, maxLines = 1); inner() }
                })
            if (q.isNotEmpty()) Box(Modifier.size(28.dp).clip(CircleShape).clickable { q = "" }, contentAlignment = Alignment.Center) {
                Icon(BrIcons.CClose, stringResource(R.string.brClear), Modifier.size(18.dp), tint = c.mute)
            }
        }
        if (list.isEmpty()) {
            Box(Modifier.weight(1f).fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                Text(stringResource(if (a.swPrivate) R.string.brPrivateNone else R.string.brNoTabs), color = c.mute, fontSize = 18.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center)
            }
        } else LazyVerticalGrid(if (BrPro.desk(a.desk, LocalConfiguration.current.screenWidthDp)) GridCells.Adaptive(200.dp) else GridCells.Fixed(2), Modifier.weight(1f).fillMaxWidth(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            items(list, key = { it.id }) { t -> TabCard(a, t) }
        }
        Spacer(Modifier.navigationBarsPadding())
    }
    if (ask) AlertDialog(onDismissRequest = { ask = false },
        title = { Text(stringResource(if (a.swPrivate) R.string.brCloseAllPrivQ else R.string.brCloseAllQ)) },
        confirmButton = { TextButton({ ask = false; a.closeAll(a.swPrivate); if (a.swPrivate) a.swPrivate = false }) {
            Text(stringResource(if (a.swPrivate) R.string.brCloseAllPriv else R.string.brCloseAll), color = Color(0xFFFF3B30)) } },
        dismissButton = { TextButton({ ask = false }) { Text(stringResource(R.string.brCancel)) } })
}

/** כפתור במעבר רגיל/פרטי: 40dp, הנבחר — כרטיס זכוכית בהיר שמחליק אליו */
@Composable
private fun PaneBtn(on: Boolean, desc: String, click: () -> Unit, content: @Composable () -> Unit) {
    val c = LocalBr.current
    Box(Modifier.size(40.dp).then(if (on) Modifier.glass(c, RoundedCornerShape(12.dp), if (c.dark) Color(0xCC48484A) else Color(0xF2FFFFFF)) else Modifier.clip(RoundedCornerShape(12.dp)))
        .clickable(onClickLabel = desc, onClick = click), contentAlignment = Alignment.Center) { content() }
}

/** כרטיס של Chrome: רדיוס 24, כותרת של 40dp (סמל 18dp · שם 14sp · ✕), התמונה ברדיוס 12/20 בפנים; הנוכחי — מלא בצבע הפעולה */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TabCard(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val on = t === a.cur
    val shape = RoundedCornerShape(24.dp)
    val fg = if (on) Color.White else c.fg
    var menu by remember { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().height(232.dp)
            .then(if (on) Modifier.clip(shape).background(c.tint) else Modifier.glass(c, shape))
            .combinedClickable(onLongClick = { menu = true }) { a.select(t); a.screen = BrowserActivity.Screen.PAGE }
    ) {
        Row(Modifier.fillMaxWidth().height(40.dp).padding(start = 11.dp), verticalAlignment = Alignment.CenterVertically) {
            if (t.url.startsWith("http")) Fav(a, t.url, 18.dp, 4.dp, t.icon) else Icon(BrIcons.CGlobe, null, Modifier.size(18.dp), tint = fg)
            if (t.pinned) { Spacer(Modifier.width(4.dp)); Icon(BrIcons.Pin, stringResource(R.string.brPin), Modifier.size(14.dp), tint = if (on) Color.White else c.tint) }
            Spacer(Modifier.width(9.dp))
            Text(t.title.ifEmpty { if (t.url.startsWith("http")) BrStore.hostOf(t.url) else stringResource(R.string.brNewTab) },
                Modifier.weight(1f), color = fg, fontSize = 14.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Box(Modifier.size(44.dp).clip(CircleShape).clickable { a.close(t) }, contentAlignment = Alignment.Center) {
                Icon(BrIcons.CClose, stringResource(R.string.brCloseTab), Modifier.size(18.dp), tint = if (on) Color.White else c.mute)
            }
        }
        Box(Modifier.fillMaxSize().padding(start = 4.dp, end = 4.dp, bottom = 4.dp)
            .clip(RoundedCornerShape(topStart = 12.dp, topEnd = 12.dp, bottomStart = 20.dp, bottomEnd = 20.dp))
            .background(if (t.private) Color(0xFF202124) else if (c.dark) Color(0xFF1C1C1E) else Color.White)) {
            t.thumb?.let { Image(it.asImageBitmap(), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, alignment = Alignment.TopCenter) }
        }
        // תפריט הכרטיסייה (לחיצה ארוכה, לפי ת־עיצוב של התפריט על לשונית במחשב)
        DropdownMenu(menu, { menu = false }, shape = RoundedCornerShape(24.dp)) {
            if (!t.private) DropdownMenuItem({ Text(stringResource(if (t.pinned) R.string.brUnpin else R.string.brPin)) }, { menu = false; a.togglePin(t) },
                leadingIcon = { Icon(BrIcons.Pin, null) })
            DropdownMenuItem({ Text(stringResource(R.string.brDuplicate)) }, { menu = false; a.duplicate(t) }, leadingIcon = { Icon(BrIcons.Copy, null) })
            // 13: לצד הכרטיסייה הפעילה, במסך מפוצל
            if (t !== a.cur && t.private == (a.cur?.private == true) && t.url.startsWith("http"))
                DropdownMenuItem({ Text(stringResource(R.string.brSplitWith)) }, { menu = false; a.startSplit(t) }, leadingIcon = { Icon(BrIcons.Split, null) })
            DropdownMenuItem({ Text(stringResource(R.string.brCloseOthers)) }, { menu = false; a.closeOthers(t) },
                enabled = a.tabs.any { it !== t && it.private == t.private && !it.pinned }, leadingIcon = { Icon(BrIcons.CClose, null) })
            DropdownMenuItem({ Text(stringResource(R.string.brCloseTab)) }, { menu = false; a.close(t) }, leadingIcon = { Icon(BrIcons.CDelete, null) })
        }
    }
}

/* ======================= היסטוריה — לפי ת־עיצוב ======================= */

@Composable
private fun HistoryScreen(a: BrowserActivity) {
    val c = LocalBr.current
    var q by remember { mutableStateOf("") }
    var rev by remember { mutableIntStateOf(0) }
    // 34 לפי נושאים, 33 תוצאות מתוך הטקסט של הדפים
    var byTopic by remember { mutableStateOf(false) }
    var hits by remember { mutableStateOf<List<BrRead.Hit>>(emptyList()) }
    val open = remember { mutableStateListOf<String>() }
    val today = stringResource(R.string.brToday); val yday = stringResource(R.string.brYesterday)
    val days = remember(q, rev, a.markRev) {
        val t = q.trim().lowercase()
        val list = BrStore.history.asReversed().filter { t.isEmpty() || it.title.lowercase().contains(t) || it.url.lowercase().contains(t) }.take(500)
        list.groupBy { java.util.Calendar.getInstance().apply { timeInMillis = it.at }.let { k -> k.get(java.util.Calendar.YEAR) * 1000 + k.get(java.util.Calendar.DAY_OF_YEAR) } }.values.toList()
    }
    val topics = remember(byTopic, rev, a.markRev) {
        if (!byTopic) emptyList() else {
            val from = System.currentTimeMillis() - 30L * DateUtils.DAY_IN_MILLIS
            BrRead.topics(BrStore.history.asReversed().asSequence().filter { it.at >= from }.take(1500).toList())
        }
    }
    LaunchedEffect(q, a.indexOn, rev) {
        hits = emptyList()
        if (a.indexOn && q.trim().length >= 2) { delay(250); a.searchDocs(q) { hits = it.take(20) } }
    }
    val ctx = LocalContext.current
    val row = @Composable { v: BrVisit, sub: String? ->
        IRow(v.title.ifEmpty { v.url }, sub ?: BrStore.hostOf(v.url), lead = {
            Box(Modifier.size(36.dp).glass(c, CircleShape, if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) { Fav(a, v.url, 16.dp, 8.dp) }
        }, chevron = false, ltrSub = sub == null, trailing = {
            Box(Modifier.size(40.dp).clip(CircleShape).clickable { BrStore.removeVisit(v); rev++; a.markRev++ }, contentAlignment = Alignment.Center) {
                Icon(BrIcons.CClose, stringResource(R.string.brDelete), Modifier.size(20.dp), tint = c.mute)
            }
        }) { a.screen = BrowserActivity.Screen.PAGE; a.go(v.url) }
    }
    SubPage(stringResource(R.string.brHistory), done = true, onDone = { a.screen = BrowserActivity.Screen.PAGE }) {
        item { SearchField(stringResource(R.string.brSearchHistory), q) { q = it } }
        item {
            Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.brClearData) + "…", Modifier.clip(RoundedCornerShape(12.dp)).clickable { a.clearAsk = true }.padding(horizontal = 16.dp, vertical = 12.dp),
                    color = c.tint, fontSize = 16.sp, fontWeight = FontWeight.Medium)
                Spacer(Modifier.weight(1f))
                if (q.isEmpty()) listOf(false to R.string.brByTime, true to R.string.brByTopic).forEach { (v, l) ->
                    val on = byTopic == v
                    Text(stringResource(l), Modifier.padding(start = 6.dp).clip(RoundedCornerShape(16.dp)).background(if (on) c.tint.copy(alpha = 0.16f) else Color.Transparent)
                        .clickable { byTopic = v }.padding(horizontal = 12.dp, vertical = 7.dp), color = if (on) c.tint else c.fg, fontSize = 15.sp, fontWeight = if (on) FontWeight.SemiBold else null)
                }
            }
        }
        if (hits.isNotEmpty()) item {
            Group(stringResource(R.string.brInPages)) {
                hits.forEachIndexed { i, h ->
                    if (i > 0) Sep()
                    row(BrVisit(h.doc.url, h.doc.title, h.doc.at), h.snip)
                }
            }
        }
        if (byTopic && q.isEmpty()) {
            if (topics.isEmpty()) item { Empty(R.string.brHistoryEmpty) }
            topics.forEach { tp ->
                item {
                    val name = tp.name.ifEmpty { stringResource(R.string.brTopicOther) }.replaceFirstChar { it.uppercase() }
                    val all = tp.name in open
                    Group("$name · ${tp.visits.size}") {
                        (if (all) tp.visits.take(200) else tp.visits.take(4)).forEachIndexed { i, v -> if (i > 0) Sep(); row(v, null) }
                        if (!all && tp.visits.size > 4) { Sep(); IRow(stringResource(R.string.brShowAll, tp.visits.size), color = c.tint, chevron = false) { open.add(tp.name) } }
                    }
                }
            }
        } else {
            if (days.isEmpty() && hits.isEmpty()) item { Empty(R.string.brHistoryEmpty) }
            days.forEach { day ->
                item {
                    val at = day[0].at
                    val date = DateUtils.formatDateTime(ctx, at, DateUtils.FORMAT_SHOW_WEEKDAY or DateUtils.FORMAT_ABBREV_WEEKDAY or DateUtils.FORMAT_ABBREV_MONTH or DateUtils.FORMAT_SHOW_YEAR)
                    val label = when {
                        DateUtils.isToday(at) -> "$today - $date"
                        DateUtils.isToday(at + DateUtils.DAY_IN_MILLIS) -> "$yday - $date"
                        else -> date
                    }
                    Group(label) { day.forEachIndexed { i, v -> if (i > 0) Sep(); row(v, null) } }
                }
            }
        }
        item {
            Group(footer = stringResource(R.string.brIndexFoot)) {
                IRow(stringResource(R.string.brIndex), lead = { Tile(BrIcons.CSearch, c.icon) }, chevron = false, trailing = { IosSwitch(a.indexOn) { a.pickIndex(it) } })
            }
        }
    }
}

@Composable
private fun Empty(text: Int) {
    val c = LocalBr.current
    Box(Modifier.fillMaxWidth().padding(48.dp), contentAlignment = Alignment.Center) { Text(stringResource(text), color = c.mute, fontSize = 18.sp, fontWeight = FontWeight.Medium, textAlign = TextAlign.Center) }
}

/* ======================= סימניות — לפי ת־עיצוב ======================= */

@Composable
private fun folderTitle(path: String): String = when (path) {
    "" -> stringResource(R.string.brBookmarks)
    "m" -> stringResource(R.string.brMarksMobile)
    "b" -> stringResource(R.string.brMarksBar)
    "o" -> stringResource(R.string.brMarksOther)
    "i" -> stringResource(R.string.brImportedMarks)
    else -> BrSync.folderName(path).ifEmpty { "—" }
}

// העץ של Chrome: בשורש — נייד / סרגל / אחרות, ובכל תיקייה — התיקיות והסימניות בסדר של Chrome (BrSync.entries). חיפוש — בכל הסימניות
@Composable
private fun MarksScreen(a: BrowserActivity) {
    val c = LocalBr.current
    var q by remember { mutableStateOf("") }
    var rev by remember { mutableIntStateOf(0) }
    val all = remember(rev, a.markRev) { BrStore.marks.toList() }
    val path = a.markPath
    val t = q.trim().lowercase()
    val dirs = remember(rev, a.markRev) { if (BrChrome.on && BrChrome.marksOn) BrChrome.dirs else emptyList() }
    val items: List<Any> = when {
        t.isNotEmpty() -> all.filter { it.title.lowercase().contains(t) || it.url.lowercase().contains(t) }
        path.isEmpty() -> BrSync.roots(all, dirs)
        else -> BrSync.entries(all, path, dirs)
    }
    SubPage(folderTitle(path), back = if (path.isNotEmpty()) folderTitle(BrSync.parent(path)) else null, onBack = { a.markPath = BrSync.parent(path) },
        done = true, onDone = { a.markPath = ""; a.screen = BrowserActivity.Screen.PAGE }) {
        item { SearchField(stringResource(R.string.brSearchMarks), q) { q = it } }
        if (items.isEmpty()) item { Empty(R.string.brMarksEmpty) }
        else item {
            Group {
                items.forEachIndexed { i, e ->
                    if (i > 0) Sep()
                    if (e is String) IRow(folderTitle(e), lead = { Icon(BrIcons.Folder, null, Modifier.size(24.dp), tint = c.icon) }, value = "${BrSync.count(all, e)}") { a.markPath = e }
                    else if (e is BrMark) {
                        val m = e
                        var open by remember { mutableStateOf(false) }
                        IRow(m.title.ifEmpty { m.url }, BrStore.hostOf(m.url), lead = {
                            Box(Modifier.size(48.dp).glass(c, RoundedCornerShape(12.dp), if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) { Fav(a, m.url, 24.dp, 6.dp) }
                        }, chevron = false, ltrSub = true, trailing = {
                            Box {
                                IBtn(BrIcons.More, stringResource(R.string.brMenu), size = 40.dp, tint = c.mute) { open = true }
                                DropdownMenu(open, { open = false }, shape = RoundedCornerShape(16.dp)) {
                                    DropdownMenuItem({ Text(stringResource(R.string.brNewTab)) }, { open = false; a.markPath = ""; a.screen = BrowserActivity.Screen.PAGE; a.newTab(m.url) },
                                        leadingIcon = { Icon(BrIcons.CNewTab, null) })
                                    DropdownMenuItem({ Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) }, { open = false; BrStore.removeMark(m); rev++; a.markRev++ },
                                        leadingIcon = { Icon(BrIcons.CDelete, null, tint = Color(0xFFFF3B30)) })
                                }
                            }
                        }) { a.markPath = ""; a.screen = BrowserActivity.Screen.PAGE; a.go(m.url) }
                    }
                }
            }
        }
    }
}

/* ======================= הגדרות — המבנה של Chrome ======================= */

@Composable
private fun SettingsScreen(a: BrowserActivity) {
    val c = LocalBr.current
    val eng = when (a.engine) { "ddg" -> "DuckDuckGo"; "bing" -> "Bing"; else -> "Google" }
    var q by remember { mutableStateOf("") }
    val g0 = stringResource(R.string.brCloudTitle)
    val g1 = stringResource(R.string.brSyncTitle); val g2 = stringResource(R.string.brImportTitle)
    @Suppress("UNUSED_VARIABLE") val crev = a.cloudRev
    val g0v = if (BrCloud.on) BrCloud.email else stringResource(R.string.brSyncOffShort)
    val gu = stringResource(R.string.brUsers)
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val guV = BrUsers.list(ctx).size.let { n -> if (n > 1) pluralStringResource(R.plurals.brUsersN, n, n) else stringResource(R.string.brUsersOne) }
    val s1 = stringResource(R.string.brSetEngine); val s2 = stringResource(R.string.brSetBar); val s3 = stringResource(R.string.brPrivacy)
    val s4 = stringResource(R.string.brSetDefault); val s5 = stringResource(R.string.brPwTitle)
    val barV = stringResource(if (a.barBottom) R.string.brBarBottom else R.string.brBarTop)
    val defV = if (a.isDefault) stringResource(R.string.brYes) else stringResource(R.string.brSetDefaultAsk)
    val pwV = pwValue(a)
    val t1 = stringResource(R.string.brSetHome); val t2 = stringResource(R.string.brSetBubble); val t3 = stringResource(R.string.brVideoTitle)
    val t4 = stringResource(R.string.brSites); val t5 = stringResource(R.string.brDownloads); val t6 = stringResource(R.string.brAboutApp); val t7 = stringResource(R.string.brEngine)
    val bgV = if (a.bgPlay) stringResource(R.string.brBgShort) else null
    val t8 = stringResource(R.string.brLab)
    val w1 = stringResource(R.string.brToolbar); val w2 = stringResource(R.string.brNtpSet); val w3 = stringResource(R.string.brGestures)
    val w4 = stringResource(R.string.brPerf); val w5 = stringResource(R.string.brKeys)
    val w9v = if (io.github.yishaiguedj1.snowball.upd.Upd.available(ctx)) stringResource(R.string.updAvailable) else null
    val w6 = stringResource(R.string.brScripts); val w7 = stringResource(R.string.brWatches); val w8 = stringResource(R.string.brMacros)
    val perfV = stringResource(listOf(R.string.brSaverOff, R.string.brSaverMid, R.string.brSaverMax)[a.saver.coerceIn(0, 2)])
    SubPage(stringResource(R.string.brSettings), done = true, onDone = { a.screen = BrowserActivity.Screen.PAGE }) {
        item { SearchField(stringResource(R.string.brSearchSettings), q) { q = it } }
        // חיפוש בהגדרות: מסנן את השורות לפי השם
        fun show(s: String) = q.isBlank() || s.contains(q.trim(), ignoreCase = true)
        if (q.isBlank() && a.lastImport.isEmpty() && BrStore.marks.none { it.imp }) item {
            Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(16.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).redGlass(RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) { Icon(BrIcons.CStarOn, null, Modifier.size(26.dp), tint = Color.White) }
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.brPromoTitle), color = c.fg, fontSize = 16.sp, fontWeight = FontWeight.Medium)
                    Text(stringResource(R.string.brPromoSub), color = c.mute, fontSize = 14.sp, lineHeight = 20.sp)
                }
                Spacer(Modifier.width(8.dp))
                Box(Modifier.height(36.dp).redGlass(RoundedCornerShape(18.dp)).clickable { a.screen = BrowserActivity.Screen.IMPORT }.padding(horizontal = 16.dp),
                    contentAlignment = Alignment.Center) { Text(stringResource(R.string.brImportBtn), color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Medium) }
            }
        }
        if (show(g0) || show(gu) || show(g1) || show(g2)) item {
            Group(stringResource(R.string.brYouAndGoogle)) {
                // הסנכרון בענן — בראש, כמו "סנכרון" ב־Chrome; הגשר ל־Chrome במחשב — מתחתיו
                if (show(g0)) IRow(g0, lead = { Avatar(BrCloud.name, BrCloud.email, BrCloud.on, 28.dp) }, value = g0v) { a.screen = BrowserActivity.Screen.CLOUD }
                if (show(gu)) { Sep(); IRow(gu, lead = { Tile(BrIcons.CPeople, c.icon) }, value = guV) { a.screen = BrowserActivity.Screen.USERS } }
                if ((show(g0) || show(gu)) && (show(g1) || show(g2))) Sep()
                if (show(g1)) IRow(g1, lead = { Image(BrIcons.GoogleG, null, Modifier.size(24.dp)) }, value = syncValue(a)) { a.screen = BrowserActivity.Screen.CHROME }
                if (show(g1) && show(g2)) Sep()
                if (show(g2)) IRow(g2, lead = { Tile(BrIcons.CStarOn, c.icon) }) { a.screen = BrowserActivity.Screen.IMPORT }
            }
        }
        val basics = listOf<Pair<String, @Composable () -> Unit>>(
            s1 to { IRow(s1, value = eng) { a.screen = BrowserActivity.Screen.ENGINE } },
            s2 to { IRow(s2, value = barV) { a.screen = BrowserActivity.Screen.BARPOS } },
            s3 to { IRow(s3) { a.screen = BrowserActivity.Screen.PRIVACY } },
            s4 to { IRow(s4, value = defV) { if (!a.isDefault) a.makeDefault() } },
            s5 to { IRow(s5, value = pwV) { a.screen = BrowserActivity.Screen.PASSWORDS } },
            w1 to { IRow(w1) { a.screen = BrowserActivity.Screen.TOOLBAR } },
            w2 to { IRow(w2) { a.screen = BrowserActivity.Screen.NTPSET } },
        ).filter { show(it.first) }
        if (basics.isNotEmpty()) item { Group(stringResource(R.string.brBasics)) { basics.forEachIndexed { i, (_, row) -> if (i > 0) Sep(); row() } } }
        val adv = listOf<Pair<String, @Composable () -> Unit>>(
            t1 to { IRow(t1, chevron = false, trailing = { IosSwitch(a.homeBtn) { a.pickHomeBtn(it) } }) },
            t2 to { IRow(t2, chevron = false, trailing = { IosSwitch(a.bubble) { a.pickBubble(it) } }) },
            t3 to { IRow(t3, value = bgV) { a.screen = BrowserActivity.Screen.VIDEO } },
            t4 to { IRow(t4) { a.screen = BrowserActivity.Screen.SITES } },
            w4 to { IRow(w4, value = perfV) { a.screen = BrowserActivity.Screen.PERF } },
            w3 to { IRow(w3) { a.screen = BrowserActivity.Screen.GESTURES } },
            w5 to { IRow(w5) { a.screen = BrowserActivity.Screen.KEYS } },
            w6 to { IRow(w6, value = if (a.uscripts.isEmpty()) null else "${a.uscripts.count { it.on }}") { a.screen = BrowserActivity.Screen.SCRIPTS } },
            w7 to { IRow(w7, value = if (a.watches.isEmpty()) null else "${a.watches.size}") { a.screen = BrowserActivity.Screen.WATCHES } },
            w8 to { IRow(w8, value = if (a.macros.isEmpty()) null else "${a.macros.size}") { a.screen = BrowserActivity.Screen.MACROS } },
            t8 to { IRow(t8) { a.screen = BrowserActivity.Screen.LAB } },
            t5 to { IRow(t5, value = "Studio DM") { a.dlSettings() } },
            // 08/11/2026 (בקשת המשתמש: העדכון בשורה של הגרסה, ב"מתקדם"): נגיעה = מסך עדכון התוכנה (upd/UpdActivity);
            // "עדכון זמין" באדום מתחת לשם כשיש גרסה חדשה
            t6 to { IRow(t6, w9v?.let { a.version() + " · " + it }, value = a.version(), color = if (w9v != null) Color(0xFFFF3B30) else null) {
                io.github.yishaiguedj1.snowball.upd.Upd.open(ctx) } },
            // מנוע הדפדפן ועדכוני האבטחה של Chromium (מ־Google Play): הגרסה, וכשהוא מאחר — עדכון בנגיעה
            t7 to { IRow(t7, if (a.engineOld()) stringResource(R.string.brEngineOld) else null, value = a.engineVersion().substringBefore(' '),
                color = if (a.engineOld()) Color(0xFFFF3B30) else null, chevron = a.engineOld()) { if (a.engineOld()) a.updateEngine() } },
        ).filter { show(it.first) }
        if (adv.isNotEmpty()) item { Group(stringResource(R.string.brAdvanced)) { adv.forEachIndexed { i, (_, row) -> if (i > 0) Sep(); row() } } }
    }
}

@Composable
private fun pwValue(a: BrowserActivity): String = when (val b = a.fillBy) {
    null -> stringResource(R.string.brPwNoSupport)
    "" -> stringResource(R.string.brPwOff)
    else -> if (a.fillGoogle) "Google" else b
}

@Composable
private fun EngineScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brSetEngine), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group {
                listOf("google" to "Google", "ddg" to "DuckDuckGo", "bing" to "Bing").forEachIndexed { i, (k, l) ->
                    if (i > 0) Sep(16.dp)
                    IRow(l, chevron = false, trailing = { if (a.engine == k) Icon(BrIcons.Check, null, Modifier.size(22.dp), tint = c.tint) }) { a.pickEngine(k) }
                }
            }
        }
    }
}

@Composable
private fun BarPosScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brSetBar), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brBarFoot)) {
                IRow(stringResource(R.string.brBarTop), chevron = false, trailing = { if (!a.barBottom) Icon(BrIcons.Check, null, Modifier.size(22.dp), tint = c.tint) }) { a.pickBarBottom(false) }
                Sep(16.dp)
                IRow(stringResource(R.string.brBarBottom), chevron = false, trailing = { if (a.barBottom) Icon(BrIcons.Check, null, Modifier.size(22.dp), tint = c.tint) }) { a.pickBarBottom(true) }
            }
        }
    }
}

@Composable
private fun PrivacyScreen(a: BrowserActivity) {
    val eng = when (a.engine) { "ddg" -> "DuckDuckGo"; "bing" -> "Bing"; else -> "Google" }
    SubPage(stringResource(R.string.brPrivacy), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            val n = remember(a.screen) { a.blockedAll() }
            Group(footer = if (a.shield) stringResource(R.string.brShieldFoot, java.text.NumberFormat.getIntegerInstance().format(n)) else stringResource(R.string.brShieldOffFoot)) {
                IRow(stringResource(R.string.brShield), lead = { Tile(BrIcons.Shield, Color(0xFFFF9500)) }, chevron = false, trailing = { IosSwitch(a.shield) { a.pickShield(it) } })
                if (a.shield) {
                    Sep()
                    IRow(stringResource(R.string.brCookies), lead = { Tile(BrIcons.Cookie, Color(0xFFA2845E)) }, chevron = false, trailing = { IosSwitch(a.cookies) { a.pickCookies(it) } })
                    Sep()
                    @Suppress("UNUSED_VARIABLE") val rv = a.sitesRev
                    val n = a.allowList().size
                    IRow(stringResource(R.string.brAllowList), lead = { Tile(BrIcons.Check, Color(0xFF34C759)) }, value = n.takeIf { it > 0 }?.toString()) { a.screen = BrowserActivity.Screen.ALLOW }
                }
            }
        }
        item {
            val ok = a.canLock()
            Group(footer = stringResource(if (ok) R.string.brLockFoot else R.string.brLockNoScreen)) {
                IRow(stringResource(R.string.brLockPriv), lead = { Tile(BrIcons.Finger, Color(0xFF5856D6)) }, chevron = false,
                    trailing = { if (ok) IosSwitch(a.lockPriv) { a.pickLockPriv(it) } })
            }
        }
        item {
            @Suppress("UNUSED_VARIABLE") val rv = a.sitesRev
            Group {
                IRow(stringResource(R.string.brSites), lead = { Tile(BrIcons.Tune, Color(0xFF007AFF)) }, value = a.rules.size.takeIf { it > 0 }?.toString()) { a.screen = BrowserActivity.Screen.SITES }
                Sep()
                IRow(stringResource(R.string.brClearData), lead = { Tile(BrIcons.Trash, Color(0xFFFF3B30)) }) { a.clearAsk = true }
            }
        }
        item {
            Group(footer = stringResource(R.string.brSuggestSub, eng)) {
                IRow(stringResource(R.string.brSuggest), lead = { Tile(BrIcons.Search, Color(0xFF007AFF)) }, chevron = false, trailing = { IosSwitch(a.suggestOn) { a.pickSuggest(it) } })
            }
        }
    }
}

/** מנהל הסיסמאות — לפי ת־עיצוב, והכל ב־Google Password Manager: הוא ממלא לפי האתר כאן, ב־Chrome ובכל אפליקציה בטלפון */
@Composable
private fun PasswordsScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brPwTitle), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 28.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(18.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.size(64.dp).redGlass(RoundedCornerShape(18.dp)), contentAlignment = Alignment.Center) {
                    Icon(BrIcons.Key, null, Modifier.size(34.dp), tint = Color.White)
                }
                Spacer(Modifier.height(12.dp))
                Text("Google Password Manager", color = c.fg, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                Text(stringResource(R.string.brPwHero), color = c.mute, fontSize = 15.sp, textAlign = TextAlign.Center, lineHeight = 21.sp)
                Spacer(Modifier.height(14.dp))
                val good = a.fillGoogle
                val (txt, col) = when {
                    good -> stringResource(R.string.brPwOn) to Green
                    a.fillBy == null -> stringResource(R.string.brPwNoSupport) to c.mute
                    a.fillBy == "" -> stringResource(R.string.brPwNone) to Color(0xFFFF9500)
                    else -> stringResource(R.string.brPwOther, a.fillBy!!) to Color(0xFFFF9500)
                }
                Row(Modifier.clip(RoundedCornerShape(15.dp)).background(col.copy(alpha = 0.14f)).padding(horizontal = 12.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (good) { Icon(BrIcons.Check, null, Modifier.size(16.dp), tint = col); Spacer(Modifier.width(6.dp)) }
                    Text(txt, color = if (good) Color(0xFF248A3D) else col, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
                Spacer(Modifier.height(18.dp))
                if (!good && a.fillBy != null) {
                    BigBtn(stringResource(R.string.brPwSet), true) { a.fillSettings() }
                    Spacer(Modifier.height(10.dp))
                }
                BigBtn(stringResource(R.string.brPwMine), good || a.fillBy == null) { a.openPasswords() }
            }
        }
        item {
            Group {
                IRow(stringResource(R.string.brPwCheck), stringResource(R.string.brPwCheckSub), lead = { Tile(BrIcons.Shield, Green) }) { a.openCheckup() }
            }
        }
        item {
            Group(stringResource(R.string.brPwOnPhone), stringResource(R.string.brPwFoot)) {
                IRow(stringResource(R.string.brPwService), lead = { Tile(BrIcons.Phone, Color(0xFF8E8E93)) }, value = pwValue(a)) { a.fillSettings() }
            }
        }
    }
}

@Composable
private fun BigBtn(label: String, primary: Boolean, on: () -> Unit) {
    val c = LocalBr.current
    Box(Modifier.fillMaxWidth().height(50.dp).clip(RoundedCornerShape(12.dp)).background(if (primary) c.tint else c.tint.copy(alpha = 0.12f)).clickable(onClick = on),
        contentAlignment = Alignment.Center) {
        Text(label, color = if (primary) (if (c.dark) Color.Black else Color.White) else c.tint, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
    }
}

/* ======================= סנכרון עם Chrome (התוסף במחשב) ======================= */

@Composable
private fun syncValue(a: BrowserActivity): String {
    a.chromeRev
    return stringResource(when {
        !BrChrome.on -> R.string.brSyncOffShort
        BrChrome.err.isNotEmpty() -> R.string.brSyncErrShort
        BrChrome.stateAt == 0L -> R.string.brSyncWaitShort
        else -> R.string.brSyncOnShort
    })
}

/** לפי התצוגה המקדימה (claude.ai/artifact/MXE9EGTVzjchDQK8bHkhmb): לא מחובר = שני צעדים; מחובר = המצב, מה מסתנכרן, המחשב */
@Composable
private fun ChromeScreen(a: BrowserActivity) {
    val c = LocalBr.current
    a.chromeRev
    SubPage(stringResource(R.string.brSyncTitle), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        if (!BrChrome.on) {
            item {
                Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 28.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(18.dp),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(64.dp).redGlass(RoundedCornerShape(18.dp)), contentAlignment = Alignment.Center) {
                        Icon(BrIcons.Refresh, null, Modifier.size(34.dp), tint = Color.White)
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.brSyncHero), color = c.fg, fontSize = 20.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp))
                    Text(stringResource(R.string.brSyncHeroSub), color = c.mute, fontSize = 15.sp, textAlign = TextAlign.Center, lineHeight = 21.sp)
                }
            }
            item {
                Group(footer = stringResource(R.string.brSyncFootOff)) {
                    Step(1, stringResource(R.string.brSyncStep1), stringResource(R.string.brSyncStep1Sub), stringResource(R.string.brSyncStep1Btn), false) { a.chromeShareExt() }
                    Sep()
                    Step(2, stringResource(R.string.brSyncStep2), stringResource(R.string.brSyncStep2Sub), stringResource(R.string.brSyncStep2Btn), true) { a.chromeConnect() }
                }
            }
            return@SubPage
        }
        item {
            val err = BrChrome.err
            val wait = BrChrome.stateAt == 0L
            val (title, sub) = when {
                err.isNotEmpty() -> stringResource(R.string.brSyncErr) to stringResource(if (err.contains("auth")) R.string.brSyncErrAuth else R.string.brSyncErrNet)
                wait -> stringResource(R.string.brSyncWait) to stringResource(R.string.brSyncWaitSub)
                else -> stringResource(R.string.brSyncOk) to stringResource(R.string.brSyncOkSub, DateUtils.getRelativeTimeSpanString(BrChrome.stateAt).toString())
            }
            val col = if (err.isEmpty() && !wait) Green else Color(0xFFFF9500)
            Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 28.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(horizontal = 18.dp, vertical = 20.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).clip(CircleShape).background(col.copy(alpha = 0.14f)), contentAlignment = Alignment.Center) {
                    Icon(if (err.isEmpty() && !wait) BrIcons.Check else BrIcons.Warn, null, Modifier.size(26.dp), tint = col)
                }
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(title, color = c.fg, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Text(sub, color = c.mute, fontSize = 14.sp, lineHeight = 19.sp)
                }
            }
        }
        // Chrome הראה פתאום הרבה פחות סימניות — לא נמחקו כאן; מחכה לאישור (BrChrome.drop = "חדש/קודם")
        BrChrome.drop.split('/').takeIf { it.size == 2 }?.let { (nw, old) -> item {
            Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 28.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(horizontal = 18.dp, vertical = 18.dp)) {
                Text(stringResource(R.string.brSyncDropT), color = c.fg, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                Text(stringResource(R.string.brSyncDropS, nw.toIntOrNull() ?: 0, old.toIntOrNull() ?: 0), color = c.mute, fontSize = 14.sp, lineHeight = 19.sp)
                Spacer(Modifier.height(12.dp))
                Text(stringResource(R.string.brSyncDropOk), color = Color(0xFFFF3B30), fontSize = 16.sp, fontWeight = FontWeight.Medium,
                    modifier = Modifier.clickable { BrChrome.acceptDrop(a); a.chromeRev++ }.padding(vertical = 6.dp))
            }
        } }
        item {
            Group(stringResource(R.string.brSyncWhat), stringResource(R.string.brSyncWhatFoot)) {
                IRow(stringResource(R.string.brSyncMarks), lead = { Tile(BrIcons.StarOn, Color(0xFFFF9500)) }, chevron = false,
                    trailing = { IosSwitch(BrChrome.marksOn) { BrChrome.marksOn = it; a.chromeRev++ } })
                Sep()
                IRow(stringResource(R.string.brSyncHist), lead = { Tile(BrIcons.History, Color(0xFF5856D6)) }, chevron = false,
                    trailing = { IosSwitch(BrChrome.histOn) { BrChrome.histOn = it; a.chromeRev++ } })
            }
        }
        item {
            Group(stringResource(R.string.brSyncPc)) {
                IRow(stringResource(R.string.brSyncPcRow), if (BrChrome.stateAt > 0) stringResource(R.string.brSyncPcSeen, DateUtils.getRelativeTimeSpanString(BrChrome.stateAt).toString()) else stringResource(R.string.brSyncPcNone),
                    lead = { Tile(BrIcons.Desktop, Color(0xFF8E8E93)) }, chevron = false)
                Sep(16.dp)
                IRow(stringResource(R.string.brSyncNow), color = c.tint, chevron = false) { a.chromeNow() }
                Sep(16.dp)
                IRow(stringResource(R.string.brSyncShareAgain), color = c.tint, chevron = false) { a.chromeShareExt() }
            }
        }
        item {
            Group(footer = stringResource(R.string.brSyncStopFoot)) {
                IRow(stringResource(R.string.brSyncStop), color = Color(0xFFFF3B30), chevron = false) { a.chromeOff() }
            }
        }
    }
}

/** ייבוא מ־Chrome (Google Takeout / קובץ סימניות) וייצוא חזרה ל־Chrome בקובץ — Chrome Sync סגור לאפליקציות אחרות */
@Composable
private fun ImportScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brImportTitle), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item { Text(stringResource(R.string.brImportLead), Modifier.padding(start = 16.dp, end = 16.dp, bottom = 18.dp), color = c.mute, fontSize = 15.sp, lineHeight = 21.sp) }
        item {
            Group {
                Step(1, stringResource(R.string.brStep1), stringResource(R.string.brStep1Sub), stringResource(R.string.brStep1Btn), true) { a.openTakeout() }
                Sep()
                Step(2, stringResource(R.string.brStep2), stringResource(R.string.brStep2Sub), stringResource(R.string.brStep2Btn), false) { a.pickImport() }
            }
        }
        val li = a.lastImport.split(',')
        if (li.size >= 3) item {
            val at = li[2].toLongOrNull() ?: 0L
            Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 28.dp).fillMaxWidth().glass(c, RoundedCornerShape(16.dp)).padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(30.dp).clip(CircleShape).background(Green), contentAlignment = Alignment.Center) { Icon(BrIcons.Check, null, Modifier.size(18.dp), tint = Color.White) }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.brImportedN, li[0].toIntOrNull() ?: 0, li[1].toIntOrNull() ?: 0), color = c.fg, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    Text(stringResource(R.string.brLastImport, DateUtils.getRelativeTimeSpanString(at).toString()) +
                        (li.getOrNull(3)?.toIntOrNull()?.takeIf { it > 0 }?.let { " · " + stringResource(R.string.brSkippedN, it) } ?: ""), color = c.mute, fontSize = 13.sp)
                }
            }
        }
        item {
            Group(stringResource(R.string.brToChrome), stringResource(R.string.brExportFoot)) {
                IRow(stringResource(R.string.brExport), stringResource(R.string.brExportSub), lead = { Tile(BrIcons.Share, Color(0xFF007AFF)) }) { a.exportMarks() }
                if (a.markRev >= 0 && BrStore.anyExported()) {
                    Sep()
                    IRow(stringResource(R.string.brExportAll), stringResource(R.string.brExportAllSub), lead = { Tile(BrIcons.Append, Color(0xFF8E8E93)) }) { a.exportMarks(all = true) }
                }
            }
        }
        item {
            Group(stringResource(R.string.brNoImportNeeded)) {
                IRow(stringResource(R.string.brSetPw), stringResource(R.string.brPwAlready), lead = { Tile(BrIcons.Key, Color(0xFF8E8E93)) }) { a.screen = BrowserActivity.Screen.PASSWORDS }
            }
        }
    }
}

@Composable
private fun Step(n: Int, title: String, sub: String, btn: String, primary: Boolean, on: () -> Unit) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().padding(16.dp)) {
        Box(Modifier.size(30.dp).clip(CircleShape).background(c.tint), contentAlignment = Alignment.Center) {
            Text("$n", color = if (c.dark) Color.Black else Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, color = c.fg, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
            Text(sub, color = c.mute, fontSize = 14.sp, lineHeight = 19.sp, modifier = Modifier.padding(top = 3.dp))
            Spacer(Modifier.height(12.dp))
            Box(Modifier.height(34.dp).clip(RoundedCornerShape(17.dp)).background(if (primary) c.tint else c.tint.copy(alpha = 0.12f)).clickable(onClick = on).padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center) {
                Text(btn, color = if (primary) (if (c.dark) Color.Black else Color.White) else c.tint, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

/* ======================= שלב 3: פרטיות ווידאו (26/10/2026) ======================= */

/* ======================= סנכרון בענן בין המכשירים (BrCloud) ======================= */

/** העיגול של החשבון: האות הראשונה של השם על אדום — כמו התמונה של החשבון ב־Chrome; בלי חשבון — ה־G של Google */
@Composable
private fun Avatar(name: String, email: String, on: Boolean, size: Dp) {
    if (!on) { Image(BrIcons.GoogleG, null, Modifier.size(size * 0.86f)); return }
    val ch = (name.ifEmpty { email }).trim().firstOrNull()?.uppercaseChar()?.toString() ?: "?"
    Box(Modifier.size(size).redGlass(CircleShape), contentAlignment = Alignment.Center) {
        Text(ch, color = Color.White, fontSize = (size.value * 0.46f).sp, fontWeight = FontWeight.Medium)
    }
}

private fun ago(at: Long): String = DateUtils.getRelativeTimeSpanString(at, System.currentTimeMillis(), DateUtils.MINUTE_IN_MILLIS).toString()

/** עמוד "סנכרון" (לפי ת־עיצוב): לא מחובר = כניסה עם Google; מחובר = החשבון, מה מסתנכרן, המכשירים, הפסקה/מחיקה */
@Composable
private fun CloudScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rev = a.cloudRev
    val scope = rememberCoroutineScope()
    var wipeAsk by remember { mutableStateOf(false) }
    val back = stringResource(R.string.brSettings)
    SubPage(stringResource(R.string.brCloudTitle), back = back, onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        if (!BrCloud.on) {
            item {
                Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 20.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(64.dp).redGlass(RoundedCornerShape(18.dp)), contentAlignment = Alignment.Center) {
                        Icon(BrIcons.CDevices, null, Modifier.size(34.dp), tint = Color.White)
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.brCloudHero), color = c.fg, fontSize = 20.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(6.dp))
                    Text(stringResource(R.string.brCloudHeroSub), color = c.mute, fontSize = 15.sp, textAlign = TextAlign.Center, lineHeight = 21.sp)
                    Spacer(Modifier.height(18.dp))
                    BigBtn(stringResource(R.string.brCloudSignIn), true) { if (!io.github.yishaiguedj1.snowball.dm.SnbAcc.signIn(a)) scope.launch { a.cloudSignIn(BrCloud.signIn(a)) } }   // 7/12/2026: דרך Studio — אותו חשבון בכל האפליקציות
                }
            }
            item { Text(stringResource(R.string.brCloudFootOff), Modifier.padding(horizontal = 32.dp), color = c.mute, fontSize = 13.sp, lineHeight = 18.sp) }
            return@SubPage
        }
        item {
            val err = BrCloud.err
            val at = BrCloud.syncAt
            val sub = when {
                err.isNotEmpty() -> stringResource(if (err.contains("auth")) R.string.brSyncErrAuth else R.string.brSyncErrNet)
                at == 0L -> stringResource(R.string.brSyncWaitShort)
                System.currentTimeMillis() - at < 60_000 -> stringResource(R.string.brCloudJustNow)
                else -> stringResource(R.string.brCloudAt, ago(at))
            }
            Row(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 24.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(horizontal = 18.dp, vertical = 18.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Avatar(BrCloud.name, BrCloud.email, true, 52.dp)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    Text(BrCloud.name.ifEmpty { BrCloud.email }, color = c.fg, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (BrCloud.name.isNotEmpty()) Text(BrCloud.email, color = c.mute, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(BrIcons.CLock, null, Modifier.size(14.dp), tint = Green)
                        Spacer(Modifier.width(4.dp))
                        Text(stringResource(R.string.brCloudEnc), color = c.mute, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(8.dp).clip(CircleShape).background(if (err.isEmpty()) Green else Color(0xFFFF9500)))
                        Spacer(Modifier.width(6.dp))
                        Text(if (err.isEmpty()) stringResource(R.string.brCloudOn) + " · " + sub else sub, color = c.mute, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
        // החיבור לחשבון / מפתח ההצפנה חסר (התחברת בגרסה הראשונה, או שהחשבון התנתק) — כניסה מחדש
        if (BrCloud.err.contains("auth") || BrCloud.err.contains("key")) item {
            Box(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 24.dp)) {
                BigBtn(stringResource(R.string.brCloudReauth), true) { scope.launch { a.cloudSignIn(BrCloud.signIn(a)) } }
            }
        }
        item {
            // החשבון גם באתרים של Google (Gmail, YouTube, החיפוש) — לפי ת־עיצוב; כאן בכניסה אחת בדף של Google
            val web = a.googleWebOn()
            Group(footer = stringResource(R.string.brGWebFoot)) {
                IRow(stringResource(R.string.brGWeb), lead = { Image(BrIcons.GoogleG, null, Modifier.size(24.dp)) },
                    value = stringResource(if (web) R.string.brGWebOn else R.string.brGWebOff)) {
                    if (web) { a.screen = BrowserActivity.Screen.PAGE; a.newTab("https://myaccount.google.com/", after = a.cur) } else a.googleWeb(false)
                }
            }
        }
        item {
            Group(stringResource(R.string.brSyncWhat), stringResource(R.string.brCloudWhatFoot)) {
                IRow(stringResource(R.string.brSyncMarks), lead = { Tile(BrIcons.CStarOn, c.icon) }, chevron = false,
                    trailing = { IosSwitch(BrCloud.tMarks) { BrCloud.tMarks = it; a.cloudRev++ } })
                Sep()
                IRow(stringResource(R.string.brSyncHist), lead = { Tile(BrIcons.CHistory, c.icon) }, chevron = false,
                    trailing = { IosSwitch(BrCloud.tHist) { BrCloud.tHist = it; a.cloudRev++ } })
                Sep()
                IRow(stringResource(R.string.brCloudTabs), lead = { Tile(BrIcons.CDevices, c.icon) }, chevron = false,
                    trailing = { IosSwitch(BrCloud.tTabs) { BrCloud.tTabs = it; a.cloudRev++ } })
                Sep()
                IRow(stringResource(R.string.brCloudPrefs), lead = { Tile(BrIcons.CSettings, c.icon) }, chevron = false,
                    trailing = { IosSwitch(BrCloud.tPrefs) { BrCloud.tPrefs = it; a.cloudRev++ } })
            }
        }
        item {
            val devs = BrCloud.devices()
            Group(stringResource(R.string.brCloudDevices), if (devs.isEmpty()) stringResource(R.string.brCloudNoDevices) else null) {
                IRow(BrCloud.deviceName(), stringResource(R.string.brCloudThis), lead = { Tile(BrIcons.Phone, c.icon) }, chevron = false)
                devs.forEach { d ->
                    Sep()
                    IRow(d.name, stringResource(R.string.brCloudSeen, ago(d.at), d.tabs.size), lead = { Tile(if (d.form == "t") BrIcons.CDesktop else BrIcons.Phone, c.icon) }) {
                        a.screen = BrowserActivity.Screen.RECENT
                    }
                }
            }
        }
        item {
            Group {
                IRow(stringResource(R.string.brSyncNow), color = c.tint, chevron = false) { BrCloud.nudge(0) }
            }
        }
        item {
            Group(footer = stringResource(R.string.brCloudStopFoot)) {
                IRow(stringResource(R.string.brCloudStop), color = Color(0xFFFF3B30), chevron = false) { a.cloudOff(false) }
                Sep()
                IRow(stringResource(R.string.brCloudWipe), color = Color(0xFFFF3B30), chevron = false, value = if (a.cloudWiping) "…" else null) { wipeAsk = true }
            }
        }
    }
    if (wipeAsk) AlertDialog(onDismissRequest = { wipeAsk = false }, containerColor = c.card,
        text = { Text(stringResource(R.string.brCloudWipeQ), color = c.fg, fontSize = 15.sp, lineHeight = 21.sp) },
        confirmButton = { TextButton({ wipeAsk = false; a.cloudOff(true) }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) } },
        dismissButton = { TextButton({ wipeAsk = false }) { Text(stringResource(R.string.brCancel), color = c.tint) } })
}

/** "משתמשים" (כמו פרופילים ב־Chrome): לכל אחד סימניות, היסטוריה, כרטיסיות, עוגיות וסנכרון משלו. נגיעה = מעבר */
@Composable
private fun UsersScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rev = a.usersRev
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val me = BrUsers.cur(ctx)
    val list = BrUsers.list(ctx)
    var del by remember { mutableStateOf<BrUsers.U?>(null) }
    var busy by remember { mutableStateOf(false) }
    @Composable fun label(u: BrUsers.U, i: Int) = u.nm.ifEmpty { u.em }.ifEmpty { if (u.id == BrUsers.MAIN) stringResource(R.string.brUserMain) else stringResource(R.string.brUserN, i + 1) }
    SubPage(stringResource(R.string.brUsers), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(if (a.privOk) R.string.brUsersFoot else R.string.brUsersNoSupport)) {
                list.forEachIndexed { i, u ->
                    if (i > 0) Sep()
                    val mine = u.id == me
                    IRow(label(u, i), sub = if (u.nm.isNotEmpty() && u.em.isNotEmpty()) u.em else if (u.em.isEmpty()) stringResource(R.string.brSyncOffShort) else null,
                        lead = { Avatar(u.nm, u.em, u.em.isNotEmpty(), 32.dp) }, chevron = false,
                        trailing = {
                            when {
                                mine -> Icon(BrIcons.Check, null, Modifier.size(22.dp), tint = c.tint)
                                u.id != BrUsers.MAIN -> IBtn(BrIcons.Trash, stringResource(R.string.brUserRemove), size = 40.dp, iconSize = 20.dp, tint = c.mute) { del = u }
                            }
                        }) { if (!mine && !busy) { busy = true; a.switchUser(u.id) } }
                }
                if (list.size < BrUsers.MAX && a.privOk) {
                    Sep()
                    IRow(stringResource(R.string.brUserAdd), lead = { Tile(BrIcons.CPlus, c.icon) }, color = c.tint, chevron = false) { if (!busy) { busy = true; a.addUser() } }
                }
            }
        }
        // 37 צבע לכל משתמש — לפי ת־עיצוב של צבעי פרופילים: הסרגל וכפתור הכרטיסיות בצבע של מי שגולש
        item {
            Group(stringResource(R.string.brUserColor), stringResource(R.string.brUserColorFoot)) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 14.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
                    (listOf(-1) + BrPro.USER_COLORS.indices).forEach { i ->
                        val col = BrPro.userColor(i)?.let { Color(it) }
                        Box(Modifier.size(32.dp).clip(CircleShape).background(col ?: c.fill)
                            .border(if (a.ucolor == i) 3.dp else 1.dp, if (a.ucolor == i) c.fg else c.line, CircleShape)
                            .clickable { a.pickUserColor(i) }, contentAlignment = Alignment.Center) {
                            if (col == null) Icon(BrIcons.CClose, stringResource(R.string.brUserColorNone), Modifier.size(16.dp), tint = c.mute)
                            else if (a.ucolor == i) Icon(BrIcons.Check, null, Modifier.size(18.dp), tint = Color.White)
                        }
                    }
                }
            }
        }
        if (busy) item { Text(stringResource(R.string.brUsersSwitching), Modifier.padding(horizontal = 32.dp), color = c.mute, fontSize = 14.sp) }
    }
    del?.let { u ->
        AlertDialog(onDismissRequest = { del = null }, containerColor = c.card,
            text = { Text(stringResource(R.string.brUserRemoveQ, u.nm.ifEmpty { u.em }.ifEmpty { stringResource(R.string.brUserN, list.indexOf(u) + 1) }), color = c.fg, fontSize = 15.sp, lineHeight = 21.sp) },
            confirmButton = { TextButton({ del = null; a.removeUser(u.id) }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) } },
            dismissButton = { TextButton({ del = null }) { Text(stringResource(R.string.brCancel), color = c.tint) } })
    }
}

/** "כרטיסיות אחרונות" (לפי ת־עיצוב): לכל מכשיר אחר — הכרטיסיות הפתוחות בו, מהפעילה לאחרונה. נגיעה = ממשיכים מאותו מקום */
@Composable
private fun RecentScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rev = a.cloudRev
    LaunchedEffect(Unit) { BrCloud.nudge(0) }
    val devs = BrCloud.devices().filter { it.tabs.isNotEmpty() }
    SubPage(stringResource(R.string.brRecentTabs), onBack = { a.screen = BrowserActivity.Screen.PAGE }) {
        // נסגרו לאחרונה — במכשיר הזה, עם מחסנית "חזור" של כל כרטיסייה (לפי ת־עיצוב של התפריט "היסטוריה" במחשב)
        if (a.closed.isNotEmpty()) item(key = "closed") {
            Group(stringResource(R.string.brClosedRecent)) {
                a.closed.take(10).forEachIndexed { i, x ->
                    if (i > 0) Sep()
                    IRow(x.title.ifEmpty { BrStore.hostOf(x.url) }, BrStore.hostOf(x.url) + " · " + ago(x.at),
                        lead = { Box(Modifier.size(36.dp).glass(c, CircleShape, if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) { Fav(a, x.url, 18.dp, 9.dp) } },
                        chevron = false) { a.reopen(x) }
                }
            }
        }
        if (!BrCloud.on) {
            item {
                Column(Modifier.padding(horizontal = 16.dp).fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(BrIcons.CDevices, null, Modifier.size(40.dp), tint = c.tint)
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(R.string.brRecentSignIn), color = c.fg, fontSize = 15.sp, textAlign = TextAlign.Center, lineHeight = 21.sp)
                    Spacer(Modifier.height(16.dp))
                    BigBtn(stringResource(R.string.brCloudTitle), true) { a.screen = BrowserActivity.Screen.CLOUD }
                }
            }
            return@SubPage
        }
        if (devs.isEmpty()) { item { Empty(R.string.brRecentNone) }; return@SubPage }
        devs.forEach { d ->
            item(key = d.dev) {
                Group(d.name + " · " + ago(d.at)) {
                    d.tabs.sortedByDescending { it.la }.forEachIndexed { i, st ->
                        if (i > 0) Sep()
                        IRow(st.t.ifEmpty { BrStore.hostOf(st.u) }, BrStore.hostOf(st.u),
                            lead = { Box(Modifier.size(36.dp).glass(c, CircleShape, if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) { Fav(a, st.u, 18.dp, 9.dp) } },
                            chevron = false) { a.openRemote(st) }
                    }
                }
            }
        }
    }
}

/** "המשך מ־<מכשיר>" בכרטיסייה חדשה — כמו ה־tab resumption של Chrome: הכרטיסייה שהייתה פעילה לאחרונה במכשיר אחר */
@Composable
private fun ResumeCard(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rev = a.cloudRev
    LaunchedEffect(Unit) { BrCloud.nudge(0) }
    val open = remember(a.tabs.size, a.cloudRev) { a.tabs.mapTo(HashSet()) { BrSync.key(it.url) } }
    val (s, st) = BrCloud.resume(open) ?: return
    Spacer(Modifier.height(16.dp))
    Column(Modifier.fillMaxWidth().glass(c, RoundedCornerShape(24.dp)).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(BrIcons.CDevices, null, Modifier.size(20.dp), tint = c.tint)
            Spacer(Modifier.width(8.dp))
            Text(stringResource(R.string.brResumeFrom, s.name), Modifier.weight(1f), color = c.fg, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            IBtn(BrIcons.CClose, stringResource(R.string.brClose), size = 32.dp, iconSize = 18.dp, tint = c.mute) { BrCloud.dismiss(st); a.cloudRev++ }
        }
        Row(Modifier.fillMaxWidth().padding(top = 10.dp).clip(RoundedCornerShape(12.dp)).clickable { a.openRemote(st) }, verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).glass(c, CircleShape, if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) { Fav(a, st.u, 20.dp, 10.dp) }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(st.t.ifEmpty { BrStore.hostOf(st.u) }, color = c.fg, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(BrStore.hostOf(st.u) + " · " + ago(st.la), color = c.mute, fontSize = 14.sp, maxLines = 1)
            }
        }
    }
}

/** כרטיסייה שנשלחה לכאן ממכשיר אחר בזמן שהדפדפן פתוח — פס זכוכית בראש הדף (כמו ההודעה של Chrome) */
@Composable
private fun IncomingBar(a: BrowserActivity, from: String, st: BrCloudCore.STab, m: Modifier) {
    val c = LocalBr.current
    LaunchedEffect(st) { delay(12_000); if (a.incoming?.second == st) a.incoming = null }
    Row(m.padding(12.dp).fillMaxWidth().glass(c, RoundedCornerShape(20.dp)).padding(start = 14.dp, end = 6.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(36.dp).glass(c, CircleShape, if (c.dark) Color(0x8C3A3A3C) else Color(0xB3FFFFFF)), contentAlignment = Alignment.Center) { Fav(a, st.u, 18.dp, 9.dp) }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.brSentFrom, from), color = c.mute, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(st.t.ifEmpty { BrStore.hostOf(st.u) }, color = c.fg, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Text(stringResource(R.string.brOpenTab), Modifier.clip(RoundedCornerShape(10.dp)).clickable { a.openRemote(st) }.padding(horizontal = 10.dp, vertical = 8.dp),
            color = c.tint, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        IBtn(BrIcons.CClose, stringResource(R.string.brClose), size = 36.dp, iconSize = 18.dp, tint = c.mute) { a.incoming = null }
    }
}

/** "שליחה למכשירים שלך" (לפי ת־עיצוב) — בחירת מכשיר; שם הכרטיסייה קופצת, מאותו מקום */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SendSheet(a: BrowserActivity) {
    val c = LocalBr.current
    val devs = BrCloud.devices()
    ModalBottomSheet(onDismissRequest = { a.sendSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brSendDevices), a.cur?.title, close = { a.sendSheet = false })
            if (devs.isEmpty()) Text(stringResource(R.string.brSendNone), Modifier.padding(horizontal = 24.dp, vertical = 12.dp), color = c.mute, fontSize = 15.sp)
            else Group {
                devs.forEachIndexed { i, d ->
                    if (i > 0) Sep()
                    IRow(d.name, ago(d.at), lead = { Tile(if (d.form == "t") BrIcons.CDesktop else BrIcons.Phone, c.icon) }, chevron = false) { a.sendTo(d.dev) }
                }
            }
        }
    }
}

private fun speedLabel(p: Int): String = if (p == 100) "1×" else ((p / 100.0).toString().trimEnd('0').trimEnd('.') + "×")

/** מהירות הסרטון — לדף הזה עכשיו, ונזכרת לאתר */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SpeedSheet(a: BrowserActivity) {
    val c = LocalBr.current
    val now = a.speedOf(a.cur)
    ModalBottomSheet(onDismissRequest = { a.speedSheet = false }, containerColor = c.screen) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            SheetHead(stringResource(R.string.brSpeed), a.cur?.let { BrStore.hostOf(it.url) }, close = { a.speedSheet = false })
            Group(footer = if (a.cur?.private == true) null else stringResource(R.string.brSpeedFoot)) {
                BrShield.SPEEDS.forEachIndexed { i, p ->
                    if (i > 0) Sep(16.dp)
                    IRow(if (p == 100) stringResource(R.string.brSpeedNormal) else speedLabel(p), chevron = false,
                        trailing = { if (p == now) Icon(BrIcons.Check, null, Modifier.size(22.dp), tint = c.tint) }) { a.pickSpeed(p) }
                }
            }
        }
    }
}

/** האתרים שיש להם הגדרה משלהם (הגנה כבויה, הרשאה שזכרנו, מהירות) */
@Composable
private fun SitesScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rv = a.sitesRev
    var ask by remember { mutableStateOf(false) }
    val list = a.rules.values.sortedBy { it.host }
    SubPage(stringResource(R.string.brSites), back = stringResource(R.string.brPrivacy), onBack = { a.screen = BrowserActivity.Screen.PRIVACY }) {
        if (list.isEmpty()) item { Empty(R.string.brSitesNone) }
        else {
            item {
                Group(footer = stringResource(R.string.brSitesFoot)) {
                    list.forEachIndexed { i, r ->
                        if (i > 0) Sep()
                        IRow(r.host, siteSummary(r), lead = { Fav(a, "https://" + r.host, 29.dp, 7.dp) }, ltrSub = false) { a.siteHost = r.host; a.screen = BrowserActivity.Screen.SITE }
                    }
                }
            }
            item { Group { IRow(stringResource(R.string.brSitesReset), color = Color(0xFFFF3B30), chevron = false) { ask = true } } }
        }
    }
    if (ask) AlertDialog(onDismissRequest = { ask = false }, text = { Text(stringResource(R.string.brSitesResetQ)) },
        confirmButton = { TextButton({ ask = false; a.forgetAllSites() }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) } },
        dismissButton = { TextButton({ ask = false }) { Text(stringResource(R.string.brCancel)) } })
}

/**
 * הרשימה הלבנה (05/12/2026, בקשת המשתמש: "כמו בחוסמי הפרסומות"): אתרים ודפים שבהם לא חוסמים. אתר = כל הדפים שלו
 * והשרתים שמתחתיו; דף = אותו נתיב בלי שאילתה ועוגן. הוספה ידנית (כתובת עם נתיב = דף) והסרה ב־✕.
 */
@Composable
private fun AllowScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rv = a.sitesRev
    var add by remember { mutableStateOf(false) }
    val list = a.allowList()
    SubPage(stringResource(R.string.brAllowList), back = stringResource(R.string.brPrivacy), onBack = { a.screen = BrowserActivity.Screen.PRIVACY }) {
        item {
            Group(footer = stringResource(R.string.brAllowFoot)) {
                IRow(stringResource(R.string.brAllowAdd), lead = { Tile(BrIcons.Add, Color(0xFF34C759)) }, chevron = false) { add = true }
            }
        }
        if (list.isEmpty()) item { Empty(R.string.brAllowNone) }
        else item {
            Group {
                list.forEachIndexed { i, (h, pg) ->
                    if (i > 0) Sep()
                    IRow(h + (pg ?: ""), stringResource(if (pg == null) R.string.brAllowWholeSite else R.string.brAllowOnePage), lead = { Fav(a, "https://$h", 29.dp, 7.dp) }, chevron = false,
                        trailing = { IBtn(BrIcons.CClose, stringResource(R.string.brDelete), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.removeAllow(h, pg) } })
                }
            }
        }
    }
    if (add) {
        var q by remember { mutableStateOf("") }
        var bad by remember { mutableStateOf(false) }
        AlertDialog(onDismissRequest = { add = false }, title = { Text(stringResource(R.string.brAllowAdd)) },
            text = {
                Column {
                    Row(Modifier.fillMaxWidth().height(48.dp).glass(c, RoundedCornerShape(12.dp), c.fill).padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                        BasicTextField(q, { q = it; bad = false }, Modifier.weight(1f), singleLine = true,
                            textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Ltr), cursorBrush = SolidColor(c.tint),
                            decorationBox = { inner -> Box { if (q.isEmpty()) Text("example.com", color = c.mute, fontSize = 16.sp, maxLines = 1); inner() } })
                    }
                    Text(stringResource(if (bad) R.string.brAllowBad else R.string.brAllowHint), Modifier.padding(top = 8.dp),
                        color = if (bad) Color(0xFFFF3B30) else c.mute, fontSize = 14.sp, lineHeight = 20.sp)
                }
            },
            confirmButton = { TextButton({ if (a.addAllow(q)) add = false else bad = true }) { Text(stringResource(R.string.brAllowAddBtn)) } },
            dismissButton = { TextButton({ add = false }) { Text(stringResource(R.string.brCancel)) } })
    }
}

@Composable
private fun siteSummary(r: BrShield.SiteRule): String {
    val parts = buildList {
        if (!r.shield) add(stringResource(R.string.brShieldOffShort))
        if (r.pages.isNotEmpty()) add(pluralStringResource(R.plurals.brAllowPages, r.pages.size, r.pages.size))
        if (r.cam != 0) add(stringResource(R.string.brCam) + " · " + stringResource(if (r.cam > 0) R.string.brAllowed else R.string.brBlocked))
        if (r.mic != 0) add(stringResource(R.string.brMic) + " · " + stringResource(if (r.mic > 0) R.string.brAllowed else R.string.brBlocked))
        if (r.loc != 0) add(stringResource(R.string.brLoc) + " · " + stringResource(if (r.loc > 0) R.string.brAllowed else R.string.brBlocked))
        if (r.speed != 100) add(speedLabel(r.speed))
    }
    return parts.joinToString("   ")
}

/** אתר אחד: ההגנה, המצלמה, המיקרופון, המיקום והמהירות — כל אחד לשנות או להחזיר ל"לשאול" */
@Composable
private fun SiteScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rv = a.sitesRev
    val h = a.siteHost
    val r = a.rule(h)
    SubPage(h, back = stringResource(R.string.brSites), onBack = { a.screen = BrowserActivity.Screen.SITES }) {
        item {
            Group(footer = stringResource(R.string.brShieldSiteFoot)) {
                IRow(stringResource(R.string.brShieldSite), lead = { Tile(BrIcons.Shield, Color(0xFFFF9500)) }, chevron = false,
                    trailing = { IosSwitch(r.shield) { v -> a.setRule(h) { it.copy(shield = v) } } })
            }
        }
        item {
            Group(stringResource(R.string.brPerms)) {
                PermRow(stringResource(R.string.brCam), BrIcons.Camera, Color(0xFF34C759), r.cam) { v -> a.setRule(h) { it.copy(cam = v) } }
                Sep()
                PermRow(stringResource(R.string.brMic), BrIcons.Mic, Color(0xFFFF9500), r.mic) { v -> a.setRule(h) { it.copy(mic = v) } }
                Sep()
                PermRow(stringResource(R.string.brLoc), BrIcons.Place, Color(0xFF007AFF), r.loc) { v -> a.setRule(h) { it.copy(loc = v) } }
            }
        }
        item {
            Group {
                var open by remember { mutableStateOf(false) }
                Box {
                    IRow(stringResource(R.string.brSpeed), lead = { Tile(BrIcons.Speed, Color(0xFFFF2D55)) }, value = speedLabel(r.speed)) { open = true }
                    DropdownMenu(open, { open = false }, containerColor = c.card) {
                        BrShield.SPEEDS.forEach { p -> DropdownMenuItem({ Text(if (p == 100) stringResource(R.string.brSpeedNormal) else speedLabel(p)) },
                            { open = false; a.setRule(h) { it.copy(speed = p) } }, trailingIcon = { if (p == r.speed) Icon(BrIcons.Check, null, tint = c.tint) }) }
                    }
                }
            }
        }
        // הגל השלישי (42, 44, 63): מה מותר לאתר מעבר ל־JavaScript, כהה בכוח, ורכיבים שהוסתרו תמיד
        item {
            Group(stringResource(R.string.brSiteContent), stringResource(R.string.brSiteContentFoot)) {
                IRow(stringResource(R.string.brSiteImg), lead = { Tile(BrIcons.Image, Color(0xFF34C759)) }, chevron = false,
                    trailing = { IosSwitch(r.img) { v -> a.setSiteReload(h) { it.copy(img = v) } } })
                Sep()
                PopRow(r.pop) { v -> a.setSiteReload(h) { it.copy(pop = v) } }
                Sep()
                IRow(stringResource(R.string.brSiteRedir), lead = { Tile(BrIcons.Forward, Color(0xFF007AFF)) }, chevron = false,
                    trailing = { IosSwitch(r.redir) { v -> a.setRule(h) { it.copy(redir = v) } } })
                Sep()
                IRow(stringResource(R.string.brSiteDark), lead = { Tile(BrIcons.Moon, Color(0xFF3A3A3C)) }, chevron = false,
                    trailing = { IosSwitch(r.dark) { v -> a.setSiteReload(h) { it.copy(dark = v) } } })
                if (a.zapCount(h) > 0) {
                    Sep()
                    IRow(stringResource(R.string.brZapped), value = "${a.zapCount(h)}", lead = { Tile(BrIcons.Trash, Color(0xFFFF3B30)) }, chevron = false,
                        trailing = { TextButton({ a.clearZaps(h) }) { Text(stringResource(R.string.brRestore), color = c.tint) } })
                }
            }
        }
        if (a.rules.containsKey(h)) item { Group { IRow(stringResource(R.string.brSiteForget), color = Color(0xFFFF3B30), chevron = false) { a.forgetSite(h) } } }
    }
}

/** הרשאה אחת: לשאול / מותר / חסום (לפי ת־עיצוב) */
@Composable
private fun PermRow(title: String, icon: ImageVector, color: Color, v: Int, set: (Int) -> Unit) {
    val c = LocalBr.current
    var open by remember { mutableStateOf(false) }
    val label = @Composable { x: Int -> stringResource(when (x) { 1 -> R.string.brAllowed; -1 -> R.string.brBlocked; else -> R.string.brAskEach }) }
    Box {
        IRow(title, lead = { Tile(icon, color) }, value = label(v)) { open = true }
        DropdownMenu(open, { open = false }, containerColor = c.card) {
            listOf(0, 1, -1).forEach { x -> DropdownMenuItem({ Text(label(x)) }, { open = false; set(x) }, trailingIcon = { if (x == v) Icon(BrIcons.Check, null, tint = c.tint) }) }
        }
    }
}

/** וידאו: ניגון ברקע ובמסך נעול, תמונה בתוך תמונה */
@Composable
private fun VideoScreen(a: BrowserActivity) {
    SubPage(stringResource(R.string.brVideoTitle), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brBgFoot)) {
                IRow(stringResource(R.string.brBgPlay), lead = { Tile(BrIcons.Headphones, Color(0xFFFF2D55)) }, chevron = false, trailing = { IosSwitch(a.bgPlay) { a.pickBgPlay(it) } })
            }
        }
        item {
            Group(footer = stringResource(R.string.brPipFoot)) {
                IRow(stringResource(R.string.brPip), lead = { Tile(BrIcons.Pip, Color(0xFF007AFF)) }, chevron = false, trailing = { IosSwitch(a.pip) { a.pickPip(it) } })
            }
        }
    }
}

/** הטאבים הפרטיים נעולים — מעל הדף, עד טביעת אצבע / קוד המסך */
@Composable
private fun LockScreen(a: BrowserActivity) {
    Box(Modifier.fillMaxSize().background(Priv.screen).clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}, contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(32.dp)) {
            Box(Modifier.size(72.dp).clip(CircleShape).background(Priv.fill), contentAlignment = Alignment.Center) { Icon(BrIcons.Private, null, Modifier.size(38.dp), tint = Color.White) }
            Spacer(Modifier.height(16.dp))
            Text(stringResource(R.string.brLockTitle), color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center)
            Spacer(Modifier.height(24.dp))
            Box(Modifier.height(48.dp).clip(RoundedCornerShape(24.dp)).background(Priv.tint).clickable { a.unlockPriv() }.padding(horizontal = 26.dp), contentAlignment = Alignment.Center) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(BrIcons.Finger, null, Modifier.size(22.dp), tint = Color.Black); Spacer(Modifier.width(8.dp))
                    Text(stringResource(R.string.brUnlock), color = Color.Black, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                }
            }
            Spacer(Modifier.height(14.dp))
            Text(stringResource(R.string.brLockOther), Modifier.clickable { a.leavePrivate() },
                color = Priv.tint, fontSize = 16.sp)
        }
    }
    LaunchedEffect(Unit) { a.unlockPriv() }
}

/* ======================= Pro — הגל הראשון (01/11/2026): לחיצה ארוכה · כלי מפתחים · מעבדה ======================= */

/** לחיצה ארוכה על קישור / תמונה — כל הפעולות של התפריט בלחיצה ימנית במחשב, בגיליון זכוכית */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CtxSheet(a: BrowserActivity, x: BrowserActivity.Ctx) {
    val c = LocalBr.current
    val close = { a.ctx = null }
    val url = x.link ?: x.img ?: return
    ModalBottomSheet(onDismissRequest = close, containerColor = c.screen) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            SheetHead(x.text.ifEmpty { BrStore.hostOf(url) }, url, lead = {
                Box(Modifier.size(40.dp).glass(c, RoundedCornerShape(10.dp), c.fill), contentAlignment = Alignment.Center) {
                    if (x.link != null) Fav(a, x.link, 22.dp, 6.dp) else Icon(BrIcons.Image, null, Modifier.size(22.dp), tint = c.icon)
                }
            }, close = close)
            x.link?.let { l ->
                Group {
                    IRow(stringResource(R.string.brPreview), lead = { Tile(BrIcons.Eye, Color(0xFF007AFF)) }, chevron = false) { a.ctx = null; a.preview = l }
                    Sep()
                    IRow(stringResource(R.string.brCtxNewTab), lead = { Tile(BrIcons.CNewTab, Color(0xFF007AFF)) }, chevron = false) { a.ctxOpen(l) }
                    Sep()
                    IRow(stringResource(R.string.brCtxBgTab), lead = { Tile(BrIcons.OpenNew, Color(0xFF5856D6)) }, chevron = false) { a.ctxOpen(l, background = true) }
                    if (a.privOk && !x.tab.private) { Sep(); IRow(stringResource(R.string.brCtxPrivate), lead = { Tile(BrIcons.CIncognito, Color(0xFF3A3A3C)) }, chevron = false) { a.ctxOpen(l, private = true) } }
                }
                Group {
                    IRow(stringResource(R.string.brCtxCopyLink), lead = { Tile(BrIcons.Copy, Color(0xFF8E8E93)) }, chevron = false) { a.copyText(a.linkOut(l), R.string.brCopied); close() }
                    if (x.text.isNotEmpty()) { Sep(); IRow(stringResource(R.string.brCtxCopyText), lead = { Tile(BrIcons.Copy, Color(0xFF8E8E93)) }, chevron = false) { a.copyText(x.text, R.string.brCopiedText); close() } }
                    Sep()
                    IRow(stringResource(R.string.brCtxShareLink), lead = { Tile(BrIcons.Share, Color(0xFF007AFF)) }, chevron = false) { close(); a.shareText(a.linkOut(l)) }
                    Sep()
                    IRow(stringResource(R.string.brCtxDlLink), lead = { Tile(BrIcons.Dl, Red) }, chevron = false) { a.ctxDownload(l) }
                }
            }
            x.img?.let { im ->
                Group {
                    IRow(stringResource(R.string.brCtxOpenImg), lead = { Tile(BrIcons.Image, Color(0xFF34C759)) }, chevron = false) { a.ctxOpen(im) }
                    Sep()
                    IRow(stringResource(R.string.brCtxCopyImg), lead = { Tile(BrIcons.Copy, Color(0xFF8E8E93)) }, chevron = false) { a.copyText(im, R.string.brCopied); close() }
                    Sep()
                    IRow(stringResource(R.string.brCtxDlImg), lead = { Tile(BrIcons.Dl, Red) }, chevron = false) { a.ctxDownload(im) }
                }
            }
        }
    }
}

/**
 * כלי המפתחים בטלפון (לפי ת־עיצוב של כלי המפתחים במחשב, בגרסה מצומצמת): קונסולה — ההודעות של הדף והרצת JavaScript;
 * רשת — כל בקשה שהדף שלח (שיטה, סוג, כתובת, נחסם), ונגיעה מעתיקה אותה כ־curl. מתרענן כל 700ms כשהגיליון פתוח
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DevSheet(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val pane = a.devPane
    var tick by remember { mutableStateOf(0) }
    var code by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { while (true) { delay(700); tick++ } }
    val logs = remember(tick, t.id) { t.logs.all() }
    val net = remember(tick, t.id) { t.net.all().asReversed() }
    val mono = TextStyle(fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, fontSize = 12.sp, lineHeight = 16.sp, textDirection = TextDirection.Ltr)
    // הגל השלישי: אחסון (4), רכיב (5), מקור (6), מהירות (9) — נטענים כשפותחים את הלשונית, ו"רענון" טוען שוב
    var rev by remember { mutableStateOf(0) }
    var st by remember(t.id) { mutableStateOf<BrDev.Storage?>(null) }
    var ck by remember(t.id) { mutableStateOf<List<BrDev.Cookie>>(emptyList()) }
    var src by remember(t.id, t.url) { mutableStateOf<String?>(null) }
    var pf by remember(t.id, t.url) { mutableStateOf<BrDev.Perf?>(null) }
    LaunchedEffect(pane, rev, t.url) {
        when (pane) {
            2 -> a.storage(t) { s, k -> st = s; ck = k }
            4 -> if (src == null || rev > 0) a.source(t) { src = it }
            5 -> a.perf(t) { pf = it }
        }
    }
    val srcLines = remember(src) { src?.let { BrDev.lines(it) } }
    ModalBottomSheet(onDismissRequest = { a.devSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().imePadding()) {
            SheetHead(stringResource(R.string.brDev), BrStore.hostOf(t.url), lead = { Tile(BrIcons.Code, Color(0xFF3A3A3C)) }, close = { a.devSheet = false })
            Row(Modifier.padding(horizontal = 16.dp).fillMaxWidth().height(40.dp).glass(c, RoundedCornerShape(14.dp), c.fill)
                .horizontalScroll(rememberScrollState()).padding(3.dp)) {
                listOf(R.string.brDevConsole, R.string.brDevNet, R.string.brDevStorage, R.string.brDevEls, R.string.brDevSource, R.string.brDevSpeed).forEachIndexed { i, s ->
                    Box(Modifier.fillMaxHeight()
                        .then(if (pane == i) Modifier.glass(c, RoundedCornerShape(11.dp), if (c.dark) Color(0xCC48484A) else Color(0xF2FFFFFF)) else Modifier.clip(RoundedCornerShape(11.dp)))
                        .clickable { a.devPane = i; rev = 0 }.padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                        Text(stringResource(s), color = c.fg, fontSize = 15.sp, fontWeight = if (pane == i) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                    }
                }
            }
            // הכלים שפועלים על הדף: בחירת רכיב (5), עריכת הדף (8), התחזות למכשיר (7)
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (a.toolsOk) DevChip(BrIcons.Select, stringResource(R.string.brPickEl)) { a.startPick(BrDev.PICK_INSPECT) }
                DevChip(BrIcons.Edit, stringResource(if (t.editing) R.string.brEditDone else R.string.brEditPage), on = t.editing) { a.toggleEdit(t) }
                Box {
                    var open by remember { mutableStateOf(false) }
                    val he = heUi()
                    DevChip(BrIcons.Phone, BrDev.emu(t.emu).let { if (he) it.he else it.en }, on = t.emu.isNotEmpty()) { open = true }
                    DropdownMenu(open, { open = false }, containerColor = c.card) {
                        BrDev.EMUS.forEach { e -> DropdownMenuItem({ Text(if (he) e.he else e.en) }, { open = false; if (e.id != t.emu) a.setEmu(t, e.id) },
                            trailingIcon = { if (e.id == t.emu) Icon(BrIcons.Check, null, tint = c.tint) }) }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                val sum = when (pane) {
                    0 -> "${logs.size}"
                    1 -> stringResource(R.string.brDevNetSum, net.size, net.count { it.blocked })
                    2 -> stringResource(R.string.brStSum, ck.size, (st?.local?.size ?: 0) + (st?.session?.size ?: 0))
                    3 -> a.picked?.let { "<${it.tag}> ${it.w}×${it.h}" } ?: ""
                    4 -> srcLines?.let { stringResource(R.string.brSrcSum, it.size) } ?: ""
                    else -> ""
                }
                Text(sum, Modifier.weight(1f), color = c.mute, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                when (pane) {
                    0, 1 -> TextButton({ if (pane == 0) t.logs.clear() else t.net.clear(); tick++ }) { Text(stringResource(R.string.brDevClear), color = c.tint) }
                    2, 5 -> TextButton({ rev++ }) { Text(stringResource(if (pane == 5) R.string.brPerfAgain else R.string.brRefresh), color = c.tint) }
                    4 -> TextButton({ src?.let { a.copyText(it.take(500_000), R.string.brCopiedText) } }, enabled = src != null) { Text(stringResource(R.string.brCopyAll), color = c.tint) }
                    else -> Spacer(Modifier.height(48.dp))
                }
            }
            val list = androidx.compose.foundation.lazy.rememberLazyListState()
            if (pane == 0) LaunchedEffect(logs.size) { if (logs.isNotEmpty()) list.scrollToItem(logs.size - 1) }
            Box(Modifier.padding(horizontal = 12.dp).fillMaxWidth().height(380.dp).glass(c, RoundedCornerShape(16.dp))) {
                @Composable fun empty(s: Int) = Text(stringResource(s), Modifier.align(Alignment.Center).padding(24.dp), color = c.mute, fontSize = 15.sp, textAlign = TextAlign.Center)
                when (pane) {
                    0 -> if (logs.isEmpty()) empty(R.string.brDevEmpty) else LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = PaddingValues(vertical = 6.dp)) {
                        items(logs) { l ->
                            val col = when (l.level) { 2 -> Color(0xFFFF453A); 1 -> Color(0xFFFF9F0A); 3 -> c.tint; 4 -> c.mute; else -> c.fg }
                            val pre = when (l.level) { 3 -> "› "; 4 -> "← "; else -> "" }
                            Column(Modifier.fillMaxWidth().clickable { a.copyText(l.msg, R.string.brCopiedText) }.padding(horizontal = 12.dp, vertical = 5.dp)) {
                                Text(pre + l.msg, color = col, style = mono, maxLines = 8, overflow = TextOverflow.Ellipsis)
                                if (l.src.isNotEmpty()) Text(l.src, color = c.mute, style = mono.copy(fontSize = 10.sp), maxLines = 1)
                            }
                            HorizontalDivider(thickness = 0.5.dp, color = c.line)
                        }
                    }
                    1 -> if (net.isEmpty()) empty(R.string.brDevEmpty) else LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(vertical = 6.dp)) {
                        items(net) { n ->
                            Row(Modifier.fillMaxWidth().clickable { a.copyText(BrPro.curl(n.url, n.method, n.headers), R.string.brDevCurl) }.padding(horizontal = 12.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically) {
                                Text(BrPro.kindOf(n.url, n.main), Modifier.width(44.dp), color = if (n.blocked) Color(0xFFFF453A) else c.tint, style = mono.copy(fontWeight = FontWeight.Bold))
                                Text((if (n.method != "GET") n.method + " " else "") + n.url, Modifier.weight(1f), color = if (n.blocked) c.mute else c.fg, style = mono.copy(
                                    textDecoration = if (n.blocked) androidx.compose.ui.text.style.TextDecoration.LineThrough else null), maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                            HorizontalDivider(thickness = 0.5.dp, color = c.line)
                        }
                    }
                    2 -> {
                        val s = st
                        if (ck.isEmpty() && (s == null || (s.local.isEmpty() && s.session.isEmpty() && s.idb.isEmpty()))) empty(R.string.brDevEmpty)
                        else LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(vertical = 6.dp)) {
                            if (ck.isNotEmpty()) item { DevHead(stringResource(R.string.brDevCookies)) }
                            items(ck) { k -> DevKV(k.name, k.value ?: stringResource(R.string.brHttpOnly), mono, dim = k.value == null,
                                copy = { a.copyText(k.value ?: k.name, R.string.brCopiedText) }) { a.delCookie(t, k.name); rev++ } }
                            if (s != null && s.local.isNotEmpty()) item { DevHead(stringResource(R.string.brLocalSt)) }
                            if (s != null) items(s.local) { (k, v) -> DevKV(k, v, mono, copy = { a.copyText(v, R.string.brCopiedText) }) { a.delStorage(t, 'l', k); rev++ } }
                            if (s != null && s.session.isNotEmpty()) item { DevHead(stringResource(R.string.brSessionSt)) }
                            if (s != null) items(s.session) { (k, v) -> DevKV(k, v, mono, copy = { a.copyText(v, R.string.brCopiedText) }) { a.delStorage(t, 's', k); rev++ } }
                            if (s != null && s.idb.isNotEmpty()) item { DevHead("IndexedDB") }
                            if (s != null) items(s.idb) { n -> DevKV(n, "", mono, copy = { a.copyText(n, R.string.brCopiedText) }) { a.delStorage(t, 'i', n); rev++ } }
                        }
                    }
                    3 -> {
                        val p = a.picked
                        if (p == null) Column(Modifier.align(Alignment.Center).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(stringResource(R.string.brElsEmpty), color = c.mute, fontSize = 15.sp, textAlign = TextAlign.Center)
                            if (a.toolsOk) TextButton({ a.startPick(BrDev.PICK_INSPECT) }) { Text(stringResource(R.string.brPickEl), color = c.tint) }
                        } else LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp)) {
                            item { Text(p.sel, Modifier.fillMaxWidth().clickable { a.copyText(p.sel, R.string.brCopiedText) }, color = c.tint, style = mono.copy(fontSize = 13.sp)) }
                            item {
                                Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    DevChip(BrIcons.Eye, stringResource(R.string.brElHide)) { a.hidePicked(t, p.sel, false) }
                                    DevChip(BrIcons.Trash, stringResource(R.string.brElHideAlways)) { a.hidePicked(t, p.sel, true) }
                                }
                            }
                            item { DevHead(stringResource(R.string.brElStyles)) }
                            items(p.styles) { (k, v) -> Text("$k: $v", Modifier.padding(vertical = 2.dp), color = c.fg, style = mono, maxLines = 2, overflow = TextOverflow.Ellipsis) }
                            item { DevHead("HTML") }
                            item { Text(p.html, Modifier.fillMaxWidth().clickable { a.copyText(p.html, R.string.brCopiedText) }, color = c.fg, style = mono, maxLines = 40, overflow = TextOverflow.Ellipsis) }
                        }
                    }
                    4 -> {
                        val ls = srcLines
                        if (ls == null) empty(R.string.brDevEmpty)
                        else LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(vertical = 6.dp)) {
                            itemsIndexed(ls) { i, l ->
                                Row(Modifier.fillMaxWidth().padding(end = 8.dp)) {
                                    Text("${i + 1}", Modifier.width(44.dp).padding(end = 8.dp), color = c.mute, style = mono.copy(textAlign = TextAlign.End))
                                    Text(l, Modifier.weight(1f), color = c.fg, style = mono)
                                }
                            }
                        }
                    }
                    else -> {
                        val p = pf
                        if (p == null) empty(R.string.brPerfNone)
                        else LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(vertical = 6.dp)) {
                            item { PerfRow(stringResource(R.string.brPerfTtfb), ms(p.ttfb), BrDev.grade("ttfb", p.ttfb)) }
                            item { PerfRow(stringResource(R.string.brPerfFcp), ms(p.fcp), BrDev.grade("fcp", p.fcp)) }
                            item { PerfRow(stringResource(R.string.brPerfLcp), ms(p.lcp), BrDev.grade("lcp", p.lcp)) }
                            item { PerfRow(stringResource(R.string.brPerfLoad), ms(p.load), BrDev.grade("load", p.load)) }
                            item { PerfRow(stringResource(R.string.brPerfCls), if (p.cls < 0) "—" else "%.2f".format(java.util.Locale.US, p.cls / 1000.0), BrDev.grade("cls", p.cls)) }
                            item { PerfRow(stringResource(R.string.brPerfRes), "${p.res}", -1) }
                            item { PerfRow(stringResource(R.string.brPerfKb), if (p.kb >= 1024) "%.1f MB".format(java.util.Locale.US, p.kb / 1024.0) else "${p.kb} KB", -1) }
                            item { PerfRow(stringResource(R.string.brPerfDom), "${p.dom}", -1) }
                        }
                    }
                }
            }
            if (pane == 0) {
                val jsOn = a.siteJs(t)
                Row(Modifier.padding(12.dp).fillMaxWidth().heightIn(min = 48.dp).glass(c, RoundedCornerShape(16.dp), c.fill).padding(start = 14.dp, end = 4.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    BasicTextField(code, { code = it }, Modifier.weight(1f).padding(vertical = 12.dp), enabled = jsOn, maxLines = 5, textStyle = mono.copy(color = c.fg, fontSize = 14.sp),
                        cursorBrush = SolidColor(c.tint), keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                        keyboardActions = KeyboardActions(onGo = { a.runJs(t, code); code = ""; tick++ }),
                        decorationBox = { inner -> Box { if (code.isEmpty()) Text(stringResource(if (jsOn) R.string.brDevHint else R.string.brDevNoJs), color = c.mute, style = mono.copy(fontSize = 14.sp)); inner() } })
                    TextButton({ a.runJs(t, code); code = ""; tick++ }, enabled = jsOn && code.isNotBlank()) { Text(stringResource(R.string.brDevRun), color = if (jsOn && code.isNotBlank()) c.tint else c.dis) }
                }
            } else Spacer(Modifier.height(12.dp))
        }
    }
}

/* ---------- הגל השלישי (01/11/2026, BrDev): אבני בניין של כלי המפתחים ---------- */

@Composable
private fun heUi(): Boolean = LocalConfiguration.current.locales[0].language.let { it == "he" || it == "iw" }

private fun ms(v: Int): String = if (v < 0) "—" else if (v < 1000) "$v ms" else "%.1f s".format(java.util.Locale.US, v / 1000.0)

/** גלולה קטנה עם סמל — הכלים שבגיליון (on = פועל עכשיו) */
@Composable
private fun DevChip(icon: ImageVector, label: String, on: Boolean = false, click: () -> Unit) {
    val c = LocalBr.current
    Row(Modifier.height(36.dp).glass(c, RoundedCornerShape(18.dp), if (on) c.tint.copy(alpha = 0.18f) else c.fill).clickable(onClick = click).padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(18.dp), tint = if (on) c.tint else c.fg)
        Spacer(Modifier.width(6.dp))
        Text(label, color = if (on) c.tint else c.fg, fontSize = 14.sp, maxLines = 1)
    }
}

@Composable
private fun DevHead(s: String) {
    val c = LocalBr.current
    Text(s, Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 4.dp), color = c.mute, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
}

/** שורת מפתח/ערך: נגיעה מעתיקה, ✕ מוחק */
@Composable
private fun DevKV(k: String, v: String, mono: TextStyle, dim: Boolean = false, copy: () -> Unit, del: () -> Unit) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().clickable(onClick = copy).padding(start = 12.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(k, color = c.fg, style = mono.copy(fontWeight = FontWeight.Bold), maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (v.isNotEmpty()) Text(v, color = if (dim) c.mute else c.fg, style = mono.copy(fontSize = 11.sp), maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
        IBtn(BrIcons.CClose, stringResource(R.string.brDelete), size = 40.dp, iconSize = 18.dp, tint = c.mute, on = del)
    }
    HorizontalDivider(thickness = 0.5.dp, color = c.line)
}

/** מדד בדוח המהירות: נקודה ירוקה/כתומה/אדומה לפי הספים (‎-1 = בלי דירוג) */
@Composable
private fun PerfRow(label: String, v: String, g: Int) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().height(44.dp).padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(when (g) { 0 -> Color(0xFF34C759); 1 -> Color(0xFFFF9F0A); 2 -> Color(0xFFFF453A); else -> Color.Transparent }))
        Spacer(Modifier.width(12.dp))
        Text(label, Modifier.weight(1f), color = c.fg, fontSize = 15.sp)
        Text(v, color = c.fg, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(textDirection = TextDirection.Ltr))
    }
    HorizontalDivider(thickness = 0.5.dp, color = c.line)
}

/** הפס הצף מעל הדף כשכלי פועל: בחירת רכיב (5), מחיקת רכיבים (63), עריכת הדף (8), הקלטה (66) — הדף נשאר נגיש לנגיעות */
@Composable
private fun ToolFloat(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val mode = a.pickMode; val rec = a.recTab === t; val edit = t.editing
    if (mode == 0 && !rec && !edit) return
    val dy = with(LocalDensity.current) { 88.dp.roundToPx() }
    androidx.compose.ui.window.Popup(alignment = Alignment.BottomCenter, offset = androidx.compose.ui.unit.IntOffset(0, -dy)) {
        Row(Modifier.padding(horizontal = 16.dp).heightIn(min = 52.dp).glass(c, RoundedCornerShape(26.dp)).padding(start = 16.dp, end = 6.dp),
            verticalAlignment = Alignment.CenterVertically) {
            val (icon, label) = when {
                mode == BrDev.PICK_INSPECT -> BrIcons.Select to stringResource(if (a.floatPick) R.string.brFloatHint else R.string.brPickHint)
                mode == BrDev.PICK_ZAP -> BrIcons.Trash to stringResource(R.string.brZapHint, a.zappedNow.size)
                edit -> BrIcons.Edit to stringResource(R.string.brEditHint)
                else -> BrIcons.Rec to stringResource(R.string.brRecHint, a.recSteps.count { it.k != 'n' })
            }
            Icon(icon, null, Modifier.size(20.dp), tint = if (rec && mode == 0 && !edit) Color(0xFFFF3B30) else c.tint)
            Spacer(Modifier.width(10.dp))
            Text(label, Modifier.widthIn(max = 220.dp), color = c.fg, fontSize = 15.sp, maxLines = 2)
            when {
                mode == BrDev.PICK_INSPECT -> TextButton({ a.endPick(false) }) { Text(stringResource(R.string.brCancel), color = c.tint) }
                mode == BrDev.PICK_ZAP -> {
                    if (a.zappedNow.isNotEmpty()) TextButton({ a.endPick(true) }) { Text(stringResource(R.string.brZapAlways), color = c.tint) }
                    TextButton({ a.endPick(false) }) { Text(stringResource(R.string.brDone), color = c.tint, fontWeight = FontWeight.SemiBold) }
                }
                edit -> TextButton({ a.toggleEdit(t) }) { Text(stringResource(R.string.brDone), color = c.tint, fontWeight = FontWeight.SemiBold) }
                else -> {
                    TextButton({ a.stopRec(false) }) { Text(stringResource(R.string.brCancel), color = c.tint) }
                    TextButton({ a.stopRec(true) }) { Text(stringResource(R.string.brSave), color = c.tint, fontWeight = FontWeight.SemiBold) }
                }
            }
        }
    }
}

/** תיבת טקסט בזכוכית (בעורך הסקריפטים) */
@Composable
private fun DevField(v: String, set: (String) -> Unit, hint: String, mono: Boolean = false, ltr: Boolean = false, height: Dp? = null) {
    val c = LocalBr.current
    val style = TextStyle(color = c.fg, fontSize = if (mono) 13.sp else 16.sp, fontFamily = if (mono) androidx.compose.ui.text.font.FontFamily.Monospace else null,
        textDirection = if (ltr || mono) TextDirection.Ltr else TextDirection.Content)
    Box(Modifier.fillMaxWidth().then(if (height != null) Modifier.height(height) else Modifier.heightIn(min = 48.dp))
        .glass(c, RoundedCornerShape(14.dp), c.fill).padding(horizontal = 14.dp, vertical = 12.dp)) {
        BasicTextField(v, set, Modifier.fillMaxSize(), singleLine = height == null, cursorBrush = SolidColor(c.tint), textStyle = style,
            decorationBox = { inner -> Box { if (v.isEmpty()) Text(hint, color = c.mute, style = style.copy(color = c.mute)); inner() } })
    }
}

/* ---------- 67 סקריפטים של משתמשים ---------- */

@Composable
private fun ScriptsScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brScripts), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brScriptsFoot)) {
                IRow(stringResource(R.string.brScriptNew), lead = { Tile(BrIcons.CPlus, c.icon) }, color = c.tint, chevron = false) {
                    a.editScript = BrDev.UScript(System.currentTimeMillis().toString(36), "", a.tabs.firstOrNull { it === a.cur }?.url?.let { BrStore.hostOf(it) } ?: "", "")
                }
            }
        }
        if (a.uscripts.isNotEmpty()) item {
            Group {
                a.uscripts.forEachIndexed { i, s ->
                    if (i > 0) Sep()
                    IRow(s.name.ifEmpty { s.match }, s.match, lead = { Tile(BrIcons.Code, if (s.sensitive) Color(0xFFFF3B30) else Color(0xFF3A3A3C)) }, ltrSub = true, chevron = false,
                        trailing = { IosSwitch(s.on) { v -> a.saveScript(s.copy(on = v)) } }) { a.editScript = s }
                }
            }
        }
    }
    a.editScript?.let { ScriptEditor(a, it) }
}

@Composable
private fun ScriptEditor(a: BrowserActivity, s0: BrDev.UScript) {
    val c = LocalBr.current
    var name by remember(s0.id) { mutableStateOf(s0.name) }
    var match by remember(s0.id) { mutableStateOf(s0.match) }
    var code by remember(s0.id) { mutableStateOf(s0.code) }
    var sens by remember(s0.id) { mutableStateOf(s0.sensitive) }
    var askSens by remember { mutableStateOf(false) }
    val exists = a.uscripts.any { it.id == s0.id }
    val ok = match.isNotBlank() && code.isNotBlank()
    Dialog(onDismissRequest = { a.editScript = null }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.fillMaxSize().ambient(c).statusBarsPadding().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(bottom = 16.dp)) {
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                TextButton({ a.editScript = null }) { Text(stringResource(R.string.brCancel), color = c.tint) }
                Text(stringResource(R.string.brScripts), Modifier.weight(1f), color = c.fg, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, maxLines = 1)
                TextButton({ a.saveScript(s0.copy(name = name.trim().take(60), match = match.trim().take(500), code = code.take(BrDev.CODE_MAX), sensitive = sens)); a.editScript = null }, enabled = ok) {
                    Text(stringResource(R.string.brSave), color = if (ok) c.tint else c.dis, fontWeight = FontWeight.SemiBold)
                }
            }
            Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                DevField(name, { name = it }, stringResource(R.string.brScriptName))
                DevField(match, { match = it }, stringResource(R.string.brScriptMatch), ltr = true)
                DevField(code, { code = it }, "document.querySelector('…').remove()", mono = true, height = 300.dp)
            }
            Spacer(Modifier.height(12.dp))
            Group(footer = stringResource(R.string.brScriptSensFoot)) {
                IRow(stringResource(R.string.brScriptSens), lead = { Tile(BrIcons.Warn, Color(0xFFFF3B30)) }, chevron = false,
                    trailing = { IosSwitch(sens) { v -> if (v) askSens = true else sens = false } })
            }
            if (exists) Group { IRow(stringResource(R.string.brDelete), color = Color(0xFFFF3B30), chevron = false) { a.delScript(s0.id); a.editScript = null } }
        }
    }
    if (askSens) AlertDialog(onDismissRequest = { askSens = false }, containerColor = c.card,
        text = { Text(stringResource(R.string.brScriptSensQ), color = c.fg, fontSize = 15.sp) },
        confirmButton = { TextButton({ askSens = false; sens = true }) { Text(stringResource(R.string.brScriptAllow), color = Color(0xFFFF3B30)) } },
        dismissButton = { TextButton({ askSens = false }) { Text(stringResource(R.string.brCancel), color = c.tint) } })
}

/* ---------- 65 מעקב אחרי דפים ---------- */

@Composable
private fun WatchesScreen(a: BrowserActivity) {
    val c = LocalBr.current
    LaunchedEffect(Unit) { while (true) { a.watchReload(); delay(3000) } }   // ה־Worker כותב ברקע — המסך מתעדכן
    SubPage(stringResource(R.string.brWatches), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brWatchesFoot)) {
                if (a.watches.isEmpty()) IRow(stringResource(R.string.brWatchEmpty), lead = { Tile(BrIcons.Bell, c.icon) }, chevron = false)
                else IRow(stringResource(R.string.brWatchNow), lead = { Tile(BrIcons.CRefresh, c.icon) }, color = c.tint, chevron = false) { BrWatch.checkNow(a) }
            }
        }
        if (a.watches.isNotEmpty()) item {
            Group {
                a.watches.forEachIndexed { i, w ->
                    if (i > 0) Sep()
                    val sub = if (w.changed > 0) stringResource(R.string.brWatchNew) + (if (w.diff.isNotEmpty()) " · " + w.diff else "")
                              else BrStore.hostOf(w.url) + " · " + (if (w.at > 0) stringResource(R.string.brWatchAt, ago(w.at)) else stringResource(R.string.brWatchNever))
                    IRow(w.title.ifEmpty { BrStore.hostOf(w.url) }, sub, lead = { Tile(BrIcons.Bell, if (w.changed > 0) Color(0xFFFF3B30) else c.icon) }, chevron = false,
                        trailing = {
                            Box {
                                var open by remember { mutableStateOf(false) }
                                TextButton({ open = true }) { Text(stringResource(R.string.brEveryH, w.every), color = c.tint, fontSize = 14.sp) }
                                DropdownMenu(open, { open = false }, containerColor = c.card) {
                                    BrDev.EVERY.forEach { h -> DropdownMenuItem({ Text(stringResource(R.string.brEveryH, h)) }, { open = false; a.watchSet(w.id) { it.copy(every = h) } },
                                        trailingIcon = { if (h == w.every) Icon(BrIcons.Check, null, tint = c.tint) }) }
                                }
                            }
                            IBtn(BrIcons.Trash, stringResource(R.string.brDelete), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.watchDel(w.id) }
                        }) { a.watchOpen(w) }
                }
            }
        }
    }
}

/* ---------- 66 הקלטות ---------- */

@Composable
private fun MacrosScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brMacros), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brMacrosFoot)) {
                if (a.macros.isEmpty()) IRow(stringResource(R.string.brMacroEmpty), lead = { Tile(BrIcons.Rec, c.icon) }, chevron = false)
                else a.macros.forEachIndexed { i, m ->
                    if (i > 0) Sep()
                    IRow(m.name, BrStore.hostOf(m.url) + " · " + stringResource(R.string.brMacroSteps, m.steps.count { it.k != 'n' }),
                        lead = { Tile(BrIcons.Rec, Color(0xFFFF3B30)) }, chevron = false,
                        trailing = { IBtn(BrIcons.Trash, stringResource(R.string.brDelete), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.putMacros(a.macros.filter { it.id != m.id }) } }) { a.play(m) }
                }
            }
        }
    }
}

/** 42 חלונות קופצים לאתר: רק אחרי נגיעה (ברירת המחדל) / מותר / חסום */
@Composable
private fun PopRow(v: Int, set: (Int) -> Unit) {
    val c = LocalBr.current
    var open by remember { mutableStateOf(false) }
    val label = @Composable { x: Int -> stringResource(when (x) { 1 -> R.string.brAllowed; -1 -> R.string.brBlocked; else -> R.string.brPopGesture }) }
    Box {
        IRow(stringResource(R.string.brSitePop), lead = { Tile(BrIcons.OpenNew, Color(0xFF5856D6)) }, value = label(v)) { open = true }
        DropdownMenu(open, { open = false }, containerColor = c.card) {
            listOf(0, 1, -1).forEach { x -> DropdownMenuItem({ Text(label(x)) }, { open = false; set(x) }, trailingIcon = { if (x == v) Icon(BrIcons.Check, null, tint = c.tint) }) }
        }
    }
}

/** מעבדה: יכולות חדשות שאפשר לכבות, ומילות הקיצור של שורת הכתובת */
@Composable
private fun LabScreen(a: BrowserActivity) {
    SubPage(stringResource(R.string.brLab), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group {
                IRow(stringResource(R.string.brLabHe), stringResource(R.string.brLabHeSub), lead = { Tile(BrIcons.CTranslate, Color(0xFF007AFF)) }, chevron = false,
                    trailing = { IosSwitch(a.heFix) { a.pickHeFix(it) } })
                Sep()
                IRow(stringResource(R.string.brLabClean), stringResource(R.string.brLabCleanSub), lead = { Tile(BrIcons.Shield, Color(0xFF34C759)) }, chevron = false,
                    trailing = { IosSwitch(a.cleanCopy) { a.pickCleanCopy(it) } })
            }
        }
        item {
            Group(stringResource(R.string.brLabKeys), stringResource(R.string.brLabKeysFoot)) {
                BrPro.KEYWORDS.forEachIndexed { i, k ->
                    if (i > 0) Sep()
                    IRow(k.name, lead = { Tile(BrIcons.CSearch, Color(0xFF8E8E93)) }, value = null, chevron = false,
                        trailing = { Text(k.key, color = LocalBr.current.tint, fontSize = 16.sp, fontWeight = FontWeight.SemiBold) })
                }
            }
        }
    }
}


/* ======================= הגל השני (01/11/2026): כרטיסיות, שורת הכתובת ונוחות ======================= */

/** 36: מה מוצג בכרטיסייה חדשה (סיביות ב־BrPrefs.ntp) */
const val NTP_LOGO = 1
const val NTP_SITES = 2
const val NTP_RESUME = 4
const val NTP_RECENT = 8

/** 13 מסך מפוצל: שני חלונות קבועים במקום (למעלה/למטה, או זה לצד זה במסך רחב), הפעיל במסגרת בצבע הפעולה */
@Composable
private fun SplitView(a: BrowserActivity, t: BrTab, sp: BrTab, row: Boolean) {
    val c = LocalBr.current
    val first = if (a.splitFirst) t else sp
    val second = if (a.splitFirst) sp else t
    @Composable fun P(x: BrTab, m: Modifier) {
        val on = x === t
        // מסגרת = רקע עם ריפוד (לא ציור מעל ה־WebView — Compose מעל WebView לא מוצג בטלפון)
        Box(m.background(if (on) c.tint else c.line).padding(if (on) 2.dp else 1.dp).background(c.page)) { Pane(a, x, active = on) }
    }
    if (row) Row(Modifier.fillMaxSize()) {
        P(first, Modifier.weight(1f).fillMaxHeight()); SplitBar(a, true); P(second, Modifier.weight(1f).fillMaxHeight())
    } else Column(Modifier.fillMaxSize()) {
        P(first, Modifier.weight(1f).fillMaxWidth()); SplitBar(a, false); P(second, Modifier.weight(1f).fillMaxWidth())
    }
}

@Composable
private fun SplitBar(a: BrowserActivity, vertical: Boolean) {
    val c = LocalBr.current
    val swap = stringResource(R.string.brSplitSwap); val end = stringResource(R.string.brSplitEnd)
    if (vertical) Column(Modifier.width(36.dp).fillMaxHeight().background(c.bar), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        IBtn(BrIcons.Split, swap, size = 36.dp, iconSize = 20.dp, tint = c.mute) { a.focusSplit() }
        IBtn(BrIcons.CClose, end, size = 36.dp, iconSize = 18.dp, tint = c.mute) { a.endSplit() }
    } else Row(Modifier.height(32.dp).fillMaxWidth().background(c.bar), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        IBtn(BrIcons.Split, swap, size = 32.dp, iconSize = 20.dp, tint = c.mute) { a.focusSplit() }
        Spacer(Modifier.width(24.dp))
        IBtn(BrIcons.CClose, end, size = 32.dp, iconSize = 18.dp, tint = c.mute) { a.endSplit() }
    }
}

/** 19 פס כרטיסיות עליון (לפי ת־עיצוב של לשוניות במחשב): נעוצות — רק הסמל; הפעילה — כרטיס זכוכית; "+" בסוף */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun TabStrip(a: BrowserActivity) {
    val c = LocalBr.current
    val t = a.cur
    val priv = t?.private == true
    val list = a.tabs.filter { it.private == priv }
    val st = rememberLazyListState()
    LaunchedEffect(t?.id, list.size) {
        val i = list.indexOf(t)
        if (i >= 0 && st.layoutInfo.visibleItemsInfo.none { it.index == i && it.offset >= 0 && it.offset + it.size <= st.layoutInfo.viewportEndOffset }) st.animateScrollToItem(i)
    }
    Row(Modifier.fillMaxWidth().height(44.dp).padding(start = 8.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        LazyRow(Modifier.weight(1f).fillMaxHeight(), state = st, horizontalArrangement = Arrangement.spacedBy(4.dp), contentPadding = PaddingValues(vertical = 5.dp)) {
            items(list, key = { it.id }) { x ->
                val on = x === t
                val shape = RoundedCornerShape(12.dp)
                Row(Modifier.width(if (x.pinned) 44.dp else 180.dp).fillMaxHeight()
                    .then(if (on) Modifier.glass(c, shape) else Modifier.clip(shape).background(if (x === a.split) c.fill else Color.Transparent))
                    .combinedClickable(onLongClick = { if (!x.private) a.togglePin(x) }) { a.switchTo(x) }
                    .padding(start = if (x.pinned) 0.dp else 10.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = if (x.pinned) Arrangement.Center else Arrangement.Start) {
                    if (x.url.startsWith("http")) Fav(a, x.url, 16.dp, 4.dp, x.icon) else Icon(BrIcons.CGlobe, null, Modifier.size(16.dp), tint = c.mute)
                    if (!x.pinned) {
                        Spacer(Modifier.width(8.dp))
                        Text(x.title.ifEmpty { if (x.url.startsWith("http")) BrStore.hostOf(x.url) else stringResource(R.string.brNewTab) }, Modifier.weight(1f),
                            color = if (on) c.fg else c.mute, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = if (on) FontWeight.Medium else FontWeight.Normal)
                        IBtn(BrIcons.CClose, stringResource(R.string.brCloseTab), size = 30.dp, iconSize = 14.dp, tint = c.mute) { a.close(x) }
                    }
                }
            }
        }
        IBtn(BrIcons.CPlus, stringResource(R.string.brNewTab), size = 40.dp, iconSize = 22.dp) { a.newTab("", private = priv) }
    }
}

/** 35: כפתור בסרגל לפי המזהה (BrPro.TOOLS); כפתור שלא שייך לדף הזה (שיתוף בכרטיסייה חדשה) — לא מוצג */
@Composable
private fun ToolBtn(a: BrowserActivity, id: String, ntp: Boolean) {
    val c = LocalBr.current
    val t = a.cur
    val web = t?.url?.startsWith("http") == true
    @Suppress("UNUSED_VARIABLE") val rev = a.markRev
    when (id) {
        "newtab" -> if (!ntp) Box(Modifier.width(52.dp), contentAlignment = Alignment.Center) {
            IBtn(BrIcons.CNewTab, stringResource(R.string.brNewTab)) { a.newTab("", private = a.cur?.private == true) }
        }
        "home" -> if (!ntp) IBtn(BrIcons.CHome, stringResource(R.string.brHome)) { a.goHome() }
        "share" -> if (web) IBtn(BrIcons.CShare, stringResource(R.string.brMenuShare)) { a.share() }
        "star" -> if (web) { val m = BrStore.isMarked(t!!.url); IBtn(if (m) BrIcons.CStarOn else BrIcons.CStar, stringResource(if (m) R.string.brStarOff else R.string.brStar), tint = if (m) c.tint else null) { a.toggleMark() } }
        "reload" -> if (web) IBtn(BrIcons.CRefresh, stringResource(R.string.brRefresh)) { a.reload() }
        "downloads" -> IBtn(BrIcons.CDownloads, stringResource(R.string.brDownloads)) { a.openDownloads() }
        "translate" -> if (web) IBtn(BrIcons.CTranslate, stringResource(R.string.brTranslate)) { a.translate() }
        "find" -> if (web) IBtn(BrIcons.CFind, stringResource(R.string.brFind)) { a.startFind() }
        "quick" -> if (t?.private != true) IBtn(BrIcons.CDelete, stringResource(R.string.brQuick)) { a.quickAsk = true }
        "split" -> if (web || a.split != null) IBtn(BrIcons.Split, stringResource(R.string.brSplit), tint = if (a.split != null) c.tint else null) { a.toggleSplit() }
    }
}

private fun toolIcon(id: String): ImageVector = when (id) {
    "newtab" -> BrIcons.CNewTab; "home" -> BrIcons.CHome; "share" -> BrIcons.CShare; "star" -> BrIcons.CStar; "reload" -> BrIcons.CRefresh
    "downloads" -> BrIcons.CDownloads; "translate" -> BrIcons.CTranslate; "find" -> BrIcons.CFind; "quick" -> BrIcons.CDelete; else -> BrIcons.Split
}
private fun toolLabel(id: String): Int = when (id) {
    "newtab" -> R.string.brNewTab; "home" -> R.string.brHome; "share" -> R.string.brMenuShare; "star" -> R.string.brStar; "reload" -> R.string.brRefresh
    "downloads" -> R.string.brDownloads; "translate" -> R.string.brTranslate; "find" -> R.string.brFind; "quick" -> R.string.brQuick; else -> R.string.brSplit
}

/* ---------- 23 חיפוש ממוקד · 24 פעולות מהשורה ---------- */

private fun scopeIcon(s: BrPro.Scope): ImageVector = when (s) { BrPro.Scope.TABS -> BrIcons.Tab; BrPro.Scope.MARKS -> BrIcons.CStarOn; BrPro.Scope.HISTORY -> BrIcons.CHistory }
private fun scopeLabel(s: BrPro.Scope): Int = when (s) { BrPro.Scope.TABS -> R.string.brScopeTabs; BrPro.Scope.MARKS -> R.string.brScopeMarks; BrPro.Scope.HISTORY -> R.string.brScopeHist }
private fun actIcon(x: BrPro.Act): ImageVector = when (x) {
    BrPro.Act.CLEAR, BrPro.Act.QUICK -> BrIcons.CDelete; BrPro.Act.HISTORY -> BrIcons.CHistory; BrPro.Act.MARKS -> BrIcons.CStarOn
    BrPro.Act.SETTINGS -> BrIcons.CSettings; BrPro.Act.PRIVATE -> BrIcons.CIncognito; BrPro.Act.DOWNLOADS -> BrIcons.CDownloads
    BrPro.Act.PASSWORDS -> BrIcons.Key; BrPro.Act.TASKS -> BrIcons.Memory; BrPro.Act.SPLIT -> BrIcons.Split; BrPro.Act.SESSIONS -> BrIcons.Tab
}
private fun actLabel(x: BrPro.Act): Int = when (x) {
    BrPro.Act.CLEAR -> R.string.brClearData; BrPro.Act.QUICK -> R.string.brQuick; BrPro.Act.HISTORY -> R.string.brHistory; BrPro.Act.MARKS -> R.string.brBookmarks
    BrPro.Act.SETTINGS -> R.string.brSettings; BrPro.Act.PRIVATE -> R.string.brNewPrivate; BrPro.Act.DOWNLOADS -> R.string.brDownloads
    BrPro.Act.PASSWORDS -> R.string.brPwTitle; BrPro.Act.TASKS -> R.string.brTasks; BrPro.Act.SPLIT -> R.string.brSplit; BrPro.Act.SESSIONS -> R.string.brGroups
}

/** התוצאות של חיפוש ממוקד — רק מהמקור שנבחר (כרטיסיות פתוחות / סימניות / היסטוריה), עד 12 */
private fun LazyListScope.scoped(a: BrowserActivity, sc: BrPro.Scope, q: String) {
    item {
        val s = q.lowercase()
        fun hit(u: String, ti: String) = s.isEmpty() || ti.lowercase().contains(s) || u.lowercase().contains(s)
        val priv = a.cur?.private == true
        val tabs = if (sc == BrPro.Scope.TABS) a.tabs.filter { it.private == priv && it !== a.cur && it.url.startsWith("http") && hit(it.url, it.title) }.take(12) else emptyList()
        val rows = remember(sc, q, a.markRev) {
            when (sc) {
                BrPro.Scope.MARKS -> BrStore.marks.filter { hit(it.url, it.title) }.take(12).map { it.url to it.title }
                BrPro.Scope.HISTORY -> BrStore.history.asReversed().asSequence().filter { hit(it.url, it.title) }.distinctBy { it.url }.take(12).map { it.url to it.title }.toList()
                else -> emptyList()
            }
        }
        SugCard {
            Text(stringResource(scopeLabel(sc)), Modifier.padding(start = 56.dp, top = 12.dp, bottom = 4.dp), color = LocalBr.current.mute, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            if (tabs.isEmpty() && rows.isEmpty()) Text(stringResource(R.string.brScopeNone), Modifier.padding(start = 56.dp, bottom = 14.dp, end = 16.dp), color = LocalBr.current.mute, fontSize = 15.sp)
            tabs.forEachIndexed { i, t ->
                if (i > 0) SugSep()
                SugRow(BrIcons.Tab, t.title.ifEmpty { BrStore.hostOf(t.url) }, stringResource(R.string.brSwitchTab) + " · " + BrStore.hostOf(t.url), null) { a.switchTo(t) }
            }
            rows.forEachIndexed { i, (u, ti) ->
                if (i > 0) SugSep()
                SugRow(scopeIcon(sc), ti.ifEmpty { u }, BrStore.hostOf(u).ifEmpty { u }, null, ltrSub = true) { a.go(u) }
            }
        }
    }
}

/* ---------- 13 בחירת הכרטיסייה לחלון השני · 14 תצוגה מקדימה · 74 מחיקה מהירה ---------- */

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SplitPickSheet(a: BrowserActivity) {
    val c = LocalBr.current
    ModalBottomSheet(onDismissRequest = { a.splitPick = false }, containerColor = c.screen) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            SheetHead(stringResource(R.string.brSplit), stringResource(R.string.brSplitPick), close = { a.splitPick = false })
            Group {
                IRow(stringResource(R.string.brNewTab), lead = { Tile(BrIcons.CPlus, c.icon) }, color = c.tint, chevron = false) { a.startSplit(null) }
                a.splitCands().forEach { x ->
                    Sep()
                    IRow(x.title.ifEmpty { BrStore.hostOf(x.url) }, BrStore.hostOf(x.url), lead = { Fav(a, x.url, 24.dp, 6.dp, x.icon) }, chevron = false, ltrSub = true) { a.startSplit(x) }
                }
            }
        }
    }
}

/** תצוגה מקדימה לקישור (לפי ת־עיצוב של "תצוגה מקדימה של דף"): חלון צף של 72% מהגובה, הדף חי בתוכו, ופתיחה בכרטיסייה.
 *  חלון ולא גיליון — גרירה בדף לא סוגרת אותו */
@Composable
private fun PreviewSheet(a: BrowserActivity, url: String) {
    val c = LocalBr.current
    val priv = a.cur?.private == true
    var at by remember(url) { mutableStateOf(url) }
    var title by remember(url) { mutableStateOf("") }
    val h = (LocalConfiguration.current.screenHeightDp * 0.72f).dp
    Dialog(onDismissRequest = { a.preview = null }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(Modifier.padding(horizontal = 12.dp).fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(c.screen).padding(top = 8.dp)) {
            SheetHead(title.ifEmpty { BrStore.hostOf(at) }, at, lead = { Fav(a, at, 32.dp, 8.dp) }, close = { a.preview = null })
            Box(Modifier.padding(horizontal = 16.dp).padding(bottom = 12.dp).fillMaxWidth().height(44.dp).redGlass(RoundedCornerShape(22.dp)).clickable { a.previewOpen(at) },
                contentAlignment = Alignment.Center) { Text(stringResource(R.string.brPreviewOpen), color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Medium) }
            AndroidView({ _ -> a.previewWeb(priv, { at = it }, { title = it }).also { it.loadUrl(url) } },
                Modifier.fillMaxWidth().height(h), onRelease = { a.previewKill(it) })
        }
    }
}

@Composable
private fun QuickDialog(a: BrowserActivity) {
    val c = LocalBr.current
    var pick by remember { mutableStateOf(0) }
    val labels = listOf(R.string.brQuick15, R.string.brQuick60, R.string.brQuickDay)
    AlertDialog(onDismissRequest = { a.quickAsk = false }, containerColor = c.card,
        icon = { Icon(BrIcons.CDelete, null, tint = c.tint) },
        title = { Text(stringResource(R.string.brQuickTitle)) },
        text = {
            Column {
                Text(stringResource(R.string.brQuickSub), color = c.mute, fontSize = 14.sp, lineHeight = 20.sp)
                Spacer(Modifier.height(8.dp))
                labels.forEachIndexed { i, l ->
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { pick = i }.padding(vertical = 10.dp, horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(20.dp).clip(CircleShape).border(2.dp, if (pick == i) c.tint else c.mute, CircleShape), contentAlignment = Alignment.Center) {
                            if (pick == i) Box(Modifier.size(10.dp).clip(CircleShape).background(c.tint))
                        }
                        Spacer(Modifier.width(12.dp))
                        Text(stringResource(l), color = c.fg, fontSize = 16.sp)
                    }
                }
            }
        },
        confirmButton = { TextButton({ a.quickDelete(BrPro.QUICK[pick]) }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) } },
        dismissButton = { TextButton({ a.quickAsk = false }) { Text(stringResource(R.string.brCancel), color = c.tint) } })
}

/* ---------- 15 מנהל המשימות ---------- */

@Composable
private fun TasksScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Suppress("UNUSED_VARIABLE") val rev = a.tasksRev
    var tick by remember { mutableStateOf(0) }
    LaunchedEffect(Unit) { while (true) { delay(2000); tick++ } }
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val mem = remember(tick) {
        val mi = android.os.Debug.MemoryInfo().also { android.os.Debug.getMemoryInfo(it) }
        val am = ctx.getSystemService(android.content.Context.ACTIVITY_SERVICE) as android.app.ActivityManager
        val di = android.app.ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        Triple(mi.totalPss / 1024, di.availMem / (1L shl 20), di.totalMem / (1L shl 20))
    }
    val live = a.tabs.count { it.web != null }
    SubPage(stringResource(R.string.brTasks), onBack = { a.screen = BrowserActivity.Screen.PAGE }) {
        item {
            Group(stringResource(R.string.brTasksMem), stringResource(R.string.brTasksFoot)) {
                IRow(stringResource(R.string.brTasksApp), lead = { Tile(BrIcons.Memory, c.icon) }, value = stringResource(R.string.brMb, mem.first), chevron = false)
                Sep()
                IRow(stringResource(R.string.brTasksLive), lead = { Tile(BrIcons.Tab, c.icon) }, value = "$live / ${a.liveCap()}", chevron = false)
                Sep()
                IRow(stringResource(R.string.brTasksDevice), lead = { Tile(BrIcons.Phone, c.icon) }, value = stringResource(R.string.brTasksFree, mem.second, mem.third), chevron = false)
                if (a.batterySaving()) { Sep(); IRow(stringResource(R.string.brBatteryOn), lead = { Tile(BrIcons.Speed, c.icon) }, chevron = false) }
            }
        }
        item {
            Group(stringResource(R.string.brTasksTabs)) {
                a.tabs.forEachIndexed { i, x ->
                    if (i > 0) Sep()
                    val st = buildList {
                        add(stringResource(when { x === a.cur -> R.string.brTaskOn; x === a.split -> R.string.brTaskSplit; x.web != null -> R.string.brTaskLive; else -> R.string.brTaskSleep }))
                        if (x.private) add(stringResource(R.string.brPrivate))
                        if (x.playing) add(stringResource(R.string.brTaskPlay))
                        if (x.blocked > 0) add(stringResource(R.string.brTaskBlk, x.blocked))
                        x.net.all().size.takeIf { it > 0 && x.web != null }?.let { add(stringResource(R.string.brTaskNet, it)) }
                    }.joinToString(" · ")
                    IRow(x.title.ifEmpty { if (x.url.startsWith("http")) BrStore.hostOf(x.url) else stringResource(R.string.brNewTab) }, st,
                        lead = { if (x.url.startsWith("http")) Fav(a, x.url, 24.dp, 6.dp, x.icon) else Tile(BrIcons.CGlobe, c.icon) }, chevron = false,
                        trailing = {
                            Row {
                                if (x.web != null && x !== a.cur && x !== a.split) IBtn(BrIcons.Sleep, stringResource(R.string.brTaskSleepBtn), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.sleep(x) }
                                IBtn(BrIcons.CClose, stringResource(R.string.brCloseTab), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.close(x) }
                            }
                        }) { a.switchTo(x) }
                }
            }
        }
        item { Group { IRow(stringResource(R.string.brTasksSleepAll), lead = { Tile(BrIcons.Sleep, c.icon) }, color = c.tint, chevron = false) { a.sleepAll() } } }
    }
}

/* ---------- 17/18 קבוצות שמורות וסשנים ---------- */

@Composable
private fun GroupsScreen(a: BrowserActivity) {
    val c = LocalBr.current
    var ask by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var del by remember { mutableStateOf<BrPro.TabSet?>(null) }
    val named = a.sets.filter { !it.auto }
    val autos = a.sets.filter { it.auto }.sortedByDescending { it.at }
    val canSave = a.tabs.any { !it.private && it.url.startsWith("http") }
    @Composable fun sub(s: BrPro.TabSet) = pluralStringResource(R.plurals.brTabsN, s.tabs.size, s.tabs.size) + " · " + s.tabs.take(3).joinToString(", ") { BrStore.hostOf(it.first) }
    SubPage(stringResource(R.string.brGroups), onBack = { a.screen = BrowserActivity.Screen.PAGE }) {
        item {
            Group(footer = stringResource(R.string.brGroupsFoot)) {
                IRow(stringResource(R.string.brGroupSave), lead = { Tile(BrIcons.CPlus, c.icon) }, color = if (canSave) c.tint else c.dis, chevron = false) { if (canSave) { name = ""; ask = true } }
            }
        }
        if (named.isNotEmpty()) item {
            Group(stringResource(R.string.brGroupsNamed)) {
                named.forEachIndexed { i, s ->
                    if (i > 0) Sep()
                    IRow(s.name, sub(s), lead = { Tile(BrIcons.Tab, c.icon) }, chevron = false,
                        trailing = { IBtn(BrIcons.Trash, stringResource(R.string.brDelete), size = 40.dp, iconSize = 20.dp, tint = c.mute) { del = s } }) { a.openSet(s) }
                }
            }
        }
        if (autos.isNotEmpty()) item {
            Group(stringResource(R.string.brSessions), stringResource(R.string.brSessionsFoot)) {
                autos.forEachIndexed { i, s ->
                    if (i > 0) Sep()
                    IRow(ago(s.at), sub(s), lead = { Tile(BrIcons.CHistory, c.icon) }, chevron = false,
                        trailing = { IBtn(BrIcons.Trash, stringResource(R.string.brDelete), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.deleteSet(s) } }) { a.openSet(s) }
                }
            }
        }
    }
    if (ask) AlertDialog(onDismissRequest = { ask = false }, containerColor = c.card,
        title = { Text(stringResource(R.string.brGroupSave)) },
        text = {
            Box(Modifier.fillMaxWidth().height(48.dp).glass(c, RoundedCornerShape(14.dp), c.fill).padding(horizontal = 14.dp), contentAlignment = Alignment.CenterStart) {
                BasicTextField(name, { name = it.take(40) }, Modifier.fillMaxWidth(), singleLine = true, cursorBrush = SolidColor(c.tint),
                    textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Content),
                    decorationBox = { inner -> Box { if (name.isEmpty()) Text(stringResource(R.string.brGroupName), color = c.mute, fontSize = 16.sp); inner() } })
            }
        },
        confirmButton = { TextButton({ if (name.isNotBlank()) { ask = false; a.saveGroup(name) } }, enabled = name.isNotBlank()) { Text(stringResource(R.string.brSave), color = c.tint) } },
        dismissButton = { TextButton({ ask = false }) { Text(stringResource(R.string.brCancel), color = c.tint) } })
    del?.let { s ->
        AlertDialog(onDismissRequest = { del = null }, containerColor = c.card,
            text = { Text(stringResource(R.string.brGroupDelQ, s.name), color = c.fg, fontSize = 15.sp) },
            confirmButton = { TextButton({ del = null; a.deleteSet(s) }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) } },
            dismissButton = { TextButton({ del = null }) { Text(stringResource(R.string.brCancel), color = c.tint) } })
    }
}

/* ---------- 35 הסרגל · 19 פס הכרטיסיות · 40 מצב שולחן ---------- */

@Composable
private fun ToolbarScreen(a: BrowserActivity) {
    val c = LocalBr.current
    val on = a.tools
    val rest = BrPro.TOOLS.filter { it !in on }
    SubPage(stringResource(R.string.brToolbar), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(stringResource(R.string.brToolbarOn), stringResource(R.string.brToolbarFoot, BrPro.TOOLS_MAX)) {
                if (on.isEmpty()) IRow(stringResource(R.string.brToolbarEmpty), chevron = false)
                on.forEachIndexed { i, id ->
                    if (i > 0) Sep()
                    IRow(stringResource(toolLabel(id)), lead = { Tile(toolIcon(id), c.icon) }, chevron = false, trailing = {
                        Row {
                            IBtn(BrIcons.Up, stringResource(R.string.brMoveUp), size = 36.dp, iconSize = 20.dp, enabled = i > 0, tint = c.mute) { a.pickTools(BrPro.toolMove(on, id, -1)) }
                            IBtn(BrIcons.Down, stringResource(R.string.brMoveDown), size = 36.dp, iconSize = 20.dp, enabled = i < on.size - 1, tint = c.mute) { a.pickTools(BrPro.toolMove(on, id, 1)) }
                            IBtn(BrIcons.Minus, stringResource(R.string.brRemove), size = 36.dp, iconSize = 20.dp, tint = Color(0xFFFF3B30)) { a.pickTools(BrPro.toolToggle(on, id)) }
                        }
                    })
                }
            }
        }
        if (rest.isNotEmpty()) item {
            Group(stringResource(R.string.brToolbarMore)) {
                rest.forEachIndexed { i, id ->
                    if (i > 0) Sep()
                    val can = on.size < BrPro.TOOLS_MAX
                    IRow(stringResource(toolLabel(id)), lead = { Tile(toolIcon(id), c.icon) }, chevron = false, color = if (can) null else c.dis,
                        trailing = { IBtn(BrIcons.CPlus, stringResource(R.string.brAdd), size = 36.dp, iconSize = 20.dp, enabled = can, tint = c.tint) { a.pickTools(BrPro.toolToggle(on, id)) } })
                }
            }
        }
        item {
            Group(stringResource(R.string.brTabsLayout)) {
                IRow(stringResource(R.string.brStrip), stringResource(R.string.brStripSub), lead = { Tile(BrIcons.Tab, c.icon) }, chevron = false, trailing = { IosSwitch(a.strip) { a.pickStrip(it) } })
            }
        }
        item {
            Group(stringResource(R.string.brDesk), stringResource(R.string.brDeskFoot)) {
                listOf(R.string.brDeskAuto, R.string.brDeskOn, R.string.brDeskOff).forEachIndexed { i, l ->
                    if (i > 0) Sep()
                    IRow(stringResource(l), lead = { Tile(if (i == 2) BrIcons.Phone else BrIcons.CDesktop, c.icon) }, chevron = false,
                        trailing = { if (a.desk == i) Icon(BrIcons.Check, null, Modifier.size(22.dp), tint = c.tint) }) { a.pickDesk(i) }
                }
            }
        }
    }
}

/* ---------- 39 מחוות · 16 ביצועים · 36 הכרטיסייה החדשה · 38 מקלדת ---------- */

@Composable
private fun GesturesScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Composable fun row(bit: Int, t: Int, s: Int, ic: ImageVector) =
        IRow(stringResource(t), stringResource(s), lead = { Tile(ic, c.icon) }, chevron = false, trailing = { IosSwitch((a.gest and bit) != 0) { on -> a.pickGest(if (on) a.gest or bit else a.gest and bit.inv()) } })
    SubPage(stringResource(R.string.brGestures), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brGesturesFoot)) {
                row(BrPro.G_PULL, R.string.brGPull, R.string.brGPullSub, BrIcons.CRefresh); Sep()
                row(BrPro.G_SWIPE, R.string.brGSwipe, R.string.brGSwipeSub, BrIcons.Finger); Sep()
                row(BrPro.G_SWITCHER, R.string.brGSwitcher, R.string.brGSwitcherSub, BrIcons.CGrid)
            }
        }
    }
}

@Composable
private fun PerfScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brPerf), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(stringResource(R.string.brSaver), stringResource(R.string.brSaverFoot, a.liveBase())) {
                listOf(R.string.brSaverOff to R.string.brSaverOffSub, R.string.brSaverMid to R.string.brSaverMidSub, R.string.brSaverMax to R.string.brSaverMaxSub).forEachIndexed { i, (t, s) ->
                    if (i > 0) Sep()
                    IRow(stringResource(t), stringResource(s), lead = { Tile(BrIcons.Memory, c.icon) }, chevron = false,
                        trailing = { if (a.saver == i) Icon(BrIcons.Check, null, Modifier.size(22.dp), tint = c.tint) }) { a.pickSaver(i) }
                }
            }
        }
        item {
            Group {
                IRow(stringResource(R.string.brBattery), stringResource(R.string.brBatterySub), lead = { Tile(BrIcons.Speed, c.icon) }, chevron = false,
                    trailing = { IosSwitch(a.battery) { a.pickBattery(it) } })
                Sep()
                IRow(stringResource(R.string.brTasks), lead = { Tile(BrIcons.Sleep, c.icon) }) { a.screen = BrowserActivity.Screen.TASKS }
            }
        }
    }
}

@Composable
private fun NtpSetScreen(a: BrowserActivity) {
    val c = LocalBr.current
    @Composable fun row(bit: Int, t: Int, ic: ImageVector) =
        IRow(stringResource(t), lead = { Tile(ic, c.icon) }, chevron = false, trailing = { IosSwitch((a.ntpShow and bit) != 0) { on -> a.pickNtp(if (on) a.ntpShow or bit else a.ntpShow and bit.inv()) } })
    SubPage(stringResource(R.string.brNtpSet), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brNtpFoot)) {
                row(NTP_LOGO, R.string.brNtpLogo, BrIcons.CSearch); Sep()
                row(NTP_SITES, R.string.brNtpSites, BrIcons.CGrid); Sep()
                row(NTP_RESUME, R.string.brNtpResume, BrIcons.CDevices); Sep()
                row(NTP_RECENT, R.string.brNtpRecent, BrIcons.CHistory)
            }
        }
    }
}

private fun keyLabel(id: String): Int = when (id) {
    "newtab" -> R.string.brNewTab; "private" -> R.string.brNewPrivate; "close" -> R.string.brCloseTab; "reopen" -> R.string.brReopen
    "next" -> R.string.brKeyNext; "prev" -> R.string.brKeyPrev; "tab1" -> R.string.brKeyTabN; "address" -> R.string.brKeyAddress
    "reload" -> R.string.brRefresh; "find" -> R.string.brFind; "star" -> R.string.brStar; "history" -> R.string.brHistory
    "downloads" -> R.string.brDownloads; "marks" -> R.string.brBookmarks; "back" -> R.string.brBack; "fwd" -> R.string.brForward
    "zoomin" -> R.string.brKeyZoom; "split" -> R.string.brSplit; "tasks" -> R.string.brTasks; "clear" -> R.string.brClearData; else -> R.string.brKeys
}

@Composable
private fun KeysScreen(a: BrowserActivity) {
    val c = LocalBr.current
    SubPage(stringResource(R.string.brKeys), back = stringResource(R.string.brSettings), onBack = { a.screen = BrowserActivity.Screen.SETTINGS }) {
        item {
            Group(footer = stringResource(R.string.brKeysFoot)) {
                BrPro.KEYS_HELP.forEachIndexed { i, (k, id) ->
                    if (i > 0) Sep()
                    IRow(stringResource(keyLabel(id)), chevron = false, trailing = {
                        Text(k, Modifier.glass(c, RoundedCornerShape(8.dp), c.fill).padding(horizontal = 8.dp, vertical = 4.dp), color = c.fg, fontSize = 14.sp,
                            fontWeight = FontWeight.Medium, style = TextStyle(textDirection = TextDirection.Ltr))
                    })
                }
            }
        }
    }
}

/* ======================= הגל הרביעי (01/11/2026, BrRead): קריאה, צילום ומדיה ======================= */

/** הגיליון מ־⋮: כל הכלים של הגל ברשת אחת (במקום 14 שורות בתפריט) */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReadSheet(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    var clip by remember { mutableStateOf(false) }
    ModalBottomSheet(onDismissRequest = { a.readSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brReadTools), null, close = { a.readSheet = false })
            val speaking = a.speakAt != -2
            val items = buildList<Triple<Int, ImageVector, () -> Unit>> {
                add(Triple(R.string.brReader, BrIcons.Book) { a.openReader() })
                add(Triple(if (speaking) R.string.brSpeakStop else R.string.brSpeak, BrIcons.Headphones) { if (speaking) { a.stopSpeak(); a.readSheet = false } else a.speakSel(t) })
                if (!t.private) add(Triple(R.string.brSaveLater, BrIcons.Bookmark) { a.saveForLater() })
                add(Triple(R.string.brReadList, BrIcons.Lines) { a.readSheet = false; a.screen = BrowserActivity.Screen.READLIST })
                if (!t.private) add(Triple(R.string.brNotes, BrIcons.Edit) { a.readSheet = false; a.notesSheet = true })
                add(Triple(R.string.brPanel, BrIcons.Split) { a.openPanel(1) })
                add(Triple(R.string.brShotPage, BrIcons.Image) { a.shootPage() })
                add(Triple(R.string.brFrame, BrIcons.Camera) { a.shootFrame() })
                if (a.toolsOk) add(Triple(R.string.brClip, BrIcons.Rec) { clip = !clip })
                add(Triple(R.string.brPdf, BrIcons.Pdf) { a.cleanPdf() })
                add(Triple(R.string.brQr, BrIcons.Qr) { a.readSheet = false; a.qrFound = null; a.qrSheet = true })
                add(Triple(R.string.brFiles, BrIcons.Folder) { a.scanFiles() })
                if (a.toolsOk) add(Triple(R.string.brFloat, BrIcons.Pip) { a.startFloat() })
                add(Triple(R.string.brMedia, BrIcons.Play) { a.readSheet = false; a.mediaRefresh(); a.mediaSheet = true })
            }
            items.chunked(4).forEach { row ->
                Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp)) {
                    row.forEach { (l, ic, on) -> ToolTile(stringResource(l), ic, Modifier.weight(1f), on) }
                    repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
            if (clip) Row(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth().glass(c, RoundedCornerShape(16.dp)).padding(start = 16.dp, end = 6.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.brClipLen), Modifier.weight(1f), color = c.fg, fontSize = 16.sp)
                BrRead.CLIP_SECS.forEach { s -> TextButton({ a.startClip(s) }) { Text(stringResource(R.string.brSecs, s), color = c.tint, fontSize = 16.sp) } }
            }
        }
    }
}

@Composable
private fun ToolTile(label: String, icon: ImageVector, m: Modifier, on: () -> Unit) {
    val c = LocalBr.current
    Column(m.clip(RoundedCornerShape(14.dp)).clickable(onClick = on).padding(vertical = 10.dp, horizontal = 2.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(52.dp).glass(c, CircleShape, if (c.dark) Color(0x593A3A3C) else Color(0x8CFFFFFF)), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(24.dp), tint = c.tint)
        }
        Spacer(Modifier.height(6.dp))
        Text(label, color = c.fg, fontSize = 13.sp, lineHeight = 16.sp, maxLines = 2, textAlign = TextAlign.Center, overflow = TextOverflow.Ellipsis)
    }
}

/** הפס הצף בזמן הקראה או הקלטת קליפ (כמו של כלי המפתחים — כשאין כלי אחר פעיל) */
@Composable
private fun WaveFloat(a: BrowserActivity, t: BrTab?) {
    val c = LocalBr.current
    val speak = a.speakAt != -2; val clip = a.clipTab != null
    if (!speak && !clip) return
    if (a.pickMode != 0 || (a.recTab != null && a.recTab === t) || t?.editing == true) return
    val dy = with(LocalDensity.current) { 88.dp.roundToPx() }
    androidx.compose.ui.window.Popup(alignment = Alignment.BottomCenter, offset = androidx.compose.ui.unit.IntOffset(0, -dy)) {
        Row(Modifier.padding(horizontal = 16.dp).heightIn(min = 52.dp).glass(c, RoundedCornerShape(26.dp)).padding(start = 16.dp, end = 6.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Icon(if (clip) BrIcons.Rec else BrIcons.Headphones, null, Modifier.size(20.dp), tint = if (clip) Color(0xFFFF3B30) else c.tint)
            Spacer(Modifier.width(10.dp))
            Text(stringResource(if (clip) R.string.brClipRec else R.string.brSpeaking), color = c.fg, fontSize = 15.sp, maxLines = 1)
            if (clip) TextButton({ a.stopClip() }) { Text(stringResource(R.string.brSave), color = c.tint, fontWeight = FontWeight.SemiBold) }
            else TextButton({ a.stopSpeak() }) { Text(stringResource(R.string.brSpeakStop), color = c.tint, fontWeight = FontWeight.SemiBold) }
        }
    }
}

/* ---------- 31 מצב קריאה (מסך מלא) ---------- */

@Composable
private fun ReaderScreen(a: BrowserActivity) {
    val c = LocalBr.current
    val art = a.reader ?: run { LaunchedEffect(Unit) { a.screen = BrowserActivity.Screen.PAGE }; return }
    val speaking = a.speakArt == art && a.speakAt != -2
    var aa by remember { mutableStateOf(false) }
    SubPage(art.site.ifEmpty { BrStore.hostOf(art.url) }, back = stringResource(R.string.brBack), onBack = { a.screen = a.readerBack; a.reader = null }, actions = {
        IBtn(if (speaking) BrIcons.Pause else BrIcons.Headphones, stringResource(if (speaking) R.string.brSpeakStop else R.string.brSpeak), tint = c.tint) {
            if (speaking) a.stopSpeak() else a.speakArticle(art)
        }
        Box {
            IBtn(BrIcons.TextSize, stringResource(R.string.brTextSize), tint = c.tint) { aa = true }
            DropdownMenu(aa, { aa = false }, containerColor = c.card) {
                Row(Modifier.padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    ZoomBtn("A", 15, stringResource(R.string.brSmaller), a.readSize > 14) { a.pickReadSize(a.readSize - 1) }
                    Text("${a.readSize}", Modifier.width(48.dp), color = c.fg, fontSize = 17.sp, textAlign = TextAlign.Center)
                    ZoomBtn("A", 24, stringResource(R.string.brBigger), a.readSize < 30) { a.pickReadSize(a.readSize + 1) }
                }
                Text(stringResource(R.string.brRate), Modifier.padding(start = 16.dp, top = 12.dp, end = 16.dp), color = c.mute, fontSize = 13.sp)
                listOf(0.8f, 1f, 1.25f, 1.5f, 2f).forEach { r ->
                    DropdownMenuItem({ Text("×" + (if (r % 1f == 0f) r.toInt().toString() else r.toString())) }, { aa = false; a.pickRate(r) },
                        trailingIcon = { if (r == a.speakRate) Icon(BrIcons.Check, null, tint = c.tint) })
                }
            }
        }
        IBtn(BrIcons.Pdf, stringResource(R.string.brPdf), tint = c.tint) { a.printArticle(art) }
        if (a.readerBack == BrowserActivity.Screen.PAGE) IBtn(BrIcons.OpenNew, stringResource(R.string.brOpenPage), tint = c.tint) { a.screen = BrowserActivity.Screen.PAGE; a.reader = null }
        else IBtn(BrIcons.OpenNew, stringResource(R.string.brOpenPage), tint = c.tint) { a.reader = null; a.screen = BrowserActivity.Screen.PAGE; a.newTab(art.url) }
    }) {
        readerItems(a, art, a.readSize)
    }
}

/** המאמר עצמו — במסך המלא ובפאנל. נגיעה בפסקה בזמן הקראה = ממשיכים להקריא משם; הפסקה שמוקראת מודגשת */
private fun LazyListScope.readerItems(a: BrowserActivity, art: BrRead.Article, size: Int) {
    item {
        val c = LocalBr.current
        Column(Modifier.padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 8.dp)) {
            Text(art.title, color = c.fg, fontSize = (size + 8).sp, lineHeight = (size + 16).sp, fontWeight = FontWeight.Bold, style = TextStyle(textDirection = TextDirection.Content))
            val meta = listOf(art.byline, stringResource(R.string.brMins, art.minutes)).filter { it.isNotEmpty() }.joinToString(" · ")
            Text(meta, Modifier.padding(top = 6.dp), color = c.mute, fontSize = 14.sp, style = TextStyle(textDirection = TextDirection.Content))
        }
    }
    itemsIndexed(art.blocks) { i, b ->
        val c = LocalBr.current
        val on = a.speakArt == art && a.speakAt == i
        val st = TextStyle(textDirection = TextDirection.Content, fontFamily = if (b.k == 'h') null else androidx.compose.ui.text.font.FontFamily.Serif)
        Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.tint.copy(alpha = 0.14f) else Color.Transparent)
            .clickable(enabled = a.speakArt == art) { a.speakArticle(art, i) }.padding(horizontal = 8.dp, vertical = if (b.k == 'l') 3.dp else 7.dp)) {
            when (b.k) {
                'h' -> Text(b.t, color = c.fg, fontSize = (size + 3).sp, lineHeight = (size + 9).sp, fontWeight = FontWeight.SemiBold, style = st)
                'q' -> Row(Modifier.height(IntrinsicSize.Min)) {
                    Box(Modifier.width(3.dp).fillMaxHeight().background(c.mute.copy(alpha = 0.5f))); Spacer(Modifier.width(12.dp))
                    Text(b.t, color = c.mute, fontSize = size.sp, lineHeight = (size * 1.6f).sp, style = st)
                }
                'l' -> Text("•  " + b.t, color = c.fg, fontSize = size.sp, lineHeight = (size * 1.6f).sp, style = st)
                else -> Text(b.t, color = c.fg, fontSize = size.sp, lineHeight = (size * 1.65f).sp, style = st)
            }
        }
    }
}

/* ---------- 30 רשימת הקריאה ---------- */

@Composable
private fun ReadListScreen(a: BrowserActivity) {
    SubPage(stringResource(R.string.brReadList), done = true, onDone = { a.screen = BrowserActivity.Screen.PAGE }) {
        item { ReadListGroup(a) { s -> a.openSaved(s, BrowserActivity.Screen.READLIST) } }
    }
}

@Composable
private fun ReadListGroup(a: BrowserActivity, open: (BrRead.Saved) -> Unit) {
    val c = LocalBr.current
    Group(footer = stringResource(R.string.brReadListFoot)) {
        if (a.readList.isEmpty()) IRow(stringResource(R.string.brReadListEmpty), lead = { Tile(BrIcons.Book, c.icon) }, chevron = false)
        else a.readList.forEachIndexed { i, s ->
            if (i > 0) Sep()
            val sub = s.site + " · " + stringResource(R.string.brMins, s.mins) + (if (s.read) " · " + stringResource(R.string.brReadDone) else "")
            IRow(s.title.ifEmpty { s.url }, sub, lead = { Box(Modifier.size(36.dp), contentAlignment = Alignment.Center) { Fav(a, s.url, 24.dp, 6.dp) } }, chevron = false,
                color = if (s.read) c.mute else null,
                trailing = { IBtn(BrIcons.Trash, stringResource(R.string.brDelete), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.delSaved(s.id) } }) { open(s) }
        }
    }
}

/* ---------- 32 הדגשות והערות ---------- */

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NotesSheet(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    ModalBottomSheet(onDismissRequest = { a.notesSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().imePadding().padding(bottom = 16.dp).verticalScroll(rememberScrollState())) {
            SheetHead(stringResource(R.string.brNotes), t.title.ifEmpty { BrStore.hostOf(t.url) }, close = { a.notesSheet = false })
            NotesBody(a, t)
        }
    }
}

/** ההדגשות וההערה של הדף הזה — בגיליון ובפאנל */
@Composable
private fun NotesBody(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val mine = remember(a.marks, t.url) { BrRead.forPage(a.marks, t.url) }
    val pageNote = mine.firstOrNull { it.text.isEmpty() }
    var note by remember(t.url, pageNote?.id) { mutableStateOf(pageNote?.note ?: "") }
    var edit by remember { mutableStateOf<BrRead.Mark?>(null) }
    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.brMarkColor), Modifier.weight(1f), color = c.mute, fontSize = 14.sp)
            BrRead.COLORS.forEachIndexed { i, col ->
                Box(Modifier.padding(start = 8.dp).size(30.dp).clip(CircleShape).background(Color(col)).border(if (a.markColor == i) 3.dp else 0.dp, c.tint, CircleShape).clickable { a.markColor = i })
            }
        }
        Text(stringResource(R.string.brPageNote), color = c.mute, fontSize = 14.sp)
        DevField(note, { note = it; a.setNote(BrRead.Mark(pageNote?.id ?: "n" + System.currentTimeMillis().toString(36), t.url, t.title, "", it.take(4000), 0, System.currentTimeMillis())) },
            stringResource(R.string.brNoteHint), height = 96.dp)
    }
    Spacer(Modifier.height(12.dp))
    val hl = mine.filter { it.text.isNotEmpty() }
    Group(footer = stringResource(R.string.brNotesFoot)) {
        if (hl.isEmpty()) IRow(stringResource(R.string.brNotesEmpty), lead = { Tile(BrIcons.Edit, c.icon) }, chevron = false)
        hl.forEachIndexed { i, m ->
            if (i > 0) Sep()
            MarkRow(a, m, onEdit = { edit = m })
        }
    }
    Text(stringResource(R.string.brNotesAll), Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(12.dp)).clickable { a.notesSheet = false; a.screen = BrowserActivity.Screen.NOTES }
        .padding(horizontal = 16.dp, vertical = 12.dp), color = c.tint, fontSize = 16.sp, fontWeight = FontWeight.Medium)
    edit?.let { m -> NoteDialog(m, { edit = null }) { a.setNote(m.copy(note = it)); edit = null } }
}

@Composable
private fun MarkRow(a: BrowserActivity, m: BrRead.Mark, onEdit: () -> Unit) {
    val c = LocalBr.current
    Row(Modifier.fillMaxWidth().clickable { a.gotoMark(m) }.padding(start = 16.dp, end = 4.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.width(4.dp).height(40.dp).clip(RoundedCornerShape(2.dp)).background(Color(BrRead.COLORS[m.color])))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(m.text, color = c.fg, fontSize = 15.sp, lineHeight = 21.sp, maxLines = 3, overflow = TextOverflow.Ellipsis, style = TextStyle(textDirection = TextDirection.Content))
            if (m.note.isNotEmpty()) Text(m.note, Modifier.padding(top = 2.dp), color = c.mute, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, style = TextStyle(textDirection = TextDirection.Content))
        }
        IBtn(BrIcons.Edit, stringResource(R.string.brNoteHint), size = 40.dp, iconSize = 20.dp, tint = c.mute) { onEdit() }
        IBtn(BrIcons.Trash, stringResource(R.string.brDelete), size = 40.dp, iconSize = 20.dp, tint = c.mute) { a.delMark(m) }
    }
}

@Composable
private fun NoteDialog(m: BrRead.Mark, dismiss: () -> Unit, save: (String) -> Unit) {
    val c = LocalBr.current
    var v by remember(m.id) { mutableStateOf(m.note) }
    AlertDialog(onDismissRequest = dismiss, containerColor = c.card,
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(m.text, color = c.mute, fontSize = 14.sp, maxLines = 3, overflow = TextOverflow.Ellipsis, style = TextStyle(textDirection = TextDirection.Content))
                DevField(v, { v = it }, stringResource(R.string.brNoteHint), height = 120.dp)
            }
        },
        confirmButton = { TextButton({ save(v.take(4000)) }) { Text(stringResource(R.string.brSave), color = c.tint, fontWeight = FontWeight.SemiBold) } },
        dismissButton = { TextButton(dismiss) { Text(stringResource(R.string.brCancel), color = c.tint) } })
}

/** כל ההדגשות וההערות, לפי הדף */
@Composable
private fun NotesScreen(a: BrowserActivity) {
    val c = LocalBr.current
    var edit by remember { mutableStateOf<BrRead.Mark?>(null) }
    val pages = remember(a.marks) { BrRead.pages(a.marks) }
    SubPage(stringResource(R.string.brNotesAll), done = true, onDone = { a.screen = BrowserActivity.Screen.PAGE }) {
        if (pages.isEmpty()) item { Empty(R.string.brNotesAllEmpty) }
        pages.forEach { (p, _) ->
            item {
                val l = BrRead.forPage(a.marks, p.url)
                Group(p.title.ifEmpty { BrStore.hostOf(p.url) }) {
                    l.forEachIndexed { i, m ->
                        if (i > 0) Sep()
                        if (m.text.isEmpty()) IRow(m.note, stringResource(R.string.brPageNote), lead = { Tile(BrIcons.Edit, c.icon) }, chevron = false) { a.gotoMark(m) }
                        else MarkRow(a, m, onEdit = { edit = m })
                    }
                }
            }
        }
    }
    edit?.let { m -> NoteDialog(m, { edit = null }) { a.setNote(m.copy(note = it)); edit = null } }
}

/* ---------- 29 פאנל חצי מסך ---------- */

@Composable
private fun PanelView(a: BrowserActivity, t: BrTab, m: Modifier) {
    val c = LocalBr.current
    LaunchedEffect(a.panel, t.url) { if (a.panel == 1 && BrRead.pageKey(a.panelUrl) != BrRead.pageKey(t.url)) a.openReader(1) }
    Column(m.background(c.screen)) {
        HorizontalDivider(thickness = 0.5.dp, color = c.line)
        Row(Modifier.fillMaxWidth().height(48.dp).padding(start = 8.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), verticalAlignment = Alignment.CenterVertically) {
                listOf(1 to R.string.brReader, 2 to R.string.brReadList, 3 to R.string.brNotes).forEach { (p, l) ->
                    if (p != 3 || !t.private) {
                        val on = a.panel == p
                        Text(stringResource(l), Modifier.padding(end = 6.dp).clip(RoundedCornerShape(16.dp)).background(if (on) c.tint.copy(alpha = 0.16f) else Color.Transparent)
                            .clickable { a.openPanel(p) }.padding(horizontal = 14.dp, vertical = 7.dp), color = if (on) c.tint else c.fg, fontSize = 15.sp, fontWeight = if (on) FontWeight.SemiBold else null)
                    }
                }
            }
            IBtn(BrIcons.CClose, stringResource(R.string.brClose), size = 44.dp, iconSize = 20.dp, tint = c.mute) { a.panel = 0 }
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (a.panel) {
                1 -> {
                    val art = a.panelArt
                    if (BrRead.pageKey(a.panelUrl) != BrRead.pageKey(t.url)) Box(Modifier.fillMaxSize())
                    else if (art == null) Empty(R.string.brReadNone)
                    else androidx.compose.foundation.lazy.LazyColumn(Modifier.fillMaxSize()) {
                        item {
                            Row(Modifier.padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                                val sp = a.speakArt == art && a.speakAt != -2
                                TextButton({ if (sp) a.stopSpeak() else a.speakArticle(art) }) {
                                    Icon(if (sp) BrIcons.Pause else BrIcons.Headphones, null, Modifier.size(20.dp), tint = c.tint); Spacer(Modifier.width(6.dp))
                                    Text(stringResource(if (sp) R.string.brSpeakStop else R.string.brSpeak), color = c.tint)
                                }
                                TextButton({ a.reader = art; a.readerBack = BrowserActivity.Screen.PAGE; a.screen = BrowserActivity.Screen.READER }) { Text(stringResource(R.string.brReader), color = c.tint) }
                            }
                        }
                        readerItems(a, art, (a.readSize - 2).coerceAtLeast(14))
                        item { Spacer(Modifier.height(16.dp)) }
                    }
                }
                2 -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(top = 8.dp)) { ReadListGroup(a) { s -> a.go(s.url) } }
                else -> Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(top = 8.dp)) { NotesBody(a, t) }
            }
        }
    }
}

/* ---------- 49 מדיה בכל הכרטיסיות ---------- */

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun MediaSheet(a: BrowserActivity) {
    val c = LocalBr.current
    LaunchedEffect(Unit) { while (true) { delay(1500); a.mediaRefresh() } }
    val list = a.tabs.filter { (a.mediaStates[it.id]?.n ?: 0) > 0 }
    ModalBottomSheet(onDismissRequest = { a.mediaSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brMedia), null, close = { a.mediaSheet = false })
            Group {
                if (list.isEmpty()) IRow(stringResource(R.string.brMediaNone), lead = { Tile(BrIcons.Play, c.icon) }, chevron = false)
                list.forEachIndexed { i, t ->
                    if (i > 0) Sep()
                    val s = a.mediaStates[t.id] ?: BrRead.MediaState(0, false, false)
                    IRow(t.title.ifEmpty { BrStore.hostOf(t.url) }, BrStore.hostOf(t.url), lead = { Box(Modifier.size(36.dp), contentAlignment = Alignment.Center) { Fav(a, t.url, 24.dp, 6.dp, t.icon) } },
                        chevron = false, ltrSub = true, trailing = {
                            Row {
                                IBtn(if (s.muted) BrIcons.VolumeOff else BrIcons.Headphones, stringResource(if (s.muted) R.string.brUnmute else R.string.brMute), size = 44.dp, iconSize = 22.dp,
                                    tint = if (s.muted) Color(0xFFFF3B30) else c.tint) { a.mediaDo(t, if (s.muted) "unmute" else "mute") }
                                IBtn(if (s.playing) BrIcons.Pause else BrIcons.Play, stringResource(if (s.playing) R.string.brPause else R.string.brPlay), size = 44.dp, iconSize = 24.dp,
                                    tint = c.tint) { a.mediaDo(t, if (s.playing) "pause" else "play") }
                            }
                        }) { a.mediaSheet = false; a.select(t) }
                }
            }
            if (list.any { a.mediaStates[it.id]?.playing == true })
                Text(stringResource(R.string.brPauseAll), Modifier.align(Alignment.CenterHorizontally).clip(RoundedCornerShape(12.dp)).clickable { a.mediaPauseAll() }
                    .padding(horizontal = 16.dp, vertical = 12.dp), color = c.tint, fontSize = 16.sp, fontWeight = FontWeight.Medium)
        }
    }
}

/* ---------- 56 קוד QR ---------- */

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QrSheet(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val url = if (t.url.startsWith("http")) t.url else ""
    val bmp = remember(url) { if (url.isEmpty()) null else BrCapture.qr(url, 720) }
    ModalBottomSheet(onDismissRequest = { a.qrSheet = false; a.qrFound = null }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp).verticalScroll(rememberScrollState())) {
            SheetHead(stringResource(R.string.brQr), null, close = { a.qrSheet = false; a.qrFound = null })
            if (bmp != null) {
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Image(bmp.asImageBitmap(), url, Modifier.size(220.dp).clip(RoundedCornerShape(16.dp)).background(Color.White))
                    Text(url, Modifier.padding(horizontal = 24.dp, vertical = 8.dp), color = c.mute, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                        textAlign = TextAlign.Center, style = TextStyle(textDirection = TextDirection.Ltr))
                    Row {
                        TextButton({ a.shareQr(bmp, url) }) { Text(stringResource(R.string.brShareImg), color = c.tint, fontSize = 16.sp) }
                        TextButton({ a.copyText(url) }) { Text(stringResource(R.string.brCopyText), color = c.tint, fontSize = 16.sp) }
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            Group {
                IRow(stringResource(R.string.brQrScan), lead = { Tile(BrIcons.Qr, c.icon) }, chevron = false) { a.qrScanPage() }
                Sep()
                IRow(stringResource(R.string.brQrImage), lead = { Tile(BrIcons.Image, c.icon) }, chevron = false) { a.qrFromImage() }
            }
            a.qrFound?.let { s ->
                Group {
                    if (s.isEmpty()) IRow(stringResource(R.string.brQrNone), lead = { Tile(BrIcons.Warn, c.icon) }, chevron = false)
                    else IRow(s, lead = { Tile(BrIcons.Qr, c.icon) }, chevron = false, trailing = {
                        Row {
                            if (s.startsWith("http://") || s.startsWith("https://")) TextButton({ a.qrOpen(s) }) { Text(stringResource(R.string.brOpenTab), color = c.tint) }
                            TextButton({ a.copyText(s) }) { Text(stringResource(R.string.brCopyText), color = c.tint) }
                        }
                    })
                }
            }
        }
    }
}

/* ---------- 57 הורדת כל הקבצים בדף ---------- */

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FilesSheet(a: BrowserActivity, all: List<BrRead.FileLink>) {
    val c = LocalBr.current
    val off = remember(all) { mutableStateListOf<String>() }
    var cats by remember(all) { mutableStateOf(BrRead.CATS.filter { k -> all.any { it.cat == k } }.toSet()) }
    val shown = all.filter { it.cat in cats }
    val pick = shown.filter { it.url !in off }
    val catName = @Composable { k: Char -> stringResource(when (k) { 'd' -> R.string.brCatD; 'a' -> R.string.brCatA; 'v' -> R.string.brCatV; 'i' -> R.string.brCatI; 'z' -> R.string.brCatZ; else -> R.string.brCatO }) }
    ModalBottomSheet(onDismissRequest = { a.filesFound = null }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 12.dp)) {
            SheetHead(stringResource(R.string.brFiles), stringResource(R.string.brFilesN, all.size), close = { a.filesFound = null })
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp)) {
                BrRead.CATS.filter { k -> all.any { it.cat == k } }.forEach { k ->
                    val on = k in cats
                    Text(catName(k) + " " + all.count { it.cat == k }, Modifier.padding(end = 6.dp).clip(RoundedCornerShape(16.dp))
                        .background(if (on) c.tint.copy(alpha = 0.16f) else c.fill).clickable { cats = if (on) cats - k else cats + k }.padding(horizontal = 14.dp, vertical = 7.dp),
                        color = if (on) c.tint else c.fg, fontSize = 15.sp)
                }
            }
            Spacer(Modifier.height(8.dp))
            androidx.compose.foundation.lazy.LazyColumn(Modifier.weight(1f, fill = false).heightIn(max = 420.dp)) {
                items(shown, key = { it.url }) { f ->
                    val on = f.url !in off
                    Row(Modifier.fillMaxWidth().clickable { if (on) off.add(f.url) else off.remove(f.url) }.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(24.dp).clip(RoundedCornerShape(6.dp)).background(if (on) c.tint else Color.Transparent).border(2.dp, if (on) c.tint else c.mute, RoundedCornerShape(6.dp)),
                            contentAlignment = Alignment.Center) { if (on) Icon(BrIcons.Check, null, Modifier.size(18.dp), tint = Color.White) }
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(f.name, color = c.fg, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, style = TextStyle(textDirection = TextDirection.Content))
                            Text(f.ext.uppercase() + " · " + BrRead.host(f.url), color = c.mute, fontSize = 13.sp, maxLines = 1, style = TextStyle(textDirection = TextDirection.Ltr))
                        }
                    }
                }
            }
            Button({ a.downloadFiles(pick) }, Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth().height(48.dp), enabled = pick.isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = Red, contentColor = Color.White)) {
                Text(stringResource(R.string.brFilesGo, pick.size), fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

/* ---------- 51 חלון צף לחלק מהדף ---------- */

@Composable
private fun FloatWindow(a: BrowserActivity, f: BrowserActivity.FloatWin) {
    val c = LocalBr.current
    var off by remember(f) { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
    var big by remember(f) { mutableStateOf(false) }
    Box(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        Column(Modifier.align(Alignment.BottomEnd).padding(end = 12.dp, bottom = 120.dp)
            .offset { androidx.compose.ui.unit.IntOffset(off.x.toInt(), off.y.toInt()) }
            .size(if (big) 340.dp else 260.dp, if (big) 300.dp else 200.dp)
            .graphicsLayer { alpha = if (a.shooting) 0f else 1f }
            .glass(c, RoundedCornerShape(16.dp)).clip(RoundedCornerShape(16.dp))) {
            Row(Modifier.fillMaxWidth().height(36.dp).pointerInput(f) { detectDragGestures { ch, d -> ch.consume(); off += d } }.padding(start = 10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Icon(BrIcons.Pip, null, Modifier.size(18.dp), tint = c.mute)
                Spacer(Modifier.width(6.dp))
                Text(BrStore.hostOf(f.url), Modifier.weight(1f), color = c.mute, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                IBtn(if (big) BrIcons.Minus else BrIcons.Add, stringResource(if (big) R.string.brSmaller else R.string.brBigger), size = 36.dp, iconSize = 18.dp, tint = c.tint) { big = !big }
                IBtn(BrIcons.CClose, stringResource(R.string.brClose), size = 36.dp, iconSize = 18.dp, tint = c.tint) { a.floatWin = null }
            }
            key(f) {
                AndroidView({ _ -> a.floatWeb(f) }, Modifier.weight(1f).fillMaxWidth(), onRelease = { a.previewKill(it) })
            }
        }
    }
}

/* ======================= הגל החמישי (01/11/2026, BrLocal): בתוך הטלפון, בלי ענן ======================= */

/** הגיליון מ־⋮: תרגום הדף והבחירה (26/58), כתוביות (50), סיכום (59), השפות שבטלפון; ומתג 60 — רק כש־59 קיים */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LocalSheet(a: BrowserActivity, t: BrTab) {
    val c = LocalBr.current
    val sum = a.sumOk in 1..3
    ModalBottomSheet(onDismissRequest = { a.localSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brLocal), stringResource(R.string.brLocalNote), close = { a.localSheet = false })
            val done = a.trTab === t
            val items = buildList<Triple<Int, ImageVector, () -> Unit>> {
                add(Triple(if (done) R.string.brTrOrig else R.string.brTrPage, BrIcons.CTranslate) { if (done) { a.localSheet = false; a.showOriginal() } else a.translateHere(t, false) })
                add(Triple(R.string.brTrSelTile, BrIcons.Translate) { a.translateHere(t, true) })
                if (a.capOk && a.toolsOk) add(Triple(R.string.brCaptions, BrIcons.Cc) { a.toggleCaptions(t) })
                if (sum) add(Triple(R.string.brSum, BrIcons.Sparkle) { a.summarizeHere(t) })
                add(Triple(R.string.brLangs, BrIcons.Globe) { a.openLangs() })
            }
            items.chunked(4).forEach { row ->
                Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp)) {
                    row.forEach { (l, ic, on) -> ToolTile(stringResource(l), ic, Modifier.weight(1f), on) }
                    repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
            if (sum && a.toolsOk) {
                Spacer(Modifier.height(8.dp))
                Group {
                    IRow(stringResource(R.string.brAiSites), stringResource(R.string.brAiSitesSub), lead = { Tile(BrIcons.Code, c.icon) }, chevron = false,
                        trailing = { IosSwitch(a.aiOn) { a.pickAi(it) } })
                }
            }
        }
    }
}

/** 58 השפות שבטלפון: מה שהורד (מחיקה), ושפות להורדה מראש */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LangSheet(a: BrowserActivity) {
    val c = LocalBr.current
    val he = java.util.Locale.getDefault().language.let { it == "he" || it == "iw" }
    ModalBottomSheet(onDismissRequest = { a.langSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().verticalScroll(rememberScrollState()).padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brLangs), stringResource(R.string.brLangsSub), close = { a.langSheet = false })
            val have = a.langModels
            if (have == null) { Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.tint) }; return@Column }
            Group {
                BrLocal.LANGS.filter { it.code in have }.forEachIndexed { i, l ->
                    if (i > 0) Sep()
                    IRow(if (he) l.he else l.en, chevron = false, trailing = if (l.code == "en") null else ({
                        TextButton({ a.langDelete(l.code) }) { Text(stringResource(R.string.brDelete), color = Color(0xFFFF3B30)) }
                    }))
                }
            }
            Group(header = stringResource(R.string.brLangsAdd)) {
                BrLocal.LANGS.filter { it.code !in have }.forEachIndexed { i, l ->
                    if (i > 0) Sep()
                    IRow(if (he) l.he else l.en, chevron = false, trailing = {
                        if (a.langBusy == l.code) CircularProgressIndicator(Modifier.size(22.dp), color = c.tint, strokeWidth = 2.dp)
                        else Icon(BrIcons.CDownloads, null, Modifier.size(22.dp), tint = c.tint)
                    }) { a.langDownload(l.code) }
                }
            }
        }
    }
}

/** 59 הסיכום: בעבודה — מה קורה עכשיו; אחרי — הנקודות, העתקה */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SumSheet(a: BrowserActivity) {
    val c = LocalBr.current
    ModalBottomSheet(onDismissRequest = { a.sumSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brSum), null, lead = { Icon(BrIcons.Sparkle, null, Modifier.size(24.dp), tint = c.tint) }, close = { a.sumSheet = false })
            val res = a.sumRes
            if (res == null) {
                Row(Modifier.padding(horizontal = 24.dp, vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(22.dp), color = c.tint, strokeWidth = 2.dp)
                    Spacer(Modifier.width(14.dp))
                    Text(a.sumBusy, color = c.fg, fontSize = 16.sp)
                }
            } else {
                Group(footer = stringResource(R.string.brSumNote)) {
                    Column(Modifier.padding(16.dp)) {
                        res.forEach { b ->
                            Row(Modifier.padding(vertical = 4.dp)) {
                                Text("•", color = c.tint, fontSize = 17.sp, lineHeight = 26.sp)
                                Spacer(Modifier.width(10.dp))
                                Text(b, color = c.fg, fontSize = 17.sp, lineHeight = 26.sp)
                            }
                        }
                    }
                }
                Row(Modifier.padding(horizontal = 16.dp)) {
                    TextButton({ a.copyText(res.joinToString("\n") { "• $it" }, R.string.brCopiedText) }) {
                        Icon(BrIcons.Copy, null, Modifier.size(20.dp), tint = c.tint); Spacer(Modifier.width(8.dp))
                        Text(stringResource(R.string.brCopyText), color = c.tint, fontSize = 16.sp)
                    }
                }
            }
        }
    }
}

/** הפס "תורגם מ…" (שפת מקור אחרת / מקור) והכתוביות (50) — מעל הסרגל; כשיש הקראה או קליפ — מעליהם */
@Composable
private fun LocalFloat(a: BrowserActivity, t: BrTab?) {
    val c = LocalBr.current
    if (t == null || a.screen != BrowserActivity.Screen.PAGE) return
    val tr = a.trTab === t; val cc = a.capTab === t
    if (!tr && !cc) return
    val he = java.util.Locale.getDefault().language.let { it == "he" || it == "iw" }
    val up = a.speakAt != -2 || a.clipTab != null
    val dy = with(LocalDensity.current) { (if (up) 148.dp else 88.dp).roundToPx() }
    androidx.compose.ui.window.Popup(alignment = Alignment.BottomCenter, offset = androidx.compose.ui.unit.IntOffset(0, -dy)) {
        Column(Modifier.padding(horizontal = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            if (cc) {
                var pick by remember { mutableStateOf(false) }
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Color(0xD9000000)).padding(start = 14.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        val cap = a.cap
                        if (cap.lines.isEmpty() && cap.partial.isEmpty()) Text(stringResource(R.string.brCapListening), color = Color.White.copy(alpha = 0.7f), fontSize = 16.sp)
                        cap.lines.forEach { Text(it, color = Color.White, fontSize = 18.sp, lineHeight = 24.sp) }
                        if (cap.partial.isNotEmpty()) Text(cap.partial, color = Color.White.copy(alpha = 0.65f), fontSize = 16.sp, lineHeight = 22.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Box {
                            TextButton({ pick = true }) { Text(a.capLang.uppercase(), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }
                            DropdownMenu(pick, { pick = false }, containerColor = c.card) {
                                BrLocal.LANGS.forEach { l -> DropdownMenuItem({ Text(if (he) l.he else l.en, color = c.fg) }, { pick = false; a.pickCapLang(l.code) }) }
                            }
                        }
                        IBtn(BrIcons.Close, stringResource(R.string.brClose), size = 36.dp, iconSize = 18.dp, tint = Color.White) { a.stopCaptions() }
                    }
                }
                if (tr) Spacer(Modifier.height(8.dp))
            }
            if (tr) {
                var pick by remember { mutableStateOf(false) }
                Row(Modifier.heightIn(min = 48.dp).glass(c, RoundedCornerShape(24.dp)).padding(start = 14.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(BrIcons.CTranslate, null, Modifier.size(20.dp), tint = c.tint)
                    Spacer(Modifier.width(8.dp))
                    Box {
                        Text(if (a.trBusy) stringResource(R.string.brTrBusy) else stringResource(R.string.brTrFrom, BrLocal.name(a.trFrom, he)) + " ▾",
                            Modifier.clip(RoundedCornerShape(8.dp)).clickable { pick = true }.padding(vertical = 8.dp), color = c.fg, fontSize = 15.sp, maxLines = 1)
                        DropdownMenu(pick, { pick = false }, containerColor = c.card) {
                            BrLocal.LANGS.filter { it.code != a.trTo }.forEach { l ->
                                DropdownMenuItem({ Text(if (he) l.he else l.en, color = c.fg) }, { pick = false; a.translateHere(t, false, l.code) })
                            }
                        }
                    }
                    TextButton({ a.showOriginal() }) { Text(stringResource(R.string.brTrOrig), color = c.tint, fontWeight = FontWeight.SemiBold) }
                }
            }
        }
    }
}

/* ======================= הגל השישי (02/11/2026, BrOurs): רק אצלנו — Studio, Academy ו־Invest ======================= */

/** הגיליון מ־⋮: תרגום הסרטון ב־Studio (68), אחר כך מתורגם (69), הכתוביות לנגן (68), פרקים וסיכום (73), מאמר ל־Academy (70), מניה (71) */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun OursSheet(a: BrowserActivity, t: BrTab?) {
    val c = LocalBr.current
    val web = t != null && t.url.startsWith("http")
    val video = web && (t!!.foundN > 0 || t.pageIsVideo())
    ModalBottomSheet(onDismissRequest = { a.oursSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brOurs), stringResource(R.string.brOursNote), close = { a.oursSheet = false })
            val items = buildList<Triple<Int, ImageVector, () -> Unit>> {
                if (web) add(Triple(R.string.brStudioTr, BrIcons.Translate) { a.studioTranslate(t!!) })
                if (video) add(Triple(R.string.brLater, BrIcons.History) { a.laterTranslated(t!!) })
                if (web) {
                    if (t!!.subs != null) add(Triple(R.string.brSubsOff, BrIcons.Cc) { a.dropSubs(t) })
                    else add(Triple(R.string.brSubsLoad, BrIcons.Cc) { a.pickSubs() })
                }
                if (video || t?.subs != null) add(Triple(R.string.brChap, BrIcons.Lines) { a.chaptersHere(t!!) })
                if (web) add(Triple(R.string.brAcademy, BrIcons.Book) { a.articleToAcademy(t!!) })
                add(Triple(R.string.brStock, BrIcons.Bar) { a.stockAsk() })
            }
            items.chunked(4).forEach { row ->
                Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp)) {
                    row.forEach { (l, ic, on) -> ToolTile(stringResource(l), ic, Modifier.weight(1f), on) }
                    repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** 73 פרקים, סיכום ושאלה — מהתמליל בלבד. נגיעה בשורה קופצת לזמן בסרטון */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ChapSheet(a: BrowserActivity) {
    val c = LocalBr.current
    ModalBottomSheet(onDismissRequest = { a.chapSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().verticalScroll(rememberScrollState()).padding(bottom = 16.dp)) {
            val x = a.chap
            SheetHead(stringResource(R.string.brChap), if (x == null) null else stringResource(if (x.studio) R.string.brChapFromStudio else R.string.brChapFromPage),
                lead = { Icon(BrIcons.Lines, null, Modifier.size(24.dp), tint = c.tint) }, close = { a.chapSheet = false })
            if (x == null) { Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.tint) }; return@Column }
            var q by remember { mutableStateOf("") }
            Row(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth().height(44.dp).glass(c, RoundedCornerShape(22.dp), c.fill).padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Icon(BrIcons.Search, null, Modifier.size(20.dp), tint = c.mute); Spacer(Modifier.width(10.dp))
                BasicTextField(q, { q = it }, Modifier.weight(1f), singleLine = true, textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Content),
                    cursorBrush = SolidColor(c.tint), decorationBox = { inner -> Box { if (q.isEmpty()) Text(stringResource(R.string.brChapAsk), color = c.mute, fontSize = 16.sp, maxLines = 1); inner() } })
            }
            Spacer(Modifier.height(12.dp))
            val hits = remember(q, x) { if (q.trim().length < 2) null else BrOurs.search(x.cues, q) }
            if (hits != null) {
                Group(header = stringResource(R.string.brChapHits, hits.size)) {
                    if (hits.isEmpty()) IRow(stringResource(R.string.brChapNoHit), chevron = false)
                    hits.forEachIndexed { i, h -> if (i > 0) Sep(); IRow(h.t, value = BrOurs.clock(h.s), chevron = false) { a.seekTo(h.s) } }
                }
                return@Column
            }
            if (x.ch.isNotEmpty()) Group(header = stringResource(R.string.brChapList)) {
                x.ch.forEachIndexed { i, ch -> if (i > 0) Sep(); IRow(ch.title, value = BrOurs.clock(ch.s), chevron = false) { a.seekTo(ch.s) } }
            }
            if (x.sum.isNotEmpty()) Group(header = stringResource(R.string.brSum), footer = stringResource(R.string.brChapSumNote)) {
                x.sum.forEachIndexed { i, s -> if (i > 0) Sep(); IRow(s.t, value = BrOurs.clock(s.s), chevron = false) { a.seekTo(s.s) } }
            }
            Row(Modifier.padding(horizontal = 16.dp)) {
                TextButton({ a.copyText((x.ch.map { BrOurs.clock(it.s) + " " + it.title } + listOf("") + x.sum.map { "• " + it.t }).joinToString("\n"), R.string.brCopiedText) }) {
                    Icon(BrIcons.Copy, null, Modifier.size(20.dp), tint = c.tint); Spacer(Modifier.width(8.dp))
                    Text(stringResource(R.string.brCopyText), color = c.tint, fontSize = 16.sp)
                }
            }
        }
    }
}

/** 71 כרטיס מניה: מחיר, שינוי יומי (וטרום/אחרי מסחר), ו־Invest — הגרף או הוספה למעקב (Invest שואל לפני) */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun StockSheet(a: BrowserActivity) {
    val c = LocalBr.current
    ModalBottomSheet(onDismissRequest = { a.stockSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().verticalScroll(rememberScrollState()).padding(bottom = 16.dp)) {
            SheetHead(stringResource(R.string.brStock), a.stockQ.ifEmpty { null }, lead = { Icon(BrIcons.Bar, null, Modifier.size(24.dp), tint = c.tint) }, close = { a.stockSheet = false })
            var q by remember { mutableStateOf(a.stockQ) }
            Row(Modifier.padding(horizontal = 16.dp, vertical = 4.dp).fillMaxWidth().height(44.dp).glass(c, RoundedCornerShape(22.dp), c.fill).padding(start = 16.dp, end = 4.dp),
                verticalAlignment = Alignment.CenterVertically) {
                BasicTextField(q, { q = it }, Modifier.weight(1f), singleLine = true, textStyle = TextStyle(color = c.fg, fontSize = 16.sp, textDirection = TextDirection.Content),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { a.stockFind(q) }),
                    cursorBrush = SolidColor(c.tint), decorationBox = { inner -> Box { if (q.isEmpty()) Text(stringResource(R.string.brStockHint), color = c.mute, fontSize = 16.sp, maxLines = 1); inner() } })
                IBtn(BrIcons.Search, stringResource(R.string.brStock), size = 40.dp, iconSize = 20.dp) { a.stockFind(q) }
            }
            Spacer(Modifier.height(12.dp))
            val cs = a.stockCards
            when {
                cs == null -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = c.tint) }
                a.stockErr == 1 -> Group { IRow(stringResource(R.string.brStockNet), chevron = false) }
                a.stockErr == 2 -> Group { IRow(stringResource(R.string.brStockNotFound), chevron = false) }
                else -> cs.forEach { k ->
                    val up = k.chg >= 0
                    val col = if (k.chg == 0.0) c.mute else if (up) Color(0xFF30D158) else Color(0xFFFF453A)
                    Group(footer = if (k.ta) stringResource(R.string.brStockTa) else null) {
                        Column(Modifier.padding(16.dp)) {
                            Text(k.sym, color = c.mute, fontSize = 14.sp, style = TextStyle(textDirection = TextDirection.Ltr))
                            if (k.name.isNotEmpty()) Text(k.name, color = c.fg, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Spacer(Modifier.height(6.dp))
                            Row(verticalAlignment = Alignment.Bottom) {
                                Text(BrOurs.money(k.price, k.cur), color = c.fg, fontSize = 28.sp, fontWeight = FontWeight.Bold, style = TextStyle(textDirection = TextDirection.Ltr))
                                Spacer(Modifier.width(10.dp))
                                Text(BrOurs.pctText(k.pct), color = col, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, style = TextStyle(textDirection = TextDirection.Ltr))
                            }
                            if (k.ext != null) Text(stringResource(if (k.state.startsWith("PRE")) R.string.brStockPre else R.string.brStockPost,
                                BrOurs.money(k.ext, k.cur) + "  " + (k.extPct?.let { BrOurs.pctText(it) } ?: "")), color = c.mute, fontSize = 14.sp)
                        }
                        Sep()
                        IRow(stringResource(R.string.brStockChart), lead = { Icon(BrIcons.Bar, null, Modifier.size(22.dp), tint = c.tint) }) { a.openInvest(BrOurs.chartUrl(k.sym)) }
                        Sep()
                        IRow(stringResource(R.string.brStockWatch), lead = { Icon(BrIcons.Add, null, Modifier.size(22.dp), tint = c.tint) }) { a.openInvest(BrOurs.watchUrl(k.sym, k.name)) }
                    }
                }
            }
            Text(stringResource(R.string.brStockNote), Modifier.padding(horizontal = 32.dp), color = c.mute, fontSize = 13.sp, lineHeight = 18.sp)
        }
    }
}

/* ======================= 03/11/2026 סריקת אתר (BrScan) ======================= */

/** בחירת היקף → סריקה עדינה (אפשר לסגור את הגיליון והיא ממשיכה) → רשימה מסודרת לפי סדרה/עונה/פרק → DM */
@OptIn(ExperimentalMaterial3Api::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun ScanSheet(a: BrowserActivity) {
    val c = LocalBr.current
    var mode by remember { mutableStateOf(BrScan.Mode.LINKS) }
    var cap by remember { mutableStateOf(300) }
    var h by remember { mutableStateOf(1080) }
    val all = a.scanGroups.flatMap { it.items }
    val off = remember(a.scanStart) { mutableStateListOf<String>() }
    val pick = all.map { it.id }.filter { it !in off }.toSet()
    val idle = !a.scanRun && a.scanEnd == null
    ModalBottomSheet(onDismissRequest = { a.scanSheet = false }, containerColor = c.screen) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 12.dp)) {
            SheetHead(stringResource(R.string.brScan), BrScan.host(a.scanStart).ifEmpty { null },
                lead = { Icon(BrIcons.Video, null, Modifier.size(24.dp), tint = c.tint) }, ltrTitle = false, close = { a.scanSheet = false })
            val chip = @Composable { label: String, on: Boolean, click: () -> Unit ->
                Text(label, Modifier.padding(end = 6.dp, bottom = 6.dp).clip(RoundedCornerShape(16.dp)).background(if (on) c.tint.copy(alpha = 0.16f) else c.fill)
                    .clickable(onClick = click).padding(horizontal = 14.dp, vertical = 7.dp), color = if (on) c.tint else c.fg, fontSize = 15.sp)
            }
            val note = @Composable { s: String -> Text(s, Modifier.padding(horizontal = 20.dp, vertical = 4.dp), color = c.mute, fontSize = 13.sp, lineHeight = 18.sp) }
            if (idle) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    Text(stringResource(R.string.brScanWhere), Modifier.padding(start = 20.dp, top = 4.dp, bottom = 6.dp), color = c.mute, fontSize = 14.sp)
                    androidx.compose.foundation.layout.FlowRow(Modifier.padding(horizontal = 16.dp)) {
                        listOf(BrScan.Mode.PAGE to R.string.brScanPage, BrScan.Mode.LINKS to R.string.brScanLinks, BrScan.Mode.SECTION to R.string.brScanSection,
                            BrScan.Mode.SITE to R.string.brScanSite).forEach { (m, l) -> chip(stringResource(l), mode == m) { mode = m } }
                    }
                    if (mode != BrScan.Mode.PAGE) {
                        Text(stringResource(R.string.brScanMax), Modifier.padding(start = 20.dp, top = 8.dp, bottom = 6.dp), color = c.mute, fontSize = 14.sp)
                        androidx.compose.foundation.layout.FlowRow(Modifier.padding(horizontal = 16.dp)) {
                            listOf(100, 300, 1000).forEach { n -> chip(n.toString(), cap == n) { cap = n } }
                        }
                    }
                    Spacer(Modifier.height(4.dp))
                    note(stringResource(if (a.scanPriv) R.string.brScanPrivate else if (a.scanLogged) R.string.brScanLogged else R.string.brScanLogin))
                    note(stringResource(R.string.brScanPolite))
                    Button({ a.scanGo(mode, if (mode == BrScan.Mode.PAGE) 1 else cap) }, Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth().height(48.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Red, contentColor = Color.White)) {
                        Text(stringResource(R.string.brScanGo), fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
                return@Column
            }
            // מצב: רץ / הסתיים
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                if (a.scanRun) { CircularProgressIndicator(Modifier.size(18.dp), color = c.tint, strokeWidth = 2.dp); Spacer(Modifier.width(10.dp)) }
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.brScanProg, a.scanPages, all.size), color = c.fg, fontSize = 15.sp)
                    val e = a.scanEnd
                    if (a.scanRun && a.scanCur.isNotEmpty()) Text(a.scanCur.substringAfter("://"), color = c.mute, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        style = TextStyle(textDirection = TextDirection.Ltr))
                    else if (e != null) Text(stringResource(when (e) {
                        BrScan.End.DONE -> R.string.brScanEndDone; BrScan.End.CAP -> R.string.brScanEndCap; BrScan.End.STOPPED -> R.string.brScanEndStopped
                        BrScan.End.BUSY -> R.string.brScanEndBusy; BrScan.End.DENIED -> R.string.brScanEndDenied; BrScan.End.LOGIN -> R.string.brScanEndLogin
                        BrScan.End.FAIL -> R.string.brScanEndFail
                    }), color = if (e == BrScan.End.DONE || e == BrScan.End.CAP || e == BrScan.End.STOPPED) c.mute else Red, fontSize = 13.sp, lineHeight = 18.sp)
                }
                TextButton({ if (a.scanRun) a.scanHalt() else a.scanReset() }) { Text(stringResource(if (a.scanRun) R.string.brScanStop else R.string.brScanAgain), color = c.tint, fontSize = 15.sp) }
            }
            if (all.isEmpty()) { if (!a.scanRun) note(stringResource(R.string.brScanNone)); return@Column }
            Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                listOf(1080, 720, 480, 0).forEach { q -> chip(if (q == 0) stringResource(R.string.brScanAudio) else q.toString() + "p", h == q) { h = q } }
                Spacer(Modifier.weight(1f))
                TextButton({ if (off.isEmpty()) off.addAll(all.map { it.id }) else off.clear() }) {
                    Text(stringResource(if (off.isEmpty()) R.string.brScanClear else R.string.brScanAll), color = c.tint, fontSize = 14.sp)
                }
            }
            androidx.compose.foundation.lazy.LazyColumn(Modifier.weight(1f, fill = false).heightIn(max = 460.dp)) {
                a.scanGroups.forEach { g ->
                    item(key = "g:" + g.key) {
                        val name = g.name.ifEmpty { stringResource(R.string.brScanOther) } + if (g.season >= 0 && g.key.isNotEmpty()) " · " + stringResource(R.string.brScanSeason, g.season) else ""
                        val ids = g.items.map { it.id }
                        val allOn = ids.none { it in off }
                        Row(Modifier.fillMaxWidth().clickable { if (allOn) off.addAll(ids) else off.removeAll(ids) }.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 4.dp),
                            verticalAlignment = Alignment.CenterVertically) {
                            Text(name, Modifier.weight(1f), color = c.fg, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                style = TextStyle(textDirection = TextDirection.Content))
                            Text(g.items.size.toString(), color = c.mute, fontSize = 14.sp)
                        }
                    }
                    items(g.items, key = { it.id }) { f ->
                        val on = f.id !in off
                        Row(Modifier.fillMaxWidth().clickable { if (on) off.add(f.id) else off.remove(f.id) }.padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(24.dp).clip(RoundedCornerShape(6.dp)).background(if (on) c.tint else Color.Transparent).border(2.dp, if (on) c.tint else c.mute, RoundedCornerShape(6.dp)),
                                contentAlignment = Alignment.Center) { if (on) Icon(BrIcons.Check, null, Modifier.size(18.dp), tint = Color.White) }
                            Spacer(Modifier.width(14.dp))
                            Column(Modifier.weight(1f)) {
                                Text(BrScan.fileName(f, g).let { n -> if (f.media.kind == 'f') n.substringBeforeLast('.') else n }, color = c.fg, fontSize = 15.sp, maxLines = 2,
                                    overflow = TextOverflow.Ellipsis, style = TextStyle(textDirection = TextDirection.Content))
                                Text(stringResource(when (f.media.kind) { 'f' -> R.string.brScanKindF; 's' -> R.string.brScanKindS; 'e' -> R.string.brScanKindE; else -> R.string.brScanKindP }) +
                                    " · " + BrScan.host(f.media.url), color = c.mute, fontSize = 13.sp, maxLines = 1)
                            }
                        }
                    }
                }
            }
            Button({ a.scanSend(pick, h) }, Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth().height(48.dp), enabled = pick.isNotEmpty(),
                colors = ButtonDefaults.buttonColors(containerColor = Red, contentColor = Color.White)) {
                Text(stringResource(if (io.github.yishaiguedj1.snowball.dm.DmBridge.remote(a)) R.string.brScanSend else R.string.brFilesGo, minOf(pick.size, io.github.yishaiguedj1.snowball.dm.DmBridge.FILES_MAX)), fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

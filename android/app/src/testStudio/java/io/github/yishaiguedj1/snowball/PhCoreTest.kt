package io.github.yishaiguedj1.snowball

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 24/10/2026 — תרגום בטלפון: הליבה מול פלט אמיתי של ffprobe/scdet (resources/ph — מסרטון עם קול שמתחיל אחרי הסרטון).
 * meta.expect.json = מה שהעובד מקבל: translator/tests/test_phone.py מריץ עליו את ph_meta_check (אותו קובץ בשני הצדדים).
 * info.expect.json = מה ש־vt/media.py ‏summarize מחשב מאותו probe (ציר הזמן, t0).
 */
class PhCoreTest {
    private fun res(n: String) = javaClass.getResource("/ph/$n")!!.readText()

    @Test fun metaMatchesWhatTheWorkerExpects() {
        val probe = JSONObject(res("probe.json"))
        val m = PhCore.meta(probe, PhCore.shots(res("scdet.txt")))
        val want = JSONObject(res("meta.expect.json"))
        assertEquals(1, m.getInt("v"))
        assertEquals("ה־probe עובר כמו שהוא", probe.toString(), m.getJSONObject("probe").toString())
        val ws0 = want.getJSONObject("probe").getJSONArray("streams")
        assertEquals(ws0.length(), probe.getJSONArray("streams").length())
        for (i in 0 until ws0.length()) assertEquals(ws0.getJSONObject(i).getString("codec_type"), probe.getJSONArray("streams").getJSONObject(i).getString("codec_type"))
        val s = m.getJSONObject("shots"); val ws = want.getJSONObject("shots")
        assertEquals(ws.getDouble("threshold"), s.getDouble("threshold"), 0.0)
        assertEquals(ws.getJSONArray("shots").length(), s.getJSONArray("shots").length())
        for (i in 0 until s.getJSONArray("shots").length()) {
            assertEquals(ws.getJSONArray("shots").getJSONObject(i).getDouble("t"), s.getJSONArray("shots").getJSONObject(i).getDouble("t"), 1e-9)
            assertEquals(ws.getJSONArray("shots").getJSONObject(i).getDouble("score"), s.getJSONArray("shots").getJSONObject(i).getDouble("score"), 1e-9)
        }
    }

    @Test fun infoMatchesVtSummarize() {
        val i = PhCore.info(JSONObject(res("probe.json")))!!
        val e = JSONObject(res("info.expect.json"))
        assertEquals(e.getInt("w"), i.w); assertEquals(e.getInt("h"), i.h)
        assertEquals(e.getString("fps"), i.fpsStr)
        assertEquals(e.getDouble("base"), i.base, 1e-6)
        assertEquals(e.getDouble("vt0"), i.vt0, 1e-6)
        assertEquals(e.getDouble("at0"), i.at0, 1e-6)
        assertEquals(e.getDouble("dur"), i.dur, 1e-6)
        assertTrue(i.hasAudio)
    }

    @Test fun shotsParse() {
        assertEquals(listOf(6.006 to 21.895), PhCore.shots(res("scdet.txt")))
        assertTrue(PhCore.shots("frame=  100 fps=0.0 q=-0.0").isEmpty())
        // השורות ש־keep שמר + 12 השורות האחרונות (PhFf.run) — בלי כפולים, לפי הזמן
        val l1 = "[Parsed_scdet_1 @ 0x1] lavfi.scd.score: 30.5, lavfi.scd.time: 9.5"
        val l0 = "[Parsed_scdet_1 @ 0x1] lavfi.scd.score: 12.0, lavfi.scd.time: 2.25"
        assertEquals(listOf(2.25 to 12.0, 9.5 to 30.5), PhCore.shots("$l1\n$l0\n$l1\nframe=1\n$l0"))
    }

    @Test fun infoRejects() {
        assertNull("בלי וידאו", PhCore.info(JSONObject("""{"format":{"duration":"5"},"streams":[{"codec_type":"audio"}]}""")))
        assertNull("תמונה מצורפת בלבד", PhCore.info(JSONObject("""{"format":{},"streams":[{"codec_type":"video","width":300,"height":300,"disposition":{"attached_pic":1}}]}""")))
        val v = PhCore.info(JSONObject("""{"format":{"duration":"5"},"streams":[{"codec_type":"video","width":1920,"height":1080,"avg_frame_rate":"0/0","r_frame_rate":"25/1"}]}"""))!!
        assertEquals("25/1", v.fpsStr); assertFalse(v.hasAudio)
    }

    @Test fun hostsAndIds() {
        assertTrue(PhCore.hostOk("https://api.thesnowball.app"))
        assertFalse(PhCore.hostOk("https://api.thesnowball.app.evil.com"))
        assertFalse(PhCore.hostOk("http://api.thesnowball.app"))
        assertEquals("https://ibkr-proxy-wine.vercel.app", PhCore.fallback("https://api.thesnowball.app"))
        assertNull(PhCore.fallback("https://api-staging.thesnowball.app"))
        assertTrue(PhCore.PID_RE.matches("p0123456789abcdef"))
        assertFalse(PhCore.PID_RE.matches("p0123456789abcdeg"))
        assertTrue(PhCore.JOB_RE.matches("j" + "a".repeat(20)))
    }

    @Test fun commands() {
        val i = PhCore.info(JSONObject(res("probe.json")))!!
        val b = PhCore.burnArgs("/x/src.mp4", "/x/he.ass", "/x/fonts", i, 640, 360)
        val vf = b[b.indexOf("-vf") + 1]
        assertFalse("בלי setpts — ffmpeg כבר מזיז לפי ההתחלה של הקובץ", vf.contains("setpts"))
        assertTrue(vf.startsWith("subtitles=filename=/x/he.ass:fontsdir=/x/fonts,scale=640:360,format=nv12"))
        assertEquals(listOf("cfr"), listOf(b[b.indexOf("-fps_mode") + 1]))
        assertEquals("30000/1001", b[b.indexOf("-r") + 1])
        assertEquals("pipe:1", b.last())
        val late = PhCore.Info(1920, 1080, 25, 1, 60.0, 1.5, 0.0, 0.2, "aac", true)
        // 24/10/2026 (בטלפון: הווידאו איחר ב־5 שנ׳ — הבסיס/ההיסט נספרו פעמיים): גם בקובץ שמתחיל אחרי 0 — בלי setpts
        PhCore.burnArgs("/s", "/a", "/f", late, 1920, 1080).let { assertTrue(it[it.indexOf("-vf") + 1].startsWith("subtitles=")) }
        val mx = PhCore.muxArgs("/v.mp4", "/s.mkv", "/o.mp4", PhCore.Info(1920, 1080, 25, 1, 60.0, 0.0, 0.04, 0.0, "dts", true), true)
        assertFalse("בלי -itsoffset — הפער עד הווידאו כבר בפריימים (cfr)", mx.contains("-itsoffset"))
        assertEquals("aac", mx[mx.indexOf("-c:a") + 1])
        // 25/10/2026: כל רצועות הקול (בחירת קול בנגן); לוואטסאפ — רק הראשונה
        assertEquals("1:a", mx[mx.lastIndexOf("-map") + 1])
        PhCore.muxArgs("/v", "/s", "/o", PhCore.Info(1920, 1080, 25, 1, 60.0, 0.0, 0.0, 0.0, "aac", true), true, false).let { assertEquals("1:a:0", it[it.lastIndexOf("-map") + 1]) }
        assertTrue(PhCore.mp4Audio("aac")); assertFalse(PhCore.mp4Audio("dts"))
        assertEquals(listOf("-map", "0:a:0", "-vn"), PhCore.audioArgs("/s", "/a.mka").let { it.subList(it.indexOf("-map"), it.indexOf("-map") + 3) })
        assertTrue(PhCore.shotsArgs("/s").contains("scale=320:-2,scdet=threshold=10"))
    }

    @Test fun sizesAndNames() {
        val i = PhCore.Info(3841, 2161, 30, 1, 3600.0, 0.0, 0.0, 0.0, "aac", true)
        assertEquals(3840 to 2160, PhCore.outSize(i, false))
        assertEquals(1278 to 720, PhCore.outSize(i, true))
        assertEquals(PhCore.Info(720, 1280, 30, 1, 1.0, 0.0, 0.0, 0.0, "", true).let { PhCore.outSize(it, true) }, 720 to 1280)
        assertEquals(2_000_000, PhCore.bitrate(10, 60.0, false))
        assertTrue("5 דק׳ לוואטסאפ — וידאו + קול עד 28MB", (PhCore.bitrate(1L shl 30, 300.0, true) + 96_000) * 300.0 / 8 <= PhCore.SMALL_MB * 1_000_000.0)
        assertEquals("שעה — לא יורד מתחת למינימום", 300_000, PhCore.bitrate(1L shl 30, 3600.0, true))
        assertEquals("a_b — עברית.mp4", PhCore.outName("a/b.mov", false))
        assertEquals((0L until 10L), PhCore.part(1, 10, 25)); assertEquals((20L until 25L), PhCore.part(3, 10, 25))
        assertEquals(3, PhCore.parts(25, 10)); assertEquals(1, PhCore.parts(10, 10))
    }

    /* 30/10/2026: כתוביות בבחירה — טביעת האצבע זהה ל־studionet.js osHash, ורצועות הטקסט נארזות לדף */
    @Test fun pickSubtitles() {
        val f = java.io.File.createTempFile("ohash", ".bin")
        f.writeBytes(ByteArray(200000) { ((it * 31 + 7) and 255).toByte() })
        assertEquals("5f9fe02060a3cd40", PhCore.osHash(f))   // הערך מ־osHash בדף על אותם בתים
        f.writeBytes(ByteArray(10)); assertEquals("", PhCore.osHash(f)); f.delete()
        val probe = JSONObject("""{"streams":[{"index":0,"codec_type":"video"},{"index":2,"codec_type":"subtitle","codec_name":"subrip","tags":{"language":"eng","title":"SDH"}},
            {"index":3,"codec_type":"subtitle","codec_name":"hdmv_pgs_subtitle"},{"index":4,"codec_type":"subtitle","codec_name":"ass","disposition":{"forced":1}}]}""")
        val L = PhCore.subs(probe)
        assertEquals(listOf(2, 4), L.map { it.idx }); assertEquals("eng", L[0].lang); assertTrue(L[1].forced)
        assertTrue(PhCore.subsArgs("/s.mkv", L, "/d").containsAll(listOf("0:2", "/d/sub2.srt", "0:4", "/d/sub4.srt")))
        val z = PhCore.packSubs(listOf(L[0] to "1\n00:00:01,000 --> 00:00:02,000\nשלום\n", L[1] to "x"))
        val inf = java.util.zip.Inflater(true); inf.setInput(java.util.Base64.getUrlDecoder().decode(z))
        val buf = ByteArray(1 shl 16); val n = inf.inflate(buf)
        val a = org.json.JSONArray(String(buf, 0, n, Charsets.UTF_8))
        assertEquals(2, a.length()); assertEquals(2, a.getJSONObject(0).getInt("i")); assertTrue(a.getJSONObject(0).getString("x").contains("שלום"))
        val rnd = java.util.Random(1); val big = String(CharArray(3000) { 'a' + rnd.nextInt(26) })
        val z2 = PhCore.packSubs(listOf(L[0] to "a".repeat(500), L[1] to big), 1000)   // השנייה לא נכנסת — יורדת
        val inf2 = java.util.zip.Inflater(true); inf2.setInput(java.util.Base64.getUrlDecoder().decode(z2))
        assertEquals(1, org.json.JSONArray(String(buf, 0, inf2.inflate(buf), Charsets.UTF_8)).length())
        assertEquals("", PhCore.packSubs(listOf(L[1] to big), 100))
    }

    /** 12/12/2026 (שלב ג): phStart לטיוטה בתור — "נשמרה בשרת", לא תקלה; כל שגיאה אחרת — תקלה */
    @Test fun draftWait() {
        assertTrue(PhCore.isDraftWait(org.json.JSONObject("{\"ok\":false,\"error\":\"draft\"}")))
        assertFalse(PhCore.isDraftWait(org.json.JSONObject("{\"ok\":false,\"error\":\"no_files\"}")))
        assertFalse(PhCore.isDraftWait(org.json.JSONObject("{\"ok\":true,\"state\":\"queued\"}")))
    }

    /** 20/11/2026: תור עבודות — פריט של phq / phq2 (קישור להורדה בטלפון, base64url כמו b64 בדף) */
    @Test fun queueItems() {
        val P = "p0123456789abcdef"; val J = "j" + "A".repeat(20); val K = "k".repeat(43)
        val u = "https://www.youtube.com/watch?v=abc_DEF-123"
        val b = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(u.toByteArray())
        assertEquals(PhCore.QItem(P, J, K, ""), PhCore.qItem("$P.$J.$K", false))
        assertEquals(PhCore.QItem(P, J, K, u), PhCore.qItem("$P.$J.$K.$b", true))
        assertNull("phq הישן — בלי קישורים", PhCore.qItem("$P.$J.$K.$b", false))
        assertNull(PhCore.qItem("pXYZ.$J.$K", true))
        assertNull(PhCore.qItem("$P.$J.short", true))
        val bad = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString("javascript:alert(1)".toByteArray())
        assertNull("רק http(s)", PhCore.qItem("$P.$J.$K.$bad", true))
        assertNull("לא base64", PhCore.qItem("$P.$J.$K.@@@", true))
        assertTrue(PhCore.ytOk(u)); assertFalse(PhCore.ytOk("https://a b.com/x")); assertFalse(PhCore.ytOk("ftp://example.com/v"))
        assertFalse(PhCore.ytOk("https://x.com/" + "a".repeat(2100)))
        assertEquals(8, PhCore.CAP)
    }
    /** 1/12/2026: "עובר דרך הטלפון" — הבחירה מתוך ‎-J‎ של yt-dlp (פורמטים במבנה של אתר וידאו), השמות שהעובד מזהה והטווחים */
    private fun f(id: String, v: String, a: String, h: Int = 0, tbr: Double = 0.0, ext: String = "mp4", extra: (JSONObject) -> Unit = {}) =
        JSONObject().put("format_id", id).put("vcodec", v).put("acodec", a).put("height", h).put("tbr", tbr).put("ext", ext).put("protocol", "https")
            .put("url", "https://rr1.example.googlevideo.com/videoplayback?itag=$id&clen=${1000 + h}&ip=1.2.3.4").put("http_headers", JSONObject().put("User-Agent", "UA")).also(extra)

    private val ytInfo = JSONObject().put("title", "Django, Prepare a Coffin").put("duration", 5521.0).put("formats", org.json.JSONArray()
        .put(f("sb0", "none", "none", ext = "mhtml") { it.put("protocol", "mhtml") })
        .put(f("251", "none", "opus", ext = "webm") { it.put("abr", 130.0).put("language_preference", 10).put("filesize", 88_000_000L) })
        .put(f("251-drc", "none", "opus", ext = "webm") { it.put("abr", 131.0).put("language_preference", 10) })
        .put(f("140", "none", "mp4a.40.2", ext = "m4a") { it.put("abr", 129.0).put("language_preference", 10) })
        .put(f("249-dub", "none", "opus", ext = "webm") { it.put("abr", 160.0).put("language_preference", -1) })
        .put(f("18", "avc1.42001E", "mp4a.40.2", 360, 500.0))
        .put(f("137", "avc1.640028", "none", 1080, 4000.0))
        .put(f("248", "vp09.00.40.08", "none", 1080, 2500.0, "webm"))
        .put(f("399", "av01.0.08M.08", "none", 1080, 1800.0))
        .put(f("313", "vp09.00.51.08", "none", 2160, 16000.0, "webm"))
        .put(f("616", "vp09.00.40.08", "none", 1080, 5000.0) { it.put("protocol", "m3u8_native") })
        .put(f("136", "avc1.4d401f", "none", 720, 2000.0)))

    @Test fun grPickVideoAndAudio() {
        val (v, a, c) = PhCore.grPick(ytInfo, JSONObject().put("h", 0))
        assertEquals("עד 1080, ‏VP9 קודם (קטן יותר), בלי HLS", "248", v!!.id)
        assertEquals("השפה המקורית, בלי drc, הקצב הגבוה", "251", a!!.id)
        assertEquals(88_000_000L, a.size)
        assertEquals("גודל מ־clen כשאין filesize", 2080L, v.size)
        assertEquals("UA", v.hdr.getString("User-Agent"))
        assertEquals("webm", v.ext); assertEquals(1080, v.h)
        assertEquals("18", c!!.id)
        val (v2, a2, _) = PhCore.grPick(ytInfo, JSONObject().put("v", "399").put("a", "140").put("h", 1080))
        assertEquals("הבחירה מהבדיקה בדף קודמת", "399", v2!!.id); assertEquals("140", a2!!.id)
        assertEquals("720 כשביקשת 720", "136", PhCore.grPick(ytInfo, JSONObject().put("h", 720)).first!!.id)
        assertEquals("רק 2160 — הנמוך מעל", "313", PhCore.grPick(JSONObject().put("formats", org.json.JSONArray().put(f("313", "vp09", "none", 2160, 1.0))), JSONObject()).first!!.id)
        val one = PhCore.grPick(JSONObject().put("url", "https://cdn.example.com/v.mp4").put("ext", "mp4").put("vcodec", "avc1").put("acodec", "mp4a").put("format_id", "0"), JSONObject())
        assertNull(one.first); assertNull(one.second); assertEquals("קובץ ישיר אחד — עם הכל", "0", one.third!!.id)
        val hls = PhCore.grPick(JSONObject().put("formats", org.json.JSONArray().put(f("hls", "avc1", "mp4a", 720) { it.put("protocol", "m3u8_native") })), JSONObject())
        assertNull("HLS — אין מה להעביר בטווחים", hls.third)
    }

    @Test fun grNamesTheWorkerRecognizes() {
        assertEquals("Django  Prepare a Coffin.gr.webm".replace("  ", " "), PhCore.grName("Django: Prepare a Coffin", "webm", 'v'))
        assertEquals("a b.gr.audio.m4a", PhCore.grName("a/b", "M4A", 'a'))
        assertEquals("video.mp4", PhCore.grName("", "x y", 'f'))
        assertEquals("audio/webm", PhCore.grMime("webm", true)); assertEquals("video/webm", PhCore.grMime("webm", false)); assertEquals("audio/mp4", PhCore.grMime("m4a", true))
        assertEquals("Site title", PhCore.grTitle(" Site\u0007  title ", "job")); assertEquals("job", PhCore.grTitle("", "job"))
        val raw = Regex("\\.gr\\.(audio\\.)?[a-z0-9]{2,5}$", RegexOption.IGNORE_CASE)   // = GR_RAW_RE ב־translator/job.py
        assertTrue(raw.containsMatchIn(PhCore.grName("x", "webm", 'v')) && raw.containsMatchIn(PhCore.grName("x", "m4a", 'a')) && !raw.containsMatchIn(PhCore.grName("x", "mp4", 'f')))
    }

    @Test fun grRanges() {
        assertEquals(123456789L, PhCore.crTotal("bytes 0-0/123456789")); assertEquals(0L, PhCore.crTotal("bytes */*")); assertEquals(0L, PhCore.crTotal(null))
        assertEquals(0L until PhCore.GR_CHUNK, PhCore.grRange(0, 50L shl 20))
        assertEquals((45L shl 20) until (50L shl 20), PhCore.grRange(45L shl 20, 50L shl 20))
        assertEquals(5L until 9L, PhCore.grRange(5, 9))
    }
}

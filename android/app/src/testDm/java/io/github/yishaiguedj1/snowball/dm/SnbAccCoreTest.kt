package io.github.yishaiguedj1.snowball.dm

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

/** החשבון המשותף (SnbAccCore) — הקוד מה־intent, המייל מהאסימון, ותשובות nwho של השרתון */
class SnbAccCoreTest {
    private val good = "h1." + "a".repeat(120) + "." + "B".repeat(43)

    @Test fun apps() {
        assertEquals("browser", SnbAccCore.appOf("app.thesnowball.browser"))
        assertEquals("dm", SnbAccCore.appOf("app.thesnowball.studiodm"))
        assertNull(SnbAccCore.appOf("app.thesnowball.studio"))
    }

    @Test fun codeOnlyFromOurScheme() {
        assertEquals(good, SnbAccCore.code("snbsso", "sso", good))
        assertNull(SnbAccCore.code("https", "sso", good))
        assertNull(SnbAccCore.code("snbsso", "open", good))
        assertNull(SnbAccCore.code("snbsso", "sso", "h1.x.y"))
        assertNull(SnbAccCore.code("snbsso", "sso", "n1." + "a".repeat(120) + "." + "B".repeat(43)))
        assertNull(SnbAccCore.code("snbsso", "sso", good + "&x=<script>"))
    }

    @Test fun linkHost() {
        assertEquals(good, SnbAccCore.code("snbsso", "link", good))
        assertNull(SnbAccCore.code("snbsso", "other", good))
    }

    /** RFC 7636, נספח B — וקטור הבדיקה הרשמי */
    @Test fun pkce() {
        assertEquals("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", SnbAccCore.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))
        val s = SnbAccCore.secret()
        assertTrue(Regex("^[A-Za-z0-9_-]{43}$").matches(s))
        assertTrue(s != SnbAccCore.secret())
    }

    @Test fun linkState() {
        val st = "A".repeat(24)
        assertTrue(SnbAccCore.linkOk(st, st, 1000, 2000))
        assertTrue(!SnbAccCore.linkOk(st, "B".repeat(24), 1000, 2000))
        assertTrue(!SnbAccCore.linkOk(st, st, 1000, 1000 + 6 * 60_000L))
        assertTrue(!SnbAccCore.linkOk(null, st, 1000, 2000))
        assertTrue(!SnbAccCore.linkOk(st, "", 1000, 2000))
        assertTrue(!SnbAccCore.linkOk("x<y", "x<y", 1000, 2000))
    }

    @Test fun linkResult() {
        assertEquals(SnbAccCore.Link.Acc("u1", "n1.a.b", "ct"), SnbAccCore.link(200, JSONObject("{\"ok\":true,\"s\":1,\"u\":\"u1\",\"nt\":\"n1.a.b\",\"ct\":\"ct\"}")))
        assertEquals(SnbAccCore.Link.Family("n1.a.b"), SnbAccCore.link(200, JSONObject("{\"ok\":true,\"s\":0,\"nt\":\"n1.a.b\"}")))
        assertEquals(SnbAccCore.Link.Fail, SnbAccCore.link(401, JSONObject("{\"ok\":false}")))
        assertEquals(SnbAccCore.Link.Fail, SnbAccCore.link(200, JSONObject("{\"ok\":true,\"s\":0}")))
        assertEquals(SnbAccCore.Link.Fail, SnbAccCore.link(200, JSONObject("{\"ok\":true,\"s\":1,\"nt\":\"n1.a.b\"}")))
    }

    @Test fun email() {
        val body = Base64.getUrlEncoder().withoutPadding().encodeToString("{\"email\":\"a@b.co\",\"sub\":\"u1\"}".toByteArray())
        assertEquals("a@b.co", SnbAccCore.emailOf("h.$body.s"))
        assertEquals("", SnbAccCore.emailOf("garbage"))
    }

    @Test fun who() {
        val W = SnbAccCore
        assertTrue(W.who(503, JSONObject(), "u1") is SnbAccCore.Who.Keep)
        assertTrue(W.who(200, JSONObject("{\"ok\":true,\"s\":0}"), "u1") is SnbAccCore.Who.Out)
        assertTrue(W.who(200, JSONObject("{\"ok\":true,\"s\":0,\"bad\":1}"), "u1") is SnbAccCore.Who.Drop)
        assertEquals(SnbAccCore.Who.Same(null), W.who(200, JSONObject("{\"ok\":true,\"s\":1,\"u\":\"u1\"}"), "u1"))
        assertEquals(SnbAccCore.Who.Same("n1.x"), W.who(200, JSONObject("{\"ok\":true,\"s\":1,\"u\":\"u1\",\"nt\":\"n1.x\"}"), "u1"))
        assertEquals(SnbAccCore.Who.Switch("u2", "n1.y", "ct"), W.who(200, JSONObject("{\"ok\":true,\"s\":1,\"u\":\"u2\",\"nt\":\"n1.y\",\"ct\":\"ct\",\"sw\":1}"), "u1"))
        assertTrue(W.who(200, JSONObject("{\"ok\":true,\"s\":1,\"u\":\"u2\"}"), "u1") is SnbAccCore.Who.Keep)   // מעבר בלי טוקן — לא נוגעים
    }
}

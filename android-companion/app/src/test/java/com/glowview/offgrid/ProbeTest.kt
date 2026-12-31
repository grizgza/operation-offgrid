package com.glowview.offgrid

import org.junit.Assert.*
import org.junit.Test

class ProbeTest {
    private val rev = "a".repeat(40)
    @Test fun validProbe() {
        val result = ProbeParser.parse("installed=yes\nrevision=$rev\nversion=1.0.0\nmanaged=running\nlistener=wildcard\nprobe=ok\n")
        assertTrue(result.installed)
        assertEquals(rev, result.revision)
        assertEquals("1.0.0", result.version)
        assertEquals("wildcard", result.listener)
    }
    @Test fun parsesOnlyValidWebIdentity() {
        val base = "installed=yes\nrevision=$rev\nprobe=ok\n"
        assertEquals("123:456", ProbeParser.parse(base + "webidentity=123:456").webIdentity)
        assertNull(ProbeParser.parse(base + "webidentity=bad").webIdentity)
    }
    @Test fun rejectsMalformedAndDuplicateFields() {
        assertEquals("invalid", ProbeParser.parse("probe=ok\nrevision=bad\ninstalled=yes").state)
        assertEquals("invalid", ProbeParser.parse("probe=ok\nprobe=ok").state)
        assertEquals("invalid", ProbeParser.parse("probe=ok\nsecret=value").state)
        assertEquals("invalid", ProbeParser.parse("x".repeat(8193)).state)
    }
    @Test fun unknownIdentityNeverBecomesInstalled() {
        val result = ProbeParser.parse("probe=identity_unknown")
        assertFalse(result.installed)
        assertEquals("identity_unknown", result.state)
    }
    @Test fun localNavigationIsExact() {
        assertTrue(LocalNavigation.allowed("http://127.0.0.1:8080/login?next=%2F"))
        listOf("https://127.0.0.1:8080/", "http://localhost:8080/", "http://127.0.0.1:8081/",
            "http://127.0.0.1:8080@evil.example/", "file:///data/data/", "javascript:alert(1)",
            "http://127.0.0.1.evil.example:8080/").forEach { assertFalse(it, LocalNavigation.allowed(it)) }
    }
}

package com.glowview.offgrid

import org.junit.Assert.*
import org.junit.Test

class SetupPolicyTest {
    @Test fun unverifiedOrConflictingStateNeverInstalls() {
        val ready = SetupProbe(false, true, SetupPolicy.minimumBytes, true, true)
        assertTrue(SetupProbe.canInstall(ready, true, true))
        assertFalse(SetupProbe.canInstall(ready, false, true))
        assertFalse(SetupProbe.canInstall(ready, true, false))
        assertFalse(SetupProbe.canInstall(ready.copy(conflict = true), true, true))
        assertFalse(SetupProbe.canInstall(ready.copy(space = SetupPolicy.minimumBytes - 1), true, true))
        assertFalse(SetupProbe.canInstall(ready.copy(compatible = false), true, true))
        assertFalse(SetupProbe.canInstall(ready.copy(ready = false), true, true))
    }
    @Test fun malformedProbesFailClosed() {
        assertTrue(SetupProbe.parse("setup_probe=1\nconflict=no\nconflict=yes").conflict)
        assertTrue(SetupProbe.parse("setup_probe=1\nconflict=maybe").conflict)
        assertEquals(0L, SetupProbe.parse("setup_probe=1\nconflict=no\nspace_kib=-1").space)
        val p = SetupProbe.parse("setup_probe=1\nconflict=no\nnode=24-137\nspace_kib=${SetupPolicy.minimumBytes / 1024}\narch=arm64\ntools=ready")
        assertTrue(SetupProbe.canInstall(p, true, true))
    }
    @Test fun freshTermuxVersionIsStableAndSupported() {
        assertTrue(SetupPolicy.termuxVersionSupported("0.118.3"))
        assertTrue(SetupPolicy.termuxVersionSupported("0.119.0"))
        assertFalse(SetupPolicy.termuxVersionSupported("0.118.2"))
        assertFalse(SetupPolicy.termuxVersionSupported("0.119.0-beta.1"))
        assertFalse(SetupPolicy.termuxVersionSupported(null))
    }
    @Test fun transportAndResumeAreBounded() {
        assertTrue(SetupPolicy.validToken("a".repeat(64)))
        assertFalse(SetupPolicy.validToken("a".repeat(64) + ";id"))

    }
    @Test fun transportRequiresExactLoopbackHostAndTrustedHttps() {
        assertTrue(SetupPolicy.validTransportHost("127.0.0.1:12345", 12345))
        assertFalse(SetupPolicy.validTransportHost("localhost:12345", 12345))
        assertFalse(SetupPolicy.validTransportHost(null, 12345))
        assertTrue(SetupPolicy.allowedDownloadAddress(java.net.URL("https://github.com/example")))
        assertFalse(SetupPolicy.allowedDownloadAddress(java.net.URL("http://github.com/example")))
        assertFalse(SetupPolicy.allowedDownloadAddress(java.net.URL("https://github.com:8443/example")))
        assertFalse(SetupPolicy.allowedDownloadAddress(java.net.URL("https://user@github.com/example")))
    }
}

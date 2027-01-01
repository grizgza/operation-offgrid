package com.glowview.offgrid

import org.junit.Assert.*
import org.junit.Test

class SetupPolicyTest {
    @Test fun pinnedPublicInstaller() {
        assertTrue(SetupPolicy.releaseAllowed("v1.0.7", false, false, "offgrid-v1.0.7-android-arm64.tar.gz", 152519014L))
        assertFalse(SetupPolicy.releaseAllowed("v1.0.6", false, false, "offgrid-v1.0.6-android-arm64.tar.gz", 152619188L))
        assertFalse(SetupPolicy.validDigest("012fd734fed2ef23f7880a827aa2848e1efbd52ae7add71d50d1e23e4ad63bc9"))
    }

    @Test fun onlyReviewedStableAssetIsAllowed() {
        assertTrue(SetupPolicy.releaseAllowed(SetupPolicy.tag, false, false, SetupPolicy.asset, SetupPolicy.bytes))
        assertFalse(SetupPolicy.releaseAllowed(SetupPolicy.tag, false, true, SetupPolicy.asset, SetupPolicy.bytes))
        assertFalse(SetupPolicy.releaseAllowed(SetupPolicy.tag, true, false, SetupPolicy.asset, SetupPolicy.bytes))
        assertFalse(SetupPolicy.releaseAllowed("v1.0.0", false, false, SetupPolicy.asset, SetupPolicy.bytes))
        assertFalse(SetupPolicy.releaseAllowed("v9.0.0", false, false, SetupPolicy.asset, SetupPolicy.bytes))
        assertFalse(SetupPolicy.releaseAllowed(SetupPolicy.tag, false, false, "../" + SetupPolicy.asset, SetupPolicy.bytes))
        assertFalse(SetupPolicy.releaseAllowed(SetupPolicy.tag, false, false, SetupPolicy.asset, 1))
    }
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
        assertTrue(SetupPolicy.validRange("bytes 100-${SetupPolicy.bytes - 1}/${SetupPolicy.bytes}", 100))
        assertFalse(SetupPolicy.validRange("bytes 0-${SetupPolicy.bytes - 1}/${SetupPolicy.bytes}", 100))
        assertFalse(SetupPolicy.validDigest("0".repeat(64)))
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

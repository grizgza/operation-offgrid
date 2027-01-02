package com.glowview.offgrid

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class InstallerCompatibilityTest {
    private val sha = "a".repeat(64)
    private fun manifest() = JSONObject()
        .put("format", 1).put("version", "1.1.0").put("revision", "b".repeat(40))
        .put("platform", "android").put("architecture", "arm64")
        .put("nodeMajor", 24).put("nodeAbi", 137)
        .put("signer", "offgrid-prod-43ea1c72102a1b0de058af0b")
        .put("installerProtocol", 1).put("minimumCompanionVersion", "1.0.16").put("releaseChannel", "stable")
    private fun validate(m: JSONObject, highest: String? = null) =
        InstallerCompatibility.validate(m, sha, 123, "1.0.16", highest)

    @Test fun acceptsCompatibleFutureMetadataAndWire() {
        val result = validate(manifest())
        assertEquals("1.1.0", result.version)
        assertEquals(result, VerifiedInstaller.parse(result.wire()))
        assertNull(VerifiedInstaller.parse("1.1.0:bad:bad:1"))
        assertTrue(SetupPolicy.validRange("bytes 100-199/200", 100, 200))
        assertFalse(SetupPolicy.validRange("bytes 0-199/200", 100, 200))
    }
    @Test fun rejectsUnsupportedAndMalformedMetadata() {
        for ((key, value) in listOf("installerProtocol" to 2, "minimumCompanionVersion" to "1.0.17",
            "minimumCompanionVersion" to "bad", "architecture" to "x86_64", "platform" to "linux",
            "nodeAbi" to 1, "revision" to "../bad", "signer" to "other", "version" to "1.0.6",
            "releaseChannel" to "preview", "installerProtocol" to "1", "version" to "01.0.8")) {
            assertThrows(Exception::class.java) { validate(manifest().put(key, value)) }
        }
        assertThrows(Exception::class.java) { validate(manifest().apply { remove("installerProtocol") }) }
        assertThrows(Exception::class.java) { validate(manifest().apply {
            remove("installerProtocol"); remove("minimumCompanionVersion")
        }) }
        assertThrows(Exception::class.java) { validate(manifest(), "1.2.0") }
    }
    @Test fun discoveryUsesOnlyStableCanonicalHints() {
        fun release(version: String, draft: Boolean = false, url: String? = null) =
            JSONObject().put("tag_name", "v$version").put("draft", draft).put("prerelease", false)
                .put("assets", org.json.JSONArray().put(JSONObject()
                    .put("name", "offgrid-v$version-android-arm64.tar.gz").put("size", 123)
                    .put("browser_download_url", url ?: "https://github.com/grizgza/operation-offgrid/releases/download/v$version/offgrid-v$version-android-arm64.tar.gz")))
        val list = org.json.JSONArray().put(release("1.0.8")).put(release("1.1.0"))
            .put(release("9.0.0", true)).put(release("8.0.0", url = "https://example.org/a"))
            .put(release("1.0.6"))
        assertEquals(listOf("1.1.0", "1.0.8"), InstallerReleaseHints.parse(list.toString()).map { it.version })
    }
    @Test fun selectsAuthenticatedCompatibleCandidateAndStopsOnUnavailableDownload() {
        val hints = listOf("1.2.0", "1.1.0").map { InstallerHint(it, "unused", 123) }
        val result = InstallerReleaseHints.select(hints) {
            if (it.version == "1.2.0") throw UnsupportedInstaller("Newer Companion required")
            validate(manifest())
        }
        assertEquals("1.1.0", result.version)
        var attempts = 0
        assertThrows(java.io.IOException::class.java) {
            InstallerReleaseHints.select(hints) { attempts++; throw java.io.IOException("Unavailable") }
        }
        assertEquals(1, attempts)
        assertThrows(IllegalArgumentException::class.java) {
            InstallerReleaseHints.select(hints) { validate(manifest()) }
        }
    }
    @Test fun actualSignedOfflineInstallersWhenProvided() {
        for ((env, version) in listOf("OFFGRID_107_PATH" to "1.0.7", "OFFGRID_108_PATH" to "1.0.8")) {
            val path = System.getenv(env) ?: continue
            val result = InstallerCompatibility.inspect(File(path), "1.0.16")
            assertEquals(version, result.version)
            assertThrows(Exception::class.java) { InstallerCompatibility.inspect(File(path), "1.0.16", "2.0.0") }
        }
        System.getenv("OFFGRID_1011_PATH")?.let { path ->
            val result = InstallerCompatibility.inspect(File(path), "1.0.17")
            assertEquals("1.0.11", result.version)
            assertThrows(Exception::class.java) { InstallerCompatibility.inspect(File(path), "1.0.16") }
        }
    }
}

package com.glowview.offgrid

import org.json.JSONArray

data class InstallerHint(val version: String, val url: String, val bytes: Long)

/** GitHub metadata supplies download locations only. It never authorizes installation. */
object InstallerReleaseHints {
    fun select(hints: List<InstallerHint>, receive: (InstallerHint) -> VerifiedInstaller): VerifiedInstaller {
        for (hint in hints) {
            try {
                val verified = receive(hint)
                require(verified.version == hint.version) { "Signed version does not match release." }
                return verified
            } catch (_: UnsupportedInstaller) {
                // Only an authenticated but incompatible installer permits trying the next release.
            }
        }
        throw UnsupportedInstaller("No compatible signed release found.")
    }
    fun parse(json: String): List<InstallerHint> {
        val releases = JSONArray(json)
        val found = mutableListOf<InstallerHint>()
        for (i in 0 until releases.length()) {
            val r = releases.optJSONObject(i) ?: continue
            if (r.optBoolean("draft", true) || r.optBoolean("prerelease", true)) continue
            val tag = r.optString("tag_name")
            if (!tag.startsWith("v")) continue
            val version = tag.substring(1)
            if (!InstallerCompatibility.versionPattern.matches(version) ||
                InstallerCompatibility.compare(version, "1.0.7") < 0) continue
            val name = "offgrid-v$version-android-arm64.tar.gz"
            val url = "https://github.com/grizgza/operation-offgrid/releases/download/$tag/$name"
            val assets = r.optJSONArray("assets") ?: continue
            for (j in 0 until assets.length()) {
                val a = assets.optJSONObject(j) ?: continue
                val size = a.optLong("size", 0)
                if (a.optString("name") == name && a.optString("browser_download_url") == url &&
                    size in 1..InstallerCompatibility.maxBytes) found.add(InstallerHint(version, url, size))
            }
        }
        return found.distinctBy { it.version }.sortedWith { a, b ->
            InstallerCompatibility.compare(b.version, a.version)
        }.take(5)
    }
}

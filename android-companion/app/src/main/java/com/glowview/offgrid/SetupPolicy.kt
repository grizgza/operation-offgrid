package com.glowview.offgrid

import java.security.MessageDigest

/** Only independently reviewed releases can become executable installation inputs. */
object SetupPolicy {
    const val version = "1.0.5"
    const val tag = "v1.0.5"
    const val asset = "offgrid-v1.0.5-android-arm64.tar.gz"
    const val url = "https://github.com/grizgza/operation-offgrid/releases/download/v1.0.5/offgrid-v1.0.5-android-arm64.tar.gz"
    const val api = "https://api.github.com/repos/grizgza/operation-offgrid/releases/latest"
    const val sha256 = "7fc1fda75b495cca5cf72d2ab4fe40057ee6fd312cbc39ac79447c627cbffed0"
    const val bytes = 152608074L
    // Allow for transfer, extraction, installation and retained enrollment payload.
    const val minimumBytes = 3L * 1024 * 1024 * 1024
    const val revision = "de6a0135f25ed085fce0d6312edca3a5e27c11b7"
    const val fingerprint = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
    fun releaseAllowed(tagName: String, draft: Boolean, prerelease: Boolean, name: String, size: Long) =
        tagName == tag && !draft && !prerelease && name == asset && size == bytes
    fun termuxVersionSupported(version: String?): Boolean {
        val parts = version?.split('.') ?: return false
        if (parts.size != 3 || parts.any { !it.matches(Regex("[0-9]{1,4}")) }) return false
        val n = parts.map { it.toInt() }
        return n[0] > 0 || n[1] > 118 || (n[1] == 118 && n[2] >= 3)
    }
    fun sufficient(available: Long) = available >= minimumBytes
    fun validTransportHost(host: String?, port: Int) = host == "127.0.0.1:$port"
    fun allowedDownloadAddress(address: java.net.URL): Boolean =
        address.protocol == "https" && address.userInfo == null &&
            address.port in setOf(-1, 443) && address.host in setOf("api.github.com", "github.com",
                "release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com")
    fun validToken(token: String) = Regex("[a-f0-9]{64}").matches(token)
    fun validDigest(actual: String) = actual == sha256
    fun validRange(header: String?, offset: Long) =
        header != null && header == "bytes $offset-${bytes - 1}/$bytes"
    fun digest(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes)
        .joinToString("") { "%02x".format(it) }
}

data class SetupProbe(val conflict: Boolean = true, val compatible: Boolean = false,
    val space: Long = 0, val architecture: Boolean = false, val ready: Boolean = false) {
    companion object {
        fun parse(text: String): SetupProbe {
            val rows = text.lineSequence().filter { it.isNotBlank() }.map { it.split("=", limit = 2) }.toList()
            if (rows.any { it.size != 2 } || rows.map { it[0] }.distinct().size != rows.size) return SetupProbe()
            val m = rows.associate { it[0] to it[1] }
            if (m["setup_probe"] != "1" || m["conflict"] !in setOf("yes", "no")) return SetupProbe()
            return SetupProbe(m["conflict"] != "no", m["node"] == "24-137",
                (m["space_kib"]?.toLongOrNull()?.takeIf { it in 0..Long.MAX_VALUE / 1024 } ?: 0) * 1024,
                m["arch"] == "arm64", m["tools"] == "ready")
        }
        fun canInstall(p: SetupProbe, verified: Boolean, deviceArm64: Boolean) =
            !p.conflict && p.compatible && p.architecture && p.ready && deviceArm64 &&
                SetupPolicy.sufficient(p.space) && verified
    }
}

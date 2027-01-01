package com.glowview.offgrid

/** Only independently reviewed releases can become executable installation inputs. */
object SetupPolicy {
    const val minimumBytes = 3L * 1024 * 1024 * 1024
    const val fingerprint = "43ea1c72102a1b0de058af0bc97bf1b7387d44990a2831e49731986316a791af"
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
    fun validRange(header: String?, offset: Long, total: Long) =
        offset > 0 && total > offset && header == "bytes $offset-${total - 1}/$total"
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

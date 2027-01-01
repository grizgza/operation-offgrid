package com.glowview.offgrid

import org.json.JSONObject
import java.io.File
import java.security.MessageDigest

data class VerifiedInstaller(val version: String, val revision: String, val sha256: String, val bytes: Long) {
    fun wire() = "$version:$revision:$sha256:$bytes"
    companion object {
        fun parse(wire: String?): VerifiedInstaller? {
            val p = wire?.split(':') ?: return null
            if (p.size != 4 || !InstallerCompatibility.versionPattern.matches(p[0]) ||
                !p[1].matches(Regex("[a-f0-9]{40}")) || !p[2].matches(Regex("[a-f0-9]{64}"))) return null
            val size = p[3].toLongOrNull()?.takeIf { it in 1..InstallerCompatibility.maxBytes } ?: return null
            return VerifiedInstaller(p[0], p[1], p[2], size)
        }
    }
}

class UnsupportedInstaller(message: String) : IllegalArgumentException(message)
class InvalidInstaller : IllegalArgumentException("Installer signature, integrity or metadata is invalid.")
class DowngradeRejected : IllegalArgumentException("Installer is older than the permitted release.")

object InstallerCompatibility {
    const val maxBytes = 512L * 1024 * 1024
    private const val component = "(?:0|[1-9][0-9]{0,4})"
    val versionPattern = Regex("$component[.]$component[.]$component")
    const val protocol = 1
    // Frozen distributions predate the signed protocol fields. Only these exact
    // complete archives receive the legacy protocol-1 interpretation.
    private val legacy = mapOf(
        "1.0.7" to ("c7f8091fd4dcc556404da9f7bee85feb295b8fb8" to "1723620df5b9619fd5d6c44d9a3e608ece1f65969f43c7d59f981abbf3a83fb5"),
        "1.0.8" to ("144e8519aad7cb29ed9d5d4ced2d8fa4ee5c0ba2" to "7a447005d41e1f29b70912da99911c3f23e82dd56c976f08229488144ac8164b")
    )
    fun compare(a: String, b: String): Int {
        require(versionPattern.matches(a) && versionPattern.matches(b))
        val x = a.split('.').map(String::toInt)
        val y = b.split('.').map(String::toInt)
        return x.zip(y).firstOrNull { it.first != it.second }?.let { it.first.compareTo(it.second) } ?: 0
    }
    fun validate(m: JSONObject, sha: String, size: Long, companion: String, highest: String? = null): VerifiedInstaller {
        require(size in 1..maxBytes && sha.matches(Regex("[a-f0-9]{64}")))
        require(listOf("version", "revision", "platform", "architecture", "signer").all { m.get(it) is String })
        require(listOf("format", "nodeMajor", "nodeAbi").all { m.get(it) is Int })
        val version = m.getString("version")
        val revision = m.getString("revision")
        require(versionPattern.matches(version) && revision.matches(Regex("[a-f0-9]{40}")))
        require(m.getInt("format") == 1 && m.getString("platform") == "android" &&
            m.getString("architecture") == "arm64" && m.getInt("nodeMajor") == 24 &&
            m.getInt("nodeAbi") == 137 && m.getString("signer") == "offgrid-prod-43ea1c72102a1b0de058af0b")
        if (compare(version, "1.0.7") < 0 || (highest != null && compare(version, highest) < 0))
            throw DowngradeRejected()
        val legacyMatch = legacy[version] == (revision to sha)
        if (m.has("installerProtocol") || m.has("minimumCompanionVersion") || m.has("releaseChannel")) {
            require(m.get("installerProtocol") is Int && m.get("minimumCompanionVersion") is String &&
                m.get("releaseChannel") is String && m.getString("releaseChannel") == "stable")
            if (m.getInt("installerProtocol") != protocol) throw UnsupportedInstaller("Unsupported installer protocol.")
            val minimum = m.getString("minimumCompanionVersion")
            require(versionPattern.matches(minimum))
            if (compare(companion, minimum) < 0) throw UnsupportedInstaller("A newer Companion is required.")
        } else require(legacyMatch) { "Signed installer compatibility metadata is missing." }
        return VerifiedInstaller(version, revision, sha, size)
    }
    fun digest(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(65536)
            while (true) { val n = input.read(buf); if (n < 0) break; md.update(buf, 0, n) }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }
    fun inspect(file: File, companion: String, highest: String? = null): VerifiedInstaller {
        try {
            require(file.isFile && file.length() in 1..maxBytes)
            val manifest = InstallerAuthenticity.inspect(file)
            return validate(manifest, digest(file), file.length(), companion, highest)
        } catch (e: UnsupportedInstaller) { throw e }
        catch (e: DowngradeRejected) { throw e }
        catch (_: Exception) { throw InvalidInstaller() }
    }
}

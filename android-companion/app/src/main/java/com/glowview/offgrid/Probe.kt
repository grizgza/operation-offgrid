package com.glowview.offgrid

data class ProbeResult(
    val installed: Boolean = false,
    val revision: String? = null,
    val version: String? = null,
    val managed: String = "unknown",
    val listener: String = "unknown",
    val operation: String = "unknown",
    val controlVerified: Boolean = false,
    val port: Int? = null,
    val uptimeSeconds: Long? = null,
    val webIdentity: String? = null,
    val state: String = "unknown"
)

object ProbeParser {
    private val revision = Regex("[a-f0-9]{40}")
    fun parse(output: String): ProbeResult {
        if (output.length > 8192) return ProbeResult(state = "invalid")
        val entries = mutableMapOf<String, String>()
        for (line in output.lineSequence().filter { it.isNotBlank() }) {
            val pair = line.split('=', limit = 2)
            if (pair.size != 2 || pair[0] !in setOf("installed", "revision", "version", "managed", "listener", "operation", "control", "probe", "port", "uptime", "webidentity") ||
                entries.put(pair[0], pair[1]) != null) return ProbeResult(state = "invalid")
        }
        val state = entries["probe"] ?: return ProbeResult(state = "invalid")
        if (state != "ok") return ProbeResult(state = state.takeIf {
            it in setOf("unsupported", "launcher_missing", "identity_unknown")
        } ?: "invalid")
        val rev = entries["revision"]?.takeIf { revision.matches(it) }
            ?: return ProbeResult(state = "invalid")
        if (entries["installed"] != "yes") return ProbeResult(state = "invalid")
        return ProbeResult(
            installed = true, revision = rev,
            version = entries["version"]?.takeIf { Regex("[0-9]+\\.[0-9]+\\.[0-9]+(?:[-+][a-zA-Z0-9.-]+)?").matches(it) },
            managed = entries["managed"]?.takeIf { it in setOf("running", "stopped", "partial", "unknown") } ?: "unknown",
            listener = entries["listener"]?.takeIf { it in setOf("wildcard", "loopback", "unknown") } ?: "unknown",
            operation = entries["operation"]?.takeIf { it in setOf("idle", "busy", "unknown") } ?: "unknown",
            controlVerified = entries["control"] == "verified",
            port = entries["port"]?.toIntOrNull()?.takeIf { it in 1024..65535 },
            uptimeSeconds = entries["uptime"]?.toLongOrNull()?.takeIf { it in 0..315360000 },
            webIdentity = entries["webidentity"]?.takeIf { Regex("[1-9][0-9]*:[0-9]+").matches(it) },
            state = "ok"
        )
    }
}

object LocalNavigation {
    const val HOME = "http://127.0.0.1:8080/"
    fun allowed(url: String): Boolean = try {
        val uri = java.net.URI(url)
        uri.scheme == "http" && uri.host == "127.0.0.1" && uri.port == 8080 && uri.rawUserInfo == null
    } catch (_: Exception) { false }
}

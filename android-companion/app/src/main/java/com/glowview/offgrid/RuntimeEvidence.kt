package com.glowview.offgrid

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.Proxy
import java.net.Socket
import java.net.InetSocketAddress
import java.net.URL

data class HttpEvidence(val health: String = "Unknown", val access: AccessEvidence = AccessEvidence(),
    val services: List<ServiceEvidence> = emptyList(), val serviceUptimes: Map<String, Long> = emptyMap(),
    val historyCount: Int? = null, val events: List<String> = emptyList())

internal fun requestLocal(port: Int, path: String, cookie: String? = null, readError: Boolean = false): Pair<Int, String>? {
    if (port !in 1024..65535 || (cookie != null && port != 8080)) return null
    var c: HttpURLConnection? = null
    return try {
        c = URL("http://127.0.0.1:$port$path").openConnection(Proxy.NO_PROXY) as HttpURLConnection
        if (cookie != null) c.setRequestProperty("Cookie", cookie)
        c.instanceFollowRedirects = false
        c.connectTimeout = 2000
        c.readTimeout = 2500
        c.useCaches = false
        val status = c.responseCode
        if (status != 200 && !readError) return status to ""
        val stream = if (status == 200) c.inputStream else c.errorStream ?: return status to ""
        val bytes = stream.use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buf = ByteArray(4096)
            while (out.size() <= 524288) {
                val n = input.read(buf)
                if (n < 0) break
                out.write(buf, 0, n)
            }
            out.toByteArray()
        }
        if (bytes.size > 524288) status to "" else status to bytes.toString(Charsets.UTF_8)
    } catch (_: Exception) { null } finally { c?.disconnect() }
}

fun parseAccessPage(body: String): AccessEvidence {
    return try {
        val attr = Regex("""data-page="([^"]+)"""").find(body)?.groupValues?.get(1)
            ?: return AccessEvidence(response = "Access information unavailable")
        val decoded = attr.replace("&quot;", "\"").replace("&#x27;", "'").replace("&#39;", "'")
            .replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&")
        val access = JSONObject(decoded).optJSONObject("props")?.optJSONObject("access")
            ?: return AccessEvidence(response = "Access information unavailable")
        val listener = Regex("""http://(0\.0\.0\.0|127\.0\.0\.1|\[::\]|\[::1\]):([0-9]{4,5})""")
            .matchEntire(access.optString("listeningAddress"))
        val port = listener?.groupValues?.get(2)?.toIntOrNull()?.takeIf { it in 1024..65535 }
        val binding = when (listener?.groupValues?.get(1)) {
            "0.0.0.0", "[::]" -> "wildcard"
            "127.0.0.1", "[::1]" -> "loopback"
            else -> "unknown"
        }
        AccessEvidence(access.opt("lanEnabled") as? Boolean, access.opt("activeLan") as? Boolean, "Available", port, binding)
    } catch (_: Exception) { AccessEvidence(response = "Access information unavailable") }
}

private val diagnosticNames = mapOf("redis" to "Redis", "web" to "Web server", "worker" to "Worker",
    "kolibri" to "Kolibri", "copyparty" to "Copyparty", "ai" to "AI", "kiwix" to "Kiwix")
private val optionalNames = mapOf("nomad_cyberchef" to "CyberChef", "nomad_emulatorjs" to "Retro Games",
    "nomad_file_sharing" to "File Sharing", "nomad_kiwix_server" to "Kiwix")

suspend fun collectEvidence(port: Int, diagnostics: Boolean): HttpEvidence = withContext(Dispatchers.IO) {
    val health = requestLocal(port, "/api/health")
    val healthy = when {
        health == null -> "Unavailable"
        health.first == 200 && runCatching { JSONObject(health.second).optString("status") == "ok" }.getOrDefault(false) -> "Available"
        health.first in setOf(401, 403) -> "Authentication required"
        else -> "HTTP ${health.first}"
    }
    val page = requestLocal(port, "/settings/access")
    val access = when {
        page == null -> AccessEvidence(response = "Unavailable")
        page.first in setOf(301, 302, 303, 307, 308, 401, 403) -> AccessEvidence(response = "Authentication required")
        page.first == 200 -> parseAccessPage(page.second)
        else -> AccessEvidence(response = "HTTP ${page.first}")
    }
    if (!diagnostics || healthy != "Available") return@withContext HttpEvidence(healthy, access)
    val services = mutableListOf<ServiceEvidence>()
    val uptimes = mutableMapOf<String, Long>()
    var history: Int? = null
    val recent = mutableListOf<String>()
    val raw = requestLocal(port, "/api/system/service-diagnostics")
    if (raw?.first == 200) runCatching {
        val array = JSONObject(raw.second).getJSONArray("services")
        var events = 0
        for (i in 0 until minOf(array.length(), 30)) {
            val row = array.getJSONObject(i)
            val name = diagnosticNames[row.optString("id")] ?: continue
            DiagnosticText.service(name, row.optString("status"))?.let { services += it }
            if (row.opt("uptimeSeconds") is Number) row.optLong("uptimeSeconds").takeIf { it >= 0 }?.let { uptimes[name] = it }
            val lines = row.optJSONArray("history")
            events += lines?.length() ?: 0
            for (j in 0 until minOf(lines?.length() ?: 0, 20)) {
                val line = lines?.optString(j).orEmpty().lowercase()
                val category = when {
                    "crash" in line -> "crash recorded"
                    "fail" in line || "error" in line -> "failure recorded"
                    "restart" in line -> "restart recorded"
                    else -> null
                }
                if (category != null) recent += "$name: $category"
            }
        }
        history = events
    }
    val optional = requestLocal(port, "/api/system/services")
    if (optional?.first == 200) runCatching {
        val array = JSONArray(optional.second)
        for (i in 0 until minOf(array.length(), 50)) {
            val row = array.getJSONObject(i)
            val name = optionalNames[row.optString("service_name")] ?: continue
            val status = if (!row.optBoolean("installed")) "not-installed" else
                row.optString("status").lowercase().takeIf { it in setOf("running", "stopped", "error") } ?: "unknown"
            if (services.none { it.name == name }) DiagnosticText.service(name, status)?.let { services += it }
        }
    }
    HttpEvidence(healthy, access, services, uptimes, history, recent.distinct().take(10))
}

// Only a numeric address obtained from this device's own interface is accepted.
// No DNS, redirects, credentials or remote host discovery are involved.
fun selfHealth(address: LocalAddress, port: Int): String {
    if (address.url(port) == null) return "Unknown"
    return try {
        val ip = InetAddress.getByName(address.address)
        val verified = NetworkPolicy.address(ip, address.kind)
        val owned = runCatching {
            java.net.NetworkInterface.getNetworkInterfaces().toList().any { nic ->
                nic.isUp && nic.inetAddresses.toList().any { it == ip }
            }
        }.getOrDefault(false)
        if (verified?.suitable != true || !owned) return "Unknown"
        Socket().use { socket ->
            socket.connect(InetSocketAddress(ip, port), 1500)
            socket.soTimeout = 1500
            val host = if (address.address.contains(':')) "[${address.address}]:$port" else "${address.address}:$port"
            socket.getOutputStream().write("GET /api/health HTTP/1.1\r\nHost: $host\r\nConnection: close\r\n\r\n".toByteArray())
            val input = socket.getInputStream()
            val line = buildString {
                repeat(100) {
                    val byte = input.read()
                    if (byte < 0 || byte == 10) return@buildString
                    if (byte != 13) append(byte.toChar())
                }
            }
            when {
                Regex("""HTTP/1\.[01] 200(?: .*)?""").matches(line) -> "HTTP 200"
                Regex("""HTTP/1\.[01] (401|403)(?: .*)?""").matches(line) -> "Access denied"
                else -> "Unexpected response"
            }
        }
    } catch (_: Exception) { "Unavailable" }
}

package com.glowview.offgrid

import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress

enum class LinkKind(val label: String, val shareable: Boolean) {
    WIFI("Wi-Fi", true), HOTSPOT("Hotspot", true), ETHERNET("Ethernet", true),
    USB("USB tethering", true), MOBILE("Mobile data", false), VPN("VPN", false),
    OTHER("Other network", false)
}

data class LocalAddress(val address: String, val kind: LinkKind, val suitable: Boolean) {
    fun url(port: Int): String? {
        if (!suitable || !kind.shareable || port !in 1024..65535) return null
        val literal = address.matches(Regex("[0-9]{1,3}(?:\\.[0-9]{1,3}){3}")) ||
            address.contains(':') && address.matches(Regex("[0-9a-fA-F:]+"))
        if (!literal) return null
        val ip = runCatching { InetAddress.getByName(address) }.getOrNull() ?: return null
        if (NetworkPolicy.address(ip, kind)?.suitable != true) return null
        return "http://${if (address.contains(':')) "[$address]" else address}:$port/"
    }
}

object NetworkPolicy {
    fun kind(name: String, transport: LinkKind?): LinkKind {
        val n = name.lowercase()
        if (transport == LinkKind.VPN || n.startsWith("tun") || n.startsWith("wg")) return LinkKind.VPN
        if (n.startsWith("rndis") || n.startsWith("usb")) return LinkKind.USB
        if (n.startsWith("swlan") || n.startsWith("ap")) return LinkKind.HOTSPOT
        return transport ?: when {
            n.startsWith("wlan") -> LinkKind.WIFI
            n.startsWith("eth") -> LinkKind.ETHERNET
            else -> LinkKind.OTHER
        }
    }
    fun address(ip: InetAddress, kind: LinkKind): LocalAddress? {
        if (ip.isLoopbackAddress || ip.isAnyLocalAddress || ip.isLinkLocalAddress || ip.isMulticastAddress) return null
        val bytes = ip.address.map { it.toInt() and 255 }
        val private = when (ip) {
            is Inet4Address -> bytes[0] == 10 || bytes[0] == 172 && bytes[1] in 16..31 ||
                bytes[0] == 192 && bytes[1] == 168
            is Inet6Address -> bytes[0] and 0xfe == 0xfc
            else -> false
        }
        val numeric = ip.hostAddress?.substringBefore('%') ?: return null
        return LocalAddress(numeric, kind, private && kind.shareable)
    }
    fun ordered(addresses: List<LocalAddress>): List<LocalAddress> =
        addresses.distinctBy { it.address }.sortedWith(compareBy<LocalAddress>(
            { !it.suitable }, { it.address.contains(':') }, { it.kind.ordinal }, { it.address }))
}

data class AccessEvidence(val savedLan: Boolean? = null, val activeLan: Boolean? = null,
    val response: String = "Unknown", val serverPort: Int? = null, val serverBinding: String = "unknown")

data class ServiceEvidence(val name: String, val status: String)

object DiagnosticText {
    private val names = setOf("Redis", "Kolibri", "Copyparty", "Web server", "Worker", "AI", "Kiwix",
        "CyberChef", "Retro Games", "Translation", "File Sharing")
    private val statuses = setOf("running", "stopped", "error", "unknown", "not-installed", "installed")
    // Only allow structured, bounded fields. Never include raw logs, exceptions, paths or URLs.
    fun service(name: String, status: String): ServiceEvidence? =
        if (name in names && status in statuses) ServiceEvidence(name, status) else null
    fun report(version: String, release: String?, android: String, arch: String, phase: String,
        permission: Boolean, port: Int, access: AccessEvidence, listener: String,
        networkKinds: List<LinkKind>, addresses: List<LocalAddress>, includeAddresses: Boolean,
        freeBytes: Long, services: List<ServiceEvidence>): String = buildString {
        appendLine("OFFGRID Companion diagnostics")
        appendLine("Companion: ${version.takeIf { it.matches(Regex("[0-9.]{1,20}")) } ?: "Unknown"}")
        appendLine("Release: ${release?.takeIf { it.matches(Regex("[a-f0-9]{40}")) } ?: "Unknown"}")
        appendLine("Android: ${android.filter { it.isDigit() || it == '.' }.take(12)}")
        appendLine("Architecture: ${arch.takeIf { it in setOf("arm64-v8a", "armeabi-v7a", "x86_64", "x86") } ?: "Unknown"}")
        appendLine("Server: ${phase.takeIf { it in ServerPhase.entries.map { p -> p.name } } ?: "UNKNOWN"}")
        appendLine("Run Command permission: $permission")
        appendLine("Port: ${port.takeIf { it in 1024..65535 } ?: "Unknown"}")
        appendLine("Saved LAN: ${access.savedLan ?: "Unknown"}; active LAN: ${access.activeLan ?: "Unknown"}")
        appendLine("Server-reported binding: ${access.serverBinding.takeIf { it in setOf("wildcard", "loopback") } ?: "unknown"}")
        appendLine("Listener: ${listener.takeIf { it in setOf("wildcard", "loopback", "unknown") } ?: "unknown"}")
        appendLine("Networks: ${networkKinds.distinct().joinToString { it.label }.ifBlank { "Unknown" }}")
        if (includeAddresses) addresses.filter { it.url(8080) != null }.take(12).forEach { appendLine("Address: ${it.address.filter { c -> c in "0123456789abcdefABCDEF:." }}") }
        appendLine("Internal available bytes: ${freeBytes.coerceAtLeast(0)}")
        services.mapNotNull { service(it.name, it.status) }.forEach { appendLine("${it.name}: ${it.status}") }
        appendLine("External reachability: not independently verified")
    }
}

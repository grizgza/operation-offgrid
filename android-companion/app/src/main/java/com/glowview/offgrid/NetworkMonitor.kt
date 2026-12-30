package com.glowview.offgrid

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.callbackFlow
import java.net.NetworkInterface

fun networkChanges(context: Context) = callbackFlow {
    val cm = context.getSystemService(ConnectivityManager::class.java)
    val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { trySend(System.nanoTime()) }
        override fun onLost(network: Network) { trySend(System.nanoTime()) }
        override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) { trySend(System.nanoTime()) }
        override fun onLinkPropertiesChanged(network: Network, properties: android.net.LinkProperties) { trySend(System.nanoTime()) }
    }
    val registered = try {
        cm.registerNetworkCallback(NetworkRequest.Builder().removeCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN).build(), callback)
        true
    } catch (_: Exception) { false }
    trySend(System.nanoTime())
    awaitClose { if (registered) runCatching { cm.unregisterNetworkCallback(callback) } }
}

data class NetworkSnapshot(val kinds: List<LinkKind> = emptyList(), val addresses: List<LocalAddress> = emptyList(),
    val internetValidated: Boolean? = null)

@Suppress("DEPRECATION")
fun networkSnapshot(context: Context): NetworkSnapshot {
    val cm = context.getSystemService(ConnectivityManager::class.java)
    val found = mutableListOf<LocalAddress>()
    val kinds = mutableListOf<LinkKind>()
    val seen = mutableSetOf<String>()
    var validated: Boolean? = null
    fun add(name: String, transport: LinkKind?, addresses: List<java.net.InetAddress>) {
        val kind = NetworkPolicy.kind(name, transport)
        kinds += kind
        found += addresses.mapNotNull { NetworkPolicy.address(it, kind) }
        seen += name
    }
    runCatching {
        cm.allNetworks.forEach { network ->
            val caps = cm.getNetworkCapabilities(network) ?: return@forEach
            val lp = cm.getLinkProperties(network) ?: return@forEach
            validated = (validated ?: false) || caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            val name = lp.interfaceName ?: return@forEach
            val kind = when {
                caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> LinkKind.VPN
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> LinkKind.WIFI
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> LinkKind.ETHERNET
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> LinkKind.MOBILE
                else -> null
            }
            add(name, kind, lp.linkAddresses.map { it.address })
        }
    }
    // Tethered downstream interfaces are not always exposed as Android Networks.
    // Only recognize named USB/hotspot interfaces; never guess a gateway.
    runCatching {
        NetworkInterface.getNetworkInterfaces()?.toList()?.forEach { nic ->
            val kind = NetworkPolicy.kind(nic.name, null)
            if (nic.name !in seen && nic.isUp && !nic.isLoopback &&
                kind in setOf(LinkKind.USB, LinkKind.HOTSPOT)) {
                add(nic.name, kind, nic.inetAddresses.toList())
            }
        }
    }
    return NetworkSnapshot(kinds.distinct().sortedBy { it.ordinal }, NetworkPolicy.ordered(found), validated)
}

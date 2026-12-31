package com.glowview.offgrid

import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp
import androidx.activity.compose.BackHandler
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

fun shareText(context: Context, text: String, title: String) {
    val intent = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
    runCatching { context.startActivity(Intent.createChooser(intent, title)) }
}

@Composable private fun QrImage(text: String, modifier: Modifier) {
    val matrix = remember(text) {
        runCatching { QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0,
            mapOf(EncodeHintType.MARGIN to 4)) }.getOrNull()
    }
    if (matrix == null) { Text("QR code unavailable"); return }
    Canvas(modifier.background(Color.White).semantics { contentDescription = "Connection QR code" }) {
        val cell = minOf(size.width, size.height) / matrix.width
        val left = (size.width - cell * matrix.width) / 2
        val top = (size.height - cell * matrix.height) / 2
        for (y in 0 until matrix.height) for (x in 0 until matrix.width) {
            if (matrix[x, y]) drawRect(Color.Black, Offset(left + x * cell, top + y * cell),
                Size(cell + 0.5f, cell + 0.5f))
        }
    }
}

@Composable fun ConnectivityScreen(server: ServerState, back: () -> Unit) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val changes = remember(context) { networkChanges(context.applicationContext) }.collectAsState(initial = 0L)
    var refresh by remember { mutableIntStateOf(0) }
    val networks = remember(changes.value, refresh) { networkSnapshot(context) }
    var evidence by remember { mutableStateOf(HttpEvidence()) }
    val port = server.probe.port ?: evidence.access.serverPort ?: 8080
    var selected by remember { mutableStateOf<String?>(null) }
    val candidates = networks.addresses.filter { it.url(port) != null }
    val choice = candidates.firstOrNull { it.address == selected } ?: candidates.firstOrNull()
    var self by remember { mutableStateOf("Not checked") }
    var checkedUrl by remember { mutableStateOf<String?>(null) }
    var enlarged by remember { mutableStateOf(false) }
    LaunchedEffect(port, changes.value, refresh) {
        evidence = collectEvidence(port, false)
        ServerController.refresh(context)
    }
    // When the protected settings page is unavailable, verify the device's
    // own LAN address directly. A loopback-only listener is never shared.
    val lanEvidence = evidence.access.activeLan != false && server.probe.listener != "loopback"
    LaunchedEffect(choice, port, lanEvidence, evidence.health, changes.value, refresh) {
        checkedUrl = null
        self = if (choice == null || !lanEvidence || evidence.health != "Available")
            "Not checked" else withContext(Dispatchers.IO) { selfHealth(choice, port) }
        if (self == "HTTP 200") checkedUrl = choice?.url(port)
    }
    val url = choice?.url(port)?.takeIf { it == checkedUrl && lanEvidence && evidence.health == "Available" }
    BackHandler(onBack = back)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        TextButton(onClick = back) { Text("← Launcher") }
        Text("Connect", style = MaterialTheme.typography.headlineMedium)
        Text("Connect another device to your local OFFGRID server.")
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Network", style = MaterialTheme.typography.titleLarge)
                Text(networks.kinds.joinToString { it.label }.ifBlank { "No network detected" })
                Text("Internet validation: ${when (networks.internetValidated) { true -> "Confirmed by Android"; false -> "Not confirmed"; null -> "Unknown" }}")
                Text("Internet access is not required for local connections.")
                networks.addresses.forEach { Text("${it.kind.label} · ${it.address}") }
                Text("Server port: $port" + if (server.probe.port == null && evidence.access.serverPort == null) " (default; not confirmed)" else "")
                Text("Localhost: ${evidence.health}")
                Text("Saved LAN access: ${evidence.access.savedLan?.let { if (it) "Enabled" else "Disabled" } ?: "Unknown"}")
                Text("Active LAN listener: ${evidence.access.activeLan?.let { if (it) "Enabled" else "Disabled" } ?: "Unknown"}")
                Text("Server-reported binding: ${evidence.access.serverBinding}")
                Text("Socket evidence: ${server.probe.listener}")
                Text("This device's address: $self")
                Text("Other-device reachability: Not verified")
            }
        }
        Text("Connection address", style = MaterialTheme.typography.titleLarge)
        candidates.forEach { address ->
            Row {
                RadioButton(selected = choice == address, onClick = { selected = address.address })
                Text("${address.kind.label} · ${address.address}", Modifier.padding(8.dp))
            }
        }
        if (url != null) {
            Text(url, style = MaterialTheme.typography.bodyLarge)
            QrImage(url, Modifier.size(180.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { clipboard.setText(AnnotatedString(url)) }) { Text("Copy Address") }
                OutlinedButton(onClick = { shareText(context, url, "Share OFFGRID address") }) { Text("Share Address") }
                TextButton(onClick = { enlarged = true }) { Text("Enlarge QR") }
            }
        } else Text("A connection link needs an available local address and an active LAN listener. Review OFFGRID access settings first.")
        if (enlarged && url != null) AlertDialog(onDismissRequest = { enlarged = false },
            title = { Text("Connection QR code") }, text = { QrImage(url, Modifier.fillMaxWidth().aspectRatio(1f)) },
            confirmButton = { TextButton(onClick = { enlarged = false }) { Text("Close") } })
        Text("Troubleshooting", style = MaterialTheme.typography.titleLarge)
        Text("Connect both devices to the same trusted network. If the link fails, check OFFGRID LAN access and authentication settings. A successful check on this device cannot prove another device can connect.")
        Text("Without Wi-Fi, you can enable Android hotspot or USB tethering manually and connect the other device. Available addresses appear when Android exposes them.")
        OutlinedButton(onClick = {
            runCatching { context.startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS)) }
        }) { Text("Open Android network settings") }
        TextButton(onClick = { refresh++; ServerController.refresh(context) }) { Text("Refresh diagnostics") }
    }
}

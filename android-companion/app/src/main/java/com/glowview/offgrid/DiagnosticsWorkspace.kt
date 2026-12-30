package com.glowview.offgrid

import android.content.Context
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.os.storage.StorageManager
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

data class StorageEvidence(val total: Long, val free: Long, val removable: List<String>)

fun storageEvidence(context: Context): StorageEvidence {
    val stat = runCatching { StatFs(context.filesDir.absolutePath) }.getOrNull()
    val volumes = runCatching {
        context.getSystemService(StorageManager::class.java).storageVolumes
            .filter { it.isRemovable }.map {
                when (it.state) {
                    Environment.MEDIA_MOUNTED -> "Available"
                    Environment.MEDIA_MOUNTED_READ_ONLY -> "Read only"
                    Environment.MEDIA_REMOVED, Environment.MEDIA_UNMOUNTED -> "Not mounted"
                    else -> "Unknown"
                }
            }
    }.getOrDefault(emptyList())
    return StorageEvidence(stat?.totalBytes ?: 0, stat?.availableBytes ?: 0, volumes)
}

private fun offlineReadiness(service: ServiceEvidence): String = when {
    service.status == "not-installed" -> "Not installed · offline use unavailable"
    service.status == "unknown" -> "Installation and offline use unknown"
    service.status == "error" -> "Error · offline use unknown"
    service.status == "stopped" -> "Stopped · offline use unknown"
    service.name in setOf("Kolibri", "Kiwix", "AI", "Retro Games") ->
        "Installed · content availability unknown"
    else -> "Installed · offline operation unverified"
}

private fun sizeLabel(bytes: Long) = if (bytes <= 0) "Unknown" else
    String.format(java.util.Locale.US, "%.1f GiB", bytes / 1073741824.0)

@Composable fun DiagnosticsWorkspace(server: ServerState, back: () -> Unit) {
    val context = LocalContext.current
    val changes = remember(context) { networkChanges(context.applicationContext) }.collectAsState(initial = 0L)
    var refresh by remember { mutableIntStateOf(0) }
    val network = remember(changes.value, refresh) { networkSnapshot(context) }
    val storage = remember(refresh, changes.value) { storageEvidence(context) }
    var evidence by remember { mutableStateOf(HttpEvidence()) }
    var checking by remember { mutableStateOf(false) }
    val port = server.probe.port ?: 8080
    LaunchedEffect(port, server.phase, refresh, changes.value) {
        checking = true
        evidence = collectEvidence(port, true)
        checking = false
    }
    var preview by remember { mutableStateOf(false) }
    var includeAddresses by remember { mutableStateOf(false) }
    val report = DiagnosticText.report(BuildConfig.VERSION_NAME, server.probe.revision,
        Build.VERSION.RELEASE, Build.SUPPORTED_ABIS.firstOrNull() ?: "", server.phase.name,
        TermuxIntegration.permitted(context), port, evidence.access, server.probe.listener,
        network.kinds, network.addresses, includeAddresses, storage.free, evidence.services)
    BackHandler(onBack = back)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back) { Text("← Back") }
        Text("Diagnostics", style = MaterialTheme.typography.headlineMedium)
        Text("Read-only information from Android and the managed OFFGRID server.")
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("System", style = MaterialTheme.typography.titleLarge)
                Text("Companion: ${BuildConfig.VERSION_NAME}")
                Text("Android: ${Build.VERSION.RELEASE} · ${Build.SUPPORTED_ABIS.firstOrNull() ?: "Unknown"}")
                Text("Termux: ${TermuxIntegration.version(context) ?: "Not detected"}")
                Text("Run Command permission: ${if (TermuxIntegration.permitted(context)) "Granted" else "Not granted"}")
                Text("Release: ${server.probe.revision ?: "Unknown"}")
                Text("Server: ${server.phase.name.lowercase()} · HTTP ${evidence.health}")
                Text("Web uptime: ${(server.probe.uptimeSeconds ?: evidence.serviceUptimes["Web server"])?.let { "${it / 60} min" } ?: "Unknown"}")
                Text("Operation lock: ${server.probe.operation}")
                Text("Server-reported binding: ${evidence.access.serverBinding}")
                Text("Socket evidence: ${server.probe.listener}")
            }
        }
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Storage", style = MaterialTheme.typography.titleLarge)
                Text("Internal: ${sizeLabel(storage.free)} available / ${sizeLabel(storage.total)}")
                Text("Removable storage: ${storage.removable.joinToString().ifBlank { "Not detected" }}")
            }
        }
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Services and offline readiness", style = MaterialTheme.typography.titleLarge)
                if (checking) LinearProgressIndicator(Modifier.fillMaxWidth())
                if (evidence.services.isEmpty()) Text("Service details unavailable. Check server status and authentication.")
                evidence.services.forEach {
                    Text("${it.name}: ${it.status}" + (evidence.serviceUptimes[it.name]?.let { seconds -> " · ${seconds / 60} min" } ?: ""))
                    if (it.name !in setOf("Web server", "Worker", "Redis")) Text(offlineReadiness(it), style = MaterialTheme.typography.bodySmall)
                }
                Text("Installed or running does not confirm offline content is available. Check content in OFFGRID. Installation and content downloads may require internet access.")
                Text("Recorded lifecycle events: ${evidence.historyCount ?: "Unknown"}")
                evidence.events.forEach { Text(it) }
                Text("Detailed logs and recovery controls remain in OFFGRID Service Logs & Metrics.")
            }
        }
        OutlinedButton(onClick = { refresh++; ServerController.refresh(context) }) { Text("Refresh diagnostics") }
        OutlinedButton(onClick = { includeAddresses = false; preview = true }) { Text("Preview troubleshooting report") }
        if (preview) AlertDialog(onDismissRequest = { preview = false }, title = { Text("Review report") },
            text = {
                Column(Modifier.heightIn(max = 460.dp).verticalScroll(rememberScrollState())) {
                    Row { Checkbox(checked = includeAddresses, onCheckedChange = { includeAddresses = it })
                        Text("Include local IP addresses", Modifier.padding(8.dp)) }
                    Text("Addresses may identify your local network. Review before sharing.")
                    Text(report, style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = { TextButton(onClick = {
                preview = false
                shareText(context, report, "Share OFFGRID diagnostics")
            }) { Text("Share") } },
            dismissButton = { TextButton(onClick = { preview = false }) { Text("Cancel") } })
    }
}

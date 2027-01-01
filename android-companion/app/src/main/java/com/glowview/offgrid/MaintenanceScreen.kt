package com.glowview.offgrid

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date
import java.util.Locale

fun internalAvailable(): Long = runCatching { StatFs(Environment.getDataDirectory().absolutePath).availableBytes }.getOrDefault(-1)
fun gibText(bytes: Long): String = if (bytes < 0) "Unknown" else String.format(Locale.US, "%.2f GiB", bytes / 1073741824.0)
private fun timeText(time: Long) = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(time))
private fun openIntent(context: Context, intent: Intent): Boolean = runCatching {
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
}.getOrDefault(false)

@Composable private fun MaintenanceCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.primary)
            content()
        }
    }
}

@Composable
fun MaintenanceScreen(server: ServerState, open: (WebDestination) -> Unit, back: () -> Unit) {
    val context = LocalContext.current.applicationContext
    val installedVersion = MaintenanceCatalog.installedVersion(server.probe.version)
    val scope = rememberCoroutineScope()
    var snapshot by remember { mutableStateOf(MaintenanceSnapshot()) }
    var refreshing by remember { mutableStateOf(false) }
    var storage by remember { mutableLongStateOf(internalAvailable()) }
    var catalog by remember { mutableStateOf<ReleaseCatalog?>(null) }
    var checking by remember { mutableStateOf(false) }
    var checkMessage by remember { mutableStateOf("Not checked in this session") }
    var history by remember { mutableStateOf(MaintenanceStore.history(context)) }
    var notice by remember { mutableStateOf("") }
    var pending by remember { mutableStateOf<NoticeGroup?>(null) }
    var enabled by remember { mutableStateOf(NoticeGroup.entries.associateWith { MaintenanceStore.enabled(context, it) }) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        pending?.let { group ->
            if (granted) {
                MaintenanceStore.enable(context, group, true)
                enabled = enabled + (group to true)
            } else notice = "Notifications were not granted. You can enable them in Android app settings."
        }
        pending = null
    }
    fun refresh() {
        if (refreshing) return
        scope.launch {
            refreshing = true
            try {
                storage = internalAvailable()
                MaintenanceStore.storage(context, storage)
                snapshot = maintenanceSnapshot(server.probe.port ?: 8080)
                snapshot.backupEvent?.let { event -> snapshot.eventKey?.let { MaintenanceStore.record(context, event, "backup_" + it) } }
                val key = snapshot.updateKey
                if (key != null && snapshot.updateState == "recovery-required")
                    MaintenanceStore.record(context, MaintenanceEvent.RECOVERY_REQUIRED, "recovery_" + key)
                if (key != null && snapshot.updateState in setOf("prepared", "staged"))
                    MaintenanceStore.record(context, MaintenanceEvent.UPDATE_PREPARED, "prepared_" + key)
                history = MaintenanceStore.history(context)
            } finally { refreshing = false }
        }
    }
    LaunchedEffect(server.health, server.probe.port) { if (server.health == true) refresh() else storage = internalAvailable() }
    BackHandler(onBack = back)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        TextButton(onClick = back) { Text("← Launcher") }
        Text("Maintenance", style = MaterialTheme.typography.headlineLarge)
        Text("Updates, recovery and local health for your basecamp.", style = MaterialTheme.typography.bodyLarge)
        if (notice.isNotEmpty()) Text(notice, color = MaterialTheme.colorScheme.error)
        MaintenanceOperationCard()
        UnifiedEnrollmentCard(server)
        UnifiedUpdateCard(catalog?.server)
        MaintenanceCard("Server updates") {
            Text("Installed ${installedVersion ?: "version unavailable"} · ${server.probe.revision?.take(12) ?: "identity unconfirmed"}")
            Text("Preparation: ${snapshot.updateState}\nCheckpoint: ${snapshot.checkpoint}")
            Text(checkMessage, style = MaterialTheme.typography.bodySmall)
            Button(enabled = !checking, onClick = {
                scope.launch {
                    checking = true
                    try {
                        catalog = discoverMaintenance(server.probe.revision, server.probe.version)
                        checkMessage = when {
                            installedVersion == null -> "Installed version metadata unavailable; compatibility cannot be confirmed"
                            catalog?.server == null -> "No compatible managed update advertised"
                            else -> "Candidate advertised · signature not yet verified"
                        }
                        MaintenanceStore.record(context, MaintenanceEvent.UPDATE_CHECK)
                        catalog?.server?.let { item ->
                            MaintenanceStore.record(context, MaintenanceEvent.UPDATE_AVAILABLE, "release_" + item.tag)
                        }
                    } catch (_: Exception) { checkMessage = "Official release catalog unavailable"; catalog = null }
                    finally { checking = false; history = MaintenanceStore.history(context) }
                }
            }) { Text(if (checking) "Checking…" else "Check official releases") }
            catalog?.server?.let { item ->
                Text("${item.version} · ${String.format(Locale.US, "%.1f MiB", item.bytes / 1048576.0)}")
                Text("Advertised source matches this release. Android ARM64 and exact source compatibility must be verified by OFFGRID.")
                Text("Storage and signature requirements are checked by the server before preparation.")
                if (item.notes.isNotBlank()) Text(item.notes.take(1000), style = MaterialTheme.typography.bodySmall)
                TextButton(onClick = {
                    if (!openIntent(context, Intent(Intent.ACTION_VIEW, Uri.parse(item.page)))) notice = "No browser is available."
                }) { Text("View official release and downloads") }
            }
            OutlinedButton(onClick = { open(WebDestination.UPDATES) }, enabled = server.health == true) { Text("Open update workspace") }
            Text("Select or verify a managed package in OFFGRID. Production activation remains subject to server safety gates.", style = MaterialTheme.typography.bodySmall)
        }
        MaintenanceCard("Companion updates") {
            Text("Installed ${BuildConfig.VERSION_NAME}")
            val item = catalog?.companion
            if (item == null) Text("No newer official Companion release found in the last check, or no check has been made.")
            else {
                Text("Official listing ${item.version} · APK signature not verified")
                Text(item.notes.take(1000), style = MaterialTheme.typography.bodySmall)
                OutlinedButton(onClick = {
                    if (!openIntent(context, Intent(Intent.ACTION_VIEW, Uri.parse(item.page)))) notice = "No browser is available."
                }) { Text("View official release") }
            }
            Text("Android requires your confirmation to install an APK. Only use an official release signed by the same publisher. This app does not install APKs.")
        }
        MaintenanceCard("Backup & Recovery") {
            Text("Workspace: ${snapshot.backupState}")
            Text("Last observed creation: ${snapshot.lastBackup ?: "Unknown"}")
            Text("Latest operation: ${snapshot.operation ?: "Unknown"}")
            Text("Last verification: ${snapshot.verification ?: "Unknown"}")
            Text("Destinations: ${snapshot.destinations ?: "Unknown"} · Archives: ${snapshot.archives ?: "Unknown"}")
            OutlinedButton(onClick = { open(WebDestination.BACKUP) }, enabled = server.health == true) { Text("Open backup workspace") }
            Text("Create, import, authenticate and plan in the existing OFFGRID workspace. State backups do not include external libraries, ROMs, maps or models.", style = MaterialTheme.typography.bodySmall)
        }
        MaintenanceCard("Recovery status") {
            Text(when (snapshot.updateState) {
                "recovery-required" -> "Recovery is required. Preserve the checkpoint and follow the managed recovery instructions."
                "failed-preparation" -> "Preparation failed. Inspect the transaction before retrying."
                "Unknown" -> "Transaction state is unconfirmed. Check the authenticated update workspace."
                else -> if (snapshot.updateState.startsWith("Unavailable") || snapshot.updateState == "Authentication or permission required")
                    "Transaction state is unconfirmed: ${snapshot.updateState}."
                else "Last reported transaction: ${snapshot.updateState}"
            })
            Text("Restoration and rollback are never started here. Inspect the checkpoint in OFFGRID before taking any action.")
            TextButton(onClick = { open(WebDestination.UPDATES) }, enabled = server.health == true) { Text("Inspect update status") }
        }
        MaintenanceCard("Storage & health") {
            Text("${gibText(storage)} available internally")
            Text(storageLevel(storage).label)
            Text("Local server: ${if (server.health == true) "Available" else "Unconfirmed"}")
            Text("Storage thresholds are advisory. Package-specific preflight remains authoritative.")
            OutlinedButton(onClick = { refresh() }, enabled = !refreshing) { Text(if (refreshing) "Refreshing…" else "Refresh maintenance status") }
        }
        MaintenanceCard("Notifications") {
            Text("Opt in to local alerts. Android may delay or suppress notifications.")
            NoticeGroup.entries.forEach { group ->
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(group.title, Modifier.weight(1f))
                    Switch(checked = enabled[group] == true, onCheckedChange = { on ->
                        when (NoticePolicy.action(on, MaintenanceStore.permitted(context), Build.VERSION.SDK_INT >= 33)) {
                            NoticeAction.REQUEST_PERMISSION -> {
                                pending = group
                                permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                            }
                            NoticeAction.ENABLE, NoticeAction.DISABLE -> {
                                MaintenanceStore.enable(context, group, on)
                                enabled = enabled + (group to on)
                            }
                        }
                    })
                }
            }
            OutlinedButton(onClick = {
                MaintenanceStore.record(context, MaintenanceEvent.TEST_NOTICE,
                    "test_notice_" + (System.currentTimeMillis() / 60000))
                history = MaintenanceStore.history(context)
                notice = "Test notification requested. Android settings may suppress delivery."
            }, enabled = enabled[NoticeGroup.SERVER] == true && MaintenanceStore.permitted(context)) {
                Text("Send test notification")
            }
            TextButton(onClick = {
                if (!openIntent(context, Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName))) notice = "Open Android app settings to manage notifications."
            }) { Text("Android notification settings") }
        }
        MaintenanceCard("Background reliability") {
            Text("Checks run while this workspace is open or when you refresh. Android may suspend the Companion in the background. OFFGRID remains managed by Termux.")
            Text("If the server stops when the screen is off, review Android battery settings for Termux and the Companion. No settings are changed automatically.")
            TextButton(onClick = {
                if (!openIntent(context, Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName))))
                    notice = "Android settings unavailable."
            }) { Text("Open Companion app settings") }
        }
        MaintenanceCard("Activity history") {
            if (history.isEmpty()) Text("No maintenance activity recorded yet.")
            history.take(30).forEach { Text("${timeText(it.time)} · ${it.event.title}", style = MaterialTheme.typography.bodySmall) }
        }
    }
}

private fun maintenanceLabel(command: Command) = when (command) {
    Command.ENROLL_CHECK -> "Checking installation eligibility"
    Command.ENROLL -> "Enrolling installation"
    Command.UPDATE_INSPECT -> "Verifying signed update"
    Command.UPDATE_PREPARE -> "Preparing OFFGRID update"
    Command.UPDATE_ACTIVATE -> "Applying OFFGRID update"
    Command.UPDATE_RECOVER -> "Reconciling OFFGRID update"
    else -> "Maintenance operation"
}

@Composable
private fun MaintenanceOperationCard() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val active by MaintenanceOperationStore.pending.collectAsState()
    val inFlight by MaintenanceOperationStore.inFlight.collectAsState()
    var revision by remember { mutableIntStateOf(0) }
    var state by remember { mutableStateOf<org.json.JSONObject?>(null) }
    var notice by remember { mutableStateOf("") }
    var action by remember { mutableStateOf<Command?>(null) }
    LaunchedEffect(Unit) { MaintenanceOperationStore.load(context) }
    LaunchedEffect(active?.id, revision) {
        val id = active?.id ?: return@LaunchedEffect
        state = null
        while (true) {
            val reply = TermuxIntegration.execute(context, Command.MAINTENANCE_STATE, value = id)
            state = if (reply.success) runCatching { org.json.JSONObject(reply.stdout) }.getOrNull() else null
            if (state == null) notice = reply.failure ?: "Maintenance status is unavailable."
            if (state?.optString("id") == id && state?.optString("phase") in setOf("complete", "interrupted") &&
                MaintenanceOperationStore.inFlight.value == id) {
                delay(5_000)
                if (MaintenanceOperationStore.inFlight.value == id) TermuxIntegration.releaseCompletedCallback(id)
            }
            if (state?.optString("phase") !in setOf("running", "quiet", "overdue", "orphaned")) break
            delay(15_000)
        }
    }
    val operation = active ?: return
    val phase = state?.optString("phase") ?: "checking"
    MaintenanceCard("Maintenance operation") {
        Text("${maintenanceLabel(operation.command)}…")
        Text(when (phase) {
            "running" -> "Processing. Progress percentage is unavailable."
            "quiet" -> "No recent CPU or I/O activity was observed. The operation may still be running."
            "overdue" -> "The operation exceeded its expected duration. It may still be running."
            "orphaned" -> "The operation is still running without its coordinator. Do not retry."
            "complete" -> "Termux finished with exit ${state?.optInt("exit") ?: -1}."
            "interrupted" -> "The recorded process stopped without a completion receipt. Review installation and update status."
            "unknown" -> "The outcome is unconfirmed. Review installation and update status before continuing."
            "acknowledged", "cancelled" -> "The operation is no longer active."
            else -> "Checking Termux operation status."
        })
        if (phase in setOf("checking", "running", "quiet", "overdue", "orphaned"))
            LinearProgressIndicator(Modifier.fillMaxWidth())
        if (notice.isNotEmpty()) Text(notice)
        OutlinedButton(onClick = { notice = ""; revision++ }) { Text("Refresh operation status") }
        if (state?.optBoolean("canCancel") == true) {
            OutlinedButton(onClick = { action = Command.MAINTENANCE_CANCEL }) { Text("Cancel read-only verification") }
        }
        if (state?.optBoolean("canAcknowledge") == true && inFlight != operation.id) {
            OutlinedButton(onClick = { action = Command.MAINTENANCE_ACK }) { Text("Acknowledge reviewed result") }
        }
    }
    action?.let { requested ->
        AlertDialog(onDismissRequest = { action = null },
            title = { Text(if (requested == Command.MAINTENANCE_CANCEL) "Cancel verification?" else "Acknowledge operation?") },
            text = { Text(if (requested == Command.MAINTENANCE_CANCEL)
                "Only the read-only verification will be stopped."
                else "Review the installation and any update transaction first. Acknowledging does not retry or undo the operation.") },
            dismissButton = { TextButton(onClick = { action = null }) { Text("Cancel") } },
            confirmButton = { TextButton(onClick = {
                action = null
                scope.launch {
                    val reply = TermuxIntegration.execute(context, requested, value = operation.id)
                    if (reply.success && requested == Command.MAINTENANCE_ACK) {
                        MaintenanceOperationStore.clear(context, operation.id)
                        notice = ""
                    } else {
                        notice = if (reply.success) "Cancellation requested. Checking status." else
                            reply.failure ?: "The operation could not be reconciled."
                        revision++
                    }
                }
            }) { Text("Confirm") } })
    }
}

@Composable
private fun UnifiedEnrollmentCard(server: ServerState) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var eligible by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var selectOriginal by remember { mutableStateOf(false) }
    fun runEnrollment(action: Command) {
        scope.launch {
            busy = true
            message = "Verifying the original distribution and installation."
            try {
                val file = UnifiedEnrollment.acquire(context)
                val transport = SetupTransport(file, UnifiedEnrollment.bytes) { }
                val reply = try {
                    TermuxIntegration.execute(context, action, transport.port, transport.token)
                } finally { transport.close() }
                when {
                    reply.success && reply.stdout.trim() == "enrollment=eligible" -> {
                        eligible = true
                        message = "This installation can be enrolled. Review and confirm below."
                    }
                    reply.success && reply.stdout.trim() == "enrollment=complete" -> {
                        eligible = false
                        message = "Managed update enrollment completed. No server update was activated."
                    }
                    else -> {
                        eligible = false
                        message = reply.failure ?: "Enrollment could not be verified. No update was activated."
                    }
                }
                if (reply.exit != null || reply.elapsedMs != null) {
                    message += " · Exit ${reply.exit ?: "unknown"} · ${reply.elapsedMs?.let { "${it / 1000}s" } ?: "time unknown"}"
                }
            } catch (_: OriginalDownloadUnavailable) {
                eligible = false
                selectOriginal = true
                message = "The original OFFGRID 1.0.3 installer could not be downloaded. Select your retained signed installer to continue offline."
            } catch (e: Exception) {
                eligible = false
                selectOriginal = false
                message = when (e) {
                    is OriginalPackageMismatch, is OriginalStorageUnavailable -> e.message ?: "Installer verification failed."
                    else -> "The original installer could not be verified or stored. Check available storage and enrollment diagnostics."
                }
            } finally { busy = false }
        }
    }
    val originalPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            busy = true
            eligible = false
            message = "Verifying the selected OFFGRID 1.0.3 installer."
            val imported = try {
                UnifiedEnrollment.importOriginal(context, uri)
                selectOriginal = false
                true
            } catch (e: Exception) {
                message = when (e) {
                    is OriginalPackageMismatch, is OriginalStorageUnavailable -> e.message ?: "Installer verification failed."
                    else -> "The installer could not be read or saved. Check storage and select it again."
                }
                false
            } finally { busy = false }
            if (imported) runEnrollment(Command.ENROLL_CHECK)
        }
    }
    if (server.probe.revision == UnifiedEnrollment.revision) {
        MaintenanceCard("Managed update enrollment") {
            Text("Enroll the verified 1.0.3 installation for future signed updates. This preserves your existing data.")
            Button(enabled = !busy, onClick = { runEnrollment(Command.ENROLL_CHECK) }) { Text("Check eligibility") }
            if (selectOriginal) {
                Text("Required installer · OFFGRID 1.0.3 for Android ARM64")
                OutlinedButton(enabled = !busy, onClick = { originalPicker.launch(arrayOf("*/*")) }) {
                    Text("Select Original Installer")
                }
            }
            if (eligible) OutlinedButton(enabled = !busy, onClick = { confirm = true }) { Text("Enroll installation") }
            if (message.isNotEmpty()) Text(message)
        }
    }
    if (confirm) {
        AlertDialog(onDismissRequest = { confirm = false },
            title = { Text("Enroll this installation?") },
            text = { Text("This creates private managed-update identity and trust records. It does not activate an update.") },
            dismissButton = { TextButton(onClick = { confirm = false }) { Text("Cancel") } },
            confirmButton = { TextButton(onClick = { confirm = false; runEnrollment(Command.ENROLL) }) { Text("Enroll") } })
    }
}

@Composable
private fun UnifiedUpdateCard(item: CatalogItem?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    var file by remember { mutableStateOf<java.io.File?>(null) }
    var preview by remember { mutableStateOf<org.json.JSONObject?>(null) }
    var transaction by remember { mutableStateOf<String?>(null) }
    var phase by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf<Command?>(null) }
    fun run(command: Command, selected: java.io.File? = null, value: String? = null) {
        scope.launch {
            busy = true
            try {
                val transport = SetupTransport(selected, selected?.length() ?: SetupPolicy.bytes) { }
                val reply = try {
                    TermuxIntegration.execute(context, command, transport.port, transport.token, value)
                } finally { transport.close() }
                if (!reply.success) {
                    message = reply.failure ?: "Managed operation failed. Check recovery status before retrying."
                } else {
                    val json = org.json.JSONObject(reply.stdout)
                    when (command) {
                        Command.UPDATE_INSPECT -> {
                            preview = json; file = selected
                            message = "Signature and source compatibility verified."
                        }
                        Command.UPDATE_STATUS -> {
                            val pending = json.optJSONArray("pending")
                            val first = pending?.optJSONObject(0)
                            transaction = first?.optString("id")?.takeIf { it.matches(Regex("[a-f0-9-]{36}")) }
                            phase = first?.optString("phase") ?: ""
                            message = if (transaction == null) "No pending update." else "Pending update: $phase"
                        }
                        Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER -> {
                            transaction = json.optString("id").takeIf { it.matches(Regex("[a-f0-9-]{36}")) }
                            phase = json.optString("phase")
                            message = "Update transaction: $phase"
                            if (phase == "complete" || phase == "cancelled") {
                                transaction = null; preview = null; file = null
                            }
                        }
                        else -> Unit
                    }
                }
            } catch (_: Exception) {
                message = "Unable to verify the operation result. Check update status before retrying."
            } finally { busy = false }
        }
    }
    val importPackage = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            busy = true; preview = null; file = null
            try {
                val selected = withContext(Dispatchers.IO) {
                    val dir = java.io.File(context.filesDir, "managed-update").apply { mkdirs() }
                    val dest = java.io.File(dir, "import-${java.util.UUID.randomUUID()}.tar.gz")
                    try {
                        context.contentResolver.openInputStream(uri)?.use { input ->
                            dest.outputStream().use { output ->
                                val buffer = ByteArray(65536)
                                var count = 0L
                                while (true) {
                                    val n = input.read(buffer); if (n < 0) break
                                    count += n; require(count <= 536870912L)
                                    output.write(buffer, 0, n)
                                }
                                require(count > 0)
                            }
                        } ?: error("Cannot open selected file")
                        dest
                    } catch (e: Exception) { dest.delete(); throw e }
                }
                busy = false
                run(Command.UPDATE_INSPECT, selected)
            } catch (_: Exception) { busy = false; message = "Could not import the selected package." }
        }
    }
    MaintenanceCard("Managed server update") {
        Text("Updates require a signed compatible package and an enrolled installation. Activation stops and restarts OFFGRID.")
        OutlinedButton(enabled = !busy, onClick = { importPackage.launch(arrayOf("*/*")) }) {
            Text("Select a signed update file")
        }
        if (item != null) {
            Text("Advertised version ${item.version} · ${String.format(Locale.US, "%.1f MiB", item.bytes / 1048576.0)}")
            Button(enabled = !busy, onClick = {
                scope.launch {
                    busy = true; preview = null; file = null
                    try {
                        val downloaded = UnifiedUpdateDownload.acquire(context, item)
                        busy = false
                        run(Command.UPDATE_INSPECT, downloaded)
                    } catch (_: Exception) {
                        message = "Download failed. Check connectivity and available storage."; busy = false
                    }
                }
            }) { Text("Download and verify") }
        }
        preview?.let { p ->
            Text("Verified ${p.optString("version")} · storage required at least ${gibText(p.optLong("requiredBytes", -1))}")
            OutlinedButton(enabled = !busy && transaction == null, onClick = {
                run(Command.UPDATE_PREPARE, file, p.optString("sha256"))
            }) { Text("Prepare checkpoint") }
        }
        OutlinedButton(enabled = !busy, onClick = { run(Command.UPDATE_STATUS) }) { Text("Check transaction status") }
        if (transaction != null && phase == "prepared") {
            Button(enabled = !busy, onClick = { confirmation = Command.UPDATE_ACTIVATE }) { Text("Activate update") }
        }
        if (transaction != null && phase in setOf("quiescing", "checkpoint-verified", "switching", "starting", "recovery-required")) {
            Button(enabled = !busy, onClick = { confirmation = Command.UPDATE_RECOVER }) { Text("Reconcile interrupted update") }
        }
        if (message.isNotEmpty()) Text(message)
    }
    confirmation?.let { action ->
        AlertDialog(onDismissRequest = { confirmation = null },
            title = { Text(if (action == Command.UPDATE_ACTIVATE) "Activate signed update?" else "Reconcile update?") },
            text = { Text("OFFGRID may stop and restart. The verified checkpoint and previous release will be retained. No automatic rollback is performed.") },
            dismissButton = { TextButton(onClick = { confirmation = null }) { Text("Cancel") } },
            confirmButton = { TextButton(onClick = {
                confirmation = null
                transaction?.let { run(action, value = it) }
            }) { Text("Confirm") } })
    }
}

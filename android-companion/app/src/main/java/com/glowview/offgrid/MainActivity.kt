package com.glowview.offgrid

import android.content.Intent
import android.content.res.Configuration
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.flow.first

class MainActivity : ComponentActivity() {
    private var resumedOnce = false
    private var resumeGeneration by mutableIntStateOf(0)
    private var openMaintenance by mutableStateOf(false)
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == OPEN_MAINTENANCE) openMaintenance = true
    }
    private val permissionRequest = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        resumeGeneration++
        ServerController.refresh(this)
    }
    override fun onResume() {
        super.onResume()
        resumeGeneration++
        if (TermuxIntegration.installed(this)) TermuxDownload.clearInstalled(this)
        if (resumedOnce) ServerController.refresh(this)
        resumedOnce = true
    }
    fun requestPermission() {
        if (TermuxIntegration.installed(this) && !TermuxIntegration.permitted(this))
            permissionRequest.launch(RUN_PERMISSION)
    }
    fun appSettings() = startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
    fun openTermux() {
        packageManager.getLaunchIntentForPackage("com.termux")?.let { startActivity(it) }
    }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        openMaintenance = intent.action == OPEN_MAINTENANCE
        val prefs = getSharedPreferences("appearance", MODE_PRIVATE)
        setContent {
            var theme by remember { mutableStateOf(prefs.getString("theme", "System") ?: "System") }
            var autoStart by remember { mutableStateOf(prefs.getBoolean("autoStart", false)) }
            var autoOpen by remember { mutableStateOf(prefs.getBoolean("autoOpen", false)) }
            var launcherFirst by remember { mutableStateOf(prefs.getBoolean("launcherFirst", true)) }
            val configuration = LocalConfiguration.current
            val dark = when (theme) {
                "Light" -> false
                "Dark" -> true
                else -> (configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            }
            val colors = if (dark) darkColorScheme(
                primary = Color(0xFFB2B76B), onPrimary = Color(0xFF222710),
                secondary = Color(0xFFD9BE83), background = Color(0xFF171B12),
                surface = Color(0xFF23291C), onBackground = Color(0xFFF1E9D6),
                onSurface = Color(0xFFF1E9D6), surfaceVariant = Color(0xFF343B2B),
                surfaceContainerHigh = Color(0xFF2C3424), outline = Color(0xFF858B73),
                onSurfaceVariant = Color(0xFFD0CDB7)
            ) else lightColorScheme(
                primary = Color(0xFF545D25), onPrimary = Color.White,
                secondary = Color(0xFF765D32), background = Color(0xFFF6F2E7),
                surface = Color(0xFFFFFAEF), onBackground = Color(0xFF202518),
                onSurface = Color(0xFF202518), surfaceVariant = Color(0xFFE8E4D5),
                surfaceContainerHigh = Color(0xFFFFFAEF), outline = Color(0xFF777B64),
                onSurfaceVariant = Color(0xFF494C3C)
            )
            SideEffect {
                window.statusBarColor = if (dark) android.graphics.Color.rgb(23, 27, 18) else android.graphics.Color.rgb(246, 242, 231)
                window.navigationBarColor = window.statusBarColor
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    val mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                        android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                    window.insetsController?.setSystemBarsAppearance(if (dark) 0 else mask, mask)
                } else {
                    @Suppress("DEPRECATION")
                    window.decorView.systemUiVisibility = if (dark) 0 else android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                }
            }
            MaterialTheme(colorScheme = colors) {
                val server by ServerController.state.collectAsState()
                var page by rememberSaveable { mutableStateOf("launcher") }
                var launchHandled by rememberSaveable { mutableStateOf(false) }
                var setupOffered by rememberSaveable { mutableStateOf(false) }
                var stay by rememberSaveable { mutableStateOf(false) }
                var confirm by rememberSaveable { mutableStateOf<Command?>(null) }
                LaunchedEffect(openMaintenance) {
                    if (openMaintenance) {
                        page = "maintenance"
                        openMaintenance = false
                        intent.action = null
                    }
                }
                var verifiedRunning by remember { mutableStateOf(false) }
                LaunchedEffect(server.phase) {
                    when (server.phase) {
                        ServerPhase.RUNNING -> verifiedRunning = true
                        ServerPhase.UNREACHABLE, ServerPhase.STOPPED -> {
                            if (verifiedRunning) MaintenanceStore.record(this@MainActivity, MaintenanceEvent.SERVER_UNAVAILABLE)
                            verifiedRunning = false
                        }
                        ServerPhase.STARTING, ServerPhase.STOPPING, ServerPhase.RESTARTING -> verifiedRunning = false
                        else -> Unit
                    }
                }
                LaunchedEffect(Unit) {
                    MaintenanceStore.storage(this@MainActivity, internalAvailable())
                    ServerController.refresh(this@MainActivity)
                    if (!launchHandled) {
                        launchHandled = true
                        var current = ServerController.state.first { !it.working }
                        var started = false
                        if (autoStart && ServerRules.permits(current.phase, Command.START, current.probe.revision, current.probe.controlVerified)) {
                            ServerController.operate(this@MainActivity, Command.START)
                            started = true
                            current = ServerController.state.first { !it.working }
                        }
                        if (!stay && autoOpen && (!launcherFirst || started) &&
                            current.health == true && current.phase !in setOf(ServerPhase.STARTING, ServerPhase.STOPPING, ServerPhase.RESTARTING)) page = "web"
                    }
                }
                LaunchedEffect(server.phase, server.working) {
                    if (!setupOffered && !server.working && server.phase != ServerPhase.CHECKING) {
                        setupOffered = true
                        if (page == "launcher" && server.health != true &&
                            server.phase in setOf(ServerPhase.NOT_INSTALLED, ServerPhase.TERMUX_UNAVAILABLE, ServerPhase.PERMISSION_REQUIRED) &&
                            !SetupCoordinator.pending(this@MainActivity)) page = "wizard"
                    }
                }
                CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onBackground) {
                    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).windowInsetsPadding(WindowInsets.safeDrawing)) {
                        when (page) {
                            "wizard" -> SetupWizard(dark = dark, resumeGeneration = resumeGeneration, onClose = { page = "launcher" }, onOpen = { page = "web" },
                                openTermux = { openTermux() }, requestPermission = { requestPermission() },
                                appSettings = { appSettings() })
                            "web" -> CommandCenter(onClose = { page = "launcher" })
                            "maintenance" -> MaintenanceScreen(server, { destination ->
                                page = if (destination == WebDestination.UPDATES) "maintenance-updates" else "maintenance-backup"
                            }, { page = "launcher" })
                            "maintenance-updates" -> CommandCenter(WebDestination.UPDATES) { page = "maintenance" }
                            "maintenance-backup" -> CommandCenter(WebDestination.BACKUP) { page = "maintenance" }
                            "settings" -> {
                                BackHandler { page = "launcher" }
                                SettingsScreen(theme, { theme = it; prefs.edit().putString("theme", it).apply() },
                                    autoStart, autoOpen, launcherFirst,
                                    { autoStart = it; prefs.edit().putBoolean("autoStart", it).apply() },
                                    { autoOpen = it; prefs.edit().putBoolean("autoOpen", it).apply() },
                                    { launcherFirst = it; prefs.edit().putBoolean("launcherFirst", it).apply() },
                                    { page = "launcher" }, { page = "setup" }, { page = "diagnostics" })
                            }
                            "setup" -> {
                                BackHandler { page = "settings" }
                                SetupScreen(TermuxIntegration.installed(this@MainActivity),
                                    TermuxIntegration.permitted(this@MainActivity),
                                    { requestPermission() }, { appSettings() }, { openTermux() }, { page = "settings" })
                            }
                            "diagnostics" -> DiagnosticsWorkspace(server) { page = "launcher" }
                            "connect" -> ConnectivityScreen(server) { page = "launcher" }
                            else -> Launcher(server, dark = dark,
                                onOpen = { page = "web" },
                                onRefresh = { ServerController.refresh(this@MainActivity) },
                                onCommand = { if (it == Command.START) ServerController.operate(this@MainActivity, it) else confirm = it },
                                onSettings = { page = "settings" }, onConnect = { page = "connect" },
                                onDiagnostics = { page = "diagnostics" }, onMaintenance = { page = "maintenance" }, onSetup = { page = "setup" },
                                onStay = { stay = true }, onSetupWizard = { page = "wizard" },
                                onOpenTermux = if (TermuxIntegration.present(this@MainActivity)) { { openTermux() } } else null)
                        }
                        confirm?.let { action ->
                            AlertDialog(onDismissRequest = { confirm = null },
                                title = { Text(if (action == Command.STOP) "Stop OFFGRID?" else "Restart OFFGRID?") },
                                text = { Text("This interrupts the managed server and may interrupt active work.") },
                                confirmButton = { TextButton(onClick = {
                                    confirm = null; ServerController.operate(this@MainActivity, action)
                                }) { Text(if (action == Command.STOP) "Stop" else "Restart") } },
                                dismissButton = { TextButton(onClick = { confirm = null }) { Text("Cancel") } })
                        }
                    }
                }
            }
        }
    }
}

private fun label(phase: ServerPhase) = when (phase) {
    ServerPhase.CHECKING -> "Checking"
    ServerPhase.RUNNING -> "Running"
    ServerPhase.STOPPED -> "Stopped"
    ServerPhase.INCOMPLETE -> "Startup incomplete"
    ServerPhase.STARTING -> "Starting"
    ServerPhase.STOPPING -> "Stopping"
    ServerPhase.RESTARTING -> "Restarting"
    ServerPhase.UNREACHABLE -> "Unreachable"
    ServerPhase.PERMISSION_REQUIRED -> "Permission required"
    ServerPhase.TERMUX_UNAVAILABLE -> "Termux unavailable"
    ServerPhase.NOT_INSTALLED -> "OFFGRID not installed"
    ServerPhase.UNKNOWN -> "Unknown status"
}

@Composable private fun Launcher(server: ServerState, dark: Boolean, onOpen: () -> Unit, onRefresh: () -> Unit,
    onCommand: (Command) -> Unit, onSettings: () -> Unit, onConnect: () -> Unit, onDiagnostics: () -> Unit,
    onMaintenance: () -> Unit, onSetup: () -> Unit, onStay: () -> Unit, onSetupWizard: () -> Unit,
    onOpenTermux: (() -> Unit)?) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        OffgridBrand(dark)
        HorizontalDivider()
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Server", style = MaterialTheme.typography.titleLarge)
                Text(label(server.phase), style = MaterialTheme.typography.headlineSmall,
                    color = if (server.phase == ServerPhase.UNREACHABLE) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                Text(server.message, style = MaterialTheme.typography.bodyMedium)
                if (server.working) {
                    LinearProgressIndicator(Modifier.fillMaxWidth())
                    TextButton(onClick = onStay) { Text("Stay on launcher") }
                }
                Button(onClick = onOpen, enabled = server.health == true, modifier = Modifier.fillMaxWidth()) { Text("Open Command Center") }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { onCommand(Command.START) }, enabled = !server.working && ServerRules.permits(server.phase, Command.START, server.probe.revision, server.probe.controlVerified)) { Text("Start") }
                    OutlinedButton(onClick = { onCommand(Command.STOP) }, enabled = !server.working && ServerRules.permits(server.phase, Command.STOP, server.probe.revision, server.probe.controlVerified)) { Text("Stop") }
                    OutlinedButton(onClick = { onCommand(Command.RESTART) }, enabled = !server.working && ServerRules.permits(server.phase, Command.RESTART, server.probe.revision, server.probe.controlVerified)) { Text("Restart") }
                }
                TextButton(onClick = onRefresh, enabled = !server.working) { Text("Refresh status") }
            }
        }
        if (server.phase in setOf(ServerPhase.PERMISSION_REQUIRED, ServerPhase.TERMUX_UNAVAILABLE, ServerPhase.UNKNOWN)) {
            if (onOpenTermux != null) {
                OutlinedButton(onClick = onOpenTermux, modifier = Modifier.fillMaxWidth()) { Text("Open Termux") }
            }
            OutlinedButton(onClick = onSetup, modifier = Modifier.fillMaxWidth()) { Text("Termux setup") }
        }
        if (server.health != true && server.phase in setOf(ServerPhase.NOT_INSTALLED, ServerPhase.TERMUX_UNAVAILABLE, ServerPhase.PERMISSION_REQUIRED, ServerPhase.UNKNOWN)) {
            OutlinedButton(onClick = onSetupWizard, modifier = Modifier.fillMaxWidth()) { Text("Guided installation") }
        }
        OutlinedButton(onClick = onConnect, modifier = Modifier.fillMaxWidth()) { Text("Connect another device") }
        OutlinedButton(onClick = onMaintenance, modifier = Modifier.fillMaxWidth()) { Text("Maintenance") }
        OutlinedButton(onClick = onDiagnostics, modifier = Modifier.fillMaxWidth()) { Text("Diagnostics") }
        OutlinedButton(onClick = onSettings, modifier = Modifier.fillMaxWidth()) { Text("Settings & diagnostics") }
    }
}

@Composable private fun SettingsScreen(theme: String, setTheme: (String) -> Unit,
    autoStart: Boolean, autoOpen: Boolean, first: Boolean, setStart: (Boolean) -> Unit,
    setOpen: (Boolean) -> Unit, setFirst: (Boolean) -> Unit, back: () -> Unit, setup: () -> Unit, diagnostics: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        TextButton(onClick = back) { Text("← Launcher") }
        Text("Settings", style = MaterialTheme.typography.headlineMedium)
        Text("Appearance", style = MaterialTheme.typography.titleLarge)
        listOf("System", "Light", "Dark").forEach {
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(selected = theme == it, onClick = { setTheme(it) })
                TextButton(onClick = { setTheme(it) }) { Text(it) }
            }
        }
        HorizontalDivider()
        Text("Launch preferences", style = MaterialTheme.typography.titleLarge)
        Preference("Automatically start OFFGRID", autoStart, setStart)
        Preference("Open Command Center when ready", autoOpen, setOpen)
        Preference("Show launcher first", first, setFirst)
        Text("When the launcher is shown first, automatic opening occurs only after an automatic start.", style = MaterialTheme.typography.bodySmall)
        OutlinedButton(onClick = setup) { Text("Termux setup") }
        OutlinedButton(onClick = diagnostics) { Text("Diagnostics") }
    }
}
@Composable private fun Preference(text: String, checked: Boolean, change: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(text, Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = change)
    }
}
@Composable private fun SetupScreen(installed: Boolean, permitted: Boolean, request: () -> Unit,
    settings: () -> Unit, termux: () -> Unit, back: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        TextButton(onClick = back) { Text("← Back") }
        Text("Termux setup", style = MaterialTheme.typography.headlineMedium)
        Text("Termux hosts the existing OFFGRID server. The companion uses its official command service for managed controls.")
        Text(if (installed) "Supported Termux detected" else "Supported Termux not detected. The current build trusts the F-Droid signing certificate.")
        Text("1. In Termux, add allow-external-apps=true to ~/.termux/termux.properties. This enables external command requests.")
        OutlinedButton(onClick = termux, enabled = installed) { Text("Open Termux") }
        Text("2. Grant Run commands in Termux environment in this app's Android permissions.")
        Button(onClick = request, enabled = installed && !permitted) { Text(if (permitted) "Permission granted" else "Request permission") }
        TextButton(onClick = settings) { Text("Open app permissions") }
        Text("This permission allows broad command execution as Termux. Grant it only to trusted apps. To revoke access, turn off the property and revoke the Android permission. The companion cannot read the property directly.")
        Text("If a command is refused, check both settings. Local viewing remains available without command access.")
    }
}
@Composable private fun DiagnosticsScreen(server: ServerState, back: () -> Unit, refresh: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val setup by SetupCoordinator.state.collectAsState()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back) { Text("← Back") }
        Text("Diagnostics", style = MaterialTheme.typography.headlineMedium)
        Text("Local HTTP: ${server.health?.let { if (it) "Available" else "Unavailable" } ?: "Unknown"}")
        Text("State: ${label(server.phase)}")
        Text("Selected release: ${server.probe.revision ?: "Unknown"}")
        Text("Running release: ${if (server.phase == ServerPhase.RUNNING) server.probe.revision else "Unconfirmed"}")
        Text("Version metadata: ${server.probe.version ?: "Unknown"}")
        Text("Managed processes: ${server.probe.managed}")
        Text("Operation lock: ${server.probe.operation}")
        Text("Listener: ${server.probe.listener}")
        Text("LAN access cannot be verified from localhost.")
        Text(server.message)
        OutlinedButton(onClick = refresh, enabled = !server.working) { Text("Refresh status") }
        OutlinedButton(onClick = { SetupCoordinator.check(context) },
            enabled = !setup.checking && !setup.installing && !setup.componentInstalling && !server.working &&
                TermuxIntegration.installed(context) && TermuxIntegration.permitted(context)) { Text("Check runtime components") }
        Text("This read-only check does not change the existing installation.")
        setup.components?.let { report ->
            report.states.forEach { (name, status) -> Text("$name · ${status.name.lowercase()}") }
        }
        if (setup.message.isNotEmpty()) Text(setup.message)
    }
}

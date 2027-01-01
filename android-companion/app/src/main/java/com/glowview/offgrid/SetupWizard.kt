package com.glowview.offgrid

import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.Alignment
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp

@Composable
fun InstallReadyDescription() {
    Text("Install Operation OFFGRID", style = MaterialTheme.typography.titleLarge)
    Text("Everything is ready to install your offline digital basecamp.")
    Text("OFFGRID will automatically install the server software, configure the required components and start your Command Center.")
    Text("No additional terminal commands are required.")
    Text("Installation may take several minutes.")
}

@Composable
fun InstallConsentRow(checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp)
        .toggleable(value = checked, role = Role.Checkbox, onValueChange = onCheckedChange),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Checkbox(checked = checked, onCheckedChange = null)
        Text("I’m ready to install OFFGRID.", Modifier.weight(1f))
    }
}

@Composable
fun SetupWizard(dark: Boolean, resumeGeneration: Int, onClose: () -> Unit, onOpen: () -> Unit, openTermux: () -> Unit,
    requestPermission: () -> Unit, appSettings: () -> Unit) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val prefs = remember { context.getSharedPreferences("guided-setup", 0) }
    var step by rememberSaveable { mutableIntStateOf(prefs.getInt("step", 0).coerceIn(0, 3)) }
    var consent by rememberSaveable { mutableStateOf(false) }
    val state by SetupCoordinator.state.collectAsState()
    val transfer by SetupTransfer.state.collectAsState()
    val server by ServerController.state.collectAsState()
    val arm64 = Build.SUPPORTED_ABIS.contains("arm64-v8a")
    val installed = TermuxIntegration.installed(context)
    val supportedVersion = SetupPolicy.termuxVersionSupported(TermuxIntegration.version(context))
    val permitted = installed && TermuxIntegration.permitted(context)
    val blocked = state.attention || SetupCoordinator.pending(context)
    fun go(n: Int) {
        step = n
        if (n <= 3) prefs.edit().putInt("step", n).apply()
    }
    fun officialTermux() {
        try { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://f-droid.org/packages/com.termux/"))) }
        catch (_: Exception) { }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) SetupTransfer.acquire(context, uri)
    }
    LaunchedEffect(Unit) { SetupTransfer.recheck(context) }
    LaunchedEffect(step, resumeGeneration) {
        if (step == 3 && permitted && supportedVersion) SetupCoordinator.check(context)
    }
    var connectionVerified by remember { mutableStateOf(false) }
    BackHandler {
        if (transfer.busy) SetupTransfer.cancel()
        if (!state.installing && !state.checking && !state.componentInstalling) { if (step > 0 && !blocked) go(step - 1) else onClose() }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        OffgridBrand(dark)
        HorizontalDivider()
        Text("Guided setup", style = MaterialTheme.typography.headlineMedium)
        if (state.installing) {
            Text("Installing OFFGRID", style = MaterialTheme.typography.titleLarge)
            LinearProgressIndicator(Modifier.fillMaxWidth())
            Text(when (state.stage) {
                "components-checking" -> "Checking dependencies and package health"
                "components-preparing" -> "Preparing and validating the installation plan"
                "checking" -> "Checking required components..."
                "transferring" -> "Transferring verified installer"
                "verifying" -> "Verifying installer..."
                "preparing" -> "Preparing installation..."
                "extracting" -> "Extracting application files"
                "configuring" -> "Configuring OFFGRID"
                "starting" -> "Starting OFFGRID and checking server status..."
                "installing" -> "Installing OFFGRID..."
                else -> "Waiting for Termux"
            })
            Text("Keep the Companion open. Do not repeat setup while Termux is working.")
        } else if (state.componentInstalling) {
            Text("Installing required components", style = MaterialTheme.typography.titleLarge)
            LinearProgressIndicator(Modifier.fillMaxWidth())
            Text(when (state.stage) {
                "components-downloading" -> "Downloading required components"
                "components-updating" -> "Updating required components..."
                "components-installing" -> "Installing required components..."
                "components-verifying" -> "Checking that all components are ready..."
                else -> "Waiting for Termux to prepare required components"
            })
            Text("Keep the Companion open. No terminal replies are needed.")
            Text("Existing settings are preserved. Please wait for the verification step.")
        } else if (state.complete) {
            Text("Your digital basecamp is ready!", style = MaterialTheme.typography.titleLarge)
            Text("Open the Command Center, then use Easy Setup to select optional services and content.")
            Button(onClick = onOpen) { Text("Open Command Center") }
            TextButton(onClick = onClose) { Text("Return to launcher") }
        } else if (blocked) {
            Text("Setup needs attention", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.error)
            Text("An installation may have started. Check Termux and the existing installation before taking further action. Setup will not retry or remove anything automatically.")
            Text(state.message)
            OutlinedButton(onClick = openTermux, enabled = installed) { Text("Open Termux") }
            OutlinedButton(onClick = onClose) { Text("Return to launcher") }
        } else {
            if (state.message.isNotEmpty()) Text(state.message, color = MaterialTheme.colorScheme.onSurface)
            Text("Step ${step + 1} of 4", style = MaterialTheme.typography.labelLarge)
            LinearProgressIndicator(progress = { (step + 1) / 4f }, modifier = Modifier.fillMaxWidth(),
                trackColor = MaterialTheme.colorScheme.surfaceVariant)
            when (step) {
                0 -> {
                    Text("Welcome to your digital basecamp", style = MaterialTheme.typography.titleLarge)
                    Text("This guide installs the verified OFFGRID server in Termux. Existing installations are never replaced.")
                    if (server.health == true || server.probe.installed) {
                        Text("An existing OFFGRID installation was detected. Use the launcher to manage it.")
                        Button(onClick = onClose) { Text("Return to launcher") }
                    } else Button(onClick = { go(1) }) { Text("Get started") }
                }
                1 -> {
                    Text("Device and storage", style = MaterialTheme.typography.titleLarge)
                    Text("Android ${Build.VERSION.RELEASE} · ${if (arm64) "ARM64 supported" else "ARM64 required"}")
                    Text("Android 10 or newer and at least 2 GiB free internal space are required. Optional content needs additional space.")
                    val space = context.filesDir.usableSpace
                    Text("Available internal space: %.2f GiB".format(space / 1073741824.0))
                    Button(onClick = { go(2) }, enabled = arm64 && SetupPolicy.sufficient(space)) { Text("Continue") }
                    if (!arm64 || !SetupPolicy.sufficient(space)) Text("This device does not meet the requirements. Free space manually or use a compatible device.")
                }
                2 -> {
                    Text("Set up Termux", style = MaterialTheme.typography.titleLarge)
                    Text(if (installed) "Supported Termux detected · ${TermuxIntegration.version(context) ?: "version unknown"}"
                        else if (TermuxIntegration.present(context)) "An unsupported Termux distribution was detected. Do not replace it without reviewing your existing installation."
                        else "Install the reviewed Termux release to continue.")
                    if (!installed) {
                        if (TermuxIntegration.present(context)) OutlinedButton(onClick = ::officialTermux) { Text("Official F-Droid website") }
                        else TermuxInstallGuide(resumeGeneration, arm64, ::officialTermux)
                    } else {
                        if (!supportedVersion) Text("Fresh setup requires stable F-Droid Termux 0.118.3 or newer. Review the existing installation before updating it.")
                        TermuxPermissionGuide(
                            permitted = permitted, resumeGeneration = resumeGeneration,
                            openTermux = openTermux, requestPermission = requestPermission,
                            appSettings = appSettings,
                            onConnectionChanged = { connected ->
                                connectionVerified = connected
                                if (connected) SetupCoordinator.check(context)
                            }
                        )
                        if (permitted && connectionVerified) {
                            if (state.checking) {
                                LinearProgressIndicator(Modifier.fillMaxWidth())
                                Text("Checking required components…")
                            }
                            if (state.message.isNotEmpty()) Text(state.message)
                            state.probe?.let {
                                when {
                                    it.conflict -> Text("An existing installation or setup directory was found. Fresh setup is blocked to protect it.")
                                    !it.architecture -> Text("Termux must use ARM64.")
                                    !SetupPolicy.sufficient(it.space) -> Text("Termux needs at least 2 GiB of free internal space.")
                                }
                            }
                            state.components?.let { components ->
                                Text("Required components", style = MaterialTheme.typography.titleMedium)
                                when {
                                    components.busy -> Text("A previous component operation is still active. Wait, then check again.")
                                    components.audit == PackageAudit.PENDING -> {
                                        var confirmRepair by rememberSaveable { mutableStateOf(false) }
                                        Text("Termux has unfinished package configuration. OFFGRID can finish configuring pending packages, keeping existing configuration files.")
                                        OutlinedButton(onClick = { confirmRepair = true }) { Text("Review configuration repair") }
                                        if (confirmRepair) AlertDialog(onDismissRequest = { confirmRepair = false },
                                            title = { Text("Finish Termux configuration?") },
                                            text = { Text("This runs Termux's pending package configuration scripts. Existing configuration files will be kept. No package upgrades will be requested.") },
                                            confirmButton = { TextButton(onClick = { confirmRepair = false; SetupCoordinator.installComponents(context, repair = true) }) { Text("Finish configuration") } },
                                            dismissButton = { TextButton(onClick = { confirmRepair = false }) { Text("Cancel") } })
                                    }
                                    components.audit == PackageAudit.UNKNOWN -> Text("Termux package health could not be checked. Retry the component check.")
                                    components.ready -> Text("All required components are installed and compatible.", color = MaterialTheme.colorScheme.primary)
                                    components.canInstall -> {
                                        Text(if (ComponentState.REPAIRABLE in components.states.values) components.explanation else
                                            "OFFGRID needs a few additional components. Missing components will be downloaded and installed automatically. Existing compatible components will be skipped. Internet access may be needed.")
                                        Button(onClick = { SetupCoordinator.installComponents(context) },
                                            modifier = Modifier.fillMaxWidth(),
                                            enabled = supportedVersion && state.probe?.let { !it.conflict && it.architecture && SetupPolicy.sufficient(it.space) } == true) {
                                            Text(if (ComponentState.REPAIRABLE in components.states.values) "Update Required Components" else "Install Required Components")
                                        }
                                    }
                                    else -> Text(components.explanation, color = MaterialTheme.colorScheme.error)
                                }
                                var details by rememberSaveable { mutableStateOf(false) }
                                TextButton(onClick = { details = !details }) { Text(if (details) "Hide component details" else "Show component details") }
                                if (details) {
                                    Text("Node 24 / ABI 137, Redis, Python, shell tools and the libc++ runtime. The C++ runtime is a shared library, not a compiler. It is skipped when already installed and available.")
                                    Text("Node check: ${components.nodeReason}")
                                    components.states.forEach { (name, status) -> Text("$name · ${status.name.lowercase()}") }
                                }
                            }
                            OutlinedButton(onClick = { SetupCoordinator.check(context) }, enabled = !state.checking) {
                                Text("Check Required Components")
                            }
                        }
                    }
                    if ((!permitted || !connectionVerified) && state.message.isNotEmpty()) Text(state.message)
                    Button(onClick = { go(3) }, enabled = permitted && connectionVerified && supportedVersion &&
                        state.components?.ready == true && state.probe?.let { !it.conflict && it.compatible && it.ready &&
                            it.architecture && SetupPolicy.sufficient(it.space) } == true) { Text("Choose installer") }
                }
                3 -> {
                    Text("Choose OFFGRID installer", style = MaterialTheme.typography.titleLarge)
                    Text("Discover a compatible stable release or select an offline installer. OFFGRID verifies the publisher and compatibility before installation.")
                    var discovery by remember { mutableStateOf("Release discovery not checked") }
                    LaunchedEffect(Unit) {
                        discovery = if (SetupTransfer.discover()) "Stable release candidates found. Compatibility will be verified after download." else "GitHub unavailable or no release found. A signed local copy can still be used."
                    }
                    Text(discovery)
                    Button(onClick = { SetupTransfer.acquire(context) }, enabled = !transfer.busy && !transfer.verified && discovery.startsWith("Compatible")) { Text("Download official installer") }
                    Text("To use a downloaded copy, select the installer in Android’s file picker. Return to OFFGRID by choosing the file or pressing Back. OFFGRID will verify it automatically.")
                    OutlinedButton(onClick = { picker.launch(arrayOf("application/gzip", "application/x-gzip", "application/octet-stream")) }, enabled = !transfer.busy && !transfer.verified) { Text("Select local installer") }
                    if (transfer.busy) {
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                        Text("${transfer.bytes / 1048576} MiB received")
                        TextButton(onClick = { SetupTransfer.cancel() }) { Text("Cancel transfer") }
                    }
                    if (transfer.message.isNotEmpty()) Text(transfer.message)
                    if (transfer.verified) {
                        Text("Verified OFFGRID v${transfer.installer?.version}")
                        InstallReadyDescription()
                        InstallConsentRow(consent) { consent = it }
                        Button(onClick = { SetupCoordinator.install(context, arm64) }, enabled = consent && permitted && !state.checking) { Text("Install & Start OFFGRID") }
                        TextButton(onClick = { consent = false; SetupTransfer.chooseAnother() }) { Text("Choose another installer") }
                    }
                }
            }
            if (step > 0) TextButton(onClick = { go(step - 1) }) { Text("Back") }
            TextButton(onClick = { if (transfer.busy) SetupTransfer.cancel(); onClose() }) { Text("Cancel setup") }
        }
    }
}

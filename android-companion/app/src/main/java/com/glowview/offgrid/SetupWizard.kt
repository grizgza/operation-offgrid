package com.glowview.offgrid

import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp

@Composable
fun SetupWizard(onClose: () -> Unit, onOpen: () -> Unit, openTermux: () -> Unit,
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
    LaunchedEffect(installed, permitted, step) {
        if (installed && permitted && !state.installing && !state.complete) SetupCoordinator.check(context)
    }
    BackHandler {
        if (transfer.busy) SetupTransfer.cancel()
        if (!state.installing && !state.checking) { if (step > 0 && !blocked) go(step - 1) else onClose() }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Image(painterResource(R.drawable.compass), null, Modifier.size(52.dp))
            Column {
                Text("OPERATION", color = MaterialTheme.colorScheme.secondary, style = MaterialTheme.typography.labelLarge)
                Text("OFFGRID", style = MaterialTheme.typography.headlineSmall)
            }
        }
        HorizontalDivider()
        Text("Guided setup", style = MaterialTheme.typography.headlineMedium)
        if (state.installing) {
            Text("Installing OFFGRID", style = MaterialTheme.typography.titleLarge)
            LinearProgressIndicator(Modifier.fillMaxWidth())
            Text(when (state.stage) {
                "checking" -> "Checking prerequisites"
                "transferring" -> "Transferring verified installer"
                "verifying" -> "Verifying installation"
                "preparing" -> "Preparing installation"
                "extracting" -> "Extracting application files"
                "configuring" -> "Configuring runtime and database"
                "starting" -> "Starting OFFGRID and checking health"
                "installing" -> "Running the verified installer"
                else -> "Waiting for Termux"
            })
            Text("Keep the Companion open. Do not repeat setup while Termux is working.")
        } else if (state.complete) {
            Text("OFFGRID v1.0.0 is ready", style = MaterialTheme.typography.titleLarge)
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
                        else if (TermuxIntegration.version(context) != null) "An unsupported Termux distribution was detected. Do not replace it without reviewing your existing installation."
                        else "Install the F-Droid Termux build, then open it once to finish initialization.")
                    if (!installed) {
                        OutlinedButton(onClick = ::officialTermux) { Text("Open official F-Droid page") }
                    } else {
                        if (!supportedVersion) Text("Fresh setup requires stable F-Droid Termux 0.118.3 or newer. Review the existing installation before updating it.")
                        Text("In Termux, edit ~/.termux/termux.properties and set allow-external-apps=true. Keep other settings intact.")
                        Text("This allows trusted apps with Run Command permission to execute as Termux. Revoke that permission and disable the setting to undo access.")
                        OutlinedButton(onClick = openTermux) { Text("Open Termux") }
                        Button(onClick = requestPermission, enabled = !permitted) { Text(if (permitted) "Permission granted" else "Request Run Command") }
                        TextButton(onClick = appSettings) { Text("Open app permissions") }
                        Text("Required tools: Termux Node 24 / ABI 137, Redis, Python and standard shell utilities. If missing, review the compatible packages in Termux before installing them.")
                        Text("Open Termux and edit the settings file, preserving its other lines. If nano is missing, install it from the official Termux repository.")
                        OutlinedButton(onClick = { clipboard.setText(AnnotatedString("mkdir -p ~/.termux && nano ~/.termux/termux.properties")) }) { Text("Copy settings editor command") }
                        TextButton(onClick = { clipboard.setText(AnnotatedString("termux-reload-settings")) }) { Text("Copy settings reload command") }
                        Text("Check your Node version with node --version. It must be 24.x. Install missing prerequisites only after checking your repository provides Node 24.")
                        OutlinedButton(onClick = { clipboard.setText(AnnotatedString("pkg install nodejs-lts redis python tar curl util-linux findutils gawk coreutils")) }) { Text("Copy prerequisite command") }
                        Text("If Node reports a missing C++ symbol, review the Termux libc++ package. Copy its repair command only for that error.")
                        TextButton(onClick = { clipboard.setText(AnnotatedString("pkg install libc++")) }) { Text("Copy C++ prerequisite command") }
                        Text("If Node is already installed or the repository offers another major version, stop and review compatibility before using the package command. Reload Termux settings after editing.")
                        if (state.probe?.compatible == false || state.probe?.ready == false) {
                            Text("Install missing prerequisites in Termux using its official repositories. Do not replace an existing incompatible Node version without reviewing its impact.")
                        }
                        if (permitted) {
                            OutlinedButton(onClick = { SetupCoordinator.check(context) }, enabled = !state.checking) { Text("Check Termux setup") }
                            state.probe?.let {
                                Text(when {
                                    it.conflict -> "An existing installation or setup directory was found. Fresh setup is blocked."
                                    !it.compatible || !it.ready -> "Required runtime tools are missing or incompatible."
                                    !it.architecture -> "Termux must use ARM64."
                                    !SetupPolicy.sufficient(it.space) -> "Termux has insufficient free space."
                                    else -> "Termux prerequisites verified."
                                })
                            }
                            if (state.message.isNotEmpty()) Text(state.message)
                        }
                    }
                    Button(onClick = { go(3) }, enabled = permitted && supportedVersion && state.probe?.let { !it.conflict && it.compatible && it.ready && it.architecture && SetupPolicy.sufficient(it.space) } == true) { Text("Choose installer") }
                }
                3 -> {
                    Text("Choose OFFGRID installer", style = MaterialTheme.typography.titleLarge)
                    Text("Official stable v1.0.0 · 143.4 MiB. Only the pinned, verified release is accepted.")
                    var discovery by remember { mutableStateOf("Release discovery not checked") }
                    LaunchedEffect(Unit) {
                        discovery = if (SetupTransfer.discover()) "Compatible stable release found on GitHub." else "GitHub unavailable or no reviewed release found. A verified local copy can still be used."
                    }
                    Text(discovery)
                    Button(onClick = { SetupTransfer.acquire(context) }, enabled = !transfer.busy && !transfer.verified && discovery.startsWith("Compatible")) { Text("Download official installer") }
                    OutlinedButton(onClick = { picker.launch(arrayOf("application/gzip", "application/x-gzip", "application/octet-stream")) }, enabled = !transfer.busy && !transfer.verified) { Text("Select local installer") }
                    if (transfer.busy) {
                        LinearProgressIndicator(progress = { (transfer.bytes.toFloat() / SetupPolicy.bytes).coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth())
                        Text("${transfer.bytes / 1048576} / ${SetupPolicy.bytes / 1048576} MiB")
                        TextButton(onClick = { SetupTransfer.cancel() }) { Text("Pause transfer") }
                    }
                    if (transfer.message.isNotEmpty()) Text(transfer.message)
                    if (transfer.verified) {
                        Row { Checkbox(checked = consent, onCheckedChange = { consent = it })
                            Text("Install a new private OFFGRID runtime and start it in Termux.") }
                        Button(onClick = { SetupCoordinator.install(context, arm64) }, enabled = consent && permitted && !state.checking) { Text("Install and start") }
                    }
                }
            }
            if (step > 0) TextButton(onClick = { go(step - 1) }) { Text("Back") }
            TextButton(onClick = { if (transfer.busy) SetupTransfer.cancel(); onClose() }) { Text("Cancel setup") }
        }
    }
}

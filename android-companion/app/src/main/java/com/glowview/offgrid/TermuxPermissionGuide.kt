package com.glowview.offgrid

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import kotlinx.coroutines.flow.first

/** Runs only a fixed, read-only probe after the user grants Android permission. */
@Composable
fun TermuxPermissionGuide(
    permitted: Boolean,
    resumeGeneration: Int,
    openTermux: () -> Unit,
    requestPermission: () -> Unit,
    appSettings: () -> Unit,
    onConnectionChanged: (Boolean) -> Unit
) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val command = remember(context) {
        context.assets.open("termux-permission-command.txt").bufferedReader().use { it.readText().trim() }
    }
    var attempt by remember { mutableIntStateOf(0) }
    var status by remember { mutableStateOf("Connect Termux to continue.") }
    var connected by remember { mutableStateOf(false) }
    var checking by remember { mutableStateOf(false) }
    var copied by remember { mutableStateOf(false) }
    val updateConnection by rememberUpdatedState(onConnectionChanged)

    LaunchedEffect(permitted, resumeGeneration, attempt) {
        connected = false
        checking = false
        updateConnection(false)
        if (!permitted) {
            status = "Android permission is needed to connect."
            return@LaunchedEffect
        }
        checking = true
        status = "Checking the Termux connection…"
        ServerController.state.first { !it.working }
        val reply = TermuxIntegration.execute(context, Command.CONNECT)
        connected = reply.success && reply.stdout.trim() == "offgrid-connection-ok"
        checking = false
        status = when {
            connected -> "Connected to Termux. You can continue."
            reply.externalDisabled -> "Termux external access is disabled. Copy the setup command, open Termux, paste and press Enter, then return here."
            else -> "Could not connect to Termux. Check that Termux is open, run the setup command, and verify Android permission. Then retry."
        }
        updateConnection(connected)
    }

    if (!connected) {
        Text("1. Allow OFFGRID to connect", style = MaterialTheme.typography.titleMedium)
        Text("Termux runs the OFFGRID server. This one-time command lets trusted apps with Android permission send commands to Termux.")
        Button(onClick = {
            clipboard.setText(AnnotatedString(command))
            copied = true
        }, modifier = Modifier.fillMaxWidth()) { Text(if (copied) "Copy setup command again" else "Copy setup command") }
        OutlinedButton(onClick = openTermux, modifier = Modifier.fillMaxWidth()) { Text("Open Termux") }
        Text("Open Termux, paste the copied command and press Enter. Wait for the success message. Use Android’s recent apps screen to return to OFFGRID. We will check the connection automatically.")
    }
    Text("2. Grant Android permission", style = MaterialTheme.typography.titleMedium)
    Text("Enable “Run commands in Termux environment” for OFFGRID. Find it in App info → Permissions → Additional permissions if Android does not show a prompt.")
    Text("If you open Android settings, enable the permission, then use recent apps to return to OFFGRID. We will verify it automatically.")
    if (!permitted) {
        OutlinedButton(onClick = requestPermission) { Text("Request Run Command permission") }
        OutlinedButton(onClick = appSettings) { Text("Open OFFGRID app settings") }
    }
    Text("3. Verify connection", style = MaterialTheme.typography.titleMedium)
    Text(status, color = if (connected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
    OutlinedButton(onClick = { attempt++ }, enabled = permitted && !checking) {
        Text(if (checking) "Checking…" else if (connected) "Verify again" else "Verify connection")
    }
}

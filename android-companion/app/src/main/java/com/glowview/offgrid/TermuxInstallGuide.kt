package com.glowview.offgrid

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun TermuxInstallGuide(resumeGeneration: Int, arm64: Boolean, openWebsite: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by TermuxDownload.state.collectAsState()
    var discovery by remember { mutableStateOf("Checking reviewed release…") }
    var pendingInstall by rememberSaveable { mutableStateOf(false) }
    var notice by remember { mutableStateOf("") }
    val installer = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        TermuxDownload.installerReturned(context)
    }
    val launchInstall = {
        scope.launch {
            val intent = withContext(Dispatchers.IO) { TermuxDownload.installIntent(context) }
            if (intent == null) notice = "Verification failed or Termux is already installed. Do not install this file."
            else try { installer.launch(intent) } catch (_: Exception) {
                notice = "Android could not open the package installer. Use the official F-Droid website."
            }
        }
        Unit
    }
    LaunchedEffect(Unit) {
        TermuxDownload.recheck(context)
        discovery = TermuxDownload.discover()
    }
    LaunchedEffect(resumeGeneration) {
        if (pendingInstall) {
            pendingInstall = false
            if (context.packageManager.canRequestPackageInstalls()) launchInstall()
            else notice = "Installation permission is still off. Enable it to continue."
        }
    }
    Text("Download and install Termux", style = MaterialTheme.typography.titleMedium)
    Text("OFFGRID uses Termux to run its local server. The reviewed F-Droid release is ${TermuxReleasePolicy.version} · 109 MiB.")
    Text(discovery)
    Text("Android may show “Unsafe app blocked” for apps outside Google Play. For the verified official Termux APK only, expand the warning and select “Install anyway” if Android offers it. Wording varies by device. Never continue if verification fails.")
    Text("After installation, open Termux, wait for its first setup to finish, then return to OFFGRID.")
    when {
        !arm64 -> Text("This installation requires an ARM64 device.", color = MaterialTheme.colorScheme.error)
        state.busy -> {
            LinearProgressIndicator(progress = { (state.bytes.toFloat() / TermuxReleasePolicy.bytes).coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth())
            Text("${state.bytes / 1048576} / 109 MiB")
            TextButton(onClick = { TermuxDownload.cancel() }) { Text("Pause download") }
        }
        state.verified -> Button(onClick = {
            notice = ""
            if (context.packageManager.canRequestPackageInstalls()) launchInstall()
            else try {
                pendingInstall = true
                context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")))
            } catch (_: Exception) { pendingInstall = false; notice = "Open Android Settings → Apps → OFFGRID → Install unknown apps." }
        }, modifier = Modifier.fillMaxWidth()) { Text("Install verified Termux") }
        else -> Button(onClick = { notice = ""; TermuxDownload.download(context) }, modifier = Modifier.fillMaxWidth()) { Text("Download & Install Termux") }
    }
    if (state.message.isNotEmpty()) Text(state.message)
    if (notice.isNotEmpty()) Text(notice, color = MaterialTheme.colorScheme.error)
    Text("Android may ask to allow OFFGRID to install unknown apps. Enable this permission for OFFGRID, then return here to continue. Android still requires your installation approval. If no override is offered, use the official F-Droid client or ask your device administrator.")
    OutlinedButton(onClick = openWebsite) { Text("Official F-Droid website") }
}

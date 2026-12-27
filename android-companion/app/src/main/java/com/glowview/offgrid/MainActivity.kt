package com.glowview.offgrid

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.content.res.Configuration
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL

class MainActivity : ComponentActivity() {
    private var resumeCount by mutableIntStateOf(0)
    private val permissionRequest = registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        resumeCount++
        if (!it) Toast.makeText(this, "Grant Run Command in app permissions if you choose to enable integration.", Toast.LENGTH_LONG).show()
    }

    override fun onResume() {
        super.onResume()
        resumeCount++
    }

    fun requestTermuxPermission() {
        if (!TermuxIntegration.installed(this@MainActivity)) {
            Toast.makeText(this, "Install a supported official Termux distribution first.", Toast.LENGTH_LONG).show()
        } else if (TermuxIntegration.permitted(this@MainActivity)) {
            TermuxIntegration.probe(this@MainActivity)
        } else {
            permissionRequest.launch(RUN_PERMISSION)
        }
    }

    fun appSettings() {
        startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = getSharedPreferences("appearance", MODE_PRIVATE)
        setContent {
            var theme by rememberSaveable { mutableStateOf(prefs.getString("theme", "System") ?: "System") }
            val dark = when (theme) {
                "Light" -> false
                "Dark" -> true
                else -> (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
            }
            val colors = if (dark) darkColorScheme(
                primary = Color(0xFFB2B76B), onPrimary = Color(0xFF222710),
                secondary = Color(0xFFD9BE83), background = Color(0xFF171B12),
                surface = Color(0xFF23291C), onBackground = Color(0xFFF1E9D6),
                onSurface = Color(0xFFF1E9D6), surfaceVariant = Color(0xFF343B2B)
            ) else lightColorScheme(
                primary = Color(0xFF545D25), onPrimary = Color.White,
                secondary = Color(0xFF765D32), background = Color(0xFFF6F2E7),
                surface = Color(0xFFFFFAEF), onBackground = Color(0xFF202518),
                onSurface = Color(0xFF202518), surfaceVariant = Color(0xFFE8E4D5)
            )
            SideEffect {
                window.statusBarColor = if (dark) android.graphics.Color.rgb(23, 27, 18) else android.graphics.Color.rgb(246, 242, 231)
                window.navigationBarColor = window.statusBarColor
                if (android.os.Build.VERSION.SDK_INT >= 30) {
                    val controller = window.insetsController
                    val mask = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                        android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                    controller?.setSystemBarsAppearance(if (dark) 0 else mask, mask)
                } else {
                    @Suppress("DEPRECATION")
                    window.decorView.systemUiVisibility = if (dark) 0 else android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                }
            }
            MaterialTheme(colorScheme = colors) {
                var page by rememberSaveable { mutableStateOf("launcher") }
                var healthy by remember { mutableStateOf<Boolean?>(null) }
                var refresh by remember { mutableIntStateOf(0) }
                val integration by TermuxIntegration.state.collectAsState()
                LaunchedEffect(refresh, resumeCount) {
                    healthy = null
                    healthy = withContext(Dispatchers.IO) { checkHealth() }
                }
                CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onBackground) {
                Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).windowInsetsPadding(WindowInsets.safeDrawing)) {
                when (page) {
                    "web" -> CommandCenter(onClose = { page = "launcher" })
                    "settings" -> {
                        BackHandler { page = "launcher" }
                        SettingsScreen(theme, { theme = it; prefs.edit().putString("theme", it).apply() },
                            onBack = { page = "launcher" }, onAppSettings = { appSettings() })
                    }
                    "diagnostics" -> {
                        BackHandler { page = "launcher" }
                        DiagnosticsScreen(healthy, integration, TermuxIntegration.installed(this@MainActivity),
                            TermuxIntegration.permitted(this@MainActivity), onBack = { page = "launcher" },
                            onProbe = { TermuxIntegration.probe(this@MainActivity) })
                    }
                    else -> Launcher(healthy, integration, TermuxIntegration.installed(this@MainActivity),
                        TermuxIntegration.permitted(this@MainActivity),
                        onOpen = { page = "web" }, onRefresh = { refresh++ },
                        onConnect = { requestTermuxPermission() },
                        onSettings = { page = "settings" }, onDiagnostics = { page = "diagnostics" })
                }
                }
                }
            }
        }
    }
}

private fun checkHealth(): Boolean {
    var connection: HttpURLConnection? = null
    return try {
        connection = URL(LocalNavigation.HOME + "api/health").openConnection(Proxy.NO_PROXY) as HttpURLConnection
        connection.connectTimeout = 2500
        connection.readTimeout = 2500
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        if (connection.responseCode != 200) false
        else {
            val body = connection.inputStream.bufferedReader().use {
                val buffer = CharArray(1025)
                val count = it.read(buffer)
                if (count < 0 || count > 1024) "" else String(buffer, 0, count)
            }
            JSONObject(body).optString("status") == "ok"
        }
    } catch (_: Exception) { false } finally { connection?.disconnect() }
}

@Composable
private fun Launcher(
    healthy: Boolean?, integration: IntegrationState, installed: Boolean, permitted: Boolean,
    onOpen: () -> Unit, onRefresh: () -> Unit, onConnect: () -> Unit,
    onSettings: () -> Unit, onDiagnostics: () -> Unit
) {
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)
        .verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Image(painterResource(R.drawable.compass), contentDescription = null, modifier = Modifier.size(64.dp))
            Column {
                Text("OPERATION", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.secondary)
                Text("OFFGRID", style = MaterialTheme.typography.headlineLarge)
                Text("Digital Basecamp", style = MaterialTheme.typography.bodyMedium)
            }
        }
        HorizontalDivider()
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Server status", style = MaterialTheme.typography.titleLarge)
                Text(when (healthy) { null -> "Checking local health…"; true -> "●  Local server available"; false -> "●  Local server unavailable" },
                    color = if (healthy == false) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary)
                Text("127.0.0.1:8080", style = MaterialTheme.typography.bodyMedium)
                Text("Version: " + (integration.result.version ?: "Not verified"))
                Text("Revision: " + (integration.result.revision?.take(7) ?: "Not verified"), style = MaterialTheme.typography.bodySmall)
                Text("Listener: " + when (integration.result.listener) {
                    "wildcard" -> "Wildcard bind detected"
                    "loopback" -> "Loopback bind detected"
                    else -> "Not verified"
                })
                Button(onClick = onOpen, enabled = healthy == true, modifier = Modifier.fillMaxWidth()) {
                    Text("Open Command Center")
                }
                OutlinedButton(onClick = onRefresh, modifier = Modifier.fillMaxWidth()) { Text("Refresh status") }
            }
        }
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Termux integration", style = MaterialTheme.typography.titleLarge)
                Text(if (!installed) "Supported Termux service not found" else if (!permitted) "Permission required" else integration.message)
                Text("Termux hosts OFFGRID. Command access is optional and requires your permission.",
                    style = MaterialTheme.typography.bodyMedium)
                OutlinedButton(onClick = onConnect, enabled = installed && !integration.busy) {
                    Text(if (permitted) "Run read-only check" else "Request permission")
                }
            }
        }
        Text("Service controls", style = MaterialTheme.typography.titleMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Start", "Stop", "Restart").forEach { Button(onClick = {}, enabled = false) { Text(it) } }
        }
        Text("Controls remain disabled until safe management is validated.", style = MaterialTheme.typography.bodySmall)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(onClick = onSettings) { Text("Settings") }
            OutlinedButton(onClick = onDiagnostics) { Text("Diagnostics") }
        }
    }
}

@Composable
private fun SettingsScreen(theme: String, setTheme: (String) -> Unit, onBack: () -> Unit, onAppSettings: () -> Unit) {
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)
        .verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        TextButton(onClick = onBack) { Text("← Launcher") }
        Text("Settings", style = MaterialTheme.typography.headlineMedium)
        Text("Appearance", style = MaterialTheme.typography.titleLarge)
        listOf("System", "Light", "Dark").forEach {
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(selected = theme == it, onClick = { setTheme(it) })
                TextButton(onClick = { setTheme(it) }) { Text(it) }
            }
        }
        HorizontalDivider()
        Text("Termux permissions", style = MaterialTheme.typography.titleLarge)
        Text("Run Command grants this app the ability to execute commands as Termux. Only grant it if you trust this companion. Termux also requires allow-external-apps=true in its own configuration. This app never changes that setting.")
        OutlinedButton(onClick = onAppSettings) { Text("Open app permissions") }
    }
}

@Composable
private fun DiagnosticsScreen(healthy: Boolean?, state: IntegrationState, installed: Boolean,
    permission: Boolean, onBack: () -> Unit, onProbe: () -> Unit) {
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)
        .verticalScroll(rememberScrollState()).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = onBack) { Text("← Launcher") }
        Text("Diagnostics", style = MaterialTheme.typography.headlineMedium)
        Text("Local health: " + when (healthy) { true -> "Available"; false -> "Unavailable"; null -> "Checking" })
        Text("Termux service: " + if (installed) "Detected" else "Not detected")
        Text("Run Command permission: " + if (permission) "Granted" else "Not granted")
        Text("Probe: ${state.message}")
        Text("Release: ${state.result.revision ?: "Unknown"}")
        Text("Managed status: ${state.result.managed}")
        Text("Listener: ${state.result.listener}")
        Text("Exit code: ${state.exitCode?.toString() ?: "Not received"}")
        Text("A wildcard listener does not prove another device can reach the server.", style = MaterialTheme.typography.bodySmall)
        OutlinedButton(onClick = onProbe, enabled = installed && permission && !state.busy) { Text("Run read-only check") }
    }
}

@Composable
private fun CommandCenter(onClose: () -> Unit) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var web by remember { mutableStateOf<WebView?>(null) }
    var failed by remember { mutableStateOf(false) }
    BackHandler {
        if (web?.canGoBack() == true) { failed = false; web?.goBack() } else onClose()
    }
    DisposableEffect(Unit) {
        onDispose {
            web?.apply { stopLoading(); clearHistory(); removeAllViews(); destroy() }
            web = null
        }
    }
    Box(Modifier.fillMaxSize()) {
        AndroidView(factory = { ctx ->
            WebView(ctx).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                settings.javaScriptCanOpenWindowsAutomatically = false
                settings.setSupportMultipleWindows(false)
                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                        val url = request.url.toString()
                        if (LocalNavigation.allowed(url)) return false
                        if (request.isForMainFrame && request.hasGesture() && request.url.scheme == "https") {
                            try { context.startActivity(Intent(Intent.ACTION_VIEW, request.url)) } catch (_: Exception) {}
                        }
                        return true
                    }
                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                        if (LocalNavigation.allowed(request.url.toString())) return null
                        return WebResourceResponse("text/plain", "UTF-8", 403, "Blocked",
                            emptyMap(), ByteArrayInputStream(ByteArray(0)))
                    }
                    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                        if (request.isForMainFrame) failed = true
                    }
                    override fun onPageFinished(view: WebView, url: String?) {
                        if (url != null && LocalNavigation.allowed(url) && view.progress == 100) {
                            // Keep the error overlay until an explicit retry after a network failure.
                        }
                    }
                }
                web = this
                loadUrl(LocalNavigation.HOME)
            }
        }, modifier = Modifier.fillMaxSize())
        if (failed) {
            Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.Center) {
                    Text("OFFGRID is unavailable", style = MaterialTheme.typography.headlineSmall)
                    Text("Check that the managed server is running in Termux.")
                    Button(onClick = { failed = false; web?.loadUrl(LocalNavigation.HOME) }) { Text("Retry") }
                    TextButton(onClick = onClose) { Text("Return to launcher") }
                }
            }
        }
    }
}

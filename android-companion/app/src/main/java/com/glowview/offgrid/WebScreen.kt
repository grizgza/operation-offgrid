package com.glowview.offgrid

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.view.View
import android.view.WindowManager
import android.webkit.*
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL

enum class WebDestination(val path: String, val title: String) {
    HOME("/", "Command Center"),
    UPDATES("/settings/application-updates", "Application Updates"),
    BACKUP("/settings/backup-recovery", "Backup & Recovery")
}

@Composable
fun CommandCenter(destination: WebDestination = WebDestination.HOME, onClose: () -> Unit) {
    val activity = LocalActivity.current ?: return
    var web by remember { mutableStateOf<WebView?>(null) }
    var frame by remember { mutableStateOf<FrameLayout?>(null) }
    var full by remember { mutableStateOf<View?>(null) }
    var disconnected by remember { mutableStateOf(false) }
    var fileCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }
    var downloadUrl by remember { mutableStateOf<String?>(null) }
    val filePicker = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val value = if (result.resultCode == Activity.RESULT_OK)
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        else null
        fileCallback?.onReceiveValue(value?.filter { it.scheme == "content" }?.toTypedArray())
        fileCallback = null
    }
    val saveFile = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
        val source = downloadUrl
        downloadUrl = null
        if (uri != null && source != null && LocalNavigation.allowed(source)) {
            // The destination is chosen by the user. Never forward cookies on redirects.
            val cookie = CookieManager.getInstance().getCookie(source)
            val app = activity.applicationContext
            kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + Dispatchers.IO).launch {
                val success = run {
                    var connection: HttpURLConnection? = null
                    try {
                        connection = URL(source).openConnection(Proxy.NO_PROXY) as HttpURLConnection
                        connection.instanceFollowRedirects = false
                        connection.connectTimeout = 5000
                        connection.readTimeout = 15000
                        if (cookie != null) connection.setRequestProperty("Cookie", cookie)
                        check(connection.responseCode in 200..299)
                        app.contentResolver.openOutputStream(uri)?.use { out ->
                            connection.inputStream.use { it.copyTo(out) }
                        } ?: error("Destination unavailable")
                        true
                    } catch (_: Exception) { false } finally { connection?.disconnect() }
                }
                withContext(Dispatchers.Main) {
                    Toast.makeText(app, if (success) "Download saved" else "Download failed", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
    fun hideFull() {
        full?.let { frame?.removeView(it) }
        full = null
        @Suppress("DEPRECATION")
        activity.window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
    }
    BackHandler {
        when {
            full != null -> { (full?.tag as? WebChromeClient.CustomViewCallback)?.onCustomViewHidden(); hideFull() }
            web?.canGoBack() == true -> web?.goBack()
            else -> onClose()
        }
    }
    LaunchedEffect(Unit) {
        var failures = 0
        while (true) {
            if ((activity as? MainActivity)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.STARTED) == true) {
                val healthy = withContext(Dispatchers.IO) { localHealth() }
                failures = if (healthy) 0 else failures + 1
                if (failures >= 2) disconnected = true
            }
            delay(10_000)
        }
    }
    DisposableEffect(Unit) {
        onDispose {
            fileCallback?.onReceiveValue(null)
            fileCallback = null
            if (full != null) hideFull()
            web?.let { view ->
                (view.parent as? android.view.ViewGroup)?.removeView(view)
                view.stopLoading()
                view.webChromeClient = null
                view.webViewClient = WebViewClient()
                view.destroy()
            }
            CookieManager.getInstance().flush()
            web = null
        }
    }
    Column(Modifier.fillMaxSize()) {
        if (full == null) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(onClick = onClose) { Text("← Launcher") }
                Text(destination.title, Modifier.padding(12.dp), style = MaterialTheme.typography.titleMedium)
            }
        }
        Box(Modifier.fillMaxSize()) {
        AndroidView(factory = { ctx ->
            FrameLayout(ctx).also { container ->
                frame = container
                val view = WebView(ctx)
                web = view
                container.addView(view, FrameLayout.LayoutParams(-1, -1))
                view.settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    allowFileAccess = false
                    allowContentAccess = false
                    mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    javaScriptCanOpenWindowsAutomatically = false
                    setSupportMultipleWindows(false)
                }
                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(view, false)
                view.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                        if (LocalNavigation.allowed(request.url.toString())) return false
                        if (request.isForMainFrame && request.hasGesture() && request.url.scheme == "https" &&
                            request.url.host != null && request.url.userInfo == null) {
                            try { activity.startActivity(Intent(Intent.ACTION_VIEW, request.url)) } catch (_: Exception) {}
                        }
                        return true
                    }
                    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                        if (LocalNavigation.allowed(request.url.toString())) return null
                        return WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", emptyMap(),
                            java.io.ByteArrayInputStream(ByteArray(0)))
                    }
                    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                        if (request.isForMainFrame) disconnected = true
                    }
                }
                view.webChromeClient = object : WebChromeClient() {
                    override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                        fileCallback?.onReceiveValue(null)
                        fileCallback = callback
                        return try {
                            filePicker.launch(params.createIntent())
                            true
                        } catch (_: Exception) {
                            fileCallback = null
                            callback.onReceiveValue(null)
                            false
                        }
                    }
                    override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                        if (full != null) { callback.onCustomViewHidden(); return }
                        full = view
                        view.tag = callback
                        container.addView(view, FrameLayout.LayoutParams(-1, -1))
                        @Suppress("DEPRECATION")
                        activity.window.decorView.systemUiVisibility =
                            View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    }
                    override fun onHideCustomView() {
                        (full?.tag as? CustomViewCallback)?.onCustomViewHidden()
                        hideFull()
                    }
                }
                view.setDownloadListener { url, _, disposition, mime, _ ->
                    if (LocalNavigation.allowed(url)) {
                        downloadUrl = url
                        val name = URLUtil.guessFileName(url, disposition, mime).replace(Regex("[^a-zA-Z0-9._ -]"), "_").take(120)
                        try { saveFile.launch(name.ifBlank { "offgrid-download" }) }
                        catch (_: Exception) { downloadUrl = null }
                    }
                }
                view.loadUrl("http://127.0.0.1:8080" + destination.path)
            }
        }, modifier = Modifier.fillMaxSize())
        if (disconnected && full == null) {
            Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.Center) {
                    Text("OFFGRID connection interrupted", style = MaterialTheme.typography.headlineSmall)
                    Text("Your session remains in the WebView. Reconnect when the local server is ready.")
                    Button(onClick = { disconnected = false; web?.reload() }) { Text("Reconnect") }
                    TextButton(onClick = onClose) { Text("Return to launcher") }
                }
            }
        }
        }
    }
}

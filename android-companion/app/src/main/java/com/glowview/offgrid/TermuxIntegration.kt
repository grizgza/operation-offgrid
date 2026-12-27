package com.glowview.offgrid

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import java.security.MessageDigest
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.flow.MutableStateFlow
import java.util.UUID

private const val TERMUX = "com.termux"
private val supportedSigners = setOf(
    // Official F-Droid com.termux_1002. GitHub's shared test key is not trusted.
    "228fb2cfe90831c1499ec3ccaf61e96e8e1ce70766b9474672ce427334d41c42"
)
private fun signer(context: Context, packageName: String): String? {
    val info = context.packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES)
    val signatures = info.signingInfo?.apkContentsSigners ?: return null
    if (signatures.size != 1) return null
    return MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray())
        .joinToString("") { "%02x".format(it) }
}
const val RUN_PERMISSION = "com.termux.permission.RUN_COMMAND"

data class IntegrationState(
    val busy: Boolean = false,
    val message: String = "Not checked",
    val result: ProbeResult = ProbeResult(),
    val exitCode: Int? = null
)

object TermuxIntegration {
    val state = MutableStateFlow(IntegrationState())
    private val main = Handler(Looper.getMainLooper())
    private var pendingToken: String? = null
    private var pendingIntent: PendingIntent? = null

    fun installed(context: Context): Boolean {
        return try {
            val pm = context.packageManager
            val cert = signer(context, TERMUX)
            val trusted = cert in supportedSigners ||
                (cert != null && BuildConfig.DEBUG && BuildConfig.ALLOW_TEST_TERMUX && cert == signer(context, context.packageName))
            if (!trusted) return false
            val permission = pm.getPermissionInfo(RUN_PERMISSION, 0)
            val service = pm.resolveService(Intent().setClassName(TERMUX, "com.termux.app.RunCommandService"), 0)
            permission.packageName == TERMUX && service?.serviceInfo?.packageName == TERMUX &&
                service.serviceInfo.exported && service.serviceInfo.permission == RUN_PERMISSION
        } catch (_: PackageManager.NameNotFoundException) { false }
    }

    fun permitted(context: Context) =
        context.checkSelfPermission(RUN_PERMISSION) == PackageManager.PERMISSION_GRANTED

    fun probe(activity: Activity) {
        if (pendingToken != null) return
        if (!installed(activity)) { state.value = IntegrationState(message = "Supported Termux integration not found"); return }
        if (!permitted(activity)) { state.value = IntegrationState(message = "Run Command permission not granted"); return }
        val script = try { activity.assets.open("probe.sh").bufferedReader().use { it.readText() } }
            catch (_: Exception) { state.value = IntegrationState(message = "Probe unavailable"); return }
        val token = UUID.randomUUID().toString()
        val callback = Intent(activity, CommandResultReceiver::class.java)
            .setAction("com.glowview.offgrid.COMMAND_RESULT")
            .setData(Uri.parse("offgrid-result://probe/$token"))
        val flags = PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_CANCEL_CURRENT or
            (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
        val result = PendingIntent.getBroadcast(activity, 0, callback, flags)
        pendingToken = token
        pendingIntent = result
        state.value = IntegrationState(busy = true, message = "Checking Termux")
        val intent = Intent("com.termux.RUN_COMMAND")
            .setClassName(TERMUX, "com.termux.app.RunCommandService")
            .putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            .putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arrayOf("-c", script))
            .putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
            .putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", result)
        try {
            activity.startForegroundService(intent)
            main.postDelayed({
                if (pendingToken == token) {
                    pendingIntent?.cancel(); pendingIntent = null; pendingToken = null
                    state.value = IntegrationState(message = "Termux did not respond. Check its permissions and external-app setting.")
                }
            }, 20000)
        } catch (_: Exception) {
            result.cancel(); pendingIntent = null; pendingToken = null
            state.value = IntegrationState(message = "Termux command service unavailable")
        }
    }

    fun receive(intent: Intent) {
        val token = intent.data?.lastPathSegment
        if (intent.action != "com.glowview.offgrid.COMMAND_RESULT" ||
            intent.data?.scheme != "offgrid-result" || intent.data?.host != "probe" ||
            token == null || token != pendingToken) return
        pendingToken = null
        pendingIntent?.cancel(); pendingIntent = null
        val bundle = try { intent.getBundleExtra("result") } catch (_: Exception) { null }
        if (bundle == null || !bundle.containsKey("exitCode") ||
            (bundle.containsKey("err") && bundle.getInt("err") != -1) || bundle.getInt("exitCode") != 0) {
            state.value = IntegrationState(message = "Termux refused or could not complete the read-only probe. Check allow-external-apps and permissions.",
                exitCode = bundle?.takeIf { it.containsKey("exitCode") }?.getInt("exitCode"))
            return
        }
        val parsed = ProbeParser.parse(bundle.getString("stdout").orEmpty())
        val message = when (parsed.state) {
            "ok" -> "Read-only probe completed"
            "launcher_missing" -> "No supported OFFGRID launcher found"
            "identity_unknown" -> "OFFGRID launcher or release identity is unrecognized"
            else -> "Read-only probe returned an unsupported result"
        }
        state.value = IntegrationState(message = message, result = parsed, exitCode = 0)
    }
}

class CommandResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = TermuxIntegration.receive(intent)
}

package com.glowview.offgrid

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.util.Log
import java.security.MessageDigest
import java.util.UUID
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private val TERMUX = if (BuildConfig.DEBUG && BuildConfig.ALLOW_TEST_TERMUX) "com.offgrid.termuxfixture" else "com.termux"
private val supportedSigners = setOf("228fb2cfe90831c1499ec3ccaf61e96e8e1ce70766b9474672ce427334d41c42")
const val RUN_PERMISSION = "com.termux.permission.RUN_COMMAND"

private fun signer(context: Context, packageName: String): String? {
    val info = context.packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES)
    val signatures = info.signingInfo?.apkContentsSigners ?: return null
    if (signatures.size != 1) return null
    return MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray())
        .joinToString("") { "%02x".format(it) }
}

enum class Command(val argument: String?, val timeoutMs: Long) {
    CONNECT(null, 20_000),
    PROBE(null, 20_000), SETUP_PROBE(null, 20_000), ENROLL_CHECK("preflight", 900_000), ENROLL("enroll", 900_000),
    UPDATE_INSPECT("inspect-package", 900_000), UPDATE_STATUS("status", 60_000),
    UPDATE_PREPARE("prepare", 1_800_000), UPDATE_ACTIVATE("activate", 900_000), UPDATE_RECOVER("recover", 900_000), COMPONENT_PROBE("probe", 30_000), COMPONENT_INSTALL("install", 900_000), COMPONENT_REPAIR("repair", 660_000), INSTALL(null, 1_800_000), START("start", 180_000), STOP("stop", 180_000), RESTART("restart", 180_000)
}
data class CommandReply(val exit: Int? = null, val stdout: String = "", val failure: String? = null, val externalDisabled: Boolean = false, val reason: String? = null, val elapsedMs: Long? = null) {
    val success get() = failure == null && exit == 0
}
suspend fun awaitReply(result: CompletableDeferred<CommandReply>, timeoutMs: Long): CommandReply =
    withTimeoutOrNull(timeoutMs) { result.await() }
        ?: CommandReply(failure = "Command timed out; its outcome is unknown. Refresh status before retrying.")

object ReplyDecoder {
    private val enrollmentFailures = mapOf(
        "reason=enrollment_storage" to "Not enough storage for enrollment. Free internal space and check eligibility again.",
        "reason=enrollment_tools" to "The enrollment tools could not be read.",
        "reason=enrollment_transfer" to "The installer could not be transferred to Termux. Check the command connection.",
        "reason=enrollment_checksum" to "The transferred installer failed its checksum. Select the original signed installer.",
        "reason=enrollment_signature" to "The installer signature or trusted signing key was rejected.",
        "reason=enrollment_revision" to "The installed source revision does not match the original installer.",
        "reason=enrollment_identity" to "The installed launcher or supervisor identity does not match.",
        "reason=enrollment_database" to "The installed database failed its integrity check.",
        "reason=enrollment_inventory" to "Installed release files differ from the signed original.",
        "reason=enrollment_verification" to "Enrollment verification failed. The installation was not approved."
    )
    fun decode(exit: Int?, err: Int?, stdout: String, errmsg: String? = null): CommandReply = when {
        (exit == null || (err != null && err != -1)) && errmsg?.contains("allow-external-apps", ignoreCase = true) == true ->
            CommandReply(exit, failure = "Termux external command access is disabled.", externalDisabled = true)
        exit == null || (err != null && err != -1) -> CommandReply(exit, failure = "Termux refused the command. Check external-app access and permissions.")
        stdout.length > 8192 -> CommandReply(exit, failure = "Invalid Termux response")
        exit != 0 && stdout.trim() in enrollmentFailures -> CommandReply(exit, failure = enrollmentFailures.getValue(stdout.trim()))
        exit == 75 -> CommandReply(exit, failure = "Another managed operation is active")
        exit == 3 -> CommandReply(exit, failure = "Managed installation identity was not verified")
        exit != 0 -> CommandReply(exit, failure = when (stdout.trim()) {
            "reason=operation_busy" -> "Another managed operation is active"
            "reason=redis_unavailable" -> "Redis did not become ready. Check OFFGRID diagnostics."
            "reason=web_exited" -> "The web server exited during startup. Check OFFGRID diagnostics."
            "reason=web_unhealthy" -> "The web server did not become healthy. Check OFFGRID diagnostics."
            "reason=worker_unavailable" -> "The download worker did not become ready. Check OFFGRID diagnostics."
            "reason=runtime_missing" -> "The runtime configuration or database is missing."
            "reason=identity_changed" -> "The active release identity could not be verified."
            else -> "Managed command failed (exit $exit)"
        }, reason = stdout.trim().takeIf { it == "reason=web_unhealthy" }?.substringAfter('='))
        else -> CommandReply(exit, stdout)
    }
}
/** Read-only probes wait briefly for each other. Mutations are never queued. */
class CommandGate {
    private val mutex = Mutex()
    suspend fun run(mutating: Boolean, block: suspend () -> CommandReply): CommandReply {
        if (mutating) {
            if (!mutex.tryLock()) return CommandReply(failure = "Another command is in progress. Check status and retry.")
            return try { block() } finally { mutex.unlock() }
        }
        return withTimeoutOrNull(30_000) { mutex.withLock { block() } }
            ?: CommandReply(failure = "Another command is still in progress. Check status and retry.")
    }
}
object TermuxIntegration {
    private val gate = CommandGate()
    // All accesses occur on the main thread, including the receiver.
    private data class Pending(val token: String, val result: CompletableDeferred<CommandReply>)
    private var pending: Pending? = null
    fun present(context: Context): Boolean = try {
        context.packageManager.getPackageInfo(TERMUX, 0)
        true
    } catch (_: PackageManager.NameNotFoundException) { false }

    fun installed(context: Context): Boolean = try {
        val pm = context.packageManager
        val cert = signer(context, TERMUX)
        val trusted = cert in supportedSigners ||
            (cert != null && BuildConfig.DEBUG && BuildConfig.ALLOW_TEST_TERMUX && cert == signer(context, context.packageName))
        val permission = pm.getPermissionInfo(RUN_PERMISSION, 0)
        val service = pm.resolveService(Intent().setClassName(TERMUX, "com.termux.app.RunCommandService"), 0)
        trusted && (permission.packageName == TERMUX ||
            (BuildConfig.DEBUG && BuildConfig.ALLOW_TEST_TERMUX && permission.packageName == "com.termux")) && service?.serviceInfo?.packageName == TERMUX &&
            service.serviceInfo.exported && service.serviceInfo.permission == RUN_PERMISSION
    } catch (_: PackageManager.NameNotFoundException) { false }

    fun version(context: Context): String? = try {
        context.packageManager.getPackageInfo(TERMUX, 0).versionName?.takeIf { it.matches(Regex("[a-zA-Z0-9.+_-]{1,40}")) }
    } catch (_: PackageManager.NameNotFoundException) { null }

    fun permitted(context: Context) = context.checkSelfPermission(RUN_PERMISSION) == PackageManager.PERMISSION_GRANTED

    suspend fun execute(activity: Context, command: Command, port: Int? = null, token: String? = null, value: String? = null): CommandReply =
        withContext(Dispatchers.Main.immediate) {
            val mutating = command in setOf(Command.INSTALL, Command.ENROLL, Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER, Command.COMPONENT_INSTALL, Command.COMPONENT_REPAIR, Command.START, Command.STOP, Command.RESTART)
            gate.run(mutating) { executeLocked(activity, command, port, token, value) }
        }

    private suspend fun executeLocked(activity: Context, command: Command, port: Int?, token: String?, value: String?): CommandReply = withContext(Dispatchers.Main.immediate) {
        if (command in setOf(Command.INSTALL, Command.ENROLL_CHECK, Command.ENROLL, Command.UPDATE_INSPECT, Command.UPDATE_STATUS, Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER, Command.COMPONENT_INSTALL, Command.COMPONENT_REPAIR) && (port == null || port !in 1024..65535 || token == null || !SetupPolicy.validToken(token)))
            return@withContext CommandReply(failure = "Invalid installation transport")
        if (pending != null) return@withContext CommandReply(failure = "Another command is in progress")
        if (!installed(activity)) return@withContext CommandReply(failure = "Supported Termux not found")
        if (!permitted(activity)) return@withContext CommandReply(failure = "Run Command permission required")
        val script = try {
            activity.assets.open(when (command) {
                Command.CONNECT -> "connection.sh"
                Command.PROBE -> "probe.sh"
                Command.SETUP_PROBE -> "setup-probe.sh"
                Command.COMPONENT_PROBE, Command.COMPONENT_INSTALL, Command.COMPONENT_REPAIR -> "components.sh"
                Command.INSTALL -> "setup-install.sh"
                Command.ENROLL_CHECK, Command.ENROLL -> "enroll.sh"
                Command.UPDATE_INSPECT, Command.UPDATE_STATUS, Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER -> "update.sh"
                else -> "control.sh"
            }).bufferedReader().use { it.readText() }
        } catch (_: Exception) { return@withContext CommandReply(failure = "Command adapter unavailable") }
        val commandScript = if (command in setOf(Command.ENROLL_CHECK, Command.ENROLL, Command.UPDATE_INSPECT, Command.UPDATE_STATUS,
            Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER)) {
            val encoded = try {
                android.util.Base64.encodeToString(activity.assets.open("unified-tools.pyz").use { it.readBytes() }, android.util.Base64.NO_WRAP)
            } catch (_: Exception) { return@withContext CommandReply(failure = "Enrollment tools unavailable") }
            "OFFGRID_TOOLS='$encoded'\n" + script
        } else script
        val callbackToken = UUID.randomUUID().toString()
        val callback = Intent(activity, CommandResultReceiver::class.java)
            .setAction("com.glowview.offgrid.COMMAND_RESULT")
            .setData(Uri.parse("offgrid-result://command/$callbackToken"))
        val flags = PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_CANCEL_CURRENT or
            (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
        val result = PendingIntent.getBroadcast(activity, 0, callback, flags)
        val deferred = CompletableDeferred<CommandReply>()
        pending = Pending(callbackToken, deferred)
        val intent = Intent("com.termux.RUN_COMMAND")
            .setClassName(TERMUX, "com.termux.app.RunCommandService")
            .putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            .putExtra("com.termux.RUN_COMMAND_ARGUMENTS",
                when (command) {
                    Command.INSTALL -> arrayOf("-c", script, "offgrid-setup", port.toString(), token!!,
                        SetupPolicy.version, SetupPolicy.revision, SetupPolicy.sha256, SetupPolicy.bytes.toString())
                    Command.ENROLL_CHECK, Command.ENROLL -> arrayOf("-c", commandScript, "offgrid-enrollment", port.toString(), token!!, command.argument!!)
                    Command.UPDATE_INSPECT, Command.UPDATE_STATUS, Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER ->
                        arrayOf("-c", commandScript, "offgrid-update", port.toString(), token!!, command.argument!!, value ?: "")
                    Command.COMPONENT_INSTALL, Command.COMPONENT_REPAIR -> arrayOf("-c", script, "offgrid-components", command.argument!!, port.toString(), token!!)
                    else -> if (command.argument == null) arrayOf("-c", script) else arrayOf("-c", script, "offgrid-companion", command.argument)
                })
            .putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
            .putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", result)
        val started = SystemClock.elapsedRealtime()
        try {
            activity.startForegroundService(intent)
            val reply = awaitReply(deferred, command.timeoutMs)
            if (BuildConfig.DEBUG) Log.i("OffgridLifecycle",
                "command=${command.name} elapsedMs=${SystemClock.elapsedRealtime() - started} exit=${reply.exit} success=${reply.success} failure=${reply.failure ?: "none"}")
            reply.copy(elapsedMs = SystemClock.elapsedRealtime() - started)
        } catch (_: Exception) {
            CommandReply(failure = "Termux command service unavailable")
        } finally {
            result.cancel()
            if (pending?.token == callbackToken) pending = null
        }
    }

    fun receive(intent: Intent) {
        val token = intent.data?.lastPathSegment
        val current = pending ?: return
        if (intent.action != "com.glowview.offgrid.COMMAND_RESULT" || intent.data?.scheme != "offgrid-result" ||
            intent.data?.host != "command" || token != current.token) return
        val bundle = try { intent.getBundleExtra("result") } catch (_: Exception) { null }
        val exit = bundle?.takeIf { it.containsKey("exitCode") }?.getInt("exitCode")
        val err = bundle?.takeIf { it.containsKey("err") }?.getInt("err")
        if (BuildConfig.DEBUG) Log.i("OffgridLifecycle", "callback exit=$exit err=$err")
        current.result.complete(ReplyDecoder.decode(exit, err, bundle?.getString("stdout").orEmpty(), bundle?.getString("errmsg")))
    }
}
class CommandResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = TermuxIntegration.receive(intent)
}

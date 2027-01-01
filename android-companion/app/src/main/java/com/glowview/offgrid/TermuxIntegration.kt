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
import kotlinx.coroutines.CancellationException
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
    UPDATE_INSPECT("inspect-package", 900_000), UPDATE_STATUS("status", 20_000),
    UPDATE_PREPARE("prepare", 1_800_000), UPDATE_ACTIVATE("activate", 900_000), UPDATE_RECOVER("recover", 900_000), COMPONENT_PROBE("probe", 30_000), COMPONENT_INSTALL("install", 900_000), COMPONENT_REPAIR("repair", 660_000), INSTALL(null, 1_800_000), START("start", 180_000), STOP("stop", 180_000), RESTART("restart", 180_000),
    MAINTENANCE_STATE("status", 20_000), MAINTENANCE_ACK("ack", 20_000), MAINTENANCE_CANCEL("cancel", 20_000);

    val tracked get() = this in setOf(ENROLL_CHECK, ENROLL, UPDATE_INSPECT, UPDATE_PREPARE, UPDATE_ACTIVATE, UPDATE_RECOVER)
    val journalControl get() = this in setOf(MAINTENANCE_STATE, MAINTENANCE_ACK, MAINTENANCE_CANCEL)
    val readOnlyMaintenance get() = this in setOf(ENROLL_CHECK, UPDATE_INSPECT)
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
/** Bound queue waiting independently of the operation's own execution deadline. */
class CommandGate(private val queueTimeoutMs: Long = 30_000) {
    private val mutex = Mutex()
    suspend fun run(mutating: Boolean, block: suspend () -> CommandReply): CommandReply {
        var acquired = false
        try {
            val ready = if (mutating) mutex.tryLock().also { acquired = it }
                else withTimeoutOrNull(queueTimeoutMs) { mutex.lock(); acquired = true; true } ?: false
            if (!ready) return CommandReply(failure = "Another command is in progress. Check maintenance status.")
            return block()
        } finally { if (acquired) mutex.unlock() }
    }
}

object TermuxIntegration {
    private val gate = CommandGate()
    private val maintenanceGate = CommandGate()
    // All accesses occur on the main thread, including the receiver.
    private val pending = mutableMapOf<String, CompletableDeferred<CommandReply>>()
    private val operationCallbacks = mutableMapOf<String, CompletableDeferred<CommandReply>>()

    /** Only release a missing callback after the authenticated journal reports completion. */
    fun releaseCompletedCallback(id: String) {
        operationCallbacks[id]?.complete(CommandReply(failure = "Termux finished without a callback. Review the recorded result."))
    }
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
            when {
                command.journalControl -> executeLocked(activity, command, port, token, value)
                command.tracked -> maintenanceGate.run(true) { executeLocked(activity, command, port, token, value) }
                else -> gate.run(mutating) { executeLocked(activity, command, port, token, value) }
            }
        }

    private suspend fun executeLocked(activity: Context, command: Command, port: Int?, token: String?, value: String?): CommandReply = withContext(Dispatchers.Main.immediate) {
        if (command in setOf(Command.INSTALL, Command.ENROLL_CHECK, Command.ENROLL, Command.UPDATE_INSPECT, Command.UPDATE_STATUS, Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER, Command.COMPONENT_INSTALL, Command.COMPONENT_REPAIR) && (port == null || port !in 1024..65535 || token == null || !SetupPolicy.validToken(token)))
            return@withContext CommandReply(failure = "Invalid installation transport")
        val installer = if (command == Command.INSTALL) VerifiedInstaller.parse(value)
            ?: return@withContext CommandReply(failure = "Invalid verified installer") else null
        if (command.journalControl && (value == null || !value.matches(Regex("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}"))))
            return@withContext CommandReply(failure = "Invalid maintenance identity")
        if (command in setOf(Command.INSTALL, Command.START, Command.STOP, Command.RESTART,
                Command.COMPONENT_INSTALL, Command.COMPONENT_REPAIR) && MaintenanceOperationStore.load(activity) != null)
            return@withContext CommandReply(failure = "Review the previous maintenance operation before continuing.")
        if (command.tracked && MaintenanceOperationStore.load(activity) != null)
            return@withContext CommandReply(failure = "Review the previous maintenance operation before continuing.")
        if (!installed(activity)) return@withContext CommandReply(failure = "Supported Termux not found")
        if (!permitted(activity)) return@withContext CommandReply(failure = "Run Command permission required")
        val script = try {
            activity.assets.open(when (command) {
                Command.MAINTENANCE_STATE, Command.MAINTENANCE_ACK, Command.MAINTENANCE_CANCEL -> "maintenance_runner.py"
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
        pending[callbackToken] = deferred
        val operation = if (command.tracked) MaintenanceOperationStore.begin(activity, command) else null
        if (command.tracked && operation == null) {
            pending.remove(callbackToken)
            result.cancel()
            return@withContext CommandReply(failure = "Cannot record maintenance operation. Check its status.")
        }
        if (operation != null) operationCallbacks[operation.id] = deferred
        val runner = if (command.tracked || command.journalControl) {
            val source = if (command.journalControl) script else activity.assets.open("maintenance_runner.py").bufferedReader().use { it.readText() }
            val encoded = android.util.Base64.encodeToString(source.toByteArray(), android.util.Base64.NO_WRAP)
            """exec python -c 'exec(__import__("base64").b64decode("$encoded"))' "${'$'}@""""
        } else ""
        val rawArguments = when (command) {
            Command.INSTALL -> arrayOf("-c", script, "offgrid-setup", port.toString(), token!!,
                installer!!.version, installer.revision, installer.sha256, installer.bytes.toString())
            Command.ENROLL_CHECK, Command.ENROLL -> arrayOf("-c", commandScript, "offgrid-enrollment", port.toString(), token!!, command.argument!!)
            Command.UPDATE_INSPECT, Command.UPDATE_STATUS, Command.UPDATE_PREPARE, Command.UPDATE_ACTIVATE, Command.UPDATE_RECOVER ->
                arrayOf("-c", commandScript, "offgrid-update", port.toString(), token!!, command.argument!!, value ?: "")
            Command.COMPONENT_INSTALL, Command.COMPONENT_REPAIR -> arrayOf("-c", script, "offgrid-components", command.argument!!, port.toString(), token!!)
            else -> if (command.argument == null) arrayOf("-c", script) else arrayOf("-c", script, "offgrid-companion", command.argument)
        }
        val arguments = when {
            command.journalControl -> arrayOf("-c", runner, "offgrid-maintenance", command.argument!!, value!!)
            operation != null -> arrayOf("-c", runner, "offgrid-maintenance", "run", operation.id, command.name,
                (command.timeoutMs / 1000).toString(), rawArguments[1], rawArguments[2], *rawArguments.drop(3).toTypedArray())
            else -> rawArguments
        }
        val intent = Intent("com.termux.RUN_COMMAND")
            .setClassName(TERMUX, "com.termux.app.RunCommandService")
            .putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash")
            .putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arguments)
            .putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
            .putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", result)
        val started = SystemClock.elapsedRealtime()
        try {
            activity.startForegroundService(intent)
            val reply = awaitReply(deferred, command.timeoutMs + if (command.readOnlyMaintenance) 15_000 else 0)
            if (operation != null && reply.success) MaintenanceOperationStore.clear(activity, operation.id)
            if (BuildConfig.DEBUG) Log.i("OffgridLifecycle",
                "command=${command.name} elapsedMs=${SystemClock.elapsedRealtime() - started} exit=${reply.exit} success=${reply.success} failure=${reply.failure ?: "none"}")
            reply.copy(elapsedMs = SystemClock.elapsedRealtime() - started)
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            CommandReply(failure = "Termux command service unavailable. Review maintenance status before retrying.")
        } finally {
            result.cancel()
            pending.remove(callbackToken)
            if (operation != null) {
                operationCallbacks.remove(operation.id)
                MaintenanceOperationStore.detached(operation.id)
            }
        }
    }

    fun receive(intent: Intent) {
        val token = intent.data?.lastPathSegment ?: return
        val current = pending[token] ?: return
        if (intent.action != "com.glowview.offgrid.COMMAND_RESULT" || intent.data?.scheme != "offgrid-result" ||
            intent.data?.host != "command") return
        val bundle = try { intent.getBundleExtra("result") } catch (_: Exception) { null }
        val exit = bundle?.takeIf { it.containsKey("exitCode") }?.getInt("exitCode")
        val err = bundle?.takeIf { it.containsKey("err") }?.getInt("err")
        if (BuildConfig.DEBUG) Log.i("OffgridLifecycle", "callback exit=$exit err=$err")
        current.complete(ReplyDecoder.decode(exit, err, bundle?.getString("stdout").orEmpty(), bundle?.getString("errmsg")))
    }
}
class CommandResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = TermuxIntegration.receive(intent)
}

package com.glowview.offgrid

import android.content.Context
import android.util.Log
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL

enum class ServerPhase {
    CHECKING, RUNNING, STOPPED, INCOMPLETE, STARTING, STOPPING, RESTARTING, UNREACHABLE,
    PERMISSION_REQUIRED, TERMUX_UNAVAILABLE, NOT_INSTALLED, UNKNOWN
}

data class ServerState(
    val phase: ServerPhase = ServerPhase.CHECKING,
    val health: Boolean? = null,
    val probe: ProbeResult = ProbeResult(),
    val message: String = "Checking local service",
    val working: Boolean = false
)

object ServerRules {
    fun classify(health: Boolean?, probe: ProbeResult): ServerPhase {
        if (probe.state == "launcher_missing") return ServerPhase.NOT_INSTALLED
        if (!probe.installed || probe.operation != "idle") return ServerPhase.UNKNOWN
        return when {
            probe.managed == "running" && health == true -> ServerPhase.RUNNING
            probe.managed == "running" && health == false -> ServerPhase.UNREACHABLE
            probe.managed == "stopped" && health == false -> ServerPhase.STOPPED
            probe.managed == "partial" && probe.controlVerified && probe.webIdentity != null && health == true -> ServerPhase.INCOMPLETE
            else -> ServerPhase.UNKNOWN
        }
    }
    // A callback is a receipt, while the probe and HTTP check establish state.
    fun reconciled(command: Command, before: ProbeResult, after: ServerState): Boolean {
        val probe = after.probe
        if (!probe.controlVerified || probe.revision == null || probe.revision != before.revision ||
            !probe.installed || probe.operation != "idle") return false
        return when (command) {
            Command.START -> after.phase == ServerPhase.RUNNING
            Command.STOP -> after.phase == ServerPhase.STOPPED
            Command.RESTART -> after.phase == ServerPhase.RUNNING && before.webIdentity != null &&
                probe.webIdentity != null && before.webIdentity != probe.webIdentity
            else -> false
        }
    }
    fun canResume(command: Command, reply: CommandReply, before: ProbeResult, after: ServerState): Boolean =
        command == Command.START && reply.reason == "web_unhealthy" &&
            after.phase == ServerPhase.INCOMPLETE && after.health == true &&
            after.probe.installed && after.probe.controlVerified && after.probe.operation == "idle" &&
            after.probe.revision != null && after.probe.revision == before.revision &&
            after.probe.webIdentity != null

    fun permits(phase: ServerPhase, command: Command, revision: String?, controlVerified: Boolean): Boolean {
        if (!controlVerified || revision == null || !Regex("[a-f0-9]{40}").matches(revision)) return false
        return when (command) {
            Command.START -> phase == ServerPhase.STOPPED || phase == ServerPhase.INCOMPLETE
            Command.STOP, Command.RESTART -> phase == ServerPhase.RUNNING || phase == ServerPhase.UNREACHABLE
            else -> false
        }
    }
    fun completed(reply: CommandReply, command: Command): Boolean =
        reply.success && reply.stdout.trim() == "operation=${command.argument}\nresult=completed"
}

fun localHealth(): Boolean {
    var connection: HttpURLConnection? = null
    return try {
        connection = URL(LocalNavigation.HOME + "api/health").openConnection(Proxy.NO_PROXY) as HttpURLConnection
        connection.connectTimeout = 2500
        connection.readTimeout = 2500
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        if (connection.responseCode != 200) false else {
            val body = connection.inputStream.bufferedReader().use {
                val buffer = CharArray(1025)
                val count = it.read(buffer)
                if (count < 0 || count > 1024) "" else String(buffer, 0, count)
            }
            JSONObject(body).optString("status") == "ok"
        }
    } catch (_: Exception) { false } finally { connection?.disconnect() }
}

/** Application-scoped coordination. Native supervisor and adapter locks remain authoritative. */
object ServerController {
    val state = MutableStateFlow(ServerState())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var job: Job? = null

    fun refresh(context: Context) {
        if (job?.isActive == true) return
        val app = context.applicationContext
        job = scope.launch {
            state.value = state.value.copy(phase = ServerPhase.CHECKING, working = true, message = "Checking local service")
            state.value = inspect(app)
        }
    }

    private suspend fun inspect(context: Context): ServerState {
        val health = withContext(Dispatchers.IO) { localHealth() }
        val phase = when {
            !TermuxIntegration.installed(context) -> ServerPhase.TERMUX_UNAVAILABLE
            !TermuxIntegration.permitted(context) -> ServerPhase.PERMISSION_REQUIRED
            else -> null
        }
        if (phase != null) {
            return ServerState(phase, health, message = if (health) "Local web server is available" else "Command access is unavailable")
        }
        val reply = TermuxIntegration.execute(context, Command.PROBE)
        val probe = if (reply.success) ProbeParser.parse(reply.stdout) else ProbeResult()
        val currentHealth = withContext(Dispatchers.IO) { localHealth() }
        val classified = ServerRules.classify(currentHealth, probe)
        if (BuildConfig.DEBUG) Log.i("OffgridLifecycle",
            "inspection phase=${classified.name} health=$currentHealth installed=${probe.installed} control=${probe.controlVerified} revision=${probe.revision} managed=${probe.managed} operation=${probe.operation}")
        val message = reply.failure ?: if (probe.state == "identity_unknown")
            "OFFGRID is reachable, but its managed launcher identity could not be verified. Check the installed Companion version."
        else when (classified) {
            ServerPhase.RUNNING -> "Managed server and local health verified"
            ServerPhase.STOPPED -> "No managed processes or local health response"
            ServerPhase.INCOMPLETE -> "Web and Redis are verified. Start can finish the remaining services."
            ServerPhase.UNREACHABLE -> "Managed processes exist, but HTTP health is unavailable"
            ServerPhase.NOT_INSTALLED -> "Supported OFFGRID launcher not found"
            else -> "Managed state could not be verified"
        }
        val controlMessage = if (probe.installed && !ServerRules.permits(ServerPhase.STOPPED, Command.START, probe.revision, probe.controlVerified))
            "$message. Native controls are unavailable for this release." else message
        return ServerState(classified, currentHealth, probe, controlMessage)
    }

    fun operate(context: Context, command: Command) {
        if (job?.isActive == true || !ServerRules.permits(state.value.phase, command, state.value.probe.revision, state.value.probe.controlVerified)) return
        val app = context.applicationContext
        if (!TermuxIntegration.installed(app) || !TermuxIntegration.permitted(app)) { refresh(app); return }
        val previous = state.value
        val phase = when (command) {
            Command.START -> ServerPhase.STARTING
            Command.STOP -> ServerPhase.STOPPING
            Command.RESTART -> ServerPhase.RESTARTING
            else -> return
        }
        MaintenanceStore.record(app, when (command) {
            Command.START -> MaintenanceEvent.START_REQUEST
            Command.STOP -> MaintenanceEvent.STOP_REQUEST
            else -> MaintenanceEvent.RESTART_REQUEST
        })
        job = scope.launch {
            state.value = previous.copy(phase = phase, working = true, message = "Waiting for managed ${command.argument}")
            var reply = TermuxIntegration.execute(app, command)
            var receipt = ServerRules.completed(reply, command)
            var resumed = false
            state.value = state.value.copy(message = "Checking managed state and local health")
            // Reconcile even a failed or missing receipt. The native lock and a
            // fresh identity probe prevent a second operation while one runs.
            var deadline = android.os.SystemClock.elapsedRealtime() + 30_000
            var observed: ServerState? = null
            var confirmed = false
            do {
                observed = inspect(app)
                confirmed = ServerRules.reconciled(command, previous.probe, observed)
                if (confirmed) break
                // The supervisor can finish its web readiness window before
                // HTTP responds. Resume only after that command has exited,
                // the same web process is verified healthy, and the lock is idle.
                if (!resumed && ServerRules.canResume(command, reply, previous.probe, observed)) {
                    resumed = true
                    if (BuildConfig.DEBUG) Log.i("OffgridLifecycle", "resuming verified incomplete startup")
                    reply = TermuxIntegration.execute(app, command)
                    receipt = ServerRules.completed(reply, command)
                    deadline = android.os.SystemClock.elapsedRealtime() + 30_000
                    continue
                }
                val stableFailure = !receipt && observed.probe.operation == "idle" &&
                    observed.phase in setOf(ServerPhase.STOPPED, ServerPhase.RUNNING, ServerPhase.UNREACHABLE)
                if (stableFailure || android.os.SystemClock.elapsedRealtime() >= deadline) break
                delay(1000)
            } while (android.os.SystemClock.elapsedRealtime() < deadline)
            val final = observed ?: ServerState()
            if (confirmed) {
                MaintenanceStore.record(app, when (command) {
                    Command.START -> MaintenanceEvent.START_COMPLETE
                    Command.STOP -> MaintenanceEvent.STOP_COMPLETE
                    else -> MaintenanceEvent.RESTART_COMPLETE
                })
                state.value = if (receipt) final else final.copy(
                    message = "Managed state verified. The command receipt was unavailable or unsuccessful.")
            } else {
                MaintenanceStore.record(app, MaintenanceEvent.CONTROL_FAILED)
                val detail = reply.failure ?: "The requested state could not be verified."
                state.value = final.copy(message = "$detail ${final.message} Refresh status before retrying.")
            }
        }
    }
}

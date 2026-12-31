package com.glowview.offgrid

import android.content.Context
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL

enum class ServerPhase {
    CHECKING, RUNNING, STOPPED, STARTING, STOPPING, RESTARTING, UNREACHABLE,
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
            else -> ServerPhase.UNKNOWN
        }
    }
    fun permits(phase: ServerPhase, command: Command, revision: String?, controlVerified: Boolean): Boolean {
        if (!controlVerified || revision == null || !Regex("[a-f0-9]{40}").matches(revision)) return false
        return when (command) {
            Command.START -> phase == ServerPhase.STOPPED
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
            inspect(app)
        }
    }

    private suspend fun inspect(context: Context) {
        val health = withContext(Dispatchers.IO) { localHealth() }
        val phase = when {
            !TermuxIntegration.installed(context) -> ServerPhase.TERMUX_UNAVAILABLE
            !TermuxIntegration.permitted(context) -> ServerPhase.PERMISSION_REQUIRED
            else -> null
        }
        if (phase != null) {
            state.value = ServerState(phase, health, message = if (health) "Local web server is available" else "Command access is unavailable")
            return
        }
        val reply = TermuxIntegration.execute(context, Command.PROBE)
        val probe = if (reply.success) ProbeParser.parse(reply.stdout) else ProbeResult()
        val classified = ServerRules.classify(health, probe)
        val message = reply.failure ?: if (probe.state == "identity_unknown")
            "OFFGRID is reachable, but its managed launcher identity could not be verified. Check the installed Companion version."
        else when (classified) {
            ServerPhase.RUNNING -> "Managed server and local health verified"
            ServerPhase.STOPPED -> "No managed processes or local health response"
            ServerPhase.UNREACHABLE -> "Managed processes exist, but HTTP health is unavailable"
            ServerPhase.NOT_INSTALLED -> "Supported OFFGRID launcher not found"
            else -> "Managed state could not be verified"
        }
        val controlMessage = if (probe.installed && !ServerRules.permits(ServerPhase.STOPPED, Command.START, probe.revision, probe.controlVerified))
            "$message. Native controls are unavailable for this release." else message
        state.value = ServerState(classified, health, probe, controlMessage)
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
            val reply = TermuxIntegration.execute(app, command)
            if (!ServerRules.completed(reply, command)) {
                MaintenanceStore.record(app, MaintenanceEvent.CONTROL_FAILED)
                state.value = ServerState(ServerPhase.UNKNOWN, message = reply.failure ?: "Unrecognized command result. Refresh status.")
                return@launch
            }
            state.value = state.value.copy(message = "Command completed; checking readiness")
            val expectedHealth = command != Command.STOP
            var matched = false
            // Bounded HTTP checks never retry a lifecycle command.
            repeat(30) {
                if (!matched) {
                    matched = withContext(Dispatchers.IO) { localHealth() } == expectedHealth
                    if (!matched) delay(1000)
                }
            }
            if (!matched) {
                MaintenanceStore.record(app, MaintenanceEvent.CONTROL_FAILED)
                state.value = ServerState(ServerPhase.UNKNOWN, message = "Readiness was not confirmed. Refresh status.")
                return@launch
            }
            inspect(app)
            val expected = if (command == Command.STOP) ServerPhase.STOPPED else ServerPhase.RUNNING
            if (state.value.phase == expected) {
                MaintenanceStore.record(app, when (command) {
                    Command.START -> MaintenanceEvent.START_COMPLETE
                    Command.STOP -> MaintenanceEvent.STOP_COMPLETE
                    else -> MaintenanceEvent.RESTART_COMPLETE
                })
            } else {
                MaintenanceStore.record(app, MaintenanceEvent.CONTROL_FAILED)
                state.value = state.value.copy(message = "Command completed; final state is unconfirmed. ${state.value.message}")
            }
        }
    }
}

package com.glowview.offgrid

import android.content.Context
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import java.io.Closeable

data class SetupState(val checking: Boolean = false, val installing: Boolean = false,
    val complete: Boolean = false, val attention: Boolean = false,
    val probe: SetupProbe? = null, val components: ComponentReport? = null, val componentInstalling: Boolean = false, val stage: String = "", val message: String = "")

/** Never retries installation. A process death leaves a durable attention marker. */
object SetupCoordinator {
    val state = MutableStateFlow(SetupState())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var job: Job? = null
    private fun prefs(c: Context) = c.getSharedPreferences("guided-setup", Context.MODE_PRIVATE)
    fun pending(c: Context) = prefs(c).getBoolean("installPending", false)
    fun check(c: Context) {
        if (job?.isActive == true) return
        val app = c.applicationContext
        job = scope.launch {
            val previousMessage = state.value.message
            state.value = SetupState(checking = true, attention = pending(app), message = previousMessage)
            ServerController.state.first { !it.working }
            if (!TermuxIntegration.installed(app) || !TermuxIntegration.permitted(app) ||
                !SetupPolicy.termuxVersionSupported(TermuxIntegration.version(app))) {
                state.value = SetupState(attention = pending(app), message = "Set up supported Termux and command permission first.")
                return@launch
            }
            val reply = TermuxIntegration.execute(app, Command.SETUP_PROBE)
            val probe = if (reply.success) SetupProbe.parse(reply.stdout) else null
            val componentsReply = if (probe != null) TermuxIntegration.execute(app, Command.COMPONENT_PROBE) else null
            val components = componentsReply?.takeIf { it.success }?.let { ComponentReport.parse(it.stdout) }
            state.value = SetupState(probe = probe, components = components, attention = pending(app),
                message = reply.failure ?: componentsReply?.failure ?: if (probe == null) "Could not verify Termux." else previousMessage)
        }
    }
    fun installComponents(c: Context, repair: Boolean = false) {
        val report = state.value.components
        if (job?.isActive == true) return
        if (pending(c) || (if (repair) report?.canRepair else report?.canInstall) != true ||
            state.value.probe?.conflict != false) {
            state.value = state.value.copy(message = "Setup conditions changed. Check required components again.")
            return
        }
        val app = c.applicationContext
        job = scope.launch {
            val old = state.value
            state.value = old.copy(componentInstalling = true, stage = "components-checking", message = "")
            ServerController.state.first { !it.working }
            val transport = SetupTransport(null) { stage ->
                if (stage.startsWith("components-")) state.value = state.value.copy(stage = stage)
            }
            val reply = try {
                TermuxIntegration.execute(app, if (repair) Command.COMPONENT_REPAIR else Command.COMPONENT_INSTALL, transport.port, transport.token)
            } finally { transport.close() }
            // Keep the guide out of composition until all verification replies arrive.
            state.value = old.copy(componentInstalling = true, checking = true, stage = "components-verifying")
            val verification = TermuxIntegration.execute(app, Command.COMPONENT_PROBE)
            val components = verification.takeIf { it.success }?.let { ComponentReport.parse(it.stdout) }
            val fresh = TermuxIntegration.execute(app, Command.SETUP_PROBE)
            val probe = fresh.takeIf { it.success }?.let { SetupProbe.parse(it.stdout) }
            state.value = SetupState(probe = probe, components = components, attention = pending(app),
                message = if (reply.success && repair && components?.audit == PackageAudit.CLEAN) "Termux configuration is repaired. Continue with required components."
                else if (reply.success && components?.ready == true) "Required components are ready."
                else if (reply.exit == null && reply.failure != null) reply.failure
                else ComponentReport.failure(reply.exit))
        }
    }
    fun install(c: Context, arm64: Boolean) {
        if (job?.isActive == true) {
            state.value = state.value.copy(message = "A setup check is already running. Wait for it to finish.")
            return
        }
        if (pending(c) || ServerController.state.value.health == true) {
            state.value = state.value.copy(message = "An installation is active or needs attention. Setup will not replace it.")
            return
        }
        val app = c.applicationContext
        val probe = state.value.probe
        val selection = SetupTransfer.verifiedFile(app)
        if (probe == null || selection == null || !SetupProbe.canInstall(probe, true, arm64) ||
            state.value.components?.ready != true) {
            state.value = state.value.copy(message = "Setup prerequisites changed. Check required components and select the verified installer again.")
            return
        }
        job = scope.launch {
            state.value = SetupState(checking = true, stage = "Checking prerequisites")
            val fresh = TermuxIntegration.execute(app, Command.SETUP_PROBE)
            val checked = if (fresh.success) SetupProbe.parse(fresh.stdout) else null
            val componentReply = TermuxIntegration.execute(app, Command.COMPONENT_PROBE)
            val components = componentReply.takeIf { it.success }?.let { ComponentReport.parse(it.stdout) }
            if (components?.ready != true || checked == null || !SetupProbe.canInstall(checked, true, arm64) ||
                withContext(Dispatchers.IO) { localHealth() }) {
                state.value = SetupState(probe = checked, components = components, message = "An existing installation or unmet prerequisite prevents setup.")
                return@launch
            }
            if (!prefs(app).edit().putBoolean("installPending", true).commit()) {
                state.value = SetupState(attention = true, message = "Could not record the setup operation.")
                return@launch
            }
            var transport: SetupTransport? = null
            try {
                transport = SetupTransport(selection.first, selection.second.bytes) { stage ->
                    state.value = state.value.copy(stage = stage)
                }
                state.value = SetupState(installing = true, stage = "checking")
                val reply = TermuxIntegration.execute(app, Command.INSTALL, transport.port, transport.token, selection.second.wire())
                val healthy = reply.success && reply.stdout.trim() == "setup=complete" &&
                    withContext(Dispatchers.IO) { localHealth() }
                if (healthy) {
                    prefs(app).edit().putBoolean("installPending", false).commit()
                    state.value = SetupState(complete = true, stage = "complete")
                    ServerController.refresh(app)
                } else if (reply.exit == 44) {
                    // The adapter only returns 44 after removing its own pre-install
                    // staging, before invoking the managed installer.
                    prefs(app).edit().putBoolean("installPending", false).commit()
                    state.value = SetupState(probe = checked, components = components, message = "Preparation failed before installation started. Check the connection and installer, then retry.")
                } else {
                    // A timeout or failed command can leave an incomplete installation.
                    state.value = SetupState(attention = true, message =
                        reply.failure ?: "Setup did not finish. Inspect the Termux installation before taking further action.")
                }
            } catch (_: Exception) {
                state.value = SetupState(attention = true, message = "Setup outcome is unknown. Check Termux before continuing.")
            } finally { transport?.close() }
        }
    }
}

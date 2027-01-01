package com.glowview.offgrid

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import java.util.UUID

data class PendingMaintenance(val id: String, val command: Command)

/** The Termux journal is authoritative. This record survives Companion process death. */
object MaintenanceOperationStore {
    private const val PREFS = "maintenance_operation"
    val pending = MutableStateFlow<PendingMaintenance?>(null)
    val inFlight = MutableStateFlow<String?>(null)
    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Synchronized fun load(c: Context): PendingMaintenance? {
        val p = prefs(c)
        val id = p.getString("id", null)
        val command = Command.entries.find { it.name == p.getString("command", null) && it.tracked }
        val value = if (id != null && runCatching { UUID.fromString(id).toString() == id }.getOrDefault(false) && command != null)
            PendingMaintenance(id, command) else null
        pending.value = value
        return value
    }

    @Synchronized fun begin(c: Context, command: Command): PendingMaintenance? {
        if (load(c) != null) return null
        val value = PendingMaintenance(UUID.randomUUID().toString(), command)
        if (!prefs(c).edit().putString("id", value.id).putString("command", command.name).commit()) return null
        pending.value = value
        inFlight.value = value.id
        return value
    }

    fun detached(id: String) {
        if (inFlight.value == id) inFlight.value = null
    }

    @Synchronized fun clear(c: Context, id: String) {
        if (prefs(c).getString("id", null) != id) return
        if (prefs(c).edit().clear().commit()) {
            pending.value = null
            detached(id)
        }
    }
}

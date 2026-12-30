package com.glowview.offgrid

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class MaintenanceSnapshot(
    val updateState: String = "Unknown", val checkpoint: String = "Unknown",
    val backupState: String = "Unavailable or authentication required",
    val lastBackup: String? = null, val verification: String? = null,
    val destinations: Int? = null, val archives: Int? = null,
    val backupEvent: MaintenanceEvent? = null, val eventKey: String? = null, val updateKey: String? = null,
    val operation: String? = null
)

private val phases = setOf("validated", "extracting", "staged", "prepared", "preparing", "queued", "running",
    "quiescing", "checkpointing", "checkpoint-verified", "migrating", "migrated", "activated", "activating",
    "starting", "health-checking", "complete", "failed-preparation", "cancelled", "recovery-required", "recovered")

fun parseMaintenance(updatePage: String?, backupBody: String?): MaintenanceSnapshot {
    val updates = updatePage?.let { runCatching { JSONObject(it) }.getOrNull() }
    val tx = updates?.optJSONArray("transactions")?.optJSONObject(0)
    val phase = tx?.optString("phase")?.takeIf { it in phases }
    val state = when {
        phase != null -> phase
        updates?.optJSONArray("transactions")?.length() == 0 -> "No active transaction reported"
        else -> "Unknown"
    }
    // The status endpoint does not verify checkpoint integrity. Use the workspace for inspection.
    val checkpoint = if (tx != null) "Inspect checkpoint in update workspace" else "Unknown"
    val backup = backupBody?.let { runCatching { JSONObject(it) }.getOrNull() }
    val jobs = backup?.optJSONArray("operations")
    var last: String? = null
    var verification: String? = null
    var event: MaintenanceEvent? = null
    var eventKey: String? = null
    var operation: String? = null
    for (i in 0 until minOf(jobs?.length() ?: 0, 30)) {
        val job = jobs?.optJSONObject(i) ?: continue
        val action = job.optString("action")
        val status = job.optString("status")
        if (operation == null && action in setOf("create", "verify", "plan") &&
            status in setOf("running", "cancelling", "complete", "failed", "interrupted", "cancelled"))
            operation = "$action · $status"
        val date = job.optString("endedAt").takeIf { it.matches(Regex("[0-9T:Z.+-]{10,32}")) }
        if (action == "create" && status == "complete" && last == null) last = date ?: "Completed; time unknown"
        if (action == "verify" && verification == null && status in setOf("complete", "failed", "interrupted", "cancelled"))
            verification = status
        if (event == null && action in setOf("create", "verify", "plan") && status in setOf("complete", "failed", "interrupted")) {
            eventKey = job.optString("id").takeIf { it.matches(Regex("[a-f0-9-]{36}")) }
            event = if (status != "complete") MaintenanceEvent.BACKUP_FAILED else if (action == "create") MaintenanceEvent.BACKUP_COMPLETE else null
        }
    }
    return MaintenanceSnapshot(state, checkpoint, if (backup != null) "Available" else "Unavailable or authentication required",
        last, verification, backup?.optJSONArray("destinations")?.length(), backup?.optJSONArray("archives")?.length(), event, eventKey,
        tx?.optString("updateId")?.takeIf { it.matches(Regex("[a-f0-9-]{36}")) }, operation)
}

// Never infer an empty transaction or healthy workspace from an HTTP error.
fun maintenanceFailure(status: Int?, body: String? = null): String = when (status) {
    null -> "Unavailable (connection failed)"
    401, 403, 302, 303, 307, 308 -> "Authentication or permission required"
    503 -> {
        val reason = body?.let { runCatching { JSONObject(it).optString("error") }.getOrNull() }
        if (reason == "Runtime markers do not positively identify an update-isolated target." ||
            reason == "Legacy/source-based and unapproved runtimes cannot use browser updates.")
            "Unavailable (HTTP 503; browser updates restricted)"
        else "Unavailable (HTTP 503; capability may be disabled)"
    }
    else -> "Unavailable (HTTP $status)"
}

suspend fun maintenanceSnapshot(port: Int): MaintenanceSnapshot {
    // Only the existing loopback WebView session may be used. Never follow redirects.
    val cookie = if (port == 8080) withContext(Dispatchers.Main) {
        android.webkit.CookieManager.getInstance().getCookie("http://127.0.0.1:8080/")
    } else null
    return withContext(Dispatchers.IO) {
    val update = requestLocal(port, "/api/application-updates/status", cookie, readError = true)
    val backup = requestLocal(port, "/api/backup-management", cookie)
    val parsed = parseMaintenance(update?.takeIf { it.first == 200 }?.second, backup?.takeIf { it.first == 200 }?.second)
    parsed.copy(
        updateState = if (update?.first == 200) parsed.updateState else maintenanceFailure(update?.first, update?.second),
        backupState = if (backup?.first == 200) parsed.backupState else maintenanceFailure(backup?.first)
    )
    }
}

/** Explicit user-initiated metadata request. No package bytes or credentials are sent. */
suspend fun discoverMaintenance(revision: String?, version: String?): ReleaseCatalog = withContext(Dispatchers.IO) {
    var connection: HttpURLConnection? = null
    try {
        connection = URL("https://api.github.com/repos/grizgza/operation-offgrid/releases?per_page=50")
            .openConnection() as HttpURLConnection
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 8000
        connection.readTimeout = 12000
        connection.setRequestProperty("Accept", "application/vnd.github+json")
        connection.setRequestProperty("User-Agent", "Operation-OFFGRID-Companion")
        if (connection.responseCode != 200) error("Catalog unavailable")
        val text = connection.inputStream.bufferedReader().use { reader ->
            val out = StringBuilder()
            val buf = CharArray(4096)
            while (out.length <= 2_000_000) {
                val n = reader.read(buf)
                if (n < 0) break
                out.append(buf, 0, n)
            }
            require(out.length <= 2_000_000)
            out.toString()
        }
        MaintenanceCatalog.parse(text, revision, version, BuildConfig.VERSION_NAME)
    } finally { connection?.disconnect() }
}

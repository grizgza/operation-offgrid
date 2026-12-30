package com.glowview.offgrid

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

const val OPEN_MAINTENANCE = "com.glowview.offgrid.OPEN_MAINTENANCE"

enum class NoticeGroup(val title: String) {
    SERVER("Server health"), UPDATES("Updates and recovery"), BACKUPS("Backups"), STORAGE("Storage")
}

enum class MaintenanceEvent(val title: String, val group: NoticeGroup? = null) {
    START_REQUEST("Server start requested"), STOP_REQUEST("Server stop requested"),
    RESTART_REQUEST("Server restart requested"),
    START_COMPLETE("Server start confirmed", NoticeGroup.SERVER),
    STOP_COMPLETE("Server stop confirmed"), RESTART_COMPLETE("Server restart confirmed", NoticeGroup.SERVER),
    CONTROL_FAILED("Server operation not confirmed", NoticeGroup.SERVER),
    SERVER_UNAVAILABLE("Server became unavailable", NoticeGroup.SERVER),
    TEST_NOTICE("Maintenance test notification", NoticeGroup.SERVER),
    UPDATE_CHECK("Official release check"), UPDATE_AVAILABLE("Compatible update hint found", NoticeGroup.UPDATES),
    UPDATE_PREPARED("Update preparation recorded", NoticeGroup.UPDATES),
    RECOVERY_REQUIRED("Recovery requires attention", NoticeGroup.UPDATES),
    BACKUP_COMPLETE("Backup completion recorded", NoticeGroup.BACKUPS),
    BACKUP_FAILED("Backup operation failed", NoticeGroup.BACKUPS),
    STORAGE_LOW("Internal storage low", NoticeGroup.STORAGE),
    STORAGE_CRITICAL("Internal storage critical", NoticeGroup.STORAGE)
}

data class MaintenanceEntry(val event: MaintenanceEvent, val time: Long)

object MaintenanceStore {
    private fun prefs(c: Context) = c.getSharedPreferences("maintenance", Context.MODE_PRIVATE)
    fun enabled(c: Context, group: NoticeGroup) = prefs(c).getBoolean("notice_" + group.name, false)
    fun enable(c: Context, group: NoticeGroup, value: Boolean) {
        prefs(c).edit().putBoolean("notice_" + group.name, value).apply()
    }
    fun permitted(c: Context) = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun history(c: Context): List<MaintenanceEntry> = runCatching {
        val array = JSONArray(prefs(c).getString("history", "[]"))
        (0 until minOf(array.length(), 100)).mapNotNull { i ->
            val obj = array.optJSONObject(i) ?: return@mapNotNull null
            val event = MaintenanceEvent.entries.find { it.name == obj.optString("event") } ?: return@mapNotNull null
            MaintenanceEntry(event, obj.optLong("time"))
        }
    }.getOrDefault(emptyList())

    @Synchronized fun record(c: Context, event: MaintenanceEvent, onceKey: String? = null) {
        val p = prefs(c)
        if (onceKey != null && NoticePolicy.alreadyRecorded(p.getString("seen_" + onceKey, null), event.name)) return
        val array = JSONArray()
        array.put(JSONObject().put("event", event.name).put("time", System.currentTimeMillis()))
        history(c).take(99).forEach { array.put(JSONObject().put("event", it.event.name).put("time", it.time)) }
        val edit = p.edit().putString("history", array.toString())
        if (onceKey != null) edit.putString("seen_" + onceKey, event.name)
        edit.apply()
        val group = event.group ?: return
        if (!enabled(c, group) || !permitted(c)) return
        val manager = c.getSystemService(NotificationManager::class.java)
        if (!manager.areNotificationsEnabled()) return
        val channel = "offgrid_" + group.name.lowercase()
        manager.createNotificationChannel(NotificationChannel(channel, group.title, NotificationManager.IMPORTANCE_DEFAULT))
        val intent = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).setAction(OPEN_MAINTENANCE)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = Notification.Builder(c, channel)
            .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
            .setContentTitle("OFFGRID maintenance")
            .setContentText(event.title)
            .setVisibility(Notification.VISIBILITY_SECRET)
            .setContentIntent(intent).setAutoCancel(true).build()
        runCatching { manager.notify(event.ordinal + 5100, notification) }
    }

    fun storage(c: Context, bytes: Long) {
        val level = storageLevel(bytes)
        if (bytes < 0) return
        val p = prefs(c)
        val old = p.getString("storage_level", null)
        if (old == level.name) return
        p.edit().putString("storage_level", level.name).apply()
        when (level) {
            StorageLevel.LOW -> record(c, MaintenanceEvent.STORAGE_LOW)
            StorageLevel.CRITICAL -> record(c, MaintenanceEvent.STORAGE_CRITICAL)
            else -> Unit
        }
    }
}

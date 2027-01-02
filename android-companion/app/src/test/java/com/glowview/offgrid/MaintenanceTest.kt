package com.glowview.offgrid

import org.junit.Assert.*
import org.junit.Test

class MaintenanceTest {
    private val revision = "abcdef1234567890123456789012345678901234"
    private fun release(tag: String, asset: String, draft: Boolean = false, pre: Boolean = false) =
        """[{"tag_name":"$tag","draft":$draft,"prerelease":$pre,"body":"Notes","assets":[{"name":"$asset","size":1234}]}]"""
    private val managed = "offgrid-managed-abcdef1-to-1234567-v1.2.0.tar.gz"

    @Test fun readableNamesAreHintsAndLegacyNamesRemainDiscoverable() {
        val universal = "offgrid-server-v1.2.0-managed.tar.gz"
        val fallback = "offgrid-server-v1.0.0-to-v1.2.0-managed.tar.gz"
        fun selected(name: String) = MaintenanceCatalog.parse(
            release("v1.2.0", name), revision, "1.0.0", "0.5.0").server
        assertNotNull(selected(universal))
        assertNotNull(selected(fallback))
        assertNotNull(selected(managed))
        assertNull(selected("offgrid-server-v1.1.0-to-v1.2.0-managed.tar.gz"))
        assertNull(selected("offgrid-server-v1.3.0-managed.tar.gz"))
        assertNull(MaintenanceCatalog.parse(release("v1.2.0", universal), null, "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.parse(release("v1.2.0", universal, pre = true), revision, "1.0.0", "0.5.0").server)
    }

    @Test fun catalogRequiresStableNewerMatchingManagedSource() {
        assertNotNull(MaintenanceCatalog.parse(release("v1.2.0", managed), revision, "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.parse(release("v1.2.0", managed, pre = true), revision, "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.parse(release("v1.2.0", managed, draft = true), revision, "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.parse(release("v1.2.0", managed), "1234567", "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.parse(release("v1.0.0", managed), revision, "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.parse(release("v1.2.0", "offgrid-v1.2.0-android-arm64.tar.gz"), revision, "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.parse("not json", revision, "1.0.0", "0.5.0").server)
        assertNull(MaintenanceCatalog.installedVersion("0.0.0"))
        assertNull(MaintenanceCatalog.parse(release("v1.2.0", managed), revision, "0.0.0", "0.5.0").server)
    }
    @Test fun companionIsSeparateAndVersionComparisonIsNumeric() {
        val result = MaintenanceCatalog.parse(release("companion-v0.10.0", "offgrid-companion-v0.10.0.apk"), revision, "1.0.0", "0.5.0")
        assertEquals("0.10.0", result.companion?.version)
        assertNull(result.server)
        assertFalse(MaintenanceCatalog.newer("1.0.0-rc1", "0.9.0"))
    }
    @Test fun statusDoesNotTrustUnknownPhasesOrExposeRawOutput() {
        val update = """{"transactions":[{"updateId":"12345678-1234-1234-1234-123456789abc","phase":"recovery-required","secret":"hidden"}]}"""
        val backup = """{"destinations":[{}],"archives":[{},{}],"operations":[{"id":"12345678-1234-1234-1234-123456789abc","action":"create","status":"failed","message":"secret"},{"action":"verify","status":"complete"}]}"""
        val status = parseMaintenance(update, backup)
        assertEquals("recovery-required", status.updateState)
        assertEquals(MaintenanceEvent.BACKUP_FAILED, status.backupEvent)
        assertEquals("complete", status.verification)
        assertEquals(2, status.archives)
        assertFalse(status.toString().contains("secret"))
        assertEquals("Unknown", parseMaintenance("""{"transactions":[{"phase":"arbitrary"}]}""", null).updateState)
        assertEquals("Unknown", parseMaintenance(null, null).updateState)
    }
    @Test fun failuresDoNotImplySuccessfulOrEmptyTransactions() {
        assertTrue(maintenanceFailure(503).contains("503"))
        assertTrue(maintenanceFailure(503, """{"error":"Runtime markers do not positively identify an update-isolated target."}""").contains("restricted"))
        assertFalse(maintenanceFailure(503, """{"error":"private details"}""").contains("private"))
        assertTrue(maintenanceFailure(500).contains("500"))
        assertEquals("Authentication or permission required", maintenanceFailure(403))
        assertTrue(maintenanceFailure(null).contains("connection"))
    }
    @Test fun notificationPermissionAndDeduplication() {
        assertEquals(NoticeAction.REQUEST_PERMISSION, NoticePolicy.action(true, false, true))
        assertEquals(NoticeAction.ENABLE, NoticePolicy.action(true, true, true))
        assertEquals(NoticeAction.DISABLE, NoticePolicy.action(false, true, true))
        assertEquals(NoticeAction.DISABLE, NoticePolicy.action(true, false, false))
        assertTrue(NoticePolicy.alreadyRecorded("BACKUP_FAILED", "BACKUP_FAILED"))
        assertFalse(NoticePolicy.alreadyRecorded("BACKUP_FAILED", "BACKUP_COMPLETE"))
    }
    @Test fun storageThresholdsAreBinaryAndFailClosedForUnknown() {
        val g = 1024L * 1024 * 1024
        assertEquals(StorageLevel.PREFERRED, storageLevel(25*g))
        assertEquals(StorageLevel.NORMAL, storageLevel(20*g))
        assertEquals(StorageLevel.CAUTION, storageLevel(20*g-1))
        assertEquals(StorageLevel.LOW, storageLevel(10*g-1))
        assertEquals(StorageLevel.CRITICAL, storageLevel(5*g-1))
        assertEquals(StorageLevel.CAUTION, storageLevel(-1))
    }
}

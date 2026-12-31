package com.glowview.offgrid

import org.junit.Assert.*
import org.junit.Test

class ComponentPolicyTest {
    private fun report(missing: String? = null, busy: Boolean = false, incompatible: String? = null) =
        "components=1\naudit=clean\nbusy=${if (busy) "yes" else "no"}\n" +
            ComponentReport.required.joinToString("\n") {
                "$it=${when (it) { missing -> "missing"; incompatible -> "incompatible"; else -> "compatible" }}"
            }
    @Test fun checksEveryComponentAndSkipsExisting() {
        assertTrue(ComponentReport.parse(report())!!.ready)
        assertFalse(ComponentReport.parse(report())!!.canInstall)
        val missing = ComponentReport.parse(report("libc++"))!!
        assertEquals(setOf("libc++"), missing.missing)
        assertTrue(missing.canInstall)
        assertFalse(missing.ready)
    }
    @Test fun rejectsAmbiguityAndBusyOperations() {
        assertNull(ComponentReport.parse(report() + "\nnode=compatible"))
        assertNull(ComponentReport.parse(report().replace("libc++=compatible", "libc++=bad")))
        assertNull(ComponentReport.parse(report().replace("node=compatible", "")))
        assertFalse(ComponentReport.parse(report(busy = true))!!.ready)
        assertFalse(ComponentReport.parse(report("redis", incompatible = "node"))!!.canInstall)
    }
    @Test fun errorsAreActionable() {
        for (code in listOf(21, 22, 23, 25, 26, 28, 29, 30, 31, 32, 33, 34, 35, 36, 24, null)) assertTrue(ComponentReport.failure(code).isNotBlank())
        val pending = ComponentReport.parse(report().replace("audit=clean", "audit=pending"))!!
        assertTrue(pending.canRepair)
        assertFalse(pending.ready)
        assertFalse(pending.canInstall)
    }
    @Test fun runtimeUpdateIsInstallableButUnsupportedVersionsAreNot() {
        val repair = ComponentReport.parse(report().replace("node=compatible", "node=runtime-update"))!!
        assertTrue(repair.canInstall)
        assertFalse(repair.ready)
        assertEquals(ComponentState.REPAIRABLE, repair.states["node"])
        for (reason in listOf("runtime-blocked", "version-unsupported", "architecture-unsupported", "abi-unsupported", "damaged")) {
            val blocked = ComponentReport.parse(report("redis").replace("node=compatible", "node=$reason"))!!
            assertFalse(blocked.canInstall)
            assertTrue(blocked.explanation.isNotBlank())
        }
        assertNull(ComponentReport.parse(report().replace("redis=compatible", "redis=runtime-update")))
    }
}

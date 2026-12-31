package com.glowview.offgrid

import org.junit.Assert.*
import org.junit.Test

class TermuxPermissionTest {
    @Test fun reportsExternalAccessOnlyForTermuxErrors() {
        val denied = ReplyDecoder.decode(null, 1, "", "allow-external-apps is false")
        assertTrue(denied.externalDisabled)
        assertFalse(denied.success)
        val other = ReplyDecoder.decode(null, 1, "", "Service unavailable")
        assertFalse(other.externalDisabled)
        assertFalse(other.success)
    }
    @Test fun connectionRequiresSuccessfulExactResponse() {
        assertTrue(ReplyDecoder.decode(0, -1, "offgrid-connection-ok\n").success)
        assertFalse(ReplyDecoder.decode(3, -1, "").success)
        assertFalse(ReplyDecoder.decode(null, 1, "").success)
    }
}

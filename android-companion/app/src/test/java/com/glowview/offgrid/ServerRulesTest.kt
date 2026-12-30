package com.glowview.offgrid

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class ServerRulesTest {
    private fun probe(managed: String, operation: String = "idle") =
        ProbeResult(installed = true, revision = "a".repeat(40), managed = managed, operation = operation, state = "ok")
    @Test fun statesRequireIndependentEvidence() {
        assertEquals(ServerPhase.RUNNING, ServerRules.classify(true, probe("running")))
        assertEquals(ServerPhase.STOPPED, ServerRules.classify(false, probe("stopped")))
        assertEquals(ServerPhase.UNREACHABLE, ServerRules.classify(false, probe("running")))
        assertEquals(ServerPhase.UNKNOWN, ServerRules.classify(true, probe("stopped")))
        assertEquals(ServerPhase.UNKNOWN, ServerRules.classify(false, probe("unknown")))
        assertEquals(ServerPhase.UNKNOWN, ServerRules.classify(true, probe("running", "busy")))
        assertEquals(ServerPhase.UNKNOWN, ServerRules.classify(true, ProbeResult()))
    }
    @Test fun controlsAreFailClosed() {
        assertFalse(ServerRules.permits(ServerPhase.STOPPED, Command.START, "invalid", true))
        assertFalse(ServerRules.permits(ServerPhase.STOPPED, Command.START, "a".repeat(40), false))
        assertTrue(ServerRules.permits(ServerPhase.STOPPED, Command.START, "a".repeat(40), true))
        assertFalse(ServerRules.permits(ServerPhase.RUNNING, Command.STOP, null, false))
        assertFalse(ServerRules.permits(ServerPhase.RUNNING, Command.STOP, "b".repeat(40), false))
        ServerPhase.entries.forEach { phase ->
            assertEquals(phase == ServerPhase.STOPPED, ServerRules.permits(phase, Command.START, "b".repeat(40), true))
            assertEquals(phase in setOf(ServerPhase.RUNNING, ServerPhase.UNREACHABLE), ServerRules.permits(phase, Command.STOP, "b".repeat(40), true))
            assertEquals(phase in setOf(ServerPhase.RUNNING, ServerPhase.UNREACHABLE), ServerRules.permits(phase, Command.RESTART, "b".repeat(40), true))
        }
    }
    @Test fun completionRequiresMatchingReceipt() {
        assertTrue(ServerRules.completed(CommandReply(0, "operation=start\nresult=completed\n"), Command.START))
        assertFalse(ServerRules.completed(CommandReply(0, "operation=stop\nresult=completed"), Command.START))
        assertFalse(ServerRules.completed(CommandReply(1, "operation=start\nresult=completed"), Command.START))
        assertFalse(ReplyDecoder.decode(7, -1, "secret").success)
        assertFalse(ReplyDecoder.decode(null, 2, "").success)
        assertFalse(ReplyDecoder.decode(0, -1, "x".repeat(8193)).success)
        assertFalse(ReplyDecoder.decode(75, -1, "").success)
        assertTrue(ReplyDecoder.decode(0, -1, "ok").success)
    }
    @Test fun missingDelayedAndSuccessfulCallbacks() = runBlocking {
        val missing = CompletableDeferred<CommandReply>()
        assertNotNull(awaitReply(missing, 5).failure)
        missing.complete(CommandReply(0, "late"))
        val ready = CompletableDeferred(CommandReply(0, "ok"))
        assertEquals("ok", awaitReply(ready, 100).stdout)
    }
}

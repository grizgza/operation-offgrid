package com.glowview.offgrid

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class CommandGateTest {
    @Test fun probesWaitForTheCurrentCommand() = runBlocking {
        val gate = CommandGate()
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val first = async {
            gate.run(false) {
                entered.complete(Unit)
                release.await()
                CommandReply(exit = 0, stdout = "first")
            }
        }
        entered.await()
        val second = async { gate.run(false) { CommandReply(exit = 0, stdout = "second") } }
        assertFalse(second.isCompleted)
        release.complete(Unit)
        assertEquals("first", first.await().stdout)
        assertEquals("second", second.await().stdout)
    }

    @Test fun mutationsNeverQueueAndExceptionsReleaseTheGate() = runBlocking {
        val gate = CommandGate()
        val entered = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val first = async {
            gate.run(true) { entered.complete(Unit); release.await(); CommandReply(exit = 0) }
        }
        entered.await()
        var ran = false
        val rejected = gate.run(true) { ran = true; CommandReply(exit = 0) }
        assertFalse(ran)
        assertFalse(rejected.success)
        release.complete(Unit)
        first.await()
        try { gate.run(true) { error("fixture") } } catch (_: IllegalStateException) { }
        assertTrue(gate.run(true) { CommandReply(exit = 0) }.success)
    }
    @Test fun executionIsNotLimitedByQueueDeadline() = runBlocking {
        val gate = CommandGate(20)
        val result = gate.run(false) { delay(100); CommandReply(0, "eligible") }
        assertTrue(result.success)
        assertEquals("eligible", result.stdout)
    }

    @Test fun busyMutationsAndQueueWaitAreBounded() = runBlocking {
        val gate = CommandGate(20)
        val first = async { gate.run(true) { delay(150); CommandReply(0) } }
        delay(10)
        assertFalse(gate.run(true) { CommandReply(0) }.success)
        assertFalse(gate.run(false) { CommandReply(0) }.success)
        assertTrue(first.await().success)
        assertTrue(gate.run(false) { CommandReply(0) }.success)
    }
}

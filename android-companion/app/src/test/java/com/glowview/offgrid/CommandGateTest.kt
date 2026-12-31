package com.glowview.offgrid

import kotlinx.coroutines.CompletableDeferred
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
}

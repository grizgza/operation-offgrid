package com.glowview.offgrid

import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream
import java.net.UnknownHostException
import java.nio.file.Files
import java.security.MessageDigest
import org.junit.Assert.*
import org.junit.Test

class OriginalDistributionFileTest {
    private val data = "signed distribution fixture".toByteArray()
    private val sha = MessageDigest.getInstance("SHA-256").digest(data).joinToString("") { "%02x".format(it) }

    private fun fixture(block: (java.io.File) -> Unit) {
        val dir = Files.createTempDirectory("offgrid-import-test").toFile()
        try { block(dir) } finally { dir.deleteRecursively() }
    }

    private inline fun <reified T : Throwable> rejects(block: () -> Unit) {
        try { block(); fail("Expected ${T::class.java.simpleName}") }
        catch (e: Throwable) { if (e !is T) throw e }
    }

    @Test fun missingReleaseAndOfflineAreUnavailable() {
        rejects<OriginalDownloadUnavailable> { OriginalDistributionFile.requireDownloadStatus(404) }
        rejects<OriginalDownloadUnavailable> { OriginalDistributionFile.network { throw UnknownHostException() } }
        OriginalDistributionFile.requireDownloadStatus(200)
    }

    @Test fun authenticPinnedCopyAndCache() = fixture { dir ->
        val file = OriginalDistributionFile.copyVerified(data.inputStream(), dir, data.size.toLong(), sha)
        assertTrue(OriginalDistributionFile.valid(file, data.size.toLong(), sha))
        assertArrayEquals(data, file.readBytes())
    }

    @Test fun wrongVersionTamperingAndTruncationNeverPublish() = fixture { dir ->
        for (bad in listOf("other version".toByteArray(), data.copyOf().also { it[0] = 0 }, data.copyOf(3))) {
            rejects<OriginalPackageMismatch> {
                OriginalDistributionFile.copyVerified(bad.inputStream(), dir, data.size.toLong(), sha)
            }
            assertTrue(dir.listFiles()!!.isEmpty())
        }
    }

    @Test fun interruptedAndOversizedImportsNeverPublish() = fixture { dir ->
        val broken = object : InputStream() {
            override fun read(): Int = throw IOException("interrupted")
        }
        rejects<IOException> { OriginalDistributionFile.copyVerified(broken, dir, data.size.toLong(), sha) }
        rejects<OriginalPackageMismatch> {
            OriginalDistributionFile.copyVerified(ByteArrayInputStream(data + 1.toByte()), dir, data.size.toLong(), sha)
        }
        assertTrue(dir.listFiles()!!.isEmpty())
    }

    @Test fun insufficientStorageDoesNotPublish() = fixture { dir ->
        rejects<OriginalStorageUnavailable> {
            OriginalDistributionFile.copyVerified(data.inputStream(), dir, data.size.toLong(), sha, 0)
        }
        assertTrue(dir.listFiles()!!.isEmpty())
    }

    @Test fun retainedOriginalDistribution() {
        val path = System.getenv("OFFGRID_LEGACY_FIXTURE")
        org.junit.Assume.assumeTrue("Retained signed fixture not supplied", path != null)
        fixture { dir ->
            java.io.File(path!!).inputStream().use { input ->
                val sha = "f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c"
                val copy = OriginalDistributionFile.copyVerified(input, dir, 152591755L, sha)
                assertTrue(OriginalDistributionFile.valid(copy, 152591755L, sha))
            }
        }
    }

    @Test fun enrollmentFailureCodesAreActionable() {
        for (stage in listOf("storage", "tools", "transfer", "checksum", "signature", "revision",
            "identity", "database", "inventory", "verification")) {
            val reply = ReplyDecoder.decode(1, -1, "reason=enrollment_$stage\n")
            assertFalse(reply.success)
            assertNotNull(reply.failure)
            assertEquals(1, reply.exit)
        }
    }
}

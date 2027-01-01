package com.glowview.offgrid

import java.io.File
import java.io.InputStream
import java.io.IOException
import java.security.MessageDigest

internal class OriginalPackageMismatch : IOException("The package is damaged or is not the required OFFGRID 1.0.3 installer.")
internal class OriginalStorageUnavailable : IOException("Free more internal storage before importing the original installer.")
internal class OriginalDownloadUnavailable : IOException("The original installer could not be downloaded.")

/** Only a complete copy matching the independently pinned identity is published. */
internal object OriginalDistributionFile {
    fun requireDownloadStatus(status: Int) {
        if (status != 200) throw OriginalDownloadUnavailable()
    }

    fun <T> network(block: () -> T): T =
        try { block() } catch (_: IOException) { throw OriginalDownloadUnavailable() }

    fun valid(file: File, bytes: Long, sha: String): Boolean {
        if (!file.isFile || file.length() != bytes) return false
        val hash = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(65536)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                hash.update(buffer, 0, n)
            }
        }
        return hash.digest().joinToString("") { "%02x".format(it) } == sha
    }

    fun copyVerified(input: InputStream, directory: File, bytes: Long, sha: String,
                     availableBytes: Long? = null): File {
        if (!directory.isDirectory && !directory.mkdirs()) throw OriginalStorageUnavailable()
        if ((availableBytes ?: directory.usableSpace) < bytes + 64L * 1024 * 1024) throw OriginalStorageUnavailable()
        val partial = File.createTempFile("original-", ".partial", directory)
        try {
            val hash = MessageDigest.getInstance("SHA-256")
            var count = 0L
            partial.outputStream().use { output ->
                val buffer = ByteArray(65536)
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    count += n
                    if (count > bytes) throw OriginalPackageMismatch()
                    hash.update(buffer, 0, n)
                    output.write(buffer, 0, n)
                }
            }
            if (count != bytes || hash.digest().joinToString("") { "%02x".format(it) } != sha)
                throw OriginalPackageMismatch()
            val destination = File(directory, "legacy.tar.gz")
            if (!partial.renameTo(destination)) throw IOException("Cannot retain the verified installer.")
            return destination
        } finally {
            if (partial.exists()) partial.delete()
        }
    }
}

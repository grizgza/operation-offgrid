package com.glowview.offgrid

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.io.FilterInputStream
import java.io.IOException

/** Only the original signed 1.0.3 distribution may identify a legacy runtime. */
object UnifiedEnrollment {
    const val revision = "5fe86739853ca0a05781116825dccee11c7712ed"
    const val bytes = 152591755L
    private const val sha = "f6167c977fd81fa2e2b70b8a17eabd1c0f14f8a6218909791aa478a53589a05c"
    private const val url = "https://github.com/grizgza/operation-offgrid/releases/download/v1.0.3/offgrid-v1.0.3-android-arm64.tar.gz"

    private fun directory(context: Context) = File(context.filesDir, "unified-enrollment")

    suspend fun importOriginal(context: Context, uri: android.net.Uri): File = withContext(Dispatchers.IO) {
        val input = context.contentResolver.openInputStream(uri) ?: throw IOException("Cannot open selected installer.")
        input.use { OriginalDistributionFile.copyVerified(it, directory(context), bytes, sha) }
    }

    suspend fun acquire(context: Context): File = withContext(Dispatchers.IO) {
        val dir = directory(context)
        val file = File(dir, "legacy.tar.gz")
        if (OriginalDistributionFile.valid(file, bytes, sha)) return@withContext file
        var address = URL(url)
        var connection: HttpURLConnection? = null
        try {
            for (attempt in 0..5) {
                require(SetupPolicy.allowedDownloadAddress(address)) { "Untrusted download address." }
                val c = OriginalDistributionFile.network { address.openConnection() as HttpURLConnection }
                connection = c
                c.instanceFollowRedirects = false
                c.connectTimeout = 15000; c.readTimeout = 30000
                c.setRequestProperty("User-Agent", "Operation-OFFGRID-Companion")
                val status = OriginalDistributionFile.network { c.responseCode }
                if (status !in 300..399) break
                address = URL(address, c.getHeaderField("Location") ?: error("Missing redirect"))
                c.disconnect()
            }
            val c = connection ?: throw OriginalDownloadUnavailable()
            OriginalDistributionFile.requireDownloadStatus(OriginalDistributionFile.network { c.responseCode })
            val stream = OriginalDistributionFile.network { c.inputStream }
            val guarded = object : FilterInputStream(stream) {
                override fun read(b: ByteArray, off: Int, len: Int): Int =
                    try { super.read(b, off, len) } catch (_: IOException) { throw OriginalDownloadUnavailable() }
                override fun read(): Int =
                    try { super.read() } catch (_: IOException) { throw OriginalDownloadUnavailable() }
            }
            guarded.use { OriginalDistributionFile.copyVerified(it, dir, bytes, sha) }
        } finally { connection?.disconnect() }
    }
}

/** Catalog entries are download hints. Termux verifies the signed manifest
 * against the independently enrolled key before preparation or activation. */
object UnifiedUpdateDownload {
    suspend fun acquire(context: Context, item: CatalogItem): File = withContext(Dispatchers.IO) {
        require(item.tag.matches(Regex("v[0-9]{1,5}\\.[0-9]{1,5}\\.[0-9]{1,5}")))
        require(item.asset.matches(Regex("offgrid-managed-[a-f0-9]{7,40}-to-[a-f0-9]{7,40}(?:-v[0-9]+\\.[0-9]+\\.[0-9]+|-layout)?\\.tar\\.gz")))
        require(item.bytes in 1..536870912L)
        val dir = File(context.filesDir, "managed-update").apply { mkdirs() }
        val dest = File(dir, item.asset)
        // A cached file is still authenticated by the Termux verifier.
        if (dest.isFile && dest.length() == item.bytes) return@withContext dest
        val partial = File(dir, item.asset + ".partial")
        var address = URL("https://github.com/grizgza/operation-offgrid/releases/download/${item.tag}/${item.asset}")
        var connection: HttpURLConnection? = null
        try {
            for (attempt in 0..5) {
                require(SetupPolicy.allowedDownloadAddress(address))
                val c = address.openConnection() as HttpURLConnection
                connection = c
                c.instanceFollowRedirects = false
                c.connectTimeout = 15000; c.readTimeout = 30000
                c.setRequestProperty("User-Agent", "Operation-OFFGRID-Companion")
                if (c.responseCode !in 300..399) break
                address = URL(address, c.getHeaderField("Location") ?: error("Missing redirect"))
                c.disconnect()
            }
            val c = connection ?: error("Download unavailable")
            require(c.responseCode == 200)
            c.inputStream.use { input ->
                partial.outputStream().use { output ->
                    val buffer = ByteArray(65536)
                    var count = 0L
                    while (true) {
                        val n = input.read(buffer); if (n < 0) break
                        count += n; require(count <= item.bytes)
                        output.write(buffer, 0, n)
                    }
                    require(count == item.bytes)
                }
            }
            check(partial.renameTo(dest))
            dest
        } finally { connection?.disconnect() }
    }
}

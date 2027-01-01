package com.glowview.offgrid

import android.content.Context
import android.annotation.SuppressLint
import android.net.Uri
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.concurrent.atomic.AtomicBoolean

data class TransferState(val busy: Boolean = false, val verified: Boolean = false,
    val bytes: Long = 0, val message: String = "", val stage: String = "", val installer: VerifiedInstaller? = null)

/** Release listings are untrusted hints. Only a verified signed distribution can be installed. */
object SetupTransfer {
    val state = MutableStateFlow(TransferState())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var job: Job? = null
    @Volatile private var hints: List<InstallerHint> = emptyList()
    private val cancelled = AtomicBoolean(false)
    private fun folder(c: Context) = File(c.filesDir, "setup").apply { mkdirs() }
    private fun bundle(c: Context) = File(folder(c), "installer.tar.gz")
    private fun prefs(c: Context) = c.getSharedPreferences("installer-policy", Context.MODE_PRIVATE)
    private fun highest(c: Context) = prefs(c).getString("highest", null)
    private fun inspect(c: Context, file: File) =
        InstallerCompatibility.inspect(file, BuildConfig.VERSION_NAME, highest(c))
    // The synchronous commit result is required for the downgrade guard.
    @SuppressLint("UseKtx")
    private fun remember(c: Context, version: String) {
        val previous = highest(c)
        if (previous == null || InstallerCompatibility.compare(version, previous) > 0)
            check(prefs(c).edit().putString("highest", version).commit())
    }
    fun cancel() { cancelled.set(true) }
    fun chooseAnother() {
        if (!state.value.busy) state.value = TransferState()
    }
    fun recheck(c: Context) {
        if (job?.isActive == true) return
        job = scope.launch {
            val verified = withContext(Dispatchers.IO) {
                runCatching { inspect(c, bundle(c)).also { remember(c, it.version) } }.getOrNull()
            }
            state.value = if (verified != null) TransferState(verified = true, bytes = verified.bytes,
                message = "Verified installer ready", installer = verified) else TransferState()
        }
    }
    private fun connection(raw: String, offset: Long = 0): HttpURLConnection {
        var address = URL(raw)
        repeat(6) {
            require(SetupPolicy.allowedDownloadAddress(address))
            val c = address.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 15000; c.readTimeout = 30000
            c.setRequestProperty("User-Agent", "Operation-OFFGRID-Companion")
            if (offset > 0) c.setRequestProperty("Range", "bytes=$offset-")
            if (c.responseCode !in 300..399) return c
            val next = c.getHeaderField("Location") ?: error("Missing redirect")
            c.disconnect(); address = URL(address, next)
        }
        error("Too many redirects")
    }
    suspend fun discover(): Boolean = withContext(Dispatchers.IO) {
        hints = emptyList()
        try {
            val c = connection("https://api.github.com/repos/grizgza/operation-offgrid/releases?per_page=100")
            try {
                require(c.responseCode == 200)
                val text = c.inputStream.bufferedReader().use { reader ->
                    val chars = CharArray(2_000_001); var n = 0
                    while (n < chars.size) { val count = reader.read(chars, n, chars.size - n); if (count < 0) break; n += count }
                    require(n < chars.size); String(chars, 0, n)
                }
                hints = InstallerReleaseHints.parse(text)
                hints.isNotEmpty()
            } finally { c.disconnect() }
        } catch (_: Exception) { false }
    }
    fun acquire(context: Context, uri: Uri? = null) {
        if (job?.isActive == true) return
        val c = context.applicationContext
        val candidates = hints
        cancelled.set(false)
        state.value = TransferState(busy = true, message = "Preparing installer")
        job = scope.launch {
            try {
                val verified = withContext(Dispatchers.IO) {
                    var selectedFile: File? = null
                    fun receive(file: File, expected: Long, offset: Long, input: java.io.InputStream, append: Boolean): VerifiedInstaller {
                        require(expected in 0..InstallerCompatibility.maxBytes)
                        try {
                            input.use { stream -> java.io.FileOutputStream(file, append).use { out ->
                                val buffer = ByteArray(65536); var count = if (append) offset else 0L
                                while (true) {
                                    if (cancelled.get()) throw InterruptedException()
                                    val n = stream.read(buffer); if (n < 0) break
                                    count += n
                                    require(count <= InstallerCompatibility.maxBytes && (expected == 0L || count <= expected))
                                    out.write(buffer, 0, n)
                                    state.value = TransferState(busy = true, bytes = count, message = "Receiving installer")
                                }
                                require(expected == 0L || count == expected)
                            } }
                            state.value = TransferState(busy = true, message = "Verifying signed installer")
                            return inspect(c, file)
                        } catch (e: Exception) {
                            if (file.name == "offline.partial" || (e !is InterruptedException && e !is java.io.IOException)) file.delete()
                            throw e
                        }
                    }
                    val result = if (uri != null) {
                        require(uri.scheme == "content")
                        val file = File(folder(c), "offline.partial")
                        selectedFile = file
                        val input = c.contentResolver.openInputStream(uri) ?: error("Cannot open selected file")
                        receive(file, 0, 0, input, false)
                    } else {
                        InstallerReleaseHints.select(candidates) { hint ->
                            val file = File(folder(c), "download-${hint.version}.partial")
                            val offset = file.length().takeIf { it in 1 until hint.bytes } ?: 0L
                            val connection = connection(hint.url, offset)
                            try {
                                val status = connection.responseCode
                                val append = status == 206 && offset > 0
                                if (append) require(SetupPolicy.validRange(connection.getHeaderField("Content-Range"), offset, hint.bytes))
                                else require(status == 200) { "Download unavailable" }
                                val verified = receive(file, hint.bytes, offset, connection.inputStream, append)
                                selectedFile = file
                                verified
                            } finally { connection.disconnect() }
                        }
                    }
                    Files.move(checkNotNull(selectedFile).toPath(), bundle(c).toPath(), StandardCopyOption.REPLACE_EXISTING)
                    remember(c, result.version)
                    result
                }
                state.value = TransferState(verified = true, bytes = verified.bytes,
                    message = "Verified installer ready", installer = verified)
            } catch (e: Exception) {
                state.value = TransferState(message = if (cancelled.get()) "Transfer cancelled."
                    else if (e is UnsupportedInstaller) e.message ?: "Installer incompatible."
                    else if (e is InvalidInstaller || e is DowngradeRejected) e.message ?: "Installer rejected."
                    else "Installer unavailable or download failed. Retry or select a signed local copy.")
            }
        }
    }
    fun verifiedFile(c: Context): Pair<File, VerifiedInstaller>? {
        val descriptor = state.value.installer ?: return null
        return (bundle(c) to descriptor).takeIf { state.value.verified && it.first.isFile && it.first.length() == descriptor.bytes }
    }
}

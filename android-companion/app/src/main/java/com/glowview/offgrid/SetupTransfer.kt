package com.glowview.offgrid

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import java.io.File
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.atomic.AtomicBoolean

data class TransferState(val busy: Boolean = false, val verified: Boolean = false,
    val bytes: Long = 0, val message: String = "", val stage: String = "")

/** Private, bounded cache. A partial file is never sent to Termux. */
object SetupTransfer {
    val state = MutableStateFlow(TransferState())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var job: Job? = null
    private val cancelled = AtomicBoolean(false)
    private fun folder(c: Context) = File(c.filesDir, "setup").apply { mkdirs() }
    private fun bundle(c: Context) = File(folder(c), SetupPolicy.asset)
    fun cancel() { cancelled.set(true) }
    private fun digest(f: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { input ->
            val buf = ByteArray(1024 * 1024)
            while (true) { val n = input.read(buf); if (n < 0) break; md.update(buf, 0, n) }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }
    fun recheck(c: Context) {
        if (job?.isActive == true) return
        job = scope.launch {
            val ok = withContext(Dispatchers.IO) {
                try {
                    val f = bundle(c); f.isFile && f.length() == SetupPolicy.bytes && SetupPolicy.validDigest(digest(f))
                } catch (_: Exception) { false }
            }
            state.value = TransferState(verified = ok, bytes = if (ok) SetupPolicy.bytes else 0,
                message = if (ok) "Verified installer ready" else "")
        }
    }
    private fun connection(raw: String, offset: Long = 0): HttpURLConnection {
        var address = URL(raw)
        repeat(6) {
            require(address.protocol == "https" && address.host in setOf("api.github.com", "github.com",
                "release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com"))
            val c = address.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 15000; c.readTimeout = 30000
            c.setRequestProperty("User-Agent", "Operation-OFFGRID-Companion")
            if (offset > 0) c.setRequestProperty("Range", "bytes=$offset-")
            val code = c.responseCode
            if (code !in 300..399) return c
            val next = c.getHeaderField("Location") ?: error("Missing redirect")
            c.disconnect(); address = URL(address, next)
        }
        error("Too many redirects")
    }
    suspend fun discover(): Boolean = withContext(Dispatchers.IO) {
        try {
            val c = connection("https://api.github.com/repos/grizgza/operation-offgrid/releases?per_page=30")
            try {
                if (c.responseCode != 200) return@withContext false
                val text = c.inputStream.bufferedReader().use { reader ->
                    val chars = CharArray(2_000_001); var n = 0
                    while (n < chars.size) { val count = reader.read(chars, n, chars.size - n); if (count < 0) break; n += count }
                    require(n < chars.size); String(chars, 0, n)
                }
                val releases = org.json.JSONArray(text)
                (0 until releases.length()).any { i ->
                    val r = releases.getJSONObject(i); val assets = r.getJSONArray("assets")
                    (0 until assets.length()).any { j ->
                        val a = assets.getJSONObject(j)
                        SetupPolicy.releaseAllowed(r.getString("tag_name"), r.optBoolean("draft"), r.optBoolean("prerelease"),
                            a.getString("name"), a.getLong("size")) && a.getString("browser_download_url") == SetupPolicy.url
                    }
                }
            } finally { c.disconnect() }
        } catch (_: Exception) { false }
    }
    fun acquire(context: Context, uri: Uri? = null) {
        if (job?.isActive == true) return
        val c = context.applicationContext
        cancelled.set(false)
        state.value = TransferState(busy = true, message = "Preparing installer")
        job = scope.launch {
            try {
                val ok = withContext(Dispatchers.IO) {
                    val dest = bundle(c)
                    if (dest.isFile && dest.length() == SetupPolicy.bytes && SetupPolicy.validDigest(digest(dest))) return@withContext true
                    var offset = if (uri == null && dest.isFile && dest.length() < SetupPolicy.bytes) dest.length() else 0L
                    var conn: HttpURLConnection? = null
                    try {
                        val input = if (uri != null) {
                            require(uri.scheme == "content")
                            c.contentResolver.openInputStream(uri) ?: error("Cannot open selected file")
                        } else {
                            val response = connection(SetupPolicy.url, offset)
                            conn = response
                            if (offset > 0 && response.responseCode == 200) offset = 0
                            if (offset > 0) require(response.responseCode == 206 &&
                                SetupPolicy.validRange(response.getHeaderField("Content-Range"), offset))
                            else require(response.responseCode == 200)
                            response.inputStream
                        }
                        input.use { stream ->
                            java.io.FileOutputStream(dest, offset > 0).use { output ->
                                val buffer = ByteArray(65536)
                                var total = offset
                                while (true) {
                                    if (cancelled.get()) throw InterruptedException()
                                    val n = stream.read(buffer)
                                    if (n < 0) break
                                    total += n
                                    require(total <= SetupPolicy.bytes)
                                    output.write(buffer, 0, n)
                                    state.value = TransferState(busy = true, bytes = total, message = "Receiving installer")
                                }
                            }
                        }
                        dest.length() == SetupPolicy.bytes && SetupPolicy.validDigest(digest(dest))
                    } finally { conn?.disconnect() }
                }
                state.value = if (ok) TransferState(verified = true, bytes = SetupPolicy.bytes, message = "Verified installer ready")
                    else TransferState(message = "Installer verification failed. Choose the official package again.")
            } catch (_: Exception) {
                state.value = TransferState(message = if (cancelled.get()) "Transfer paused. Retry to resume." else "Transfer failed. Retry or choose a local copy.")
            }
        }
    }
    fun verifiedFile(c: Context): File? = bundle(c).takeIf { state.value.verified && it.isFile && it.length() == SetupPolicy.bytes }
}

package com.glowview.offgrid

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.FileProvider
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

data class TermuxDownloadState(val busy: Boolean = false, val verified: Boolean = false,
    val bytes: Long = 0, val message: String = "")

object TermuxDownload {
    val state = MutableStateFlow(TermuxDownloadState())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var job: Job? = null
    private val cancelled = AtomicBoolean(false)
    private fun dir(c: Context) = File(c.cacheDir, "termux-install").apply { mkdirs() }
    private fun apk(c: Context) = File(dir(c), "termux.apk")
    private fun partial(c: Context) = File(dir(c), "termux.partial.apk")
    fun cancel() { cancelled.set(true) }

    private fun connection(address: String, offset: Long = 0): HttpURLConnection {
        var url = URL(address)
        repeat(5) {
            require(TermuxReleasePolicy.allowedUrl(url))
            val c = url.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 15000; c.readTimeout = 30000
            if (offset > 0) c.setRequestProperty("Range", "bytes=$offset-")
            if (c.responseCode !in 300..399) return c
            val location = c.getHeaderField("Location") ?: error("Missing redirect")
            c.disconnect(); url = URL(url, location)
        }
        error("Too many redirects")
    }

    /** The JSON API is informational only. It cannot authorize a different APK. */
    suspend fun discover(): String = withContext(Dispatchers.IO) {
        try {
            val c = connection(TermuxReleasePolicy.apiUrl)
            try {
                require(c.responseCode == 200)
                val text = c.inputStream.bufferedReader().use { r ->
                    val b = CharArray(65537); var n = 0
                    while (n < b.size) { val k = r.read(b, n, b.size - n); if (k < 0) break; n += k }
                    require(n < b.size); String(b, 0, n)
                }
                val json = JSONObject(text)
                require(json.getString("packageName") == TermuxReleasePolicy.packageName)
                val code = json.getInt("suggestedVersionCode")
                val packages = json.getJSONArray("packages")
                val name = (0 until packages.length()).map { packages.getJSONObject(it) }
                    .firstOrNull { it.optInt("versionCode") == code }?.optString("versionName")
                if (TermuxReleasePolicy.reviewedSuggestion(code, name)) "Official stable release identified."
                else "Using OFFGRID's reviewed compatible release. Newer releases require review."
            } finally { c.disconnect() }
        } catch (_: Exception) { "Release information unavailable. The reviewed download remains available when online." }
    }

    internal fun authentic(c: Context, file: File): Boolean = try {
        require(file.isFile && file.length() == TermuxReleasePolicy.bytes)
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val b = ByteArray(65536)
            while (true) { val n = input.read(b); if (n < 0) break; md.update(b, 0, n) }
        }
        val hash = md.digest().joinToString("") { "%02x".format(it) }
        require(hash == TermuxReleasePolicy.sha256)
        val info = c.packageManager.getPackageArchiveInfo(file.absolutePath, PackageManager.GET_SIGNING_CERTIFICATES)
            ?: error("Invalid APK")
        val certs = info.signingInfo?.apkContentsSigners ?: error("Missing signature")
        require(certs.size == 1)
        val cert = MessageDigest.getInstance("SHA-256").digest(certs[0].toByteArray()).joinToString("") { "%02x".format(it) }
        @Suppress("DEPRECATION")
        val code = if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
        TermuxReleasePolicy.validIdentity(info.packageName, code, info.versionName, cert)
    } catch (_: Exception) { false }

    fun recheck(context: Context) {
        if (job?.isActive == true) return
        val c = context.applicationContext
        job = scope.launch {
            val ok = withContext(Dispatchers.IO) { authentic(c, apk(c)) }
            state.value = TermuxDownloadState(verified = ok, bytes = if (ok) TermuxReleasePolicy.bytes else 0)
        }
    }

    fun download(context: Context) {
        if (job?.isActive == true) return
        val c = context.applicationContext
        cancelled.set(false)
        state.value = TermuxDownloadState(busy = true, message = "Preparing download")
        job = scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    require(Build.SUPPORTED_ABIS.contains("arm64-v8a") && Build.VERSION.SDK_INT >= 29)
                    require(!TermuxIntegration.present(c)) { "already installed" }
                    val final = apk(c); val part = partial(c)
                    if (authentic(c, final)) return@withContext
                    if (final.exists()) final.delete()
                    var offset = if (part.isFile && part.length() < TermuxReleasePolicy.bytes) part.length() else 0L
                    require(TermuxReleasePolicy.sufficient(c.cacheDir.usableSpace + offset)) { "space" }
                    val conn = connection(TermuxReleasePolicy.apkUrl, offset)
                    try {
                        if (offset > 0 && conn.responseCode == 200) offset = 0
                        if (offset > 0) require(conn.responseCode == 206 &&
                            TermuxReleasePolicy.validRange(conn.getHeaderField("Content-Range"), offset))
                        else require(conn.responseCode == 200)
                        conn.inputStream.use { input ->
                            java.io.FileOutputStream(part, offset > 0).use { output ->
                                TermuxReleasePolicy.copyBounded(input, output, offset, TermuxReleasePolicy.bytes,
                                    { cancelled.get() }) { total ->
                                    state.value = TermuxDownloadState(busy = true, bytes = total, message = "Downloading Termux")
                                }
                            }
                        }
                    } finally { conn.disconnect() }
                    if (!authentic(c, part)) {
                        part.delete()
                        throw SecurityException("verification")
                    }
                    require(part.renameTo(final))
                }
                state.value = TermuxDownloadState(verified = true, bytes = TermuxReleasePolicy.bytes, message = "Verified official Termux APK")
            } catch (e: Exception) {
                state.value = TermuxDownloadState(message = when {
                    cancelled.get() -> "Download paused. Retry to resume."
                    e is SecurityException -> "Authenticity verification failed. Do not install. Download again."
                    e.message == "space" -> "Not enough internal storage for Termux."
                    e.message == "incomplete" -> "Download interrupted. Retry to resume."
                    else -> "Download failed. Check your connection and retry."
                })
            }
        }
    }

    fun installIntent(context: Context): android.content.Intent? {
        val file = apk(context)
        if (!state.value.verified || !authentic(context, file) || TermuxIntegration.present(context) ||
            !Build.SUPPORTED_ABIS.contains("arm64-v8a")) return null
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.termux-files", file)
        return android.content.Intent(android.content.Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    fun installerReturned(context: Context) {
        if (TermuxIntegration.installed(context)) {
            clearInstalled(context)
        } else if (state.value.verified) {
            state.value = state.value.copy(message = "Installation was cancelled or did not finish. You can try again.")
        }
    }
    fun clearInstalled(context: Context) {
        if (state.value.busy || !TermuxIntegration.installed(context)) return
        apk(context).delete()
        partial(context).delete()
        state.value = TermuxDownloadState()
    }
}

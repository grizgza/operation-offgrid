package com.glowview.offgrid

import java.net.URL
import java.io.InputStream
import java.io.OutputStream
import java.io.IOException

/** Only this independently reviewed F-Droid build may be installed. */
object TermuxReleasePolicy {
    const val packageName = "com.termux"
    const val version = "0.118.3"
    const val versionCode = 1002
    const val bytes = 113880067L
    const val sha256 = "e6265a57eb5ca363808488e3b01955958bed93bc0c8a0d281849b363b11027ec"
    const val signer = "228fb2cfe90831c1499ec3ccaf61e96e8e1ce70766b9474672ce427334d41c42"
    const val apkUrl = "https://f-droid.org/repo/com.termux_1002.apk"
    const val apiUrl = "https://f-droid.org/api/v1/packages/com.termux"
    const val website = "https://f-droid.org/packages/com.termux/"

    fun allowedUrl(url: URL) = url.protocol == "https" && url.host == "f-droid.org" &&
        url.userInfo == null && url.port in setOf(-1, 443) && url.query == null &&
        url.ref == null && url.path in setOf("/repo/com.termux_1002.apk", "/api/v1/packages/com.termux")
    fun reviewedSuggestion(code: Int?, name: String?) = code == versionCode && name == version
    fun sufficient(available: Long) = available >= bytes + 32L * 1024 * 1024
    fun validIdentity(pkg: String?, code: Long, name: String?, cert: String?) =
        pkg == packageName && code == versionCode.toLong() && name == version && cert == signer
    fun validRange(value: String?, offset: Long) = value == "bytes $offset-${bytes - 1}/$bytes"
    fun copyBounded(input: InputStream, output: OutputStream, initial: Long, limit: Long,
                    cancelled: () -> Boolean, progress: (Long) -> Unit) {
        require(initial in 0..limit)
        var total = initial
        val buffer = ByteArray(65536)
        while (true) {
            if (cancelled()) throw InterruptedException()
            val n = input.read(buffer)
            if (n < 0) break
            if (n.toLong() > limit - total) throw IOException("Download exceeds expected size")
            output.write(buffer, 0, n)
            total += n
            progress(total)
        }
        if (total != limit) throw IOException("incomplete")
    }
}

package com.glowview.offgrid

import java.io.Closeable
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.security.SecureRandom
import java.util.concurrent.atomic.AtomicBoolean

/** One installation only. No filesystem paths or commands are accepted over HTTP. */
class SetupTransport(private val file: File?, private val expectedBytes: Long = SetupPolicy.bytes, private val onStage: (String) -> Unit) : Closeable {
    private val socket = ServerSocket(0, 4, InetAddress.getByName("127.0.0.1"))
    private val closed = AtomicBoolean(false)
    val port = socket.localPort
    val token = ByteArray(32).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
    private val stages = setOf("checking", "transferring", "verifying", "installing", "preparing", "extracting", "configuring", "starting", "failed", "complete", "components-checking", "components-preparing", "components-downloading", "components-installing", "components-updating", "components-verifying")
    init {
        Thread {
            while (!closed.get()) {
                try {
                    socket.accept().use { client ->
                        client.soTimeout = 5000
                        val input = client.getInputStream().bufferedReader(Charsets.US_ASCII)
                        fun line(): String {
                            val b = StringBuilder()
                            while (b.length < 2048) {
                                val c = input.read()
                                if (c < 0 || c == 10) return b.toString().trimEnd('\r')
                                b.append(c.toChar())
                            }
                            error("Header too long")
                        }
                        val request = line().split(" ")
                        var length = 0
                        var origin = false
                        var host: String? = null
                        var invalidHeaders = false
                        var hasLength = false
                        for (i in 0 until 64) {
                            val h = line()
                            if (h.isEmpty()) break
                            if (h.startsWith("Origin:", true)) origin = true
                            if (h.startsWith("Host:", true)) {
                                if (host != null) invalidHeaders = true
                                host = h.substringAfter(':').trim()
                            }
                            if (h.startsWith("Transfer-Encoding:", true)) invalidHeaders = true
                            if (h.startsWith("Content-Length:", true)) {
                                if (hasLength) invalidHeaders = true
                                hasLength = true
                                length = h.substringAfter(':').trim().toIntOrNull() ?: -1
                            }
                            if (i == 63) error("Too many headers")
                        }
                        val output = client.getOutputStream()
                        val permitted = !origin && !invalidHeaders && SetupPolicy.validTransportHost(host, port)
                        if (permitted && request.size == 3 && request[0] == "GET" &&
                            request[1] == "/$token/package" && file != null && file.length() == expectedBytes) {
                            output.write("HTTP/1.1 200 OK\r\nContent-Length: ${file.length()}\r\nConnection: close\r\n\r\n".toByteArray())
                            file.inputStream().use { it.copyTo(output, 65536) }
                        } else if (permitted && request.size == 3 && request[0] == "POST" &&
                            request[1] == "/$token/stage" && length in 1..32) {
                            val chars = CharArray(length)
                            var n = 0
                            while (n < length) { val count = input.read(chars, n, length - n); if (count < 0) break; n += count }
                            val stage = String(chars, 0, n)
                            if (stage in stages) onStage(stage)
                            output.write("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n".toByteArray())
                        } else output.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n".toByteArray())
                        output.flush()
                    }
                } catch (_: Exception) { /* Close the connection; never log tokens. */ }
            }
        }.apply { isDaemon = true; name = "offgrid-setup-transport"; start() }
    }
    override fun close() { closed.set(true); socket.close() }
}

package com.glowview.offgrid

import com.google.crypto.tink.subtle.Ed25519Verify
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.security.MessageDigest
import java.util.Base64
import java.util.zip.GZIPInputStream

/** Read a bounded, flat signed distribution without extracting or executing it. */
object InstallerAuthenticity {
    private val files = setOf("offgrid-android-arm64.tar.gz", "offgrid-android-arm64.tar.gz.sha256",
        "install.sh", "offgrid-command.sh", "install_offgrid_termux.sh",
        "install_prebuilt_termux.sh", "prebuilt_install_lib.sh", "public-key.pem")
    private val metadata = setOf("distribution.json", "distribution.sig")

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }
    private fun sha(bytes: ByteArray) = hex(MessageDigest.getInstance("SHA-256").digest(bytes))
    private fun InputStream.block(n: Int): ByteArray {
        val b = ByteArray(n)
        var offset = 0
        while (offset < n) {
            val count = read(b, offset, n - offset)
            require(count > 0)
            offset += count
        }
        return b
    }
    private fun field(b: ByteArray, start: Int, length: Int) =
        b.copyOfRange(start, start + length).takeWhile { it != 0.toByte() }.toByteArray().toString(Charsets.US_ASCII)

    fun verify(file: File, revision: String, version: String,
               fingerprint: String = SetupPolicy.fingerprint): Boolean = try {
        file.inputStream().use { raw -> GZIPInputStream(raw).use { verifyTar(it, revision, version, fingerprint) } }
        true
    } catch (_: Exception) { false }

    internal fun verifyTar(input: InputStream, revision: String?, version: String?, fingerprint: String): JSONObject {
        var archiveVersion: String? = null
        val seen = mutableSetOf<String>()
        val hashes = mutableMapOf<String, String>()
        val small = mutableMapOf<String, ByteArray>()
        while (true) {
            val header = input.block(512)
            if (header.all { it == 0.toByte() }) {
                require(input.block(512).all { it == 0.toByte() })
                // Reject appended archive members. Bound optional tar padding.
                var padding = 0
                while (true) {
                    val b = input.read()
                    if (b < 0) break
                    require(b == 0 && ++padding <= 10240)
                }
                break
            }
            val expected = field(header, 148, 8).trim().toInt(8)
            val sum = header.indices.sumOf { if (it in 148..155) 32 else header[it].toInt() and 255 }
            require(expected == sum && header[156].toInt() in listOf(0, 48))
            require(field(header, 345, 155).isEmpty())
            val path = field(header, 0, 100)
            if (archiveVersion == null) {
                archiveVersion = Regex("""offgrid-v([0-9]{1,5}[.][0-9]{1,5}[.][0-9]{1,5})-android-arm64/[^/]+""")
                    .matchEntire(path)?.groupValues?.get(1) ?: error("Invalid installer root")
            }
            val root = "offgrid-v$archiveVersion-android-arm64/"
            require(path.startsWith(root))
            val name = path.removePrefix(root)
            require(name in files + metadata && seen.add(name))
            val size = field(header, 124, 12).trim().toLong(8)
            val limit = if (name == "offgrid-android-arm64.tar.gz") 256L * 1024 * 1024 else 1024L * 1024
            require(size in 0..limit)
            val digest = MessageDigest.getInstance("SHA-256")
            val capture = if (name in metadata || name == "public-key.pem") ByteArrayOutputStream() else null
            var remaining = size
            while (remaining > 0) {
                val chunk = input.block(minOf(remaining, 65536L).toInt())
                digest.update(chunk); capture?.write(chunk)
                remaining -= chunk.size
            }
            if (size % 512 != 0L) input.block((512 - size % 512).toInt())
            if (name in files) hashes[name] = hex(digest.digest())
            if (capture != null) small[name] = capture.toByteArray()
        }
        require(seen == files + metadata)
        val pem = small.getValue("public-key.pem").toString(Charsets.US_ASCII)
        require(pem.trim().startsWith("-----BEGIN PUBLIC KEY-----") && pem.trim().endsWith("-----END PUBLIC KEY-----"))
        val der = Base64.getDecoder().decode(pem.replace("-----BEGIN PUBLIC KEY-----", "")
            .replace("-----END PUBLIC KEY-----", "").filterNot { it.isWhitespace() })
        require(sha(der) == fingerprint)
        // RFC 8410 SubjectPublicKeyInfo prefix for a 32-byte Ed25519 public key.
        val prefix = byteArrayOf(0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00)
        require(der.size == prefix.size + 32 && der.copyOfRange(0, prefix.size).contentEquals(prefix))
        val verifier = Ed25519Verify(der.copyOfRange(prefix.size, der.size))
        val manifest = small.getValue("distribution.json")
        verifier.verify(small.getValue("distribution.sig"), manifest)
        val m = JSONObject(manifest.toString(Charsets.UTF_8))
        require(m.getInt("format") == 1 && m.getString("version") == archiveVersion &&
            (version == null || m.getString("version") == version) &&
            (revision == null || m.getString("revision") == revision))
        require(m.getString("platform") == "android" && m.getString("architecture") == "arm64")
        require(m.getInt("nodeMajor") == 24 && m.getInt("nodeAbi") == 137)
        val inventory = m.getJSONObject("files")
        require(inventory.keys().asSequence().toSet() == files)
        require(files.all { inventory.getString(it) == hashes[it] })
        return m
    }

    fun inspect(file: File): JSONObject = file.inputStream().use { raw ->
        GZIPInputStream(raw).use { verifyTar(it, null, null, SetupPolicy.fingerprint) }
    }
}

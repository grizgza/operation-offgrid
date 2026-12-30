package com.glowview.offgrid

import org.json.JSONObject
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.Signature
import java.util.Base64

class InstallerAuthenticityTest {
    private fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b)
        .joinToString("") { "%02x".format(it) }

    private fun tar(entries: Map<String, ByteArray>): ByteArray {
        val out = ByteArrayOutputStream()
        fun put(h: ByteArray, pos: Int, s: String) { s.toByteArray().copyInto(h, pos) }
        for ((name, data) in entries) {
            val h = ByteArray(512)
            put(h, 0, "offgrid-v1.0.2-android-arm64/" + name)
            put(h, 100, "0000644")
            put(h, 124, data.size.toString(8).padStart(11, '0'))
            for (i in 148..155) h[i] = 32
            h[156] = 48
            put(h, 148, h.sumOf { it.toInt() and 255 }.toString(8).padStart(6, '0'))
            out.write(h); out.write(data)
            out.write(ByteArray((512 - data.size % 512) % 512))
        }
        out.write(ByteArray(1024))
        return out.toByteArray()
    }

    @Test fun verifiesLocallyPreparedCandidateWhenProvided() {
        val path = System.getenv("OFFGRID_CANDIDATE_PATH")
        org.junit.Assume.assumeTrue(path != null)
        val file = java.io.File(path!!)
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(65536)
            while (true) { val n = input.read(buffer); if (n < 0) break; digest.update(buffer, 0, n) }
        }
        check(SetupPolicy.validDigest(digest.digest().joinToString("") { "%02x".format(it) }))
        check(InstallerAuthenticity.verify(file))
    }

    @Test fun verifiesPublisherAndRejectsTamperingAndWrongTrust() {
        val pair = KeyPairGenerator.getInstance("Ed25519").generateKeyPair()
        val names = listOf("offgrid-android-arm64.tar.gz", "offgrid-android-arm64.tar.gz.sha256",
            "install.sh", "offgrid-command.sh", "install_offgrid_termux.sh", "install_prebuilt_termux.sh",
            "prebuilt_install_lib.sh", "public-key.pem")
        val entries = names.associateWith { it.toByteArray() }.toMutableMap()
        entries["public-key.pem"] = ("-----BEGIN PUBLIC KEY-----\n" +
            Base64.getEncoder().encodeToString(pair.public.encoded) + "\n-----END PUBLIC KEY-----\n").toByteArray()
        val manifest = JSONObject().put("format", 1).put("version", "1.0.2").put("revision", "revision")
            .put("platform", "android").put("architecture", "arm64").put("nodeMajor", 24).put("nodeAbi", 137)
        val inventory = JSONObject()
        entries.forEach { (n, b) -> inventory.put(n, sha(b)) }
        val bytes = manifest.put("files", inventory).toString().toByteArray()
        val signer = Signature.getInstance("Ed25519")
        signer.initSign(pair.private); signer.update(bytes)
        entries["distribution.json"] = bytes
        entries["distribution.sig"] = signer.sign()
        val fp = sha(pair.public.encoded)
        fun verify() = InstallerAuthenticity.verifyTar(ByteArrayInputStream(tar(entries)), "revision", "1.0.2", fp)
        verify()
        assertThrows(Exception::class.java) {
            InstallerAuthenticity.verifyTar(ByteArrayInputStream(tar(entries)), "revision", "1.0.2", "0".repeat(64))
        }
        entries["install.sh"] = "tampered".toByteArray()
        assertThrows(Exception::class.java) { verify() }
    }
}

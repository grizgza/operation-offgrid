package com.glowview.offgrid

import java.net.URL
import java.io.ByteArrayOutputStream
import java.io.IOException
import org.junit.Assert.*
import org.junit.Test

class TermuxReleasePolicyTest {
    @Test fun onlyReviewedStableReleaseIsSelected() {
        assertTrue(TermuxReleasePolicy.reviewedSuggestion(1002, "0.118.3"))
        assertFalse(TermuxReleasePolicy.reviewedSuggestion(1022, "0.119.0-beta.3"))
        assertFalse(TermuxReleasePolicy.reviewedSuggestion(2000, "1.0.0"))
        assertFalse(TermuxReleasePolicy.reviewedSuggestion(null, null))
    }
    @Test fun onlyOfficialPinnedEndpointsAreAccepted() {
        assertTrue(TermuxReleasePolicy.allowedUrl(URL(TermuxReleasePolicy.apkUrl)))
        assertTrue(TermuxReleasePolicy.allowedUrl(URL(TermuxReleasePolicy.apiUrl)))
        for (url in listOf("http://f-droid.org/repo/com.termux_1002.apk",
            "https://f-droid.org.evil.example/repo/com.termux_1002.apk",
            "https://f-droid.org/repo/com.termux_1022.apk",
            "https://user@f-droid.org/repo/com.termux_1002.apk",
            "https://f-droid.org/repo/com.termux_1002.apk?other=1"))
            assertFalse(url, TermuxReleasePolicy.allowedUrl(URL(url)))
    }
    @Test fun identityRequiresExactPackageVersionAndSigner() {
        val p = TermuxReleasePolicy
        assertTrue(p.validIdentity(p.packageName, 1002, p.version, p.signer))
        assertFalse(p.validIdentity("other", 1002, p.version, p.signer))
        assertFalse(p.validIdentity(p.packageName, 1022, p.version, p.signer))
        assertFalse(p.validIdentity(p.packageName, 1002, p.version, "wrong"))
    }
    @Test fun storageAndResumeAreBounded() {
        assertFalse(TermuxReleasePolicy.sufficient(TermuxReleasePolicy.bytes))
        assertTrue(TermuxReleasePolicy.sufficient(TermuxReleasePolicy.bytes + 32L * 1024 * 1024))
        assertTrue(TermuxReleasePolicy.validRange("bytes 5-113880066/113880067", 5))
        assertFalse(TermuxReleasePolicy.validRange("bytes 0-113880066/113880067", 5))
    }
    @Test fun transferRequiresExactLengthAndHonorsCancellation() {
        val output = ByteArrayOutputStream()
        val progress = mutableListOf<Long>()
        TermuxReleasePolicy.copyBounded(byteArrayOf(2, 3).inputStream(), output, 1, 3,
            { false }) { progress.add(it) }
        assertArrayEquals(byteArrayOf(2, 3), output.toByteArray())
        assertEquals(listOf(3L), progress)
        try {
            TermuxReleasePolicy.copyBounded(byteArrayOf(1).inputStream(), ByteArrayOutputStream(),
                0, 2, { false }) {}
            fail("Truncated transfer accepted")
        } catch (e: IOException) { assertEquals("incomplete", e.message) }
        try {
            TermuxReleasePolicy.copyBounded(byteArrayOf(1, 2).inputStream(), ByteArrayOutputStream(),
                0, 1, { false }) {}
            fail("Oversized transfer accepted")
        } catch (_: IOException) {}
        try {
            TermuxReleasePolicy.copyBounded(byteArrayOf(1).inputStream(), ByteArrayOutputStream(),
                0, 1, { true }) {}
            fail("Cancellation ignored")
        } catch (_: InterruptedException) {}
    }
}

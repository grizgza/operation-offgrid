package com.glowview.offgrid

import com.google.zxing.BinaryBitmap
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.BarcodeFormat
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeWriter
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

class NetworkPolicyTest {
    private fun address(ip: String, kind: LinkKind) = NetworkPolicy.address(InetAddress.getByName(ip), kind)

    @Test fun onlyTrustedLocalInterfacesProduceLinks() {
        val wifi = address("192.168.1.66", LinkKind.WIFI)!!
        assertEquals("http://192.168.1.66:8080/", wifi.url(8080))
        assertNull(wifi.url(80))
        assertNull(address("127.0.0.1", LinkKind.WIFI))
        assertNull(address("169.254.1.1", LinkKind.WIFI))
        assertNull(address("192.168.1.66", LinkKind.VPN)!!.url(8080))
        assertNull(address("10.1.2.3", LinkKind.MOBILE)!!.url(8080))
        assertNull(address("8.8.8.8", LinkKind.WIFI)!!.url(8080))
        assertNull(LocalAddress("example.com", LinkKind.WIFI, true).url(8080))
        assertNull(LocalAddress("192.168.1.1/path", LinkKind.WIFI, true).url(8080))
        assertTrue(address("fd00::1", LinkKind.ETHERNET)!!.url(8080)!!.startsWith("http://["))
    }

    @Test fun interfaceClassificationAndOrdering() {
        assertEquals(LinkKind.VPN, NetworkPolicy.kind("tun0", LinkKind.WIFI))
        assertEquals(LinkKind.HOTSPOT, NetworkPolicy.kind("ap0", null))
        assertEquals(LinkKind.USB, NetworkPolicy.kind("rndis0", null))
        val wifi = address("192.168.1.66", LinkKind.WIFI)!!
        val mobile = address("10.1.2.3", LinkKind.MOBILE)!!
        assertEquals(listOf(wifi, mobile), NetworkPolicy.ordered(listOf(mobile, wifi, wifi)))
    }

    @Test fun qrDecodesToExactConnectionUrl() {
        val url = address("192.168.1.66", LinkKind.WIFI)!!.url(8080)!!
        val matrix = QRCodeWriter().encode(url, BarcodeFormat.QR_CODE, 256, 256)
        val pixels = IntArray(matrix.width * matrix.height) { i ->
            if (matrix[i % matrix.width, i / matrix.width]) 0xff000000.toInt() else 0xffffffff.toInt()
        }
        val bitmap = BinaryBitmap(HybridBinarizer(RGBLuminanceSource(matrix.width, matrix.height, pixels)))
        assertEquals(url, MultiFormatReader().decode(bitmap).text)
    }

    @Test fun accessEvidenceAndUnknownStates() {
        val page = """<div data-page="{&quot;props&quot;:{&quot;access&quot;:{&quot;lanEnabled&quot;:true,&quot;activeLan&quot;:false}}}"></div>"""
        val access = parseAccessPage(page)
        assertEquals(true, access.savedLan)
        assertEquals(false, access.activeLan)
        assertNull(parseAccessPage("<html>login</html>").activeLan)
        val bound = parseAccessPage("""<div data-page="{&quot;props&quot;:{&quot;access&quot;:{&quot;listeningAddress&quot;:&quot;http://0.0.0.0:8080&quot;}}}"></div>""")
        assertEquals(8080, bound.serverPort)
        assertEquals("wildcard", bound.serverBinding)
    }

    @Test fun reportIsAllowlistedAndAddressesAreOptIn() {
        val ip = address("192.168.1.66", LinkKind.WIFI)!!
        val services = listOf(ServiceEvidence("Redis", "running"), ServiceEvidence("APP_KEY=secret", "token=secret"))
        fun report(include: Boolean) = DiagnosticText.report("0.4.0", "a".repeat(40), "16", "arm64-v8a",
            "RUNNING", true, 8080, AccessEvidence(true, true), "unknown", listOf(LinkKind.WIFI),
            listOf(ip, LocalAddress("secret", LinkKind.WIFI, true)), include, 123, services)
        assertFalse(report(false).contains(ip.address))
        assertTrue(report(true).contains(ip.address))
        assertFalse(report(true).contains("secret"))
        assertFalse(report(true).contains("APP_KEY"))
        assertTrue(report(false).contains("not independently verified"))
    }
}

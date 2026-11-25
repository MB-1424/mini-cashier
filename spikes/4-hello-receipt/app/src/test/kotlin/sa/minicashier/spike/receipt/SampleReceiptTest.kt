package sa.minicashier.spike.receipt

import java.util.Base64
import org.junit.Assert.assertEquals
import org.junit.Test

class SampleReceiptTest {
    /** Reads ZATCA tag-length-value fields: one tag byte, one length byte, then the value. */
    private fun readFields(bytes: ByteArray): Map<Int, String> {
        val fields = mutableMapOf<Int, String>()
        var offset = 0
        while (offset < bytes.size) {
            val length = bytes[offset + 1].toInt()
            fields[bytes[offset].toInt()] = String(bytes, offset + 2, length, Charsets.UTF_8)
            offset += 2 + length
        }
        return fields
    }

    @Test
    fun `the QR text carries the five ZATCA fields that the receipt shows`() {
        val fields = readFields(Base64.getDecoder().decode(SampleReceipt.QR_PAYLOAD))

        assertEquals(
            mapOf(
                1 to SampleReceipt.SELLER_NAME,
                2 to SampleReceipt.VAT_NUMBER,
                3 to SampleReceipt.ISSUED_AT,
                4 to SampleReceipt.TOTAL_WITH_VAT,
                5 to SampleReceipt.VAT_TOTAL,
            ),
            fields,
        )
    }
}

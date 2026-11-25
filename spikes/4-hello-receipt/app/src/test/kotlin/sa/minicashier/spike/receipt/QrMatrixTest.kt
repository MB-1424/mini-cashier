package sa.minicashier.spike.receipt

import com.google.zxing.BinaryBitmap
import com.google.zxing.LuminanceSource
import com.google.zxing.common.BitMatrix
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Presents an encoded matrix to the ZXing reader as an image, [scale] pixels per module. */
private class MatrixImage(private val matrix: BitMatrix, private val scale: Int) :
    LuminanceSource(matrix.width * scale, matrix.height * scale) {
    override fun getRow(y: Int, row: ByteArray?): ByteArray {
        val line = row ?: ByteArray(width)
        for (x in 0 until width) {
            line[x] = if (matrix[x / scale, y / scale]) 0 else 0xFF.toByte()
        }
        return line
    }

    override fun getMatrix(): ByteArray {
        val pixels = ByteArray(width * height)
        for (y in 0 until height) {
            getRow(y, null).copyInto(pixels, y * width)
        }
        return pixels
    }
}

class QrMatrixTest {
    @Test
    fun `the QR drawn for the sample payload reads back as the same text`() {
        val matrix = qrMatrix(SampleReceipt.QR_PAYLOAD)

        val image = BinaryBitmap(HybridBinarizer(MatrixImage(matrix, scale = 6)))

        assertEquals(SampleReceipt.QR_PAYLOAD, QRCodeReader().decode(image).text)
    }

    @Test
    fun `the QR fits the print width with whole-pixel modules of a scannable size`() {
        val matrix = qrMatrix(SampleReceipt.QR_PAYLOAD)

        val modulePx = qrModuleSizePx(matrix, maxWidthPx = 300)

        assertTrue("module size was $modulePx px", modulePx >= 4)
        assertTrue(matrix.width * modulePx <= RECEIPT_WIDTH_PX)
    }
}

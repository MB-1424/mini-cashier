package sa.minicashier.spike.receipt

import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.common.BitMatrix
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel

/** Quiet zone around the code, in modules. Thermal paper is white, so a small zone is enough. */
private const val QUIET_ZONE_MODULES = 2

/**
 * Encodes the payload as a QR code, one matrix cell per module (not scaled).
 * Pure JVM code, so it is unit-tested without a device.
 */
fun qrMatrix(payload: String): BitMatrix =
    QRCodeWriter().encode(
        payload,
        BarcodeFormat.QR_CODE,
        0,
        0,
        mapOf(
            EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M,
            EncodeHintType.MARGIN to QUIET_ZONE_MODULES,
            EncodeHintType.CHARACTER_SET to "UTF-8",
        ),
    )

/** The largest whole number of pixels per module that keeps the code within [maxWidthPx]. */
fun qrModuleSizePx(matrix: BitMatrix, maxWidthPx: Int): Int = maxWidthPx / matrix.width

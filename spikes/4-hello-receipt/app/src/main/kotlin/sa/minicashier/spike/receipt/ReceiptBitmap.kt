package sa.minicashier.spike.receipt

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import com.google.zxing.common.BitMatrix

/** Print width of the Sunmi 58 mm head, in dots. */
const val RECEIPT_WIDTH_PX = 384

private const val QR_MAX_WIDTH_PX = 300
private const val PADDING_PX = 12

/** One block of the receipt: either wrapped text or the QR code. */
private sealed interface Block {
    val heightPx: Int

    fun draw(canvas: Canvas)
}

private class TextBlock(private val layout: StaticLayout) : Block {
    override val heightPx: Int = layout.height + PADDING_PX

    override fun draw(canvas: Canvas) = layout.draw(canvas)
}

/** An item line: the name at the reading start (right), the amount at the end (left). */
private class RowBlock(private val name: StaticLayout, private val amount: StaticLayout) : Block {
    override val heightPx: Int = maxOf(name.height, amount.height) + PADDING_PX

    override fun draw(canvas: Canvas) {
        name.draw(canvas)
        amount.draw(canvas)
    }
}

private class QrBlock(private val matrix: BitMatrix) : Block {
    private val modulePx = qrModuleSizePx(matrix, QR_MAX_WIDTH_PX)
    private val sidePx = matrix.width * modulePx
    private val paint = Paint().apply { color = Color.BLACK }

    override val heightPx: Int = sidePx + PADDING_PX

    override fun draw(canvas: Canvas) {
        val left = (RECEIPT_WIDTH_PX - sidePx) / 2f
        for (y in 0 until matrix.height) {
            for (x in 0 until matrix.width) {
                if (matrix[x, y]) {
                    val cellLeft = left + x * modulePx
                    val cellTop = (y * modulePx).toFloat()
                    canvas.drawRect(cellLeft, cellTop, cellLeft + modulePx, cellTop + modulePx, paint)
                }
            }
        }
    }
}

private fun paintOf(sizePx: Float, bold: Boolean): TextPaint =
    TextPaint().apply {
        color = Color.BLACK
        textSize = sizePx
        // The print head is black or white only: no anti-aliasing, so the bitmap is what prints.
        isAntiAlias = false
        typeface = Typeface.create(Typeface.DEFAULT, if (bold) Typeface.BOLD else Typeface.NORMAL)
    }

/** Lays text out right-to-left. Android shapes and wraps Arabic itself; no printer text mode. */
private fun layoutOf(text: String, paint: TextPaint, alignment: Layout.Alignment): StaticLayout =
    StaticLayout.Builder.obtain(text, 0, text.length, paint, RECEIPT_WIDTH_PX)
        .setAlignment(alignment)
        .setTextDirection(TextDirectionHeuristics.RTL)
        .setIncludePad(false)
        .build()

private fun centred(text: String, sizePx: Float, bold: Boolean = false): Block =
    TextBlock(layoutOf(text, paintOf(sizePx, bold), Layout.Alignment.ALIGN_CENTER))

private fun row(name: String, amount: String): Block {
    val paint = paintOf(24f, bold = false)
    return RowBlock(
        layoutOf(name, paint, Layout.Alignment.ALIGN_NORMAL),
        layoutOf(amount, paint, Layout.Alignment.ALIGN_OPPOSITE),
    )
}

/**
 * Draws the whole receipt as one 384-px-wide bitmap: Arabic text and the QR code (plan E1).
 * The same bitmap is shown on screen and sent to the printer.
 */
fun drawSampleReceipt(): Bitmap {
    val blocks: List<Block> =
        listOf(
            centred(SampleReceipt.SELLER_NAME, 36f, bold = true),
            centred("فاتورة ضريبية مبسطة", 26f),
            centred("الرقم الضريبي: ${leftToRight(SampleReceipt.VAT_NUMBER)}", 22f),
            centred("التاريخ: ${leftToRight(SampleReceipt.ISSUED_AT)}", 22f),
            centred("--------------------------------", 22f),
        ) +
            SampleReceipt.lines.map { (name, amount) -> row(name, amount) } +
            listOf(
                centred("--------------------------------", 22f),
                row("ضريبة القيمة المضافة 15%", SampleReceipt.VAT_TOTAL),
                row("الإجمالي شامل الضريبة", "${SampleReceipt.TOTAL_WITH_VAT} ريال"),
                QrBlock(qrMatrix(SampleReceipt.QR_PAYLOAD)),
                centred("تجربة — ليست فاتورة حقيقية", 24f, bold = true),
            )

    val bitmap =
        Bitmap.createBitmap(RECEIPT_WIDTH_PX, blocks.sumOf { it.heightPx }, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.drawColor(Color.WHITE)
    for (block in blocks) {
        block.draw(canvas)
        canvas.translate(0f, block.heightPx.toFloat())
    }
    return bitmap
}

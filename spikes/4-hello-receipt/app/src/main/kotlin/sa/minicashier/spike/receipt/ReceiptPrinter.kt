package sa.minicashier.spike.receipt

import android.graphics.Bitmap

/** The outcome of one print attempt. */
sealed interface PrintResult {
    data object Printed : PrintResult

    data class Failed(val reason: String) : PrintResult
}

/**
 * The printing seam (plan E1, apps/android/CLAUDE.md rule 16): the app prints a bitmap and
 * never talks to the vendor SDK directly.
 */
interface ReceiptPrinter {
    fun print(receipt: Bitmap, onResult: (PrintResult) -> Unit)
}

package sa.minicashier.spike.receipt

import android.content.Context
import android.graphics.Bitmap
import com.sunmi.peripheral.printer.InnerPrinterCallback
import com.sunmi.peripheral.printer.InnerPrinterManager
import com.sunmi.peripheral.printer.InnerResultCallback
import com.sunmi.peripheral.printer.SunmiPrinterService

/** Blank lines fed after the receipt so that the last line clears the tear bar. */
private const val FEED_LINES = 4

/** Prints through the Sunmi built-in printer service. The only file that knows the vendor SDK. */
class SunmiReceiptPrinter(private val context: Context) : ReceiptPrinter {
    override fun print(receipt: Bitmap, onResult: (PrintResult) -> Unit) {
        val bound =
            InnerPrinterManager.getInstance().bindService(
                context,
                object : InnerPrinterCallback() {
                    override fun onConnected(service: SunmiPrinterService) {
                        printOn(service, receipt, onResult)
                    }

                    override fun onDisconnected() {
                        onResult(PrintResult.Failed("printer service disconnected"))
                    }
                },
            )
        if (!bound) {
            onResult(PrintResult.Failed("printer service not found on this device"))
        }
    }

    private fun printOn(
        service: SunmiPrinterService,
        receipt: Bitmap,
        onResult: (PrintResult) -> Unit,
    ) {
        val callback =
            object : InnerResultCallback() {
                override fun onRunResult(isSuccess: Boolean) {
                    onResult(
                        if (isSuccess) PrintResult.Printed else PrintResult.Failed("printer refused"),
                    )
                }

                override fun onReturnString(result: String?) = Unit

                override fun onRaiseException(code: Int, message: String?) {
                    onResult(PrintResult.Failed("printer error $code: $message"))
                }

                override fun onPrintResult(code: Int, message: String?) = Unit
            }
        service.printBitmap(receipt, null)
        service.lineWrap(FEED_LINES, callback)
    }
}

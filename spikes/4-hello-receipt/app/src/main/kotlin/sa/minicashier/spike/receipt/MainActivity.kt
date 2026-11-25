package sa.minicashier.spike.receipt

import android.app.Activity
import android.os.Bundle
import android.util.Log
import android.view.Gravity
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

private const val LOG_TAG = "HelloReceipt"

/** Extra that makes the activity print as soon as it opens: `am start --ez print true`. */
private const val EXTRA_PRINT = "print"

/** Spike screen: shows the receipt bitmap and prints it on the Sunmi built-in printer. */
class MainActivity : Activity() {
    private lateinit var status: TextView
    private val printer: ReceiptPrinter by lazy { SunmiReceiptPrinter(applicationContext) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val receipt = drawSampleReceipt()

        status = TextView(this).apply { setText(R.string.status_ready) }
        val preview =
            ImageView(this).apply {
                setImageBitmap(receipt)
                contentDescription = getString(R.string.receipt_preview)
            }
        val button =
            Button(this).apply {
                setText(R.string.print_button)
                setOnClickListener { print() }
            }
        val column =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                addView(button)
                addView(status)
                addView(preview)
            }
        setContentView(ScrollView(this).apply { addView(column) })

        if (intent.getBooleanExtra(EXTRA_PRINT, false)) {
            print()
        }
    }

    private fun print() {
        status.setText(R.string.status_printing)
        printer.print(drawSampleReceipt()) { result ->
            Log.i(LOG_TAG, "print result: $result")
            runOnUiThread {
                status.text =
                    when (result) {
                        PrintResult.Printed -> getString(R.string.status_printed)
                        is PrintResult.Failed -> getString(R.string.status_failed, result.reason)
                    }
            }
        }
    }
}

package sa.minicashier.spike.receipt

/**
 * Fixed sample data for the spike. Every amount is a ready-made string: the device does no
 * money arithmetic (apps/android/CLAUDE.md rule 7). In the real app these values come from
 * the stored server document.
 */
object SampleReceipt {
    const val SELLER_NAME = "متجر تجريبي"
    const val VAT_NUMBER = "399999999900003"
    const val ISSUED_AT = "2026-11-25T16:00:00Z"
    const val TOTAL_WITH_VAT = "115.00"
    const val VAT_TOTAL = "15.00"

    val lines: List<Pair<String, String>> = listOf(
        "قهوة عربية × 2" to "46.00",
        "شاي بالنعناع × 3" to "34.50",
        "ماء × 5" to "34.50",
    )

    /**
     * The QR text: ZATCA tag-length-value fields (seller, VAT number, time, total, VAT) in
     * Base64. In the real app the server supplies this string; the device only draws it.
     */
    const val QR_PAYLOAD =
        "ARXZhdiq2KzYsSDYqtis2LHZitio2YoCDzM5OTk5OTk5OTkwMDAwMwMUMjAyNi0xMS0yNVQxNjowMDowMFoE" +
            "BjExNS4wMAUFMTUuMDA="
}

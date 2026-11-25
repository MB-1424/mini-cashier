package sa.minicashier.spike.receipt

private const val LEFT_TO_RIGHT_EMBEDDING = '‪'
private const val POP_DIRECTIONAL_FORMATTING = '‬'

/**
 * Keeps a left-to-right value (a date, a number with separators, an invoice id) in its own
 * order inside right-to-left text. Without it the bidirectional algorithm reorders the parts:
 * `2026-11-25T16:00:00Z` is drawn as `25T16:00:00Z-11-2026`.
 */
fun leftToRight(value: String): String = "$LEFT_TO_RIGHT_EMBEDDING$value$POP_DIRECTIONAL_FORMATTING"

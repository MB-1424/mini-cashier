package sa.minicashier.spike.receipt

import org.junit.Assert.assertEquals
import org.junit.Test

class LeftToRightTest {
    @Test
    fun `a left-to-right value is wrapped in an embedding so that Arabic text cannot reorder it`() {
        assertEquals("‪2026-11-25T16:00:00Z‬", leftToRight("2026-11-25T16:00:00Z"))
    }
}

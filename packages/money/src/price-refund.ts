import type { BasisPoints } from './basis-points.ts';
import { allocatedSlice } from './allocate.ts';
import type { Halalas } from './halalas.ts';
import { priceLine, totalDocument, type PricedDocument } from './price-document.ts';
import type { Quantity } from './quantity.ts';

// Refunds (credit notes). A refund gives the customer back the shelf price of the returned
// units. The net of a refunded line is its share of the net that was invoiced, so that after
// every unit of a line has been returned, in any number of refunds, the refunded nets add up
// to exactly the invoiced net (MON-8, outcome O10). The document totals then follow D-13.

export interface RefundLine {
  /** Shelf price of one unit on the invoice, VAT included. */
  readonly unitPrice: Halalas;
  /** Quantity of this line on the invoice. */
  readonly quantitySold: Quantity;
  /** Net amount of this line on the invoice. */
  readonly netSold: Halalas;
  /** Units of this line already returned by earlier credit notes. */
  readonly quantityAlreadyRefunded: bigint;
  /** Units returned now. */
  readonly quantity: Quantity;
}

/** The net of the units returned now: the invoiced net split by units, earlier refunds first. */
function refundNet(line: RefundLine): Halalas {
  const remaining = line.quantitySold - line.quantityAlreadyRefunded - line.quantity;
  if (line.quantityAlreadyRefunded < 0n || remaining < 0n) {
    throw new RangeError('a refund cannot return more units than were sold');
  }
  return allocatedSlice(
    line.netSold,
    line.quantityAlreadyRefunded,
    line.quantity,
    line.quantitySold,
  );
}

/** Prices a credit note for the returned units of one invoice. */
export function priceRefund(lines: readonly RefundLine[], vatRate: BasisPoints): PricedDocument {
  return totalDocument(
    lines.map((line) =>
      priceLine({ unitPrice: line.unitPrice, quantity: line.quantity }, refundNet(line), vatRate),
    ),
    vatRate,
  );
}

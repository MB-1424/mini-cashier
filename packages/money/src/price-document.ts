import { wholeInBasisPoints, type BasisPoints } from './basis-points.ts';
import { divideHalfUp } from './divide-half-up.ts';
import {
  halalas,
  signedDifference,
  sumHalalas,
  type Halalas,
  type SignedHalalas,
} from './halalas.ts';
import type { Quantity } from './quantity.ts';

// The one VAT rule (MON-3), decision D-13, approved by the owner on 2026-11-25.
// Shelf prices include VAT and the customer pays exactly the shelf total.

export interface BasketLine {
  /** Shelf price of one unit, VAT included. */
  readonly unitPrice: Halalas;
  readonly quantity: Quantity;
}

export interface PricedLine {
  readonly unitPrice: Halalas;
  readonly quantity: Quantity;
  /** Unit price × quantity: what the shelf says for this line. */
  readonly gross: Halalas;
  readonly net: Halalas;
  readonly vat: Halalas;
  /** Net + VAT of this line. May differ from `gross` by a halala. */
  readonly netWithVat: Halalas;
}

export interface PricedDocument {
  readonly lines: readonly PricedLine[];
  /** Sum of the line nets; the taxable amount. */
  readonly net: Halalas;
  readonly vat: Halalas;
  /** Net + VAT of the document. */
  readonly totalWithVat: Halalas;
  /** Payable rounding amount: payable − totalWithVat. Zero on most documents. */
  readonly rounding: SignedHalalas;
  /** What the customer pays: always the shelf total. */
  readonly payable: Halalas;
}

/** D-13 rule 2: the net inside a VAT-inclusive amount, rounded half up. */
export function netOfGross(gross: Halalas, vatRate: BasisPoints): Halalas {
  return halalas(divideHalfUp(gross * wholeInBasisPoints, wholeInBasisPoints + vatRate));
}

/** D-13 rules 3 and 4: VAT on a net amount, rounded half up. */
export function vatOfNet(net: Halalas, vatRate: BasisPoints): Halalas {
  return halalas(divideHalfUp(net * vatRate, wholeInBasisPoints));
}

/** Prices one line whose net amount is already known (used by sales and by refunds). */
export function priceLine(line: BasketLine, net: Halalas, vatRate: BasisPoints): PricedLine {
  const vat = vatOfNet(net, vatRate);
  return {
    unitPrice: line.unitPrice,
    quantity: line.quantity,
    gross: halalas(line.unitPrice * line.quantity),
    net,
    vat,
    netWithVat: halalas(net + vat),
  };
}

/** D-13 rules 4 to 6: the document totals from its priced lines. */
export function totalDocument(lines: readonly PricedLine[], vatRate: BasisPoints): PricedDocument {
  if (lines.length === 0) {
    throw new RangeError('a document has at least one line');
  }
  const net = sumHalalas(lines.map((line) => line.net));
  const vat = vatOfNet(net, vatRate);
  const totalWithVat = halalas(net + vat);
  const payable = sumHalalas(lines.map((line) => line.gross));
  return {
    lines,
    net,
    vat,
    totalWithVat,
    rounding: signedDifference(payable, totalWithVat),
    payable,
  };
}

/** Prices a sale: every amount of a simplified tax invoice, from shelf prices and quantities. */
export function priceDocument(lines: readonly BasketLine[], vatRate: BasisPoints): PricedDocument {
  return totalDocument(
    lines.map((line) =>
      priceLine(line, netOfGross(halalas(line.unitPrice * line.quantity), vatRate), vatRate),
    ),
    vatRate,
  );
}

/**
 * The largest payable rounding amount, in either direction, that the rule can produce for a
 * document with this many lines. Each line net is off by at most half a halala, which the VAT
 * scales by (1 + rate); the document VAT adds at most another half.
 * The database rejects a document outside this bound.
 */
export function maxRoundingFor(lineCount: bigint, vatRate: BasisPoints): Halalas {
  return halalas(
    (lineCount * (wholeInBasisPoints + vatRate) + wholeInBasisPoints) / (2n * wholeInBasisPoints),
  );
}

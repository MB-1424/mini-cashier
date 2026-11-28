import { describe, expect, it } from 'vitest';
import { basisPoints } from './basis-points.ts';
import { halalas } from './halalas.ts';
import { priceRefund, type RefundLine } from './price-refund.ts';
import { quantity } from './quantity.ts';

const vat15 = basisPoints(1500n);

/** A refund against the 3 × 50.00 invoice line (net 130.43). */
function refundOfThreeAtFifty(alreadyRefunded: bigint, now: bigint): RefundLine {
  return {
    unitPrice: halalas(5000n),
    quantitySold: quantity(3n),
    netSold: halalas(13_043n),
    quantityAlreadyRefunded: alreadyRefunded,
    quantity: quantity(now),
  };
}

describe('priceRefund', () => {
  it('refunds a whole invoice with exactly the invoiced amounts', () => {
    expect(priceRefund([refundOfThreeAtFifty(0n, 3n)], vat15)).toMatchObject({
      net: 13_043n,
      vat: 1956n,
      totalWithVat: 14_999n,
      rounding: 1n,
      payable: 15_000n,
    });
  });

  it('gives the customer back the shelf price of the returned units', () => {
    expect(priceRefund([refundOfThreeAtFifty(0n, 1n)], vat15).payable).toBe(5000n);
  });

  it('refunds unit by unit so that the three nets add up to the invoiced net', () => {
    const nets = [0n, 1n, 2n].map(
      (alreadyRefunded) => priceRefund([refundOfThreeAtFifty(alreadyRefunded, 1n)], vat15).net,
    );

    expect(nets).toEqual([4348n, 4347n, 4348n]);
  });

  it('refunds the last two units with what the first refund left', () => {
    expect(priceRefund([refundOfThreeAtFifty(1n, 2n)], vat15).net).toBe(8695n);
  });

  it('refuses to return more units than were sold', () => {
    expect(() => priceRefund([refundOfThreeAtFifty(2n, 2n)], vat15)).toThrow(
      'more units than were sold',
    );
  });

  it('refuses a negative count of earlier refunds', () => {
    expect(() => priceRefund([refundOfThreeAtFifty(-1n, 1n)], vat15)).toThrow(
      'more units than were sold',
    );
  });

  it('refuses a credit note without lines', () => {
    expect(() => priceRefund([], vat15)).toThrow('at least one line');
  });
});

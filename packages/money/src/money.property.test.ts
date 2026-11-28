import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { allocate } from './allocate.ts';
import { basisPoints } from './basis-points.ts';
import { halalas, sumHalalas } from './halalas.ts';
import { maxRoundingFor, priceDocument } from './price-document.ts';
import { priceRefund } from './price-refund.ts';
import { quantity } from './quantity.ts';

// TST-8: property tests run with a fixed, recorded seed, so a failure can be replayed.
// A counterexample that fast-check finds is added to the example tests before it is fixed.
const run = { seed: 20_261_126, numRuns: 2000 } as const;
const vat15 = basisPoints(1500n);

const basketLine = fc.record({
  unitPrice: fc.bigInt({ min: 0n, max: 10_000_000n }).map(halalas),
  quantity: fc.bigInt({ min: 1n, max: 1000n }).map(quantity),
});
const basket = fc.array(basketLine, { minLength: 1, maxLength: 40 });
const absolute = (value: bigint): bigint => (value < 0n ? -value : value);

describe('priceDocument, for any basket', () => {
  it('makes the customer pay exactly the shelf total', () => {
    fc.assert(
      fc.property(basket, (lines) => {
        const shelfTotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0n);

        expect(priceDocument(lines, vat15).payable).toBe(shelfTotal);
      }),
      run,
    );
  });

  it('reconciles: net is the sum of line nets, total is net + VAT, payable is total + rounding', () => {
    fc.assert(
      fc.property(basket, (lines) => {
        const document = priceDocument(lines, vat15);

        expect(document.net).toBe(sumHalalas(document.lines.map((line) => line.net)));
        expect(document.totalWithVat).toBe(document.net + document.vat);
        expect(document.payable).toBe(document.totalWithVat + document.rounding);
      }),
      run,
    );
  });

  it('never needs a rounding beyond the bound for its number of lines', () => {
    fc.assert(
      fc.property(basket, (lines) => {
        const document = priceDocument(lines, vat15);

        expect(absolute(document.rounding)).toBeLessThanOrEqual(
          maxRoundingFor(BigInt(lines.length), vat15),
        );
      }),
      run,
    );
  });

  it('keeps every line amount with VAT within one halala of the shelf amount', () => {
    fc.assert(
      fc.property(basket, (lines) => {
        const gaps = priceDocument(lines, vat15).lines.map((line) =>
          absolute(line.gross - line.netWithVat),
        );

        expect(gaps.every((gap) => gap <= 1n)).toBe(true);
      }),
      run,
    );
  });
});

describe('allocate, for any amount and weights', () => {
  it('returns parts that sum to the total', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: 10_000_000_000n }),
        fc.array(fc.bigInt({ min: 0n, max: 1000n }), { minLength: 1, maxLength: 20 }),
        fc.bigInt({ min: 1n, max: 1000n }),
        (total, weights, positiveWeight) => {
          const parts = allocate(halalas(total), [...weights, positiveWeight]);

          expect(sumHalalas(parts)).toBe(total);
        },
      ),
      run,
    );
  });
});

describe('priceRefund, for any sold line returned in two parts', () => {
  it('refunds exactly the invoiced net and the shelf amount, whatever the split', () => {
    fc.assert(
      fc.property(basketLine, fc.bigInt({ min: 1n, max: 999n }), (sold, firstPartSeed) => {
        fc.pre(sold.quantity > 1n);
        const firstPart = (firstPartSeed % (sold.quantity - 1n)) + 1n;
        const [invoiced] = priceDocument([sold], vat15).lines;
        const refundLine = (alreadyRefunded: bigint, now: bigint) => ({
          unitPrice: sold.unitPrice,
          quantitySold: sold.quantity,
          netSold: invoiced?.net ?? halalas(0n),
          quantityAlreadyRefunded: alreadyRefunded,
          quantity: quantity(now),
        });

        const first = priceRefund([refundLine(0n, firstPart)], vat15);
        const second = priceRefund([refundLine(firstPart, sold.quantity - firstPart)], vat15);

        expect(first.net + second.net).toBe(invoiced?.net);
        expect(first.payable + second.payable).toBe(sold.unitPrice * sold.quantity);
      }),
      run,
    );
  });
});

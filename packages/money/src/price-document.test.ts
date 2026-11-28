import { describe, expect, it } from 'vitest';
import { basisPoints } from './basis-points.ts';
import { halalas } from './halalas.ts';
import {
  maxRoundingFor,
  netOfGross,
  priceDocument,
  priceLine,
  totalDocument,
  vatOfNet,
} from './price-document.ts';
import { quantity } from './quantity.ts';

const vat15 = basisPoints(1500n);
const line = (unitPrice: bigint, units: bigint) => ({
  unitPrice: halalas(unitPrice),
  quantity: quantity(units),
});

describe('netOfGross (D-13 rule 2)', () => {
  it.each([
    [15_000n, 13_043n],
    [11_500n, 10_000n],
    [100n, 87n],
    [5n, 4n],
    [0n, 0n],
  ])('takes the net of %d halalas as %d', (gross, net) => {
    expect(netOfGross(halalas(gross), vat15)).toBe(net);
  });

  it('returns the gross itself at a 0% rate', () => {
    expect(netOfGross(halalas(15_000n), basisPoints(0n))).toBe(15_000n);
  });
});

describe('vatOfNet (D-13 rules 3 and 4)', () => {
  it.each([
    [13_043n, 1956n],
    [10_000n, 1500n],
    [27n, 4n],
    [3n, 0n],
    [4n, 1n],
  ])('takes 15 percent of %d halalas as %d', (net, vat) => {
    expect(vatOfNet(halalas(net), vat15)).toBe(vat);
  });
});

describe('priceDocument (D-13)', () => {
  it('prices 3 × 50.00: net 130.43, VAT 19.56, total 149.99, rounding +0.01, pays 150.00', () => {
    expect(priceDocument([line(5000n, 3n)], vat15)).toEqual({
      lines: [
        {
          unitPrice: 5000n,
          quantity: 3n,
          gross: 15_000n,
          net: 13_043n,
          vat: 1956n,
          netWithVat: 14_999n,
        },
      ],
      net: 13_043n,
      vat: 1956n,
      totalWithVat: 14_999n,
      rounding: 1n,
      payable: 15_000n,
    });
  });

  it('takes the net out of the line amount, not out of one unit', () => {
    const [priced] = priceDocument([line(5000n, 3n)], vat15).lines;

    expect(priced?.net).toBe(13_043n);
  });

  it('computes the document VAT on the net total, not as the sum of the line VATs', () => {
    const document = priceDocument([line(10n, 1n), line(10n, 1n), line(10n, 1n)], vat15);

    expect(document).toMatchObject({ net: 27n, vat: 4n, totalWithVat: 31n });
    expect(document.lines.map((priced) => priced.vat)).toEqual([1n, 1n, 1n]);
  });

  it('can need a negative rounding, and the customer still pays the shelf total', () => {
    const document = priceDocument([line(10n, 1n), line(10n, 1n), line(10n, 1n)], vat15);

    expect(document).toMatchObject({ rounding: -1n, payable: 30n });
  });

  it('keeps each line in the order it was given', () => {
    const document = priceDocument([line(2300n, 2n), line(1150n, 3n), line(690n, 5n)], vat15);

    expect(document.lines.map((priced) => priced.gross)).toEqual([4600n, 3450n, 3450n]);
  });

  it('refuses a document without lines', () => {
    expect(() => priceDocument([], vat15)).toThrow('at least one line');
  });
});

describe('priceLine and totalDocument', () => {
  it('derives the line VAT and the line amount with VAT from a given net', () => {
    expect(priceLine(line(5000n, 1n), halalas(4347n), vat15)).toMatchObject({
      gross: 5000n,
      net: 4347n,
      vat: 652n,
      netWithVat: 4999n,
    });
  });

  it('totals priced lines: payable is the sum of the shelf amounts', () => {
    const lines = [priceLine(line(5000n, 1n), halalas(4347n), vat15)];

    expect(totalDocument(lines, vat15)).toMatchObject({
      net: 4347n,
      vat: 652n,
      totalWithVat: 4999n,
      rounding: 1n,
      payable: 5000n,
    });
  });
});

describe('maxRoundingFor', () => {
  it.each([
    [1n, 1n],
    [2n, 1n],
    [3n, 2n],
    [10n, 6n],
    [100n, 58n],
  ])('allows a document of %d lines a rounding of at most %d halalas', (lineCount, bound) => {
    expect(maxRoundingFor(lineCount, vat15)).toBe(bound);
  });

  it('allows half a halala per line and half for the document at a 0% rate', () => {
    expect(maxRoundingFor(3n, basisPoints(0n))).toBe(2n);
  });
});

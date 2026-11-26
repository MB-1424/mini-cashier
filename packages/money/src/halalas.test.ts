import { describe, expect, it } from 'vitest';
import { basisPoints } from './basis-points.ts';
import {
  addHalalas,
  halalas,
  halalasFromInteger,
  halalasToInteger,
  signedDifference,
  sumHalalas,
  type Halalas,
} from './halalas.ts';
import { quantity, quantityFromInteger } from './quantity.ts';

describe('halalas', () => {
  it('accepts zero and positive amounts', () => {
    expect([halalas(0n), halalas(15_000n)]).toEqual([0n, 15_000n]);
  });

  it('rejects a negative amount', () => {
    expect(() => halalas(-1n)).toThrow('cannot be negative');
  });

  it('adds two amounts', () => {
    expect(addHalalas(halalas(13_043n), halalas(1956n))).toBe(14_999n);
  });

  it('sums a list of amounts, and an empty list to zero', () => {
    expect([sumHalalas([halalas(1n), halalas(2n), halalas(3n)]), sumHalalas([])]).toEqual([6n, 0n]);
  });

  it('gives a signed difference in either direction', () => {
    const [more, less] = [halalas(15_000n), halalas(14_999n)];

    expect([signedDifference(more, less), signedDifference(less, more)]).toEqual([1n, -1n]);
  });
});

describe('halalas as JSON numbers', () => {
  it('reads a whole number of halalas', () => {
    expect(halalasFromInteger(15_000)).toBe(15_000n);
  });

  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])('rejects %d', (value) => {
    expect(() => halalasFromInteger(value)).toThrow('whole number of halalas');
  });

  it('rejects a negative number', () => {
    expect(() => halalasFromInteger(-5)).toThrow('cannot be negative');
  });

  it('writes an amount and a negative rounding as numbers', () => {
    const rounding = signedDifference(halalas(30n), halalas(31n));

    expect([halalasToInteger(halalas(15_000n)), halalasToInteger(rounding)]).toEqual([15_000, -1]);
  });

  it('writes the largest safe amount, in either sign', () => {
    const largest = halalas(BigInt(Number.MAX_SAFE_INTEGER));

    expect([
      halalasToInteger(largest),
      halalasToInteger(signedDifference(halalas(0n), largest)),
    ]).toEqual([Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER]);
  });

  it('refuses to write an amount that a JSON number cannot hold exactly', () => {
    const tooLarge = halalas(BigInt(Number.MAX_SAFE_INTEGER) + 1n);

    expect(() => halalasToInteger(tooLarge)).toThrow('too large');
  });

  it('refuses to write a negative amount that a JSON number cannot hold exactly', () => {
    const tooLarge = halalas(BigInt(Number.MAX_SAFE_INTEGER) + 1n);

    expect(() => halalasToInteger(signedDifference(halalas(0n), tooLarge))).toThrow('too large');
  });
});

describe('quantity', () => {
  it('accepts one or more whole units', () => {
    expect([quantity(1n), quantityFromInteger(13)]).toEqual([1n, 13n]);
  });

  it.each([0n, -1n])('rejects the quantity %d', (value) => {
    expect(() => quantity(value)).toThrow('at least one');
  });

  it.each([0.5, Number.NaN, 2 ** 53])('rejects the JSON number %d', (value) => {
    expect(() => quantityFromInteger(value)).toThrow('whole number');
  });

  it('rejects the JSON number zero', () => {
    expect(() => quantityFromInteger(0)).toThrow('at least one');
  });
});

describe('basisPoints', () => {
  it('accepts every rate from 0% to 100%', () => {
    expect([basisPoints(0n), basisPoints(1500n), basisPoints(10_000n)]).toEqual([
      0n,
      1500n,
      10_000n,
    ]);
  });

  it.each([-1n, 10_001n])('rejects the rate %d', (value) => {
    expect(() => basisPoints(value)).toThrow('between 0 and 10000');
  });
});

describe('brands (MON-6)', () => {
  it('does not let a quantity, a rate or a plain bigint stand in for money', () => {
    const amounts: Halalas[] = [halalas(1n)];
    // @ts-expect-error a quantity is not an amount of money
    amounts.push(quantity(1n));
    // @ts-expect-error a rate is not an amount of money
    amounts.push(basisPoints(1500n));
    // @ts-expect-error a plain bigint is not an amount of money until it is validated
    amounts.push(1n);
    // @ts-expect-error a signed difference is not a non-negative amount
    amounts.push(signedDifference(halalas(1n), halalas(2n)));

    expect(amounts).toHaveLength(5);
  });
});

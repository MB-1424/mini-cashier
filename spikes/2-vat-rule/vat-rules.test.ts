import { describe, expect, it } from 'vitest';
import { baskets } from './baskets.ts';
import { divideHalfUp, formatHalalas } from './halalas.ts';
import {
  candidateRules,
  lineNetWithBaseQuantity,
  lineNetWithUnitPrice,
  unitNetTimesQuantity,
} from './vat-rules.ts';

const ruleNames = ['line-net-unit-price', 'line-net-base-quantity', 'unit-net'] as const;
const basketNames = [
  'three-at-50',
  'thirteen-at-100',
  'ten-lines',
  'one-at-1',
  'hundred-at-0.95',
  'arabic-names',
] as const;
const everyCase = ruleNames.flatMap((rule) => basketNames.map((basket) => [rule, basket] as const));

describe('divideHalfUp', () => {
  it.each([
    [5n, 2n, 3n],
    [4n, 2n, 2n],
    [1n, 3n, 0n],
    [2n, 3n, 1n],
    [500_000n, 115n, 4348n],
  ])('rounds %d / %d to %d', (numerator, denominator, expected) => {
    expect(divideHalfUp(numerator, denominator)).toBe(expected);
  });

  it('refuses a negative amount instead of guessing a rounding direction', () => {
    expect(() => divideHalfUp(-1n, 2n)).toThrow(RangeError);
  });
});

describe('formatHalalas', () => {
  it.each([
    [13_043n, '130.43'],
    [5n, '0.05'],
    [0n, '0.00'],
    [-1n, '-0.01'],
    [130_000n, '1300.00'],
  ])('prints %d halalas as %s', (halalas, text) => {
    expect(formatHalalas(halalas)).toBe(text);
  });
});

describe('every candidate rule, on every basket', () => {
  it.each(everyCase)('%s on %s: the customer pays the shelf total', (rule, basket) => {
    const shelfTotal = baskets[basket].reduce(
      (total, line) => total + line.unitGrossHalalas * line.quantity,
      0n,
    );

    expect(candidateRules[rule](baskets[basket]).payableHalalas).toBe(shelfTotal);
  });

  it.each(everyCase)('%s on %s: the totals reconcile', (rule, basket) => {
    const document = candidateRules[rule](baskets[basket]);

    expect(document.netHalalas).toBe(
      document.lines.reduce((sum, line) => sum + line.netHalalas, 0n),
    );
    expect(document.inclusiveHalalas).toBe(document.netHalalas + document.vatHalalas);
    expect(document.payableHalalas).toBe(document.inclusiveHalalas + document.roundingHalalas);
  });
});

describe('the plan rule (line net), 3 × 50.00', () => {
  it('gives net 130.43, VAT 19.56, total 149.99 and a rounding of one halala', () => {
    const document = lineNetWithUnitPrice(baskets['three-at-50']);

    expect(document).toMatchObject({
      netHalalas: 13_043n,
      vatHalalas: 1956n,
      inclusiveHalalas: 14_999n,
      roundingHalalas: 1n,
      payableHalalas: 15_000n,
    });
  });

  it('shows a unit price that does not multiply back to the line net', () => {
    const line = lineNetWithUnitPrice(baskets['three-at-50']).lines[0];

    expect(line).toMatchObject({ priceHalalas: 4348n, netHalalas: 13_043n });
  });

  it('can instead show the price for the whole quantity, which always agrees', () => {
    const line = lineNetWithBaseQuantity(baskets['three-at-50']).lines[0];

    expect(line).toMatchObject({ priceHalalas: 13_043n, baseQuantity: 3n, netHalalas: 13_043n });
  });
});

describe('the unit-first rule', () => {
  it('keeps price × quantity equal to the line net, at the cost of a larger rounding', () => {
    const document = unitNetTimesQuantity(baskets['thirteen-at-100']);

    expect(document).toMatchObject({
      netHalalas: 113_048n,
      vatHalalas: 16_957n,
      inclusiveHalalas: 130_005n,
      roundingHalalas: -5n,
    });
  });

  it('drifts 45 halalas from the shelf total on 100 × 0.95', () => {
    expect(unitNetTimesQuantity(baskets['hundred-at-0.95']).roundingHalalas).toBe(-45n);
  });
});

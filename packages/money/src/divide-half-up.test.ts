import { describe, expect, it } from 'vitest';
import { divideHalfUp } from './divide-half-up.ts';

describe('divideHalfUp', () => {
  it.each([
    [0n, 1n, 0n],
    [1n, 2n, 1n],
    [3n, 2n, 2n],
    [4n, 2n, 2n],
    [1n, 3n, 0n],
    [2n, 3n, 1n],
    [49n, 100n, 0n],
    [50n, 100n, 1n],
    [149n, 100n, 1n],
    [150n, 100n, 2n],
    [15_000n * 10_000n, 11_500n, 13_043n],
  ])('rounds %d / %d to %d (ties go up)', (numerator, denominator, expected) => {
    expect(divideHalfUp(numerator, denominator)).toBe(expected);
  });

  it('stays exact far beyond the range of a float', () => {
    expect(divideHalfUp(9_007_199_254_740_993n * 3n, 3n)).toBe(9_007_199_254_740_993n);
  });

  it('refuses a negative numerator instead of guessing a rounding direction', () => {
    expect(() => divideHalfUp(-1n, 2n)).toThrow('does not round negative amounts');
  });

  it.each([0n, -2n])('refuses the denominator %d', (denominator) => {
    expect(() => divideHalfUp(1n, denominator)).toThrow('needs a positive denominator');
  });
});

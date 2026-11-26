/**
 * The one rounding function (MON-4): integer division rounded half up.
 * `bigint` division truncates, so the half is added before dividing.
 * Rule for negative values: there is none. Money amounts are never negative here, so a
 * negative numerator or a non-positive denominator is a bug and throws.
 */
export function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n) {
    throw new RangeError('divideHalfUp does not round negative amounts');
  }
  if (denominator <= 0n) {
    throw new RangeError('divideHalfUp needs a positive denominator');
  }
  return (numerator * 2n + denominator) / (denominator * 2n);
}

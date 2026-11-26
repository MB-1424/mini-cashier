declare const basisPointsBrand: unique symbol;

/** A rate in basis points: 1500 is 15% (MON-7). Never a fraction such as 0.15. */
export type BasisPoints = bigint & { readonly [basisPointsBrand]: true };

/** One whole (100%) in basis points. */
export const wholeInBasisPoints = 10_000n;

/** Brands a rate between 0% and 100%. Throws outside that range. */
export function basisPoints(value: bigint): BasisPoints {
  if (value < 0n || value > wholeInBasisPoints) {
    throw new RangeError('a rate must be between 0 and 10000 basis points');
  }
  return value as BasisPoints;
}

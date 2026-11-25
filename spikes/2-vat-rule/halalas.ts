// Spike 2 only: the integer helpers the candidate VAT rules need. The real ones are built in
// `packages/money` in Step 2 (MON-2); nothing imports this file from the app.

/** Integer division rounded half up. Both operands must be non-negative. */
export function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (numerator < 0n || denominator <= 0n) {
    throw new RangeError('divideHalfUp takes a non-negative numerator and a positive denominator');
  }
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/** Prints halalas as riyals with two decimals, for example 13043n as "130.43". No float is used. */
export function formatHalalas(halalas: bigint): string {
  const sign = halalas < 0n ? '-' : '';
  const absolute = halalas < 0n ? -halalas : halalas;
  return `${sign}${String(absolute / 100n)}.${String(absolute % 100n).padStart(2, '0')}`;
}

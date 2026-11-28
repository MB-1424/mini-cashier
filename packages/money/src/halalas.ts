// Money is integer halalas (1 riyal = 100 halalas), held as `bigint` so that a float can never
// be mixed in: TypeScript rejects `bigint + number` (MON-1, outcome O2).
// The brands make a quantity or a rate unusable where money is expected (MON-6). A brand is
// created only by the functions in this file.

declare const halalasBrand: unique symbol;
declare const signedHalalasBrand: unique symbol;

/** A non-negative amount of money in halalas. */
export type Halalas = bigint & { readonly [halalasBrand]: true };

/** An amount that may be negative: only the payable rounding amount of a document. */
export type SignedHalalas = bigint & { readonly [signedHalalasBrand]: true };

/** Largest amount that survives a JSON number unchanged. */
const maxSafeHalalas = BigInt(Number.MAX_SAFE_INTEGER);

/** Brands a non-negative integer as an amount. Throws on a negative value. */
export function halalas(value: bigint): Halalas {
  if (value < 0n) {
    throw new RangeError('an amount of money cannot be negative');
  }
  // The single place where the brand is applied.
  return value as Halalas;
}

/** Brands the difference `left − right`, which may be negative. */
export function signedDifference(left: Halalas, right: Halalas): SignedHalalas {
  return (left - right) as SignedHalalas;
}

export function addHalalas(left: Halalas, right: Halalas): Halalas {
  return halalas(left + right);
}

export function sumHalalas(amounts: readonly Halalas[]): Halalas {
  return halalas(amounts.reduce((total, amount) => total + amount, 0n));
}

/**
 * Converts an integer that arrived as a JSON number (MON-10). Throws when the number is not a
 * non-negative safe integer; the API schema rejects such input before this is reached.
 */
export function halalasFromInteger(value: number): Halalas {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('an amount of money must be a whole number of halalas');
  }
  return halalas(BigInt(value));
}

/** Converts an amount to a JSON number. Throws rather than lose precision. */
export function halalasToInteger(amount: Halalas | SignedHalalas): number {
  if (amount > maxSafeHalalas || amount < -maxSafeHalalas) {
    throw new RangeError('the amount is too large to be sent as a JSON number');
  }
  return Number(amount);
}

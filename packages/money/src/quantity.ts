declare const quantityBrand: unique symbol;

/** A whole number of units, at least one (MON-7). */
export type Quantity = bigint & { readonly [quantityBrand]: true };

/** Brands a positive integer as a quantity. Throws on zero or a negative value. */
export function quantity(value: bigint): Quantity {
  if (value <= 0n) {
    throw new RangeError('a quantity must be at least one');
  }
  return value as Quantity;
}

/** Converts a JSON number to a quantity. Throws when it is not a positive safe integer. */
export function quantityFromInteger(value: number): Quantity {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('a quantity must be a whole number');
  }
  return quantity(BigInt(value));
}

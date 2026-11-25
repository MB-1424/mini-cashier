import { divideHalfUp } from './halalas.ts';

// Candidate VAT rules for shelf prices that include 15% VAT (plan E3). Each takes a basket and
// returns every amount a simplified tax invoice carries. All arithmetic is in integer halalas.

const vatRateBasisPoints = 1500n;
const basisPoints = 10_000n;

export interface BasketLine {
  readonly name: string;
  /** Shelf price of one unit, VAT included. */
  readonly unitGrossHalalas: bigint;
  readonly quantity: bigint;
}

export interface DocumentLine {
  readonly name: string;
  readonly quantity: bigint;
  /** Item net price (BT-146). */
  readonly priceHalalas: bigint;
  /** Item price base quantity (BT-149), when the price is for more than one unit. */
  readonly baseQuantity: bigint | null;
  /** Line net amount (BT-131). */
  readonly netHalalas: bigint;
  /** Line VAT amount (KSA-11). */
  readonly vatHalalas: bigint;
  /** Line amount with VAT (KSA-12). */
  readonly withVatHalalas: bigint;
}

export interface DocumentAmounts {
  readonly lines: readonly DocumentLine[];
  /** Sum of line net amounts (BT-106), also the taxable amount. */
  readonly netHalalas: bigint;
  readonly vatHalalas: bigint;
  /** Net plus VAT (BT-112). */
  readonly inclusiveHalalas: bigint;
  /** Payable rounding amount (BT-114): what brings the total back to the shelf total. */
  readonly roundingHalalas: bigint;
  /** What the customer pays (BT-115): always the shelf total. */
  readonly payableHalalas: bigint;
}

export type VatRule = (basket: readonly BasketLine[]) => DocumentAmounts;

/** Net amount inside a VAT-inclusive amount: gross × 100 / 115, rounded half up. */
function netOfGross(grossHalalas: bigint): bigint {
  return divideHalfUp(grossHalalas * basisPoints, basisPoints + vatRateBasisPoints);
}

function vatOfNet(netHalalas: bigint): bigint {
  return divideHalfUp(netHalalas * vatRateBasisPoints, basisPoints);
}

function shelfTotal(basket: readonly BasketLine[]): bigint {
  return basket.reduce((total, line) => total + line.unitGrossHalalas * line.quantity, 0n);
}

function totalsOf(lines: readonly DocumentLine[], payableHalalas: bigint): DocumentAmounts {
  const netHalalas = lines.reduce((total, line) => total + line.netHalalas, 0n);
  const vatHalalas = vatOfNet(netHalalas);
  const inclusiveHalalas = netHalalas + vatHalalas;
  return {
    lines,
    netHalalas,
    vatHalalas,
    inclusiveHalalas,
    roundingHalalas: payableHalalas - inclusiveHalalas,
    payableHalalas,
  };
}

function lineOf(
  line: BasketLine,
  netHalalas: bigint,
  price: Pick<DocumentLine, 'priceHalalas' | 'baseQuantity'>,
): DocumentLine {
  const vatHalalas = vatOfNet(netHalalas);
  return {
    name: line.name,
    quantity: line.quantity,
    ...price,
    netHalalas,
    vatHalalas,
    withVatHalalas: netHalalas + vatHalalas,
  };
}

/**
 * Plan E3, price shown per unit: the line net is taken out of the line's shelf amount, and the
 * unit price is the rounded net of one unit. Quantity × price may differ from the line net.
 */
export const lineNetWithUnitPrice: VatRule = (basket) =>
  totalsOf(
    basket.map((line) =>
      lineOf(line, netOfGross(line.unitGrossHalalas * line.quantity), {
        priceHalalas: netOfGross(line.unitGrossHalalas),
        baseQuantity: null,
      }),
    ),
    shelfTotal(basket),
  );

/**
 * Plan E3, price shown for the whole quantity: same amounts as above, but the item price is
 * the line net "per <quantity> units" (base quantity), so price and line net always agree.
 */
export const lineNetWithBaseQuantity: VatRule = (basket) =>
  totalsOf(
    basket.map((line) => {
      const netHalalas = netOfGross(line.unitGrossHalalas * line.quantity);
      return lineOf(line, netHalalas, { priceHalalas: netHalalas, baseQuantity: line.quantity });
    }),
    shelfTotal(basket),
  );

/**
 * Unit first: the net price of one unit is rounded once, and the line net is quantity × that
 * price. Price and line net always agree, but the rounding of one unit is multiplied by the
 * quantity, so the gap to the shelf total grows with the quantity.
 */
export const unitNetTimesQuantity: VatRule = (basket) =>
  totalsOf(
    basket.map((line) => {
      const priceHalalas = netOfGross(line.unitGrossHalalas);
      return lineOf(line, priceHalalas * line.quantity, { priceHalalas, baseQuantity: null });
    }),
    shelfTotal(basket),
  );

export const candidateRules = {
  'line-net-unit-price': lineNetWithUnitPrice,
  'line-net-base-quantity': lineNetWithBaseQuantity,
  'unit-net': unitNetTimesQuantity,
} as const satisfies Readonly<Record<string, VatRule>>;

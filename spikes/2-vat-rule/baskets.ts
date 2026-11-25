import type { BasketLine } from './vat-rules.ts';

// The awkward baskets named in plan E3, plus two edge cases. Prices are shelf prices in
// halalas, VAT included.
export const baskets = {
  'three-at-50': [{ name: 'Item at 50.00', unitGrossHalalas: 5000n, quantity: 3n }],
  'thirteen-at-100': [{ name: 'Item at 100.00', unitGrossHalalas: 10_000n, quantity: 13n }],
  'ten-lines': [
    { name: 'Water', unitGrossHalalas: 100n, quantity: 7n },
    { name: 'Tea', unitGrossHalalas: 250n, quantity: 3n },
    { name: 'Coffee', unitGrossHalalas: 375n, quantity: 2n },
    { name: 'Sandwich', unitGrossHalalas: 999n, quantity: 3n },
    { name: 'Gum', unitGrossHalalas: 50n, quantity: 11n },
    { name: 'Juice', unitGrossHalalas: 1200n, quantity: 1n },
    { name: 'Dates', unitGrossHalalas: 725n, quantity: 6n },
    { name: 'Honey', unitGrossHalalas: 1995n, quantity: 2n },
    { name: 'Bread', unitGrossHalalas: 410n, quantity: 9n },
    { name: 'Oil', unitGrossHalalas: 3333n, quantity: 4n },
  ],
  'one-at-1': [{ name: 'Item at 1.00', unitGrossHalalas: 100n, quantity: 1n }],
  'hundred-at-0.95': [{ name: 'Item at 0.95', unitGrossHalalas: 95n, quantity: 100n }],
  'arabic-names': [
    { name: 'قهوة عربية', unitGrossHalalas: 2300n, quantity: 2n },
    { name: 'شاي بالنعناع', unitGrossHalalas: 1150n, quantity: 3n },
    { name: 'ماء', unitGrossHalalas: 690n, quantity: 5n },
  ],
} as const satisfies Readonly<Record<string, readonly BasketLine[]>>;

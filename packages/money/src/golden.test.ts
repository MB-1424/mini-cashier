import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { basisPoints } from './basis-points.ts';
import { halalas, halalasToInteger } from './halalas.ts';
import { priceDocument, type PricedDocument } from './price-document.ts';
import { priceRefund } from './price-refund.ts';
import { quantity } from './quantity.ts';

// The approved reference figures (tests/golden, TST-9). The expected values in those files
// were calculated independently of this package.
const goldenRoot = path.join(import.meta.dirname, '..', '..', '..', 'tests', 'golden');

interface GoldenFile {
  readonly vatRateBasisPoints: number;
  readonly lines: readonly Readonly<Record<string, number | string>>[];
  readonly expected: unknown;
}

function isGoldenFile(value: unknown): value is GoldenFile {
  return (
    typeof value === 'object' &&
    value !== null &&
    'vatRateBasisPoints' in value &&
    typeof value.vatRateBasisPoints === 'number' &&
    'lines' in value &&
    Array.isArray(value.lines) &&
    'expected' in value
  );
}

function readGolden(folder: string): readonly (readonly [string, GoldenFile])[] {
  return readdirSync(path.join(goldenRoot, folder))
    .filter((fileName) => fileName.endsWith('.json'))
    .map((fileName) => {
      const golden: unknown = JSON.parse(
        readFileSync(path.join(goldenRoot, folder, fileName), 'utf8'),
      );
      if (!isGoldenFile(golden)) {
        throw new Error(`${fileName} is not a golden file`);
      }
      return [fileName, golden] as const;
    });
}

/** The document in the shape of a golden file's `expected` block. */
function toGoldenShape(document: PricedDocument): unknown {
  return {
    lines: document.lines.map((line) => ({
      grossHalalas: halalasToInteger(line.gross),
      netHalalas: halalasToInteger(line.net),
      vatHalalas: halalasToInteger(line.vat),
      netWithVatHalalas: halalasToInteger(line.netWithVat),
    })),
    netHalalas: halalasToInteger(document.net),
    vatHalalas: halalasToInteger(document.vat),
    totalWithVatHalalas: halalasToInteger(document.totalWithVat),
    roundingHalalas: halalasToInteger(document.rounding),
    payableHalalas: halalasToInteger(document.payable),
  };
}

const amount = (value: number | string | undefined): bigint => BigInt(value ?? -1);

describe('golden baskets', () => {
  it.each(readGolden('baskets'))('prices %s exactly as approved', (_fileName, golden) => {
    const document = priceDocument(
      golden.lines.map((line) => ({
        unitPrice: halalas(amount(line.unitPriceHalalas)),
        quantity: quantity(amount(line.quantity)),
      })),
      basisPoints(BigInt(golden.vatRateBasisPoints)),
    );

    expect(toGoldenShape(document)).toEqual(golden.expected);
  });

  it('covers every approved basket', () => {
    expect(readGolden('baskets')).toHaveLength(8);
  });
});

describe('golden refunds', () => {
  it.each(readGolden('refunds'))(
    'prices the refund %s exactly as approved',
    (_fileName, golden) => {
      const document = priceRefund(
        golden.lines.map((line) => ({
          unitPrice: halalas(amount(line.unitPriceHalalas)),
          quantitySold: quantity(amount(line.quantitySold)),
          netSold: halalas(amount(line.netSoldHalalas)),
          quantityAlreadyRefunded: amount(line.quantityAlreadyRefunded),
          quantity: quantity(amount(line.quantity)),
        })),
        basisPoints(BigInt(golden.vatRateBasisPoints)),
      );

      expect(toGoldenShape(document)).toEqual(golden.expected);
    },
  );

  it('covers every approved refund', () => {
    expect(readGolden('refunds')).toHaveLength(4);
  });
});

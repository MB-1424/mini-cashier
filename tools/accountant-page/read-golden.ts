import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { GoldenFigures } from './render.ts';

const goldenSchema = z.object({
  titleAr: z.string().min(1),
  lines: z.array(z.object({ unitPriceHalalas: z.int(), quantity: z.int() })),
  expected: z.object({
    netHalalas: z.int(),
    vatHalalas: z.int(),
    totalWithVatHalalas: z.int(),
    roundingHalalas: z.int(),
    payableHalalas: z.int(),
  }),
});

/** The baskets and refunds shown on the page, in the order they appear. */
export const pageOrder = {
  baskets: [
    'three-at-50',
    'thirteen-at-100',
    'ten-lines',
    'arabic-names',
    'hundred-at-0.95',
    'one-at-1',
    'five-halalas',
    'negative-rounding',
  ],
  refunds: [
    'three-at-50-all',
    'three-at-50-first-unit',
    'three-at-50-second-unit',
    'three-at-50-third-unit',
  ],
} as const;

/** Reads the named golden files of one folder under tests/golden. */
export function readGolden(
  repoRoot: string,
  folder: keyof typeof pageOrder,
): readonly GoldenFigures[] {
  return pageOrder[folder].map((name) =>
    goldenSchema.parse(
      JSON.parse(
        readFileSync(path.join(repoRoot, 'tests', 'golden', folder, `${name}.json`), 'utf8'),
      ),
    ),
  );
}

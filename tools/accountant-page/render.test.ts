import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { readGolden } from './read-golden.ts';
import { formatRiyals, renderAccountantPage } from './render.ts';

const repoRoot = path.join(import.meta.dirname, '..', '..');

describe('formatRiyals', () => {
  it.each([
    [13_043, '130.43'],
    [5, '0.05'],
    [0, '0.00'],
    [130_000, '1300.00'],
    [-1, '−0.01'],
  ])('prints %d halalas as %s', (halalas, text) => {
    expect(formatRiyals(halalas)).toBe(text);
  });
});

describe('the accountant page', () => {
  it('is exactly what the golden files produce, so its figures are the tested ones', () => {
    const committed = readFileSync(
      path.join(repoRoot, 'docs', 'accountant', 'reference-figures-ar.html'),
      'utf8',
    );

    expect(
      renderAccountantPage(readGolden(repoRoot, 'baskets'), readGolden(repoRoot, 'refunds')),
    ).toBe(committed);
  });

  it('shows the 3 × 50.00 sale with its net, VAT, total, rounding and amount paid', () => {
    const page = renderAccountantPage(readGolden(repoRoot, 'baskets'), []);

    expect(page).toContain(
      '<td>3 حبات بسعر 50.00</td><td>3 بسعر 50.00</td><td dir="ltr">130.43</td><td dir="ltr">19.56</td><td dir="ltr">149.99</td><td dir="ltr">0.01</td><td dir="ltr">150.00</td>',
    );
  });

  it('carries a signature block for the accountant', () => {
    const page = renderAccountantPage([], []);

    expect(page).toContain('اسم المحاسب:');
    expect(page).toContain('التوقيع:');
  });
});

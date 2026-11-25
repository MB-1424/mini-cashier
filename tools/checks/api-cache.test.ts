import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkApiCache } from './api-cache.ts';

const route = 'apps/web/src/app/api/v1/sales/route.ts';

describe('checkApiCache', () => {
  it.each([
    'export const revalidate = 60;',
    "export const dynamic = 'force-static';",
    "'use cache';",
    "export const runtime = 'edge';",
  ])('rejects an API route containing: %s', (line) => {
    expect(checkApiCache(treeOf({ [route]: line }))).toHaveLength(1);
  });

  it('accepts an uncached API route', () => {
    expect(checkApiCache(treeOf({ [route]: 'export function GET() {}' }))).toEqual([]);
  });

  it('does not apply outside the API folder', () => {
    const page = 'apps/web/src/app/page.tsx';

    expect(checkApiCache(treeOf({ [page]: 'export const revalidate = 60;' }))).toEqual([]);
  });
});

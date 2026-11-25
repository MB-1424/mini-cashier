import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkFileNames } from './file-names.ts';

describe('checkFileNames', () => {
  it.each([
    'apps/web/src/server/utils.ts',
    'apps/web/src/server/helpers/format.ts',
    'services/zatca-signer/src/Common.php',
  ])('rejects the catch-all name in %s', (filePath) => {
    expect(checkFileNames(treeOf({ [filePath]: '' }))).toHaveLength(1);
  });

  it('accepts a file named after its job', () => {
    expect(checkFileNames(treeOf({ 'apps/web/src/server/health/read-health.ts': '' }))).toEqual([]);
  });
});

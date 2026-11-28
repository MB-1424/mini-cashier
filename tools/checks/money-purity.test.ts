import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkMoneyPurity } from './money-purity.ts';

describe('checkMoneyPurity', () => {
  it('accepts a file that imports only from inside the package', () => {
    const tree = treeOf({
      'packages/money/src/allocate.ts': "import { divideHalfUp } from './divide-half-up.ts';\n",
    });

    expect(checkMoneyPurity(tree)).toEqual([]);
  });

  it.each([
    "import { readFileSync } from 'node:fs';",
    "import { z } from 'zod';",
    "import { getEnv } from '../../../apps/web/src/server/env';",
    "import 'server-only';",
  ])('reports the outside import: %s', (line) => {
    const tree = treeOf({ 'packages/money/src/price-document.ts': `${line}\n` });

    expect(checkMoneyPurity(tree).map((finding) => finding.rule)).toEqual(['MON-2']);
  });

  it('lets the tests of the package import their test tools', () => {
    const tree = treeOf({
      'packages/money/src/allocate.test.ts': "import { describe } from 'vitest';\n",
    });

    expect(checkMoneyPurity(tree)).toEqual([]);
  });

  it('does not apply outside the money package', () => {
    const tree = treeOf({ 'apps/web/src/server/env.ts': "import { z } from 'zod';\n" });

    expect(checkMoneyPurity(tree)).toEqual([]);
  });
});

import type { RepoCheck } from './check.ts';

// MON-2: `packages/money` is pure. Its production files import only from inside the package:
// no Node API, no library, nothing from the app. (Its tests may import test tools.)
const moneySource = /^packages\/money\/src\/.+\.ts$/;
const importSpecifier = /(?:from|import)\s+['"]([^'"]+)['"]/g;

export const checkMoneyPurity: RepoCheck = (tree) =>
  [...tree.sources]
    .filter(([filePath]) => moneySource.test(filePath) && !filePath.endsWith('.test.ts'))
    .flatMap(([filePath, source]) =>
      [...source.matchAll(importSpecifier)]
        .map((match) => match[1] ?? '')
        .filter((specifier) => !specifier.startsWith('./'))
        .map((specifier) => ({
          rule: 'MON-2',
          file: filePath,
          message: `the money package imports "${specifier}" from outside itself`,
        })),
    );

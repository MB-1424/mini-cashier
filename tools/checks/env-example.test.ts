import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkEnvExample, envExamplePath, envModulePath } from './env-example.ts';

const envModule =
  'const envSchema = z.object({\n  APP_ENV: z.enum([]),\n  DATABASE_URL: z\n    .string(),\n});\n';

describe('checkEnvExample', () => {
  it('accepts an example file that lists exactly the names the env module reads', () => {
    const tree = treeOf({
      [envModulePath]: envModule,
      [envExamplePath]: '# comment\nAPP_ENV=\nDATABASE_URL=\n',
    });

    expect(checkEnvExample(tree)).toEqual([]);
  });

  it('reports a variable the env module reads that is not listed', () => {
    const tree = treeOf({ [envModulePath]: envModule, [envExamplePath]: 'APP_ENV=\n' });

    expect(checkEnvExample(tree).map((finding) => finding.message)).toEqual([
      'DATABASE_URL is read by the env module but is not listed',
    ]);
  });

  it('reports a listed variable that nothing reads', () => {
    const tree = treeOf({
      [envModulePath]: envModule,
      [envExamplePath]: 'APP_ENV=\nDATABASE_URL=\nOLD_NAME=\n',
    });

    expect(checkEnvExample(tree).map((finding) => finding.message)).toEqual([
      'OLD_NAME is listed but the env module does not read it',
    ]);
  });

  it('reports a value in the example file', () => {
    const tree = treeOf({
      [envModulePath]: envModule,
      [envExamplePath]: 'APP_ENV=staging\nDATABASE_URL=\n',
    });

    expect(checkEnvExample(tree).map((finding) => finding.message)).toEqual([
      'APP_ENV has a value; the example file holds names only',
    ]);
  });
});

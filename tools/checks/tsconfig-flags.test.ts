import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { baseConfigPath, checkTsconfigFlags, requiredFlags } from './tsconfig-flags.ts';

const allFlags = Object.fromEntries(requiredFlags.map((flag) => [flag, true]));
const base = JSON.stringify({ compilerOptions: allFlags });
const child = (compilerOptions: Readonly<Record<string, unknown>>): string =>
  JSON.stringify({ extends: '../../tsconfig.base.json', compilerOptions });

describe('checkTsconfigFlags', () => {
  it('accepts a base with every strict flag and a child that only extends it', () => {
    const tree = treeOf({
      [baseConfigPath]: base,
      'apps/web/tsconfig.json': child({ jsx: 'react-jsx' }),
    });

    expect(checkTsconfigFlags(tree)).toEqual([]);
  });

  it.each(requiredFlags)('reports a base where %s is switched off', (flag) => {
    const weakened = JSON.stringify({ compilerOptions: { ...allFlags, [flag]: false } });

    const findings = checkTsconfigFlags(treeOf({ [baseConfigPath]: weakened }));

    expect(findings.map((finding) => finding.message)).toEqual([`${flag} is not true`]);
  });

  it('reports a child config that relaxes a flag', () => {
    const tree = treeOf({
      [baseConfigPath]: base,
      'apps/web/tsconfig.json': child({ strict: false }),
    });

    expect(checkTsconfigFlags(tree).map((finding) => finding.message)).toEqual([
      'sets strict again; it belongs in tsconfig.base.json only',
    ]);
  });

  it('reports a config that does not extend the base', () => {
    const tree = treeOf({ [baseConfigPath]: base, 'tools/tsconfig.json': '{}' });

    expect(checkTsconfigFlags(tree).map((finding) => finding.message)).toEqual([
      'does not extend tsconfig.base.json',
    ]);
  });

  it('reports a repository without the base config', () => {
    expect(checkTsconfigFlags(treeOf({}))).toHaveLength(1);
  });
});

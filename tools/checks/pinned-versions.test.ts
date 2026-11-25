import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkPinnedVersions } from './pinned-versions.ts';

const manifest = (version: string): string =>
  JSON.stringify({ dependencies: { zod: '4.6.7' }, devDependencies: { vitest: version } });

describe('checkPinnedVersions', () => {
  it('accepts exact versions', () => {
    expect(checkPinnedVersions(treeOf({ 'package.json': manifest('5.1.2') }))).toEqual([]);
  });

  it.each(['^5.1.2', '~5.1.2', '5.x', 'latest', '>=5', '*'])('rejects the range %s', (version) => {
    const findings = checkPinnedVersions(treeOf({ 'apps/web/package.json': manifest(version) }));

    expect(findings.map((finding) => finding.message)).toEqual([
      `vitest is not pinned to an exact version (${version})`,
    ]);
  });
});

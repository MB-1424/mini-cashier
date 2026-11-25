import { z } from 'zod';
import type { RepoCheck } from './check.ts';

// TS-2 and SEC-12: every npm dependency is pinned to one exact version, so an install is
// repeatable and an upgrade is always a visible, reviewed change.
const manifestSchema = z.object({
  dependencies: z.record(z.string(), z.string()).optional(),
  devDependencies: z.record(z.string(), z.string()).optional(),
});
const exactVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const manifestFile = /(?:^|\/)package\.json$/;

export const checkPinnedVersions: RepoCheck = (tree) =>
  [...tree.sources]
    .filter(([filePath]) => manifestFile.test(filePath))
    .flatMap(([filePath, source]) => {
      const manifest = manifestSchema.parse(JSON.parse(source));
      return Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })
        .filter(([, version]) => !exactVersion.test(version))
        .map(([name, version]) => ({
          rule: 'TS-2',
          file: filePath,
          message: `${name} is not pinned to an exact version (${version})`,
        }));
    });

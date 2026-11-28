import { checkApiCache } from './api-cache.ts';
import { checkDatabaseCoverage } from './database-coverage.ts';
import type { RepoCheck } from './check.ts';
import { checkEnvExample } from './env-example.ts';
import { checkFileNames } from './file-names.ts';
import { checkMigrations } from './migrations.ts';
import { checkMoneyPurity } from './money-purity.ts';
import { checkOutcomes } from './outcomes.ts';
import { checkPinnedVersions } from './pinned-versions.ts';
import { checkSecrets } from './secrets.ts';
import { checkTsconfigFlags } from './tsconfig-flags.ts';

/** Every repository check, in the order it is reported. */
export const allChecks: readonly RepoCheck[] = [
  checkSecrets,
  checkEnvExample,
  checkTsconfigFlags,
  checkPinnedVersions,
  checkApiCache,
  checkMigrations,
  checkDatabaseCoverage,
  checkMoneyPurity,
  checkOutcomes,
  checkFileNames,
];

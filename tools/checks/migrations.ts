import type { CheckFinding, RepoCheck } from './check.ts';

// DB-14: a migration is one forward-only file named `<14-digit time>_<what>.sql` that starts
// with a comment saying what, why, the risk and how to verify.
// DB-12: the local Data API configuration never exposes the `app` schema.
const migrationFolder = 'supabase/migrations/';
const migrationName = /^\d{14}_[a-z0-9_]+\.sql$/;
const headerParts = ['-- What:', '-- Why:', '-- Risk:', '-- Verify:'];
export const supabaseConfigPath = 'supabase/config.jsonc';

function checkMigration(filePath: string, source: string): readonly CheckFinding[] {
  const header = source.split('\n\n')[0] ?? '';
  const nameProblem = migrationName.test(filePath.slice(migrationFolder.length))
    ? []
    : [{ rule: 'DB-14', file: filePath, message: 'name is not <YYYYMMDDHHMMSS>_<what>.sql' }];
  const headerProblems = headerParts
    .filter((part) => !header.includes(part))
    .map((part) => ({ rule: 'DB-14', file: filePath, message: `header has no "${part}" line` }));
  return [...nameProblem, ...headerProblems];
}

function checkExposedSchemas(config: string): readonly CheckFinding[] {
  const exposed = /"schemas"\s*:\s*\[([^\]]*)\]/.exec(config)?.[1] ?? '';
  return exposed.includes('"app"')
    ? [
        {
          rule: 'DB-12',
          file: supabaseConfigPath,
          message: 'the `app` schema is exposed through the Data API',
        },
      ]
    : [];
}

export const checkMigrations: RepoCheck = (tree) => [
  ...[...tree.sources]
    .filter(([filePath]) => filePath.startsWith(migrationFolder))
    .flatMap(([filePath, source]) => checkMigration(filePath, source)),
  ...checkExposedSchemas(tree.sources.get(supabaseConfigPath) ?? ''),
];

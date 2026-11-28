import type { CheckFinding, RepoCheck } from './check.ts';

// DB-1: every named CHECK and UNIQUE constraint, every unique index and every trigger in the
// migrations is named in at least one database test. A unique key that includes the primary
// key column `id` exists only to support a composite foreign key and is implied by the
// primary key, so it is exempt.

const migration = /^supabase\/migrations\/.+\.sql$/;
const databaseTest = /^supabase\/tests\/.+\.(?:sql|psql)$/;

const constraintPattern = /constraint\s+(\w+)\s+(check|unique)\s*\(([^)]*)\)/gi;
const uniqueIndexPattern = /create\s+unique\s+index\s+(\w+)/gi;
const triggerPattern = /create\s+(?:constraint\s+)?trigger\s+(\w+)/gi;

function namesIn(source: string): readonly string[] {
  const constraints = [...source.matchAll(constraintPattern)]
    .filter((match) => {
      const kind = (match[2] ?? '').toLowerCase();
      const columns = (match[3] ?? '').split(',').map((column) => column.trim());
      return kind === 'check' || !columns.includes('id');
    })
    .map((match) => match[1] ?? '');
  const uniqueIndexes = [...source.matchAll(uniqueIndexPattern)].map((match) => match[1] ?? '');
  const triggers = [...source.matchAll(triggerPattern)].map((match) => match[1] ?? '');
  return [...constraints, ...uniqueIndexes, ...triggers];
}

export const checkDatabaseCoverage: RepoCheck = (tree) => {
  const tests = [...tree.sources]
    .filter(([filePath]) => databaseTest.test(filePath))
    .map(([, source]) => source)
    .join('\n');
  return [...tree.sources]
    .filter(([filePath]) => migration.test(filePath))
    .flatMap(([filePath, source]) =>
      namesIn(source)
        .filter((name) => !new RegExp(`\\b${name}\\b`).test(tests))
        .map((name): CheckFinding => ({
          rule: 'DB-1',
          file: filePath,
          message: `${name} is not named in any database test`,
        })),
    );
};

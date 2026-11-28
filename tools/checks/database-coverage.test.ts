import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkDatabaseCoverage } from './database-coverage.ts';

const migrationPath = 'supabase/migrations/20261128000000_x.sql';
const testPath = 'supabase/tests/database/x.test.sql';

describe('checkDatabaseCoverage', () => {
  it('accepts a constraint that a test names', () => {
    const tree = treeOf({
      [migrationPath]: 'constraint items_name_check check (char_length(name) > 0)',
      [testPath]: "select throws_like('...', '%items_name_check%', 'an item has a name');",
    });

    expect(checkDatabaseCoverage(tree)).toEqual([]);
  });

  it.each([
    [
      'a check constraint',
      'constraint items_name_check check (char_length(name) > 0)',
      'items_name_check',
    ],
    [
      'a unique constraint',
      'constraint users_store_id_code_key unique (store_id, code)',
      'users_store_id_code_key',
    ],
    [
      'a unique index',
      'create unique index payments_sale_id_key on app.payments (sale_id)',
      'payments_sale_id_key',
    ],
    [
      'a trigger',
      'create trigger sales_guard_update before update on app.sales',
      'sales_guard_update',
    ],
    [
      'a constraint trigger',
      'create constraint trigger sales_check_at_commit after insert',
      'sales_check_at_commit',
    ],
  ])('reports %s that no test names', (_kind, sql, name) => {
    const findings = checkDatabaseCoverage(treeOf({ [migrationPath]: sql, [testPath]: '' }));

    expect(findings.map((finding) => finding.message)).toEqual([
      `${name} is not named in any database test`,
    ]);
  });

  it('exempts a unique key that includes the primary key column', () => {
    const tree = treeOf({
      [migrationPath]: 'constraint sales_store_id_id_key unique (store_id, id)',
    });

    expect(checkDatabaseCoverage(tree)).toEqual([]);
  });

  it('does not count a longer name as a mention of a shorter one', () => {
    const tree = treeOf({
      [migrationPath]: 'constraint items_name_check check (true)',
      [testPath]: 'items_name_check_extra',
    });

    expect(checkDatabaseCoverage(tree)).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkMigrations, supabaseConfigPath } from './migrations.ts';

const header = '-- What: x\n-- Why: y\n-- Risk: none\n-- Verify: z\n\ncreate schema app;\n';

describe('checkMigrations', () => {
  it('accepts a well-named migration with a complete header', () => {
    const tree = treeOf({ 'supabase/migrations/20261125120000_create_app_schema.sql': header });

    expect(checkMigrations(tree)).toEqual([]);
  });

  it('reports a migration whose name has no timestamp', () => {
    const tree = treeOf({ 'supabase/migrations/create_app_schema.sql': header });

    expect(checkMigrations(tree).map((finding) => finding.message)).toEqual([
      'name is not <YYYYMMDDHHMMSS>_<what>.sql',
    ]);
  });

  it('reports each missing header line', () => {
    const tree = treeOf({
      'supabase/migrations/20261125120000_x.sql': '-- What: x\n-- Why: y\n\ncreate schema app;\n',
    });

    expect(checkMigrations(tree).map((finding) => finding.message)).toEqual([
      'header has no "-- Risk:" line',
      'header has no "-- Verify:" line',
    ]);
  });

  it('reports a Data API configuration that exposes the app schema', () => {
    const tree = treeOf({ [supabaseConfigPath]: '{ "api": { "schemas": ["public", "app"] } }' });

    expect(checkMigrations(tree).map((finding) => finding.rule)).toEqual(['DB-12']);
  });

  it('accepts a Data API configuration without the app schema', () => {
    const tree = treeOf({ [supabaseConfigPath]: '{ "api": { "schemas": ["public"] } }' });

    expect(checkMigrations(tree)).toEqual([]);
  });
});

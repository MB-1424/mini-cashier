import { describe, expect, it } from 'vitest';
import type { TreeState } from '../repo/tree-state.ts';
import type { Approval } from './approvals.ts';
import { evaluateGuard } from './evaluate.ts';

// Skip markers are assembled from parts so that this file does not itself contain one.
const skipCall = ['it', 'skip'].join('.');
const onlyCall = ['it', 'only'].join('.');

/** Builds a tree where the blob id of a file is derived from its content. */
function tree(files: Readonly<Record<string, string>>): TreeState {
  const entries = Object.entries(files);
  return {
    blobs: new Map(entries.map(([filePath, source]) => [filePath, `blob:${source}`])),
    sources: new Map(entries),
  };
}

const twoTests = "it('adds', () => {});\nit('subtracts', () => {});\n";
const oneTest = "it('adds', () => {});\n";

describe('evaluateGuard', () => {
  it('passes when tests are only added', () => {
    const base = tree({ 'a.test.ts': oneTest });
    const head = tree({ 'a.test.ts': twoTests, 'b.test.ts': oneTest });

    const report = evaluateGuard(base, head, []);

    expect(report.violations).toEqual([]);
  });

  it('reports the number of tests per suite on main and now', () => {
    const base = tree({ 'a.test.ts': oneTest });
    const head = tree({ 'a.test.ts': twoTests });

    const report = evaluateGuard(base, head, []);

    expect(report.counts).toContainEqual({ suite: 'vitest', base: 1, head: 2 });
  });

  it('fails when a suite has fewer tests than on main', () => {
    const base = tree({ 'a.test.ts': twoTests });
    const head = tree({ 'a.test.ts': oneTest });

    const report = evaluateGuard(base, head, []);

    expect(report.violations.map((violation) => violation.rule)).toEqual(['test-count-dropped']);
  });

  it('fails when a test file is deleted, even if another file gains tests', () => {
    const base = tree({ 'a.test.ts': oneTest });
    const head = tree({ 'b.test.ts': twoTests });

    const report = evaluateGuard(base, head, []);

    expect(report.violations).toEqual([
      expect.objectContaining({ rule: 'test-file-deleted', subject: 'a.test.ts' }),
    ]);
  });

  it('fails when a test is skipped', () => {
    const head = tree({ 'a.test.ts': `${skipCall}('adds', () => {});\n` });

    const report = evaluateGuard(tree({}), head, []);

    expect(report.violations).toEqual([
      expect.objectContaining({ rule: 'test-skipped', subject: 'a.test.ts' }),
    ]);
  });

  it('fails when a test is focused', () => {
    const head = tree({ 'a.test.ts': `${onlyCall}('adds', () => {});\n` });

    const report = evaluateGuard(tree({}), head, []);

    expect(report.violations.map((violation) => violation.rule)).toEqual(['test-skipped']);
  });

  it('fails when a migration that is on main is edited', () => {
    const base = tree({ 'supabase/migrations/1_a.sql': 'create table a ();' });
    const head = tree({ 'supabase/migrations/1_a.sql': 'create table a (x int);' });

    const report = evaluateGuard(base, head, []);

    expect(report.violations).toEqual([
      expect.objectContaining({
        rule: 'migration-changed',
        subject: 'supabase/migrations/1_a.sql',
      }),
    ]);
  });

  it('fails when a migration that is on main is removed', () => {
    const base = tree({ 'supabase/migrations/1_a.sql': 'create table a ();' });

    const report = evaluateGuard(base, tree({}), []);

    expect(report.violations.map((violation) => violation.rule)).toEqual(['migration-changed']);
  });

  it('allows a new migration next to the merged ones', () => {
    const base = tree({ 'supabase/migrations/1_a.sql': 'create table a ();' });
    const head = tree({
      'supabase/migrations/1_a.sql': 'create table a ();',
      'supabase/migrations/2_b.sql': 'create table b ();',
    });

    const report = evaluateGuard(base, head, []);

    expect(report.violations).toEqual([]);
  });

  it('fails when a golden file that is on main changes', () => {
    const base = tree({ 'tests/golden/basket-1.json': '{"total":1150}' });
    const head = tree({ 'tests/golden/basket-1.json': '{"total":1151}' });

    const report = evaluateGuard(base, head, []);

    expect(report.violations).toEqual([
      expect.objectContaining({ rule: 'golden-changed', subject: 'tests/golden/basket-1.json' }),
    ]);
  });

  it('allows a new golden file', () => {
    const head = tree({ 'tests/golden/basket-2.json': '{"total":2300}' });

    const report = evaluateGuard(tree({}), head, []);

    expect(report.violations).toEqual([]);
  });

  it('accepts a golden change that the owner approved, and reports the approval', () => {
    const base = tree({ 'tests/golden/basket-1.json': '{"total":1150}' });
    const head = tree({ 'tests/golden/basket-1.json': '{"total":1151}' });
    const approval: Approval = {
      rule: 'golden-changed',
      subject: 'tests/golden/basket-1.json',
      approvedOn: '2026-12-01',
      decision: 'D-9',
    };

    const report = evaluateGuard(base, head, [approval]);

    expect(report).toMatchObject({ violations: [], approvalsUsed: [approval] });
  });

  it('does not let an approval for one file excuse another file', () => {
    const base = tree({ 'tests/golden/basket-1.json': '{"total":1150}' });
    const head = tree({ 'tests/golden/basket-1.json': '{"total":1151}' });
    const approval: Approval = {
      rule: 'golden-changed',
      subject: 'tests/golden/basket-2.json',
      approvedOn: '2026-12-01',
      decision: 'D-9',
    };

    const report = evaluateGuard(base, head, [approval]);

    expect(report.violations.map((violation) => violation.rule)).toEqual(['golden-changed']);
  });
});

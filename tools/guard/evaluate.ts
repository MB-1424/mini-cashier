import type { TreeState } from '../repo/tree-state.ts';
import type { Approval } from './approvals.ts';
import {
  countTests,
  findSkipMarkers,
  isGolden,
  isMigration,
  suiteOf,
  suites,
  type Suite,
} from './suites.ts';

// The guard check (plan C4, CLAUDE.md section 2 items 5, 6 and 10). It fails when, compared
// with `main`: a suite has fewer tests, a test file is gone, a test is skipped or focused,
// a merged migration is edited, or a golden file changes.

export type GuardRule =
  | 'test-count-dropped'
  | 'test-file-deleted'
  | 'test-skipped'
  | 'migration-changed'
  | 'golden-changed';

export interface GuardFinding {
  readonly rule: GuardRule;
  /** The file path, or the suite name for `test-count-dropped`. */
  readonly subject: string;
  readonly message: string;
}

export interface SuiteCount {
  readonly suite: Suite;
  readonly base: number;
  readonly head: number;
}

export interface GuardReport {
  readonly counts: readonly SuiteCount[];
  readonly violations: readonly GuardFinding[];
  readonly approvalsUsed: readonly Approval[];
}

function countSuite(state: TreeState, suite: Suite): number {
  return [...state.sources]
    .filter(([filePath]) => suiteOf(filePath) === suite)
    .reduce((total, [, source]) => total + countTests(suite, source), 0);
}

function findDroppedCounts(counts: readonly SuiteCount[]): readonly GuardFinding[] {
  return counts
    .filter((count) => count.head < count.base)
    .map((count) => ({
      rule: 'test-count-dropped',
      subject: count.suite,
      message: `${count.suite} had ${String(count.base)} tests on main and has ${String(count.head)} now`,
    }));
}

function findDeletedTests(base: TreeState, head: TreeState): readonly GuardFinding[] {
  return [...base.blobs.keys()]
    .filter((filePath) => suiteOf(filePath) !== undefined && !head.blobs.has(filePath))
    .map((filePath) => ({
      rule: 'test-file-deleted',
      subject: filePath,
      message: 'a test file that exists on main was deleted or renamed',
    }));
}

function findSkippedTests(head: TreeState): readonly GuardFinding[] {
  return [...head.sources].flatMap(([filePath, source]) => {
    const suite = suiteOf(filePath);
    const markers = suite === undefined ? [] : findSkipMarkers(suite, source);
    return markers.map((marker) => ({
      rule: 'test-skipped',
      subject: filePath,
      message: `a test is skipped, focused or left unwritten: ${marker}`,
    }));
  });
}

function findChangedFiles(
  base: TreeState,
  head: TreeState,
  rule: 'migration-changed' | 'golden-changed',
): readonly GuardFinding[] {
  const isWatched = rule === 'migration-changed' ? isMigration : isGolden;
  const message =
    rule === 'migration-changed'
      ? 'a migration that is already on main was edited or removed (forward-only: add a new one)'
      : 'a golden file that is already on main was changed or removed (owner approval needed)';
  return [...base.blobs]
    .filter(([filePath, blobId]) => isWatched(filePath) && head.blobs.get(filePath) !== blobId)
    .map(([filePath]) => ({ rule, subject: filePath, message }));
}

function isApprovedBy(finding: GuardFinding, approval: Approval): boolean {
  return approval.rule === finding.rule && approval.subject === finding.subject;
}

/**
 * Compares the branch (`head`) with `main` (`base`).
 * `approvals` are the owner approvals added in this branch; they can excuse a changed golden
 * file, a deleted test file or a smaller suite, and nothing else.
 */
export function evaluateGuard(
  base: TreeState,
  head: TreeState,
  approvals: readonly Approval[],
): GuardReport {
  const counts = suites.map((suite) => ({
    suite,
    base: countSuite(base, suite),
    head: countSuite(head, suite),
  }));
  const findings = [
    ...findDroppedCounts(counts),
    ...findDeletedTests(base, head),
    ...findSkippedTests(head),
    ...findChangedFiles(base, head, 'migration-changed'),
    ...findChangedFiles(base, head, 'golden-changed'),
  ];
  return {
    counts,
    violations: findings.filter(
      (finding) => !approvals.some((approval) => isApprovedBy(finding, approval)),
    ),
    approvalsUsed: approvals.filter((approval) =>
      findings.some((finding) => isApprovedBy(finding, approval)),
    ),
  };
}

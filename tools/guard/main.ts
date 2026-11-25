import { parseArgs } from 'node:util';
import { git } from '../repo/git.ts';
import { readTreeAtRef, readWorkingTree } from '../repo/tree-state.ts';
import { approvalsAddedSince, approvalsPath, parseApprovals } from './approvals.ts';
import { evaluateGuard } from './evaluate.ts';
import { suiteOf } from './suites.ts';

// Usage: node tools/guard/main.ts [--base <git ref>]
// Compares the files on disk with the point where the branch left `--base` (default origin/main).

function wantsSource(filePath: string): boolean {
  return suiteOf(filePath) !== undefined || filePath === approvalsPath;
}

function run(): number {
  const repoRoot = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  const { values } = parseArgs({ options: { base: { type: 'string', default: 'origin/main' } } });
  const forkPoint = git(repoRoot, ['merge-base', values.base, 'HEAD']).trim();

  const base = readTreeAtRef(repoRoot, forkPoint, wantsSource);
  const head = readWorkingTree(repoRoot, wantsSource);
  const approvals = approvalsAddedSince(
    parseApprovals(base.sources.get(approvalsPath)),
    parseApprovals(head.sources.get(approvalsPath)),
  );
  const report = evaluateGuard(base, head, approvals);

  console.log(`guard: comparing the working tree with ${values.base} (${forkPoint.slice(0, 7)})`);
  for (const count of report.counts) {
    console.log(`  ${count.suite}: ${String(count.base)} tests on main, ${String(count.head)} now`);
  }
  for (const approval of report.approvalsUsed) {
    console.log(
      `  approved by the owner on ${approval.approvedOn} (${approval.decision}): ` +
        `${approval.rule} ${approval.subject}`,
    );
  }
  for (const violation of report.violations) {
    console.error(`  FAIL ${violation.rule}: ${violation.subject}: ${violation.message}`);
  }
  console.log(
    report.violations.length === 0
      ? 'guard: passed'
      : `guard: failed with ${String(report.violations.length)} finding(s)`,
  );
  return report.violations.length === 0 ? 0 : 1;
}

process.exitCode = run();

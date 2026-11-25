import { git } from '../repo/git.ts';
import { readWorkingTree } from '../repo/tree-state.ts';
import { allChecks } from './all-checks.ts';

// Usage: node tools/checks/main.ts
// Runs the small repository checks named in docs/CODING_STANDARDS.md over the files on disk.

const binaryFile = /\.(?:png|jpe?g|gif|webp|ico|pdf|ttf|otf|woff2?|jar|zip|gz|apk|aab|bin)$/i;

function run(): number {
  const repoRoot = git(process.cwd(), ['rev-parse', '--show-toplevel']).trim();
  const tree = readWorkingTree(repoRoot, (filePath) => !binaryFile.test(filePath));
  const findings = allChecks.flatMap((check) => check(tree));
  for (const finding of findings) {
    console.error(`  FAIL ${finding.rule}: ${finding.file}: ${finding.message}`);
  }
  console.log(
    findings.length === 0
      ? `repository checks: passed (${String(tree.blobs.size)} files)`
      : `repository checks: failed with ${String(findings.length)} finding(s)`,
  );
  return findings.length === 0 ? 0 : 1;
}

process.exitCode = run();

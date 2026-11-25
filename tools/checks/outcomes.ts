import type { TreeState } from '../repo/tree-state.ts';
import type { CheckFinding, RepoCheck } from './check.ts';

// TST-2: every outcome O1–O15 (plan Part D) has a row in docs/OUTCOMES.md. A row marked
// `proven` names a test that really exists in the named file; other rows are
// `pending (Step N)`.
export const outcomesPath = 'docs/OUTCOMES.md';
const outcomeIds = Array.from({ length: 15 }, (_, index) => `O${String(index + 1)}`);

interface OutcomeRow {
  readonly id: string;
  readonly testName: string;
  readonly file: string;
  readonly status: string;
}

function parseRows(markdown: string): readonly OutcomeRow[] {
  return [...markdown.matchAll(/^\|\s*(O\d+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|\s*$/gm)].map(
    (match) => ({
      id: match[1] ?? '',
      testName: (match[2] ?? '').trim(),
      file: (match[3] ?? '').trim().replaceAll('`', ''),
      status: (match[4] ?? '').trim(),
    }),
  );
}

function checkRow(row: OutcomeRow, tree: TreeState): string | undefined {
  if (/^pending \(Step [1-6]\)$/.test(row.status)) {
    return undefined;
  }
  if (row.status !== 'proven') {
    return `${row.id} has the status "${row.status}"; use "proven" or "pending (Step N)"`;
  }
  const source = tree.sources.get(row.file);
  if (source === undefined) {
    return `${row.id} names the test file "${row.file}", which does not exist`;
  }
  return row.testName !== '' && source.includes(row.testName)
    ? undefined
    : `${row.id} names the test "${row.testName}", which is not in ${row.file}`;
}

export const checkOutcomes: RepoCheck = (tree) => {
  const rows = parseRows(tree.sources.get(outcomesPath) ?? '');
  const finding = (message: string): CheckFinding => ({
    rule: 'TST-2',
    file: outcomesPath,
    message,
  });
  return [
    ...outcomeIds
      .filter((id) => !rows.some((row) => row.id === id))
      .map((id) => finding(`${id} has no row`)),
    ...rows.flatMap((row) => {
      const problem = checkRow(row, tree);
      return problem === undefined ? [] : [finding(problem)];
    }),
  ];
};

import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkOutcomes, outcomesPath } from './outcomes.ts';

const pendingRows = Array.from(
  { length: 15 },
  (_, index) => `| O${String(index + 1)} | — | — | pending (Step 2) |`,
);

function outcomesWith(firstRow: string): string {
  return [firstRow, ...pendingRows.slice(1)].join('\n');
}

describe('checkOutcomes', () => {
  it('accepts a file where every outcome is pending in a named step', () => {
    expect(checkOutcomes(treeOf({ [outcomesPath]: pendingRows.join('\n') }))).toEqual([]);
  });

  it('reports an outcome without a row', () => {
    const tree = treeOf({ [outcomesPath]: pendingRows.slice(0, 14).join('\n') });

    expect(checkOutcomes(tree).map((finding) => finding.message)).toEqual(['O15 has no row']);
  });

  it('accepts a proven outcome whose test exists in the named file', () => {
    const tree = treeOf({
      [outcomesPath]: outcomesWith(
        '| O1 | ignores a price sent by the device | `a.test.ts` | proven |',
      ),
      'a.test.ts': "it('ignores a price sent by the device', () => {});",
    });

    expect(checkOutcomes(tree)).toEqual([]);
  });

  it('reports a proven outcome whose test was renamed or removed', () => {
    const tree = treeOf({
      [outcomesPath]: outcomesWith(
        '| O1 | ignores a price sent by the device | `a.test.ts` | proven |',
      ),
      'a.test.ts': "it('does something else', () => {});",
    });

    expect(checkOutcomes(tree).map((finding) => finding.message)).toEqual([
      'O1 names the test "ignores a price sent by the device", which is not in a.test.ts',
    ]);
  });

  it('reports a proven outcome whose test file does not exist', () => {
    const tree = treeOf({
      [outcomesPath]: outcomesWith(
        '| O1 | ignores a price sent by the device | `gone.test.ts` | proven |',
      ),
    });

    expect(checkOutcomes(tree)).toHaveLength(1);
  });

  it('reports a status that is neither proven nor pending in a step', () => {
    const tree = treeOf({ [outcomesPath]: outcomesWith('| O1 | — | — | later |') });

    expect(checkOutcomes(tree)).toHaveLength(1);
  });
});

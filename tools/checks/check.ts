import type { TreeState } from '../repo/tree-state.ts';

/** One broken repository rule, reported by a check in this folder. */
export interface CheckFinding {
  /** The rule id from docs/CODING_STANDARDS.md or CLAUDE.md that the check enforces. */
  readonly rule: string;
  readonly file: string;
  readonly message: string;
}

/** A repository check: a pure function from the files to the rules they break. */
export type RepoCheck = (tree: TreeState) => readonly CheckFinding[];

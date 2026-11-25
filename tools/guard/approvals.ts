import { z } from 'zod';

// An approval is the owner's recorded "yes" to one guard finding that may legitimately happen:
// a golden file changed, a test was removed, or a suite got smaller. It lives in
// `tools/guard/approvals.json` and is valid only in the branch that adds it.
// Editing a merged migration and skipping a test can never be approved.

export const approvalsPath = 'tools/guard/approvals.json';

const approvalSchema = z.strictObject({
  rule: z.enum(['golden-changed', 'test-file-deleted', 'test-count-dropped']),
  /** The file path, or the suite name for `test-count-dropped`. */
  subject: z.string().min(1),
  /** The day the owner approved it, as YYYY-MM-DD. */
  approvedOn: z.iso.date(),
  /** The entry in docs/DECISIONS.md that records the approval. */
  decision: z.string().regex(/^D-\d+$/),
});

export type Approval = Readonly<z.infer<typeof approvalSchema>>;

/** Parses the approvals file. A missing file means no approvals. Throws on a malformed file. */
export function parseApprovals(fileText: string | undefined): readonly Approval[] {
  if (fileText === undefined) {
    return [];
  }
  return z.array(approvalSchema).parse(JSON.parse(fileText));
}

/** The approvals that this branch adds: only these can excuse a finding. */
export function approvalsAddedSince(
  base: readonly Approval[],
  head: readonly Approval[],
): readonly Approval[] {
  const known = new Set(base.map((approval) => JSON.stringify(approval)));
  return head.filter((approval) => !known.has(JSON.stringify(approval)));
}

import { describe, expect, it } from 'vitest';
import { approvalsAddedSince, parseApprovals, type Approval } from './approvals.ts';

const approval: Approval = {
  rule: 'golden-changed',
  subject: 'tests/golden/basket-1.json',
  approvedOn: '2026-12-01',
  decision: 'D-9',
};

describe('parseApprovals', () => {
  it('treats a missing file as no approvals', () => {
    expect(parseApprovals(undefined)).toEqual([]);
  });

  it('reads a well-formed approval', () => {
    expect(parseApprovals(JSON.stringify([approval]))).toEqual([approval]);
  });

  it('rejects an approval for a rule that can never be approved', () => {
    const forged = JSON.stringify([{ ...approval, rule: 'migration-changed' }]);

    expect(() => parseApprovals(forged)).toThrow(/rule/);
  });

  it('rejects an approval without a decision id', () => {
    const forged = JSON.stringify([{ ...approval, decision: 'because' }]);

    expect(() => parseApprovals(forged)).toThrow(/decision/);
  });
});

describe('approvalsAddedSince', () => {
  it('returns only the approvals that the branch adds', () => {
    const added: Approval = { ...approval, subject: 'tests/golden/basket-2.json' };

    expect(approvalsAddedSince([approval], [approval, added])).toEqual([added]);
  });

  it('does not reuse an approval that is already on main', () => {
    expect(approvalsAddedSince([approval], [approval])).toEqual([]);
  });
});

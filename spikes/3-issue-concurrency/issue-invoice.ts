import { DatabaseError, type Pool, type PoolClient } from 'pg';
import { SignerFailure, type SpikeSigner } from './fake-signer.ts';

// The issue pattern under test (plan E4, DB-7, DB-11): one transaction that locks the store's
// counter row, calls the signer while holding the lock, stores the document and advances the
// counter. Any failure rolls the whole transaction back, so a failed issue uses no number.

export interface IssueTimeouts {
  /**
   * Limit for one wait on the counter lock. Postgres applies it to each lock attempt
   * separately, and a waiter is woken and queued again every time the counter row changes,
   * so this alone does not bound the total wait.
   */
  readonly lockTimeoutMs: number;
  /** Upper bound for one SQL statement. This is what bounds the total wait for the counter. */
  readonly statementTimeoutMs: number;
  /** Backstop if the server process hangs between statements (for example in the signer call). */
  readonly idleInTransactionTimeoutMs: number;
}

export type IssueResult =
  | { readonly ok: true; readonly invoiceNumber: number }
  | { readonly ok: false; readonly reason: 'signer-failed' | 'counter-busy' };

const storeId = 1;
/** SQLSTATE `lock_not_available` (lock_timeout) and `query_canceled` (statement_timeout). */
const counterBusyCodes: readonly string[] = ['55P03', '57014'];

async function issueInTransaction(
  client: PoolClient,
  signer: SpikeSigner,
  saleId: string,
  timeouts: IssueTimeouts,
): Promise<number> {
  await client.query('begin');
  // `set_config(..., true)` is SET LOCAL: the limits end with this transaction, so they are
  // safe behind a transaction-mode pooler.
  await client.query(
    `select set_config('lock_timeout', $1, true),
            set_config('statement_timeout', $2, true),
            set_config('idle_in_transaction_session_timeout', $3, true)`,
    [
      String(timeouts.lockTimeoutMs),
      String(timeouts.statementTimeoutMs),
      String(timeouts.idleInTransactionTimeoutMs),
    ],
  );
  const begun = await client.query<{ next_number: string; previous_hash: string }>(
    'select next_number, previous_hash from spike3.issue_begin($1)',
    [storeId],
  );
  const row = begun.rows[0];
  if (row === undefined) {
    throw new Error('the store has no counter row');
  }
  const invoiceNumber = Number(row.next_number);
  const hash = await signer.sign({ saleId, invoiceNumber, previousHash: row.previous_hash });
  await client.query('select spike3.issue_finish($1, $2, $3, $4, $5)', [
    storeId,
    saleId,
    invoiceNumber,
    row.previous_hash,
    hash,
  ]);
  await client.query('commit');
  return invoiceNumber;
}

/** Issues one invoice for a sale. Expected failures are returned; anything else is thrown. */
export async function issueInvoice(
  pool: Pool,
  signer: SpikeSigner,
  saleId: string,
  timeouts: IssueTimeouts,
): Promise<IssueResult> {
  const client = await pool.connect();
  try {
    return { ok: true, invoiceNumber: await issueInTransaction(client, signer, saleId, timeouts) };
  } catch (error) {
    await client.query('rollback');
    if (error instanceof SignerFailure) {
      return { ok: false, reason: 'signer-failed' };
    }
    if (error instanceof DatabaseError && counterBusyCodes.includes(error.code ?? '')) {
      return { ok: false, reason: 'counter-busy' };
    }
    throw error;
  } finally {
    client.release();
  }
}

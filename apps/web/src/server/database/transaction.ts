import 'server-only';
import type { Pool, PoolClient } from 'pg';

/** Limits for one transaction (D-8). They end with the transaction (SET LOCAL). */
export interface TransactionLimits {
  readonly lockTimeoutMs: number;
  readonly statementTimeoutMs: number;
  readonly idleInTransactionTimeoutMs: number;
}

/** Ordinary writes: short limits. */
export const writeLimits: TransactionLimits = {
  lockTimeoutMs: 3_000,
  statementTimeoutMs: 5_000,
  idleInTransactionTimeoutMs: 10_000,
};

/** Issuing a document holds the counter lock across the signer call (plan E4, D-8). */
export const issueLimits: TransactionLimits = {
  lockTimeoutMs: 3_000,
  statementTimeoutMs: 5_000,
  idleInTransactionTimeoutMs: 10_000,
};

/**
 * Runs `work` in one transaction on one connection: commits when it returns, rolls back when
 * it throws, and always gives the connection back. A failed rollback is reported together
 * with the original error, never instead of it (ERR-3).
 */
export async function withTransaction<T>(
  pool: Pool,
  limits: TransactionLimits,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(
      `select set_config('lock_timeout', $1, true),
              set_config('statement_timeout', $2, true),
              set_config('idle_in_transaction_session_timeout', $3, true)`,
      [
        String(limits.lockTimeoutMs),
        String(limits.statementTimeoutMs),
        String(limits.idleInTransactionTimeoutMs),
      ],
    );
    const result = await work(client);
    await client.query('commit');
    client.release();
    return result;
  } catch (error) {
    try {
      await client.query('rollback');
      client.release();
    } catch (rollbackError) {
      // The connection is broken: discard it instead of returning it to the pool.
      client.release(true);
      throw new AggregateError([error, rollbackError], 'the transaction and its rollback failed', {
        cause: rollbackError,
      });
    }
    throw error;
  }
}

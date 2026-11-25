import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createFakeSigner } from './fake-signer.ts';
import { issueInvoice, type IssueTimeouts } from './issue-invoice.ts';

// Runs against the local Supabase database (`npm run db:start`). TST-10: every assertion is on
// the final database state, never on timing.
const pool = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  max: 20,
});
const schemaSql = readFileSync(path.join(import.meta.dirname, 'schema.sql'), 'utf8');

const patientTimeouts: IssueTimeouts = {
  lockTimeoutMs: 30_000,
  statementTimeoutMs: 5_000,
  idleInTransactionTimeoutMs: 10_000,
};

interface ChainState {
  readonly documents: number;
  readonly lowest_number: number | null;
  readonly highest_number: number | null;
  readonly distinct_numbers: number;
  readonly broken_links: number;
  readonly counter: number;
}

/** One row describing the stored chain: how many documents, their range, and broken links. */
async function readChainState(): Promise<ChainState> {
  const result = await pool.query<ChainState>(`
    select
      (select count(*)::int from spike3.document) as documents,
      (select min(invoice_number)::int from spike3.document) as lowest_number,
      (select max(invoice_number)::int from spike3.document) as highest_number,
      (select count(distinct invoice_number)::int from spike3.document) as distinct_numbers,
      (select count(*)::int
         from spike3.document d
         left join spike3.document predecessor
           on predecessor.store_id = d.store_id
          and predecessor.invoice_number = d.invoice_number - 1
        where d.previous_hash <> coalesce(predecessor.hash, 'genesis')) as broken_links,
      (select last_number::int from spike3.counter where store_id = 1) as counter
  `);
  return result.rows[0] ?? Promise.reject(new Error('no chain state'));
}

async function countDocumentsFor(saleIds: readonly string[]): Promise<number> {
  const result = await pool.query<{ found: number }>(
    'select count(*)::int as found from spike3.document where sale_id = any($1)',
    [saleIds],
  );
  return result.rows[0]?.found ?? -1;
}

const saleIds = Array.from({ length: 50 }, (_, index) => `sale-${String(index + 1)}`);
const everyFifth = saleIds.filter((_, index) => index % 5 === 0);

beforeEach(async () => {
  await pool.query(schemaSql);
});

afterAll(async () => {
  await pool.query('drop schema if exists spike3 cascade');
  await pool.end();
});

describe('issuing under concurrency (spike 3)', () => {
  it('gives 50 concurrent confirmations a gapless, duplicate-free, unbroken chain when the slow signer fails for every fifth sale', async () => {
    const signer = createFakeSigner(15, new Set(everyFifth));

    const results = await Promise.all(
      saleIds.map((saleId) => issueInvoice(pool, signer, saleId, patientTimeouts)),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(40);
    expect(await readChainState()).toEqual({
      documents: 40,
      lowest_number: 1,
      highest_number: 40,
      distinct_numbers: 40,
      broken_links: 0,
      counter: 40,
    });
  });

  it('uses no number and stores no document for a sale whose signing failed', async () => {
    const signer = createFakeSigner(5, new Set(everyFifth));

    await Promise.all(saleIds.map((saleId) => issueInvoice(pool, signer, saleId, patientTimeouts)));

    expect(await countDocumentsFor(everyFifth)).toBe(0);
  });

  it('turns away a confirmation that cannot get the counter lock in time, without using a number', async () => {
    const signer = createFakeSigner(400, new Set());
    const impatient: IssueTimeouts = { ...patientTimeouts, lockTimeoutMs: 100 };

    const results = await Promise.all(
      saleIds.slice(0, 5).map((saleId) => issueInvoice(pool, signer, saleId, impatient)),
    );

    const issued = results.filter((result) => result.ok).length;
    expect(results.filter((result) => !result.ok && result.reason === 'counter-busy')).toHaveLength(
      5 - issued,
    );
    expect(await readChainState()).toMatchObject({
      documents: issued,
      distinct_numbers: issued,
      broken_links: 0,
      counter: issued,
    });
  });

  it('turns away a confirmation whose total wait in the queue exceeds the statement limit, without using a number', async () => {
    const signer = createFakeSigner(150, new Set());
    const shortStatement: IssueTimeouts = { ...patientTimeouts, statementTimeoutMs: 500 };

    const results = await Promise.all(
      saleIds.slice(0, 12).map((saleId) => issueInvoice(pool, signer, saleId, shortStatement)),
    );

    const issued = results.filter((result) => result.ok).length;
    expect(results.filter((result) => !result.ok && result.reason === 'counter-busy')).toHaveLength(
      12 - issued,
    );
    expect(await readChainState()).toMatchObject({
      documents: issued,
      distinct_numbers: issued,
      broken_links: 0,
      counter: issued,
    });
  });

  it('leaves the chain untouched when every signing fails', async () => {
    const signer = createFakeSigner(5, new Set(saleIds));

    await Promise.all(saleIds.map((saleId) => issueInvoice(pool, signer, saleId, patientTimeouts)));

    expect(await readChainState()).toEqual({
      documents: 0,
      lowest_number: null,
      highest_number: null,
      distinct_numbers: 0,
      broken_links: 0,
      counter: 0,
    });
  });
});

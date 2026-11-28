import fc from 'fast-check';
import { Pool } from 'pg';
import { afterAll, describe, expect, it } from 'vitest';
import { allocatedSlice } from './allocate.ts';
import { basisPoints } from './basis-points.ts';
import { halalas } from './halalas.ts';
import { maxRoundingFor, netOfGross, vatOfNet } from './price-document.ts';

// MON-5: the database must compute exactly what this package computes. The same inputs go
// through both, in bulk. Runs against the local Supabase database (`npm run db:start`).
const database = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
});
const vat15 = basisPoints(1500n);
const sampleSize = 2000;
const seed = 20_261_126;

afterAll(async () => {
  await database.end();
});

/** A fixed, replayable sample that always includes the awkward edges. */
function sampleOf(max: bigint): readonly bigint[] {
  const edges = [0n, 1n, 4n, 5n, 10n, 100n, 115n, 5000n, 15_000n, 130_000n, max];
  return [...edges, ...fc.sample(fc.bigInt({ min: 0n, max }), { seed, numRuns: sampleSize })];
}

async function inSql(expression: string, amounts: readonly bigint[]): Promise<readonly string[]> {
  const result = await database.query<{ value: string }>(
    `select ${expression}::text as value from unnest($1::bigint[]) with ordinality as input(amount, position) order by position`,
    [amounts.map(String)],
  );
  return result.rows.map((row) => row.value);
}

describe('SQL and TypeScript agree (MON-5)', () => {
  it('on the net of every sampled VAT-inclusive amount', async () => {
    const grossAmounts = sampleOf(1_000_000_000_000n);

    const fromSql = await inSql('app.net_of_gross(amount, 1500)', grossAmounts);

    expect(fromSql).toEqual(grossAmounts.map((gross) => String(netOfGross(halalas(gross), vat15))));
  });

  it('on the VAT of every sampled net amount', async () => {
    const netAmounts = sampleOf(1_000_000_000_000n);

    const fromSql = await inSql('app.vat_of_net(amount, 1500)', netAmounts);

    expect(fromSql).toEqual(netAmounts.map((net) => String(vatOfNet(halalas(net), vat15))));
  });

  it('on the rounding bound for every number of lines up to 500', async () => {
    const lineCounts = Array.from({ length: 500 }, (_, index) => BigInt(index + 1));

    const fromSql = await inSql('app.max_rounding_for(amount, 1500)', lineCounts);

    expect(fromSql).toEqual(lineCounts.map((count) => String(maxRoundingFor(count, vat15))));
  });

  it('on the refund slice of every sampled net, for the second of seven units', async () => {
    const netAmounts = sampleOf(1_000_000_000_000n);

    const fromSql = await inSql('app.allocated_slice(amount, 1, 1, 7)', netAmounts);

    expect(fromSql).toEqual(
      netAmounts.map((net) => String(allocatedSlice(halalas(net), 1n, 1n, 7n))),
    );
  });
});

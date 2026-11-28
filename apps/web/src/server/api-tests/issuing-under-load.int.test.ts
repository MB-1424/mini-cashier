import { issuedDocument, problem, sale } from '@mini-cashier/contracts';
import { afterAll, describe, expect, it } from 'vitest';
import { confirmSaleRoute, createSaleRoute } from '../routes/v1-routes';
import { callRoute } from '../testing/api-client';
import { signedInDevice } from '../testing/signed-in-device';
import { createStoreFixture } from '../testing/store-fixture';
import { serverRolePool, testDependencies } from '../testing/test-dependencies';

// Outcomes O6 and O7 under load (TST-10: assertions on the final database state only).
// 50 sales are confirmed at once; the signer is slow and fails for some document numbers.
const pool = serverRolePool(25);
const deps = testDependencies(pool);

afterAll(async () => {
  await pool.end();
});

interface ChainState {
  readonly documents: number;
  readonly distinctNumbers: number;
  readonly lowest: number | null;
  readonly highest: number | null;
  readonly brokenLinks: number;
  readonly counter: number;
}

async function chainState(storeId: string): Promise<ChainState> {
  const result = await pool.query<ChainState>(
    `select
       (select count(*)::int from app.documents where store_id = $1) as "documents",
       (select count(distinct invoice_number)::int from app.documents where store_id = $1) as "distinctNumbers",
       (select min(invoice_number)::int from app.documents where store_id = $1) as "lowest",
       (select max(invoice_number)::int from app.documents where store_id = $1) as "highest",
       (select count(*)::int from app.documents d
          left join app.documents p on p.store_id = d.store_id and p.invoice_number = d.invoice_number - 1
         where d.store_id = $1
           and d.previous_hash <> coalesce(p.hash, app.first_previous_hash())) as "brokenLinks",
       (select last_number::int from app.invoice_counters where store_id = $1) as "counter"`,
    [storeId],
  );
  return result.rows[0] ?? Promise.reject(new Error('no chain state'));
}

describe('50 confirmations at once with a slow signer that sometimes fails', () => {
  it('numbers every issued invoice 1..n with no gap, no duplicate and an unbroken chain (O6, O7)', async () => {
    const fixture = await createStoreFixture(pool);
    const device = await signedInDevice(deps, fixture);
    const sales = await Promise.all(
      Array.from({ length: 50 }, async () =>
        sale.parse(
          (
            await callRoute(createSaleRoute, deps, {
              ...device,
              body: { lines: [{ itemId: fixture.items.at095, quantity: 100 }] },
            })
          ).json,
        ),
      ),
    );
    deps.signer.delayMs = 15;
    [3, 7, 20].forEach((number) => deps.signer.failingNumbers.add(number));

    const replies = await Promise.all(
      sales.map((created) =>
        callRoute(confirmSaleRoute, deps, {
          ...device,
          params: { saleId: created.id },
          body: { method: 'cash' },
        }),
      ),
    );
    const issued = replies.filter((reply) => reply.status === 201);
    const refused = replies.filter((reply) => reply.status !== 201);

    expect(refused.map((reply) => problem.parse(reply.json).code)).toEqual(
      refused.map(() => 'SIGNER_UNAVAILABLE'),
    );
    expect(await chainState(fixture.storeId)).toEqual({
      documents: issued.length,
      distinctNumbers: issued.length,
      lowest: 1,
      highest: issued.length,
      brokenLinks: 0,
      counter: issued.length,
    });
    expect(issued.map((reply) => issuedDocument.parse(reply.json).payableHalalas)).toEqual(
      issued.map(() => 9500),
    );
  });
});

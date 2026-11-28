import { issuedDocument, sale } from '@mini-cashier/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createCreditNote } from '../features/create-credit-note';
import { confirmSaleRoute, createSaleRoute } from '../routes/v1-routes';
import { callRoute } from '../testing/api-client';
import { signedInDevice } from '../testing/signed-in-device';
import { createStoreFixture, type StoreFixture } from '../testing/store-fixture';
import { serverRolePool, testDependencies } from '../testing/test-dependencies';

// Refunds (outcome O10, O13). The owner's refund route is part of the panel (Step 4); the
// feature function it will call is tested here against the real database.
const pool = serverRolePool();
const deps = testDependencies(pool);
let fixture: StoreFixture;
let invoiceId: string;
let invoiceLineId: number;

beforeEach(async () => {
  fixture = await createStoreFixture(pool);
  const device = await signedInDevice(deps, fixture);
  const created = sale.parse(
    (
      await callRoute(createSaleRoute, deps, {
        ...device,
        body: { lines: [{ itemId: fixture.items.at50, quantity: 3 }] },
      })
    ).json,
  );
  const invoice = issuedDocument.parse(
    (
      await callRoute(confirmSaleRoute, deps, {
        ...device,
        params: { saleId: created.id },
        body: { method: 'cash' },
      })
    ).json,
  );
  invoiceId = invoice.id;
  const line = await pool.query<{ id: string }>(
    'select id::text from app.document_lines where document_id = $1',
    [invoiceId],
  );
  invoiceLineId = Number(line.rows[0]?.id);
});

afterAll(async () => {
  await pool.end();
});

function refund(quantity: number, actorId = fixture.ownerId) {
  return createCreditNote(
    deps,
    { storeId: fixture.storeId, userId: actorId },
    { invoiceId, lines: [{ invoiceLineId, quantity }] },
    { idempotencyKey: deps.ids.uuid(), fingerprint: 'f'.repeat(64), requestId: deps.ids.uuid() },
  );
}

describe('refunds with credit notes', () => {
  it('refunds the three units one by one: nets 43.48, 43.47, 43.48 add up to the invoiced 130.43 (O10)', async () => {
    const first = await refund(1);
    const second = await refund(1);
    const third = await refund(1);

    expect([first, second, third].map((note) => (note.ok ? note.value.netHalalas : null))).toEqual([
      4348, 4347, 4348,
    ]);
  });

  it('gives back the shelf price of the returned units and cites the invoice', async () => {
    const note = await refund(2);

    expect(note.ok && note.value).toMatchObject({
      kind: 'credit_note',
      number: 2,
      refersToDocumentId: invoiceId,
      payableHalalas: 10_000,
    });
  });

  it('refuses to return more units than were sold (O10)', async () => {
    await refund(2);

    const tooMany = refund(2);

    // The database refuses it; the route wrapper turns MC029 into REFUND_EXCEEDS_SOLD (ERR-4).
    await expect(tooMany).rejects.toMatchObject({ code: 'MC029' });
  });

  it('does not let a cashier refund (O13)', async () => {
    const byCashier = refund(1, fixture.cashierId);

    await expect(byCashier).rejects.toMatchObject({ code: 'MC030' });
  });
});

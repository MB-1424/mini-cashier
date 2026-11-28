import { issuedDocument, problem, sale } from '@mini-cashier/contracts';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  cancelSaleRoute,
  confirmSaleRoute,
  createSaleRoute,
  getSaleRoute,
} from '../routes/v1-routes';
import { callRoute } from '../testing/api-client';
import { signedInDevice, type SignedInDevice } from '../testing/signed-in-device';
import { createStoreFixture, type StoreFixture } from '../testing/store-fixture';
import { serverRolePool, testDependencies } from '../testing/test-dependencies';

// The sale flow through the API on the real local database (outcomes O1, O3, O4, O6, O8, O9).
const pool = serverRolePool();
const deps = testDependencies(pool);
let fixture: StoreFixture;
let device: SignedInDevice;

beforeEach(async () => {
  fixture = await createStoreFixture(pool);
  device = await signedInDevice(deps, fixture);
  deps.signer.failingNumbers.clear();
});

afterAll(async () => {
  await pool.end();
});

async function createThreeAtFifty(idempotencyKey?: string) {
  return callRoute(createSaleRoute, deps, {
    ...device,
    ...(idempotencyKey === undefined ? {} : { idempotencyKey }),
    body: { lines: [{ itemId: fixture.items.at50, quantity: 3 }] },
  });
}

async function countRows(table: string): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `select count(*)::text as count from app.${table} where store_id = $1`,
    [fixture.storeId],
  );
  return Number(result.rows[0]?.count);
}

describe('creating a sale', () => {
  it('prices 3 × 50.00 on the server: net 130.43, VAT 19.56, rounding 0.01, pays 150.00', async () => {
    const created = await createThreeAtFifty();

    expect(created.status).toBe(201);
    expect(sale.parse(created.json)).toMatchObject({
      status: 'open',
      netHalalas: 13_043,
      vatHalalas: 1956,
      totalWithVatHalalas: 14_999,
      roundingHalalas: 1,
      payableHalalas: 15_000,
    });
  });

  it('refuses a price sent by the device (O1)', async () => {
    const created = await callRoute(createSaleRoute, deps, {
      ...device,
      body: { lines: [{ itemId: fixture.items.at50, quantity: 3, unitPriceHalalas: 1 }] },
    });

    expect(created.status).toBe(422);
    expect(problem.parse(created.json).errors?.[0]?.pointer).toBe('/lines/0');
  });

  it('refuses a total sent by the device (O1)', async () => {
    const created = await callRoute(createSaleRoute, deps, {
      ...device,
      body: { lines: [{ itemId: fixture.items.at50, quantity: 3 }], payableHalalas: 1 },
    });

    expect(created.status).toBe(422);
  });

  it('refuses an item of another store', async () => {
    const otherStore = await createStoreFixture(pool);

    const created = await callRoute(createSaleRoute, deps, {
      ...device,
      body: { lines: [{ itemId: otherStore.items.at50, quantity: 1 }] },
    });

    expect(problem.parse(created.json).code).toBe('ITEM_UNAVAILABLE');
  });

  it('returns the first sale for a repeated request and stores one sale (O4)', async () => {
    const key = deps.ids.uuid();

    const first = await createThreeAtFifty(key);
    const second = await createThreeAtFifty(key);

    expect(second.json).toEqual(first.json);
    expect(await countRows('sales')).toBe(1);
  });

  it('stores one sale for twenty identical requests sent at once (O4)', async () => {
    const key = deps.ids.uuid();

    const replies = await Promise.all(Array.from({ length: 20 }, () => createThreeAtFifty(key)));

    expect(new Set(replies.map((reply) => sale.parse(reply.json).id)).size).toBe(1);
    expect(await countRows('sales')).toBe(1);
  });

  it('refuses the same key with a different request', async () => {
    const key = deps.ids.uuid();
    await createThreeAtFifty(key);

    const changed = await callRoute(createSaleRoute, deps, {
      ...device,
      idempotencyKey: key,
      body: { lines: [{ itemId: fixture.items.at50, quantity: 4 }] },
    });

    expect(problem.parse(changed.json).code).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('keeps the price of a sale when the item price changes afterwards (O5)', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);
    await pool.query('select app.update_item($1, $2, $3, $4, 9999, true, null)', [
      fixture.storeId,
      fixture.ownerId,
      fixture.items.at50,
      'Renamed',
    ]);

    const read = await callRoute(getSaleRoute, deps, { ...device, params: { saleId: created.id } });

    expect(sale.parse(read.json).lines[0]).toMatchObject({
      itemName: 'Item at 50.00',
      unitPriceHalalas: 5000,
    });
  });
});

describe('confirming a sale', () => {
  it('pays in cash and issues invoice number 1 with the stored amounts (O6, O8)', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);

    const confirmed = await callRoute(confirmSaleRoute, deps, {
      ...device,
      params: { saleId: created.id },
      body: { method: 'cash' },
    });

    expect(confirmed.status).toBe(201);
    expect(issuedDocument.parse(confirmed.json)).toMatchObject({
      kind: 'invoice',
      number: 1,
      saleId: created.id,
      payableHalalas: 15_000,
      payment: { method: 'cash', reference: null },
    });
  });

  it('takes the issue time from the database clock, never from the device (O1)', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);

    const confirmed = issuedDocument.parse(
      (
        await callRoute(confirmSaleRoute, deps, {
          ...device,
          params: { saleId: created.id },
          body: { method: 'cash' },
        })
      ).json,
    );
    const stored = await pool.query<{ issued_at: Date }>(
      'select issued_at from app.documents where id = $1',
      [confirmed.id],
    );

    expect(confirmed.issuedAt).toBe(stored.rows[0]?.issued_at.toISOString());
  });

  it('records a card payment with its approval reference (O9)', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);

    const confirmed = await callRoute(confirmSaleRoute, deps, {
      ...device,
      params: { saleId: created.id },
      body: { method: 'card_recorded', reference: 'A12345' },
    });

    expect(issuedDocument.parse(confirmed.json).payment).toEqual({
      method: 'card_recorded',
      reference: 'A12345',
    });
  });

  it('refuses a card payment without its reference (O9)', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);

    const confirmed = await callRoute(confirmSaleRoute, deps, {
      ...device,
      params: { saleId: created.id },
      body: { method: 'card_recorded' },
    });

    expect(confirmed.status).toBe(422);
  });

  it('returns the same invoice for a repeated confirmation and issues no second one (O4)', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);
    const key = deps.ids.uuid();
    const confirm = () =>
      callRoute(confirmSaleRoute, deps, {
        ...device,
        idempotencyKey: key,
        params: { saleId: created.id },
        body: { method: 'cash' },
      });

    const first = await confirm();
    const replies = await Promise.all(Array.from({ length: 10 }, confirm));

    expect(replies.map((reply) => reply.json)).toEqual(
      Array.from({ length: 10 }, () => first.json),
    );
    expect(await countRows('documents')).toBe(1);
  });

  it('uses no number when the signer fails, and the retry gets the next number (O6)', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);
    const key = deps.ids.uuid();
    const confirm = () =>
      callRoute(confirmSaleRoute, deps, {
        ...device,
        idempotencyKey: key,
        params: { saleId: created.id },
        body: { method: 'cash' },
      });
    deps.signer.failingNumbers.add(1);

    const failed = await confirm();
    const afterFailure = await countRows('documents');
    deps.signer.failingNumbers.clear();
    const retried = await confirm();

    expect(problem.parse(failed.json)).toMatchObject({
      code: 'SIGNER_UNAVAILABLE',
      retryable: true,
    });
    expect(afterFailure).toBe(0);
    expect(issuedDocument.parse(retried.json).number).toBe(1);
  });
});

describe('cancelling a sale', () => {
  it('cancels an open sale, which then cannot be paid', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);

    const cancelled = await callRoute(cancelSaleRoute, deps, {
      ...device,
      params: { saleId: created.id },
    });
    const confirmed = await callRoute(confirmSaleRoute, deps, {
      ...device,
      params: { saleId: created.id },
      body: { method: 'cash' },
    });

    expect(sale.parse(cancelled.json).status).toBe('cancelled');
    expect(problem.parse(confirmed.json).code).toBe('SALE_NOT_OPEN');
  });

  it('refuses to cancel a paid sale', async () => {
    const created = sale.parse((await createThreeAtFifty()).json);
    await callRoute(confirmSaleRoute, deps, {
      ...device,
      params: { saleId: created.id },
      body: { method: 'cash' },
    });

    const cancelled = await callRoute(cancelSaleRoute, deps, {
      ...device,
      params: { saleId: created.id },
    });

    expect(problem.parse(cancelled.json).code).toBe('SALE_NOT_OPEN');
  });
});

describe('the audit trail (O11, ERR-7)', () => {
  it('records the request id of a sale on its audit row', async () => {
    const requestId = deps.ids.uuid();
    await callRoute(createSaleRoute, deps, {
      ...device,
      requestId,
      body: { lines: [{ itemId: fixture.items.at50, quantity: 1 }] },
    });

    const audit = await pool.query('select action from app.audit_log where request_id = $1', [
      requestId,
    ]);

    expect(audit.rows).toEqual([{ action: 'sale.created' }]);
  });
});

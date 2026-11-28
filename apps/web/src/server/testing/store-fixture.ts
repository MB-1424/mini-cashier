import { randomInt } from 'node:crypto';
import type { Pool } from 'pg';
import { z } from 'zod';
import { hashPin } from '../auth/pin-hash';
import { hashToken, newEnrolmentCode } from '../auth/tokens';
import { localPinPepper } from '../local-settings';

// Builds one store for one test with the write functions, so that tests never share data
// (TST-6): an owner, a cashier with a known PIN, items, and an enrolment code for a device.

export interface StoreFixture {
  readonly storeId: string;
  readonly ownerId: string;
  readonly cashierId: string;
  readonly cashierCode: string;
  readonly cashierPin: string;
  readonly enrolmentCode: string;
  readonly items: { readonly at50: string; readonly at100: string; readonly at095: string };
}

async function call(pool: Pool, sql: string, values: readonly unknown[]): Promise<unknown> {
  const result = await pool.query<{ value: unknown }>(`select ${sql} as value`, [...values]);
  return result.rows[0]?.value;
}

export async function createStoreFixture(pool: Pool): Promise<StoreFixture> {
  const created = await call(
    pool,
    `app.create_store('Test Shop', '399999999900003', '1010010000', 'Street', '2322', '2323',
                      'District', 'Riyadh', '23333', '900', 'Owner', null)`,
    [],
  );
  const { storeId, ownerId } = z.object({ storeId: z.uuid(), ownerId: z.uuid() }).parse(created);
  const item = async (name: string, priceHalalas: number) =>
    String(
      await call(pool, 'app.create_item($1, $2, $3, $4, null)', [
        storeId,
        ownerId,
        name,
        priceHalalas,
      ]),
    );
  const cashierCode = String(randomInt(1000, 9999));
  const cashierPin = '482193';
  const cashierId = String(
    await call(pool, 'app.create_cashier($1, $2, $3, $4, $5, null)', [
      storeId,
      ownerId,
      cashierCode,
      'Cashier',
      await hashPin(cashierPin, localPinPepper),
    ]),
  );
  const enrolmentCode = newEnrolmentCode();
  await call(pool, 'app.create_enrolment_code($1, $2, $3, $4, 15, null)', [
    storeId,
    ownerId,
    'Handheld',
    hashToken(enrolmentCode),
  ]);
  return {
    storeId,
    ownerId,
    cashierId,
    cashierCode,
    cashierPin,
    enrolmentCode,
    items: {
      at50: await item('Item at 50.00', 5000),
      at100: await item('Item at 100.00', 10_000),
      at095: await item('Item at 0.95', 95),
    },
  };
}

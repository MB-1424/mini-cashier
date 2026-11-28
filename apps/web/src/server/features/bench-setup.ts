import 'server-only';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { hashPin } from '../auth/pin-hash';
import { hashToken, newEnrolmentCode } from '../auth/tokens';
import { withTransaction, writeLimits } from '../database/transaction';
import type { Dependencies } from '../dependencies';
import { success, type Result } from '../errors/catalogue';

// The staging test bench (plan F, Step 2): makes a fresh store with dummy data, so the owner
// can try sales by hand. Every call makes a new store; nothing here is real shop data.

export interface BenchStore {
  readonly storeName: string;
  readonly cashierCode: string;
  readonly cashierPin: string;
  readonly enrolmentCode: string;
}

const benchItems = [
  ['قهوة عربية', 2300],
  ['شاي بالنعناع', 1150],
  ['ماء', 690],
  ['صنف بسعر 50.00', 5000],
  ['صنف بسعر 0.95', 95],
] as const;

/** A six-digit PIN without a repeated or consecutive pattern. */
function benchPin(): string {
  const pin = String(randomInt(100_000, 1_000_000));
  return /^(\d)\1+$|012345|123456|234567|345678|456789|987654|876543|765432|654321|543210/.test(pin)
    ? benchPin()
    : pin;
}

const created = z.object({ storeId: z.uuid(), ownerId: z.uuid() });

export async function setUpBenchStore(
  deps: Pick<Dependencies, 'pool' | 'env'>,
  requestId: string,
): Promise<Result<BenchStore>> {
  const cashierCode = String(randomInt(1000, 10_000));
  const cashierPin = benchPin();
  const enrolmentCode = newEnrolmentCode();
  const pinHash = await hashPin(cashierPin, deps.env.PIN_PEPPER);
  const storeName = 'متجر تجريبي';
  await withTransaction(deps.pool, writeLimits, async (client) => {
    const store = created.parse(
      (
        await client.query<{ store: unknown }>(
          `select app.create_store($1, '399999999900003', '1010010000', 'شارع الاختبار', '2322',
                   '2323', 'حي التجربة', 'الرياض', '23333', '900', 'المالك', $2) as store`,
          [storeName, requestId],
        )
      ).rows[0]?.store,
    );
    for (const [name, priceHalalas] of benchItems) {
      await client.query('select app.create_item($1, $2, $3, $4, $5)', [
        store.storeId,
        store.ownerId,
        name,
        priceHalalas,
        requestId,
      ]);
    }
    await client.query('select app.create_cashier($1, $2, $3, $4, $5, $6)', [
      store.storeId,
      store.ownerId,
      cashierCode,
      'كاشير تجريبي',
      pinHash,
      requestId,
    ]);
    await client.query('select app.create_enrolment_code($1, $2, $3, $4, 60, $5)', [
      store.storeId,
      store.ownerId,
      'جهاز الاختبار',
      hashToken(enrolmentCode),
      requestId,
    ]);
  });
  return success({ storeName, cashierCode, cashierPin, enrolmentCode });
}

import 'server-only';
import type { itemListResponse } from '@mini-cashier/contracts';
import { halalasFromInteger, halalasToInteger } from '@mini-cashier/money';
import type { z } from 'zod';
import type { CashierIdentity } from '../auth/identify';
import type { Dependencies } from '../dependencies';
import { success, type Result } from '../errors/catalogue';

/** The items a cashier can sell, with the shelf price the server will charge. */
export async function listItems(
  deps: Pick<Dependencies, 'pool'>,
  cashier: CashierIdentity,
): Promise<Result<z.infer<typeof itemListResponse>>> {
  const result = await deps.pool.query<{ id: string; name: string; price: string }>(
    `select id, name, price_halalas::text as price from app.items
      where store_id = $1 and is_active order by name, id`,
    [cashier.storeId],
  );
  return success({
    items: result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      priceHalalas: halalasToInteger(halalasFromInteger(Number(row.price))),
    })),
  });
}

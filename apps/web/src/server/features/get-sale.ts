import 'server-only';
import { sale } from '@mini-cashier/contracts';
import type { z } from 'zod';
import type { CashierIdentity } from '../auth/identify';
import type { Dependencies } from '../dependencies';
import { failure, success, type Result } from '../errors/catalogue';
import { onlyValue } from './stored-response';

/** One sale of the cashier's store; a sale of another store is not found. */
export async function getSale(
  deps: Pick<Dependencies, 'pool'>,
  cashier: CashierIdentity,
  saleId: string,
): Promise<Result<z.infer<typeof sale>>> {
  const found = onlyValue(
    (
      await deps.pool.query(
        'select app.sale_json(id) as sale from app.sales where store_id = $1 and id = $2',
        [cashier.storeId, saleId],
      )
    ).rows,
  );
  return found === undefined ? failure('NOT_FOUND') : success(sale.parse(found));
}

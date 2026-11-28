import 'server-only';
import { sale } from '@mini-cashier/contracts';
import type { CashierIdentity } from '../auth/identify';
import type { Dependencies } from '../dependencies';
import { success, type Result } from '../errors/catalogue';
import type { CreatedSale, IdempotentRequest } from './create-sale';
import { onlyValue, storedResponse } from './stored-response';

/** Cancels an open sale; a repeated request returns the first answer (outcome O4). */
export async function cancelSale(
  deps: Pick<Dependencies, 'pool'>,
  cashier: CashierIdentity,
  saleId: string,
  request: IdempotentRequest,
): Promise<Result<CreatedSale>> {
  const cancelled = storedResponse.parse(
    onlyValue(
      (
        await deps.pool.query('select app.cancel_sale($1, $2, $3, $4, $5, $6, $7) as cancelled', [
          cashier.storeId,
          cashier.userId,
          cashier.deviceId,
          saleId,
          request.idempotencyKey,
          request.fingerprint,
          request.requestId,
        ])
      ).rows,
    ),
  );
  return success({ status: cancelled.status, sale: sale.parse(cancelled.body) });
}

import 'server-only';
import type { CashierIdentity } from '../auth/identify';
import type { Dependencies } from '../dependencies';
import { success, type Result } from '../errors/catalogue';

/** Ends the cashier's session. Ending an already ended session is not an error. */
export async function signOut(
  deps: Pick<Dependencies, 'pool'>,
  cashier: CashierIdentity,
  requestId: string,
): Promise<Result<null>> {
  await deps.pool.query('select app.end_session($1, $2, $3)', [
    cashier.storeId,
    cashier.sessionId,
    requestId,
  ]);
  return success(null);
}

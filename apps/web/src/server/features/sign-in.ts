import 'server-only';
import type { signInRequest, signInResponse } from '@mini-cashier/contracts';
import { z } from 'zod';
import type { DeviceIdentity } from '../auth/identify';
import { unmatchablePinHash, verifyPin } from '../auth/pin-hash';
import { hashToken, newToken } from '../auth/tokens';
import { withTransaction, writeLimits } from '../database/transaction';
import type { Dependencies } from '../dependencies';
import { failure, success, type Result } from '../errors/catalogue';

/** How long a cashier session lasts (plan E6: a short session token). */
export const sessionMinutes = 720;

const started = z.object({
  storeId: z.uuid(),
  deviceId: z.uuid(),
  userId: z.uuid().nullable(),
  pinHash: z.string().nullable(),
  state: z.enum(['ready', 'unknown_user', 'disabled', 'locked']),
});
const finished = z.discriminatedUnion('outcome', [
  z.object({
    outcome: z.literal('signed_in'),
    expiresAt: z.string(),
    cashier: z.object({ id: z.uuid(), code: z.string(), displayName: z.string() }),
  }),
  z.object({ outcome: z.enum(['refused', 'locked']) }),
]);

/**
 * Signs a cashier in on an enrolled device (plan E6). The user row is locked while the PIN is
 * checked, so concurrent attempts are counted one by one, and the fifth failure in a row
 * locks the cashier (SEC-3). Every failure looks the same to the caller and takes as long as
 * a wrong PIN (ERR-8).
 */
export async function signIn(
  deps: Pick<Dependencies, 'pool' | 'env'>,
  device: DeviceIdentity,
  input: z.infer<typeof signInRequest>,
  requestId: string,
): Promise<Result<z.infer<typeof signInResponse>>> {
  const sessionToken = newToken();
  const outcome = await withTransaction(deps.pool, writeLimits, async (client) => {
    const begun = started.parse(
      (
        await client.query<{ attempt: unknown }>('select app.begin_sign_in($1, $2) as attempt', [
          device.deviceTokenHash,
          input.userCode,
        ])
      ).rows[0]?.attempt,
    );
    const isReady = begun.state === 'ready' && begun.userId !== null && begun.pinHash !== null;
    const isPinCorrect = await verifyPin(
      input.pin,
      isReady ? (begun.pinHash ?? unmatchablePinHash) : unmatchablePinHash,
      deps.env.PIN_PEPPER,
    );
    if (!isReady || begun.userId === null) {
      return { outcome: 'refused' } as const;
    }
    return finished.parse(
      (
        await client.query<{ result: unknown }>(
          'select app.finish_sign_in($1, $2, $3, $4, $5, $6, $7) as result',
          [
            begun.storeId,
            begun.deviceId,
            begun.userId,
            isPinCorrect,
            hashToken(sessionToken),
            sessionMinutes,
            requestId,
          ],
        )
      ).rows[0]?.result,
    );
  });
  return outcome.outcome === 'signed_in'
    ? success({ sessionToken, expiresAt: outcome.expiresAt, cashier: outcome.cashier })
    : failure('SIGN_IN_FAILED');
}

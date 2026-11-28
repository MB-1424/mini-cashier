import 'server-only';
import type { Pool } from 'pg';
import { z } from 'zod';
import { hashToken } from './tokens';

// API-1, SEC-5: who is calling, re-checked against the database on every request.
// A device proves itself with its token in `X-Device-Token`; a cashier additionally with the
// session token in `Authorization: Bearer`. Only hashes of both reach the database.

export interface DeviceIdentity {
  readonly kind: 'device';
  readonly storeId: string;
  readonly deviceId: string;
  readonly deviceTokenHash: string;
}

export interface CashierIdentity {
  readonly kind: 'cashier';
  readonly storeId: string;
  readonly deviceId: string;
  readonly deviceTokenHash: string;
  readonly sessionId: string;
  readonly userId: string;
  readonly displayName: string;
}

const deviceRow = z.object({ deviceId: z.uuid(), storeId: z.uuid() });
const sessionRow = z.object({
  sessionId: z.uuid(),
  storeId: z.uuid(),
  deviceId: z.uuid(),
  userId: z.uuid(),
  role: z.string(),
  displayName: z.string(),
});

/** Token formats are checked before any hashing or database work. */
const tokenFormat = /^[A-Za-z0-9_-]{43}$/;

function bearerToken(request: Request): string | null {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') ?? '');
  return match?.[1] ?? null;
}

export async function identifyDevice(pool: Pool, request: Request): Promise<DeviceIdentity | null> {
  const token = request.headers.get('x-device-token') ?? '';
  if (!tokenFormat.test(token)) {
    return null;
  }
  const deviceTokenHash = hashToken(token);
  const result = await pool.query<{ device: unknown }>('select app.find_device($1) as device', [
    deviceTokenHash,
  ]);
  const parsed = deviceRow.safeParse(result.rows[0]?.device);
  return parsed.success ? { kind: 'device', ...parsed.data, deviceTokenHash } : null;
}

/** A live cashier session on this device, or null (also for a non-cashier role). */
export async function identifyCashier(
  pool: Pool,
  request: Request,
): Promise<CashierIdentity | null> {
  const deviceToken = request.headers.get('x-device-token') ?? '';
  const sessionToken = bearerToken(request);
  if (!tokenFormat.test(deviceToken) || sessionToken === null) {
    return null;
  }
  const deviceTokenHash = hashToken(deviceToken);
  const result = await pool.query<{ session: unknown }>(
    'select app.find_session($1, $2) as session',
    [deviceTokenHash, hashToken(sessionToken)],
  );
  const parsed = sessionRow.safeParse(result.rows[0]?.session);
  if (!parsed.success || parsed.data.role !== 'cashier') {
    return null;
  }
  const session = parsed.data;
  return {
    kind: 'cashier',
    storeId: session.storeId,
    deviceId: session.deviceId,
    deviceTokenHash,
    sessionId: session.sessionId,
    userId: session.userId,
    displayName: session.displayName,
  };
}

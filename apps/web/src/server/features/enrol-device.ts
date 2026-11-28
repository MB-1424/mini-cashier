import 'server-only';
import type { enrolDeviceRequest, enrolDeviceResponse } from '@mini-cashier/contracts';
import { z } from 'zod';
import { hashToken, newToken, normaliseEnrolmentCode } from '../auth/tokens';
import type { Dependencies } from '../dependencies';
import { success, type Result } from '../errors/catalogue';

const enrolled = z.object({ deviceId: z.uuid(), name: z.string() });

/**
 * Trades a one-time enrolment code for the device's token (plan E6). The token is returned
 * once and stored only as a hash (SEC-4). A used or expired code fails with
 * ENROLMENT_CODE_INVALID (raised by the database).
 */
export async function enrolDevice(
  deps: Pick<Dependencies, 'pool'>,
  input: z.infer<typeof enrolDeviceRequest>,
  requestId: string,
): Promise<Result<z.infer<typeof enrolDeviceResponse>>> {
  const deviceToken = newToken();
  const result = await deps.pool.query<{ device: unknown }>(
    'select app.enrol_device($1, $2, $3) as device',
    [hashToken(normaliseEnrolmentCode(input.enrolmentCode)), hashToken(deviceToken), requestId],
  );
  const device = enrolled.parse(result.rows[0]?.device);
  return success({ deviceId: device.deviceId, deviceName: device.name, deviceToken });
}

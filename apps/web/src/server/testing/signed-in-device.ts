import { enrolDeviceResponse, signInResponse } from '@mini-cashier/contracts';
import type { Dependencies } from '../dependencies';
import { enrolDeviceRoute, signInRoute } from '../routes/v1-routes';
import { callRoute } from './api-client';
import type { StoreFixture } from './store-fixture';

export interface SignedInDevice {
  readonly deviceToken: string;
  readonly sessionToken: string;
}

/** Enrols the fixture's device and signs its cashier in, through the API itself. */
export async function signedInDevice(
  deps: Dependencies,
  fixture: StoreFixture,
): Promise<SignedInDevice> {
  const enrolled = await callRoute(enrolDeviceRoute, deps, {
    body: { enrolmentCode: fixture.enrolmentCode },
  });
  const { deviceToken } = enrolDeviceResponse.parse(enrolled.json);
  const signedIn = await callRoute(signInRoute, deps, {
    deviceToken,
    body: { userCode: fixture.cashierCode, pin: fixture.cashierPin },
  });
  return { deviceToken, sessionToken: signInResponse.parse(signedIn.json).sessionToken };
}

import {
  enrolDeviceResponse,
  itemListResponse,
  problem,
  signInResponse,
} from '@mini-cashier/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enrolDeviceRoute, listItemsRoute, signInRoute, signOutRoute } from '../routes/v1-routes';
import { callRoute } from '../testing/api-client';
import { createStoreFixture, type StoreFixture } from '../testing/store-fixture';
import { serverRolePool, testDependencies } from '../testing/test-dependencies';

// Plan E6, SEC-3 to SEC-5, ERR-8 (outcome O13), through the API on the real local database.
const pool = serverRolePool();
const deps = testDependencies(pool);

afterAll(async () => {
  await pool.end();
});

describe('device enrolment', () => {
  it('trades a one-time code for a device token, ignoring case', async () => {
    const fixture = await createStoreFixture(pool);

    const enrolled = await callRoute(enrolDeviceRoute, deps, {
      body: { enrolmentCode: fixture.enrolmentCode.toLowerCase() },
    });

    expect(enrolled.status).toBe(201);
    expect(enrolDeviceResponse.parse(enrolled.json).deviceName).toBe('Handheld');
  });

  it('refuses a code that was already used', async () => {
    const fixture = await createStoreFixture(pool);
    await callRoute(enrolDeviceRoute, deps, { body: { enrolmentCode: fixture.enrolmentCode } });

    const again = await callRoute(enrolDeviceRoute, deps, {
      body: { enrolmentCode: fixture.enrolmentCode },
    });

    expect(again.status).toBe(400);
    expect(problem.parse(again.json).code).toBe('ENROLMENT_CODE_INVALID');
  });

  it('stores only a hash of the device token (SEC-4)', async () => {
    const enrolled = await callRoute(enrolDeviceRoute, deps, {
      body: { enrolmentCode: (await createStoreFixture(pool)).enrolmentCode },
    });
    const { deviceToken } = enrolDeviceResponse.parse(enrolled.json);

    const stored = await pool.query('select 1 from app.devices where token_hash = $1', [
      deviceToken,
    ]);

    expect(stored.rowCount).toBe(0);
  });
});

describe('cashier sign-in', () => {
  let fixture: StoreFixture;
  let deviceToken: string;

  beforeAll(async () => {
    fixture = await createStoreFixture(pool);
    const enrolled = await callRoute(enrolDeviceRoute, deps, {
      body: { enrolmentCode: fixture.enrolmentCode },
    });
    deviceToken = enrolDeviceResponse.parse(enrolled.json).deviceToken;
  });

  it('signs a cashier in with the right PIN, and the session lists the items', async () => {
    const signedIn = await callRoute(signInRoute, deps, {
      deviceToken,
      body: { userCode: fixture.cashierCode, pin: fixture.cashierPin },
    });
    const { sessionToken } = signInResponse.parse(signedIn.json);

    const items = await callRoute(listItemsRoute, deps, { deviceToken, sessionToken });

    expect(itemListResponse.parse(items.json).items.map((item) => item.priceHalalas)).toEqual([
      95, 10_000, 5000,
    ]);
  });

  it('answers a wrong PIN and an unknown user exactly alike (ERR-8)', async () => {
    const wrongPin = await callRoute(signInRoute, deps, {
      deviceToken,
      requestId: '00000000-0000-4000-8000-000000000001',
      body: { userCode: fixture.cashierCode, pin: '000000' },
    });
    const unknownUser = await callRoute(signInRoute, deps, {
      deviceToken,
      requestId: '00000000-0000-4000-8000-000000000001',
      body: { userCode: '99999999', pin: '000000' },
    });

    expect(wrongPin).toMatchObject({ status: 401, json: unknownUser.json });
  });

  it('needs an enrolled device to sign in at all (O13)', async () => {
    const signedIn = await callRoute(signInRoute, deps, {
      deviceToken: 'a'.repeat(43),
      body: { userCode: fixture.cashierCode, pin: fixture.cashierPin },
    });

    expect(signedIn.status).toBe(401);
  });

  it('signs the cashier out, after which the session no longer works', async () => {
    const signedIn = await callRoute(signInRoute, deps, {
      deviceToken,
      body: { userCode: fixture.cashierCode, pin: fixture.cashierPin },
    });
    const { sessionToken } = signInResponse.parse(signedIn.json);

    const signedOut = await callRoute(signOutRoute, deps, { deviceToken, sessionToken });
    const items = await callRoute(listItemsRoute, deps, { deviceToken, sessionToken });

    expect([signedOut.status, items.status]).toEqual([204, 401]);
  });
});

describe('lockout after five wrong PINs (SEC-3)', () => {
  it('locks the cashier on the fifth wrong PIN, even against five attempts at once', async () => {
    const fixture = await createStoreFixture(pool);
    const enrolled = await callRoute(enrolDeviceRoute, deps, {
      body: { enrolmentCode: fixture.enrolmentCode },
    });
    const { deviceToken } = enrolDeviceResponse.parse(enrolled.json);
    const wrong = { userCode: fixture.cashierCode, pin: '111111' };

    await Promise.all(
      Array.from({ length: 5 }, () => callRoute(signInRoute, deps, { deviceToken, body: wrong })),
    );
    const rightPin = await callRoute(signInRoute, deps, {
      deviceToken,
      body: { userCode: fixture.cashierCode, pin: fixture.cashierPin },
    });

    expect(rightPin.status).toBe(401);
    expect(
      (
        await pool.query('select locked_at is not null as locked from app.users where id = $1', [
          fixture.cashierId,
        ])
      ).rows,
    ).toEqual([{ locked: true }]);
  });
});

describe('a revoked device and a disabled cashier (O13)', () => {
  it('refuses every cashier request from a device revoked after sign-in', async () => {
    const fixture = await createStoreFixture(pool);
    const enrolled = await callRoute(enrolDeviceRoute, deps, {
      body: { enrolmentCode: fixture.enrolmentCode },
    });
    const { deviceToken, deviceId } = enrolDeviceResponse.parse(enrolled.json);
    const signedIn = await callRoute(signInRoute, deps, {
      deviceToken,
      body: { userCode: fixture.cashierCode, pin: fixture.cashierPin },
    });
    const { sessionToken } = signInResponse.parse(signedIn.json);

    await pool.query('select app.revoke_device($1, $2, $3, null)', [
      fixture.storeId,
      fixture.ownerId,
      deviceId,
    ]);
    const items = await callRoute(listItemsRoute, deps, { deviceToken, sessionToken });

    expect(items.status).toBe(401);
  });

  it('refuses every request of a cashier disabled after sign-in', async () => {
    const fixture = await createStoreFixture(pool);
    const enrolled = await callRoute(enrolDeviceRoute, deps, {
      body: { enrolmentCode: fixture.enrolmentCode },
    });
    const { deviceToken } = enrolDeviceResponse.parse(enrolled.json);
    const signedIn = await callRoute(signInRoute, deps, {
      deviceToken,
      body: { userCode: fixture.cashierCode, pin: fixture.cashierPin },
    });
    const { sessionToken } = signInResponse.parse(signedIn.json);

    await pool.query('select app.set_user_enabled($1, $2, $3, false, null)', [
      fixture.storeId,
      fixture.ownerId,
      fixture.cashierId,
    ]);
    const items = await callRoute(listItemsRoute, deps, { deviceToken, sessionToken });

    expect(items.status).toBe(401);
  });
});

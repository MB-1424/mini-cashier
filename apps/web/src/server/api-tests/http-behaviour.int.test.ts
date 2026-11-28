import { problem } from '@mini-cashier/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { maxBodyBytes } from '../http/route';
import { confirmSaleRoute, createSaleRoute, listItemsRoute } from '../routes/v1-routes';
import { callRoute } from '../testing/api-client';
import { signedInDevice, type SignedInDevice } from '../testing/signed-in-device';
import { createStoreFixture, type StoreFixture } from '../testing/store-fixture';
import { serverRolePool, testDependencies } from '../testing/test-dependencies';

// API-4, API-6, API-7, API-10, ERR-2, ERR-7: what every route does before and after its
// feature runs.
const pool = serverRolePool();
const deps = testDependencies(pool);
let fixture: StoreFixture;
let device: SignedInDevice;

beforeAll(async () => {
  fixture = await createStoreFixture(pool);
  device = await signedInDevice(deps, fixture);
});

afterAll(async () => {
  await pool.end();
});

const oneLine = () => ({ lines: [{ itemId: fixture.items.at50, quantity: 1 }] });

describe('request checks', () => {
  it('needs an Idempotency-Key on a state-changing request (API-5)', async () => {
    const reply = await callRoute(createSaleRoute, deps, {
      ...device,
      idempotencyKey: null,
      body: oneLine(),
    });

    expect(problem.parse(reply.json).code).toBe('IDEMPOTENCY_KEY_MISSING');
  });

  it('refuses a body that is not JSON with 415', async () => {
    const reply = await callRoute(createSaleRoute, deps, {
      ...device,
      rawBody: 'lines=1',
      contentType: 'text/plain',
    });

    expect(reply.status).toBe(415);
  });

  it('refuses a body larger than the limit with 413', async () => {
    const reply = await callRoute(createSaleRoute, deps, {
      ...device,
      rawBody: JSON.stringify({ padding: 'x'.repeat(maxBodyBytes) }),
    });

    expect(reply.status).toBe(413);
  });

  it('refuses malformed JSON with 400', async () => {
    const reply = await callRoute(createSaleRoute, deps, { ...device, rawBody: '{"lines": [' });

    expect(problem.parse(reply.json).code).toBe('MALFORMED_JSON');
  });

  it('answers 404 for a path id that is not a UUID', async () => {
    const reply = await callRoute(confirmSaleRoute, deps, {
      ...device,
      params: { saleId: 'not-a-uuid' },
      body: { method: 'cash' },
    });

    expect(reply.status).toBe(404);
  });

  it('refuses a request without a session with 401 (API-1)', async () => {
    const reply = await callRoute(listItemsRoute, deps, { deviceToken: device.deviceToken });

    expect(problem.parse(reply.json).code).toBe('UNAUTHENTICATED');
  });
});

describe('responses', () => {
  it('are never cached (API-10)', async () => {
    const replies = await Promise.all([
      callRoute(listItemsRoute, deps, device),
      callRoute(listItemsRoute, deps, { deviceToken: device.deviceToken }),
    ]);

    expect(replies.map((reply) => reply.headers.get('cache-control'))).toEqual([
      'no-store',
      'no-store',
    ]);
  });

  it('echo a valid X-Request-Id, in the header and in a problem (ERR-7)', async () => {
    const requestId = deps.ids.uuid();

    const reply = await callRoute(listItemsRoute, deps, { requestId });

    expect([reply.headers.get('x-request-id'), problem.parse(reply.json).requestId]).toEqual([
      requestId,
      requestId,
    ]);
  });

  it('are problem+json with a code and no database detail when they fail (API-7, ERR-2)', async () => {
    const reply = await callRoute(confirmSaleRoute, deps, {
      ...device,
      params: { saleId: deps.ids.uuid() },
      body: { method: 'cash' },
    });

    expect(reply.headers.get('content-type')).toBe('application/problem+json');
    expect(problem.parse(reply.json).code).toBe('NOT_FOUND');
    expect(JSON.stringify(reply.json)).not.toMatch(/app\.|select|sqlstate|MC0/i);
  });

  it('log one line per request with its outcome and no secret (ERR-5, ERR-6)', async () => {
    const requestId = deps.ids.uuid();
    await callRoute(listItemsRoute, deps, { ...device, requestId });

    const line = deps.logLines.find((logged) => logged.includes(requestId)) ?? '';

    expect(JSON.parse(line)).toMatchObject({
      event: 'api.request',
      operation: 'item.list',
      status: 200,
    });
    expect(line).not.toContain(device.sessionToken);
  });
});

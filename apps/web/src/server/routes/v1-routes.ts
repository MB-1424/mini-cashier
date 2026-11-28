import 'server-only';
import {
  confirmSaleRequest,
  createSaleRequest,
  enrolDeviceRequest,
  signInRequest,
} from '@mini-cashier/contracts';
import { z } from 'zod';
import { cancelSale } from '../features/cancel-sale';
import { confirmSale } from '../features/confirm-sale';
import { createSale } from '../features/create-sale';
import { enrolDevice } from '../features/enrol-device';
import { getSale } from '../features/get-sale';
import { listItems } from '../features/list-items';
import { signIn } from '../features/sign-in';
import { signOut } from '../features/sign-out';
import { anyDevice, anyone, signedInCashier, type RouteSpec } from '../http/route';

// The /api/v1 routes (API-2): each one only names who may call it, its schemas and the one
// feature function it calls. The route files under src/app/api/v1 bind them to URLs.

const noParams = z.strictObject({});
const saleParams = z.strictObject({ saleId: z.uuid() });
const noBody = z.undefined();

function idempotentRequest(request: {
  readonly idempotencyKey: string;
  readonly fingerprint: string;
  readonly requestId: string;
}) {
  return {
    idempotencyKey: request.idempotencyKey,
    fingerprint: request.fingerprint,
    requestId: request.requestId,
  };
}

export const enrolDeviceRoute = {
  operation: 'device.enrol',
  identify: anyone,
  idempotent: true,
  params: noParams,
  body: enrolDeviceRequest,
  hasBody: true,
  async handle(request) {
    const enrolled = await enrolDevice(request.deps, request.body, request.requestId);
    return enrolled.ok ? { ok: true, value: { status: 201, body: enrolled.value } } : enrolled;
  },
} satisfies RouteSpec<
  { kind: 'anyone' },
  z.infer<typeof enrolDeviceRequest>,
  z.infer<typeof noParams>
>;

export const signInRoute = {
  operation: 'session.start',
  identify: anyDevice,
  idempotent: true,
  params: noParams,
  body: signInRequest,
  hasBody: true,
  async handle(request) {
    const signedIn = await signIn(request.deps, request.identity, request.body, request.requestId);
    return signedIn.ok ? { ok: true, value: { status: 201, body: signedIn.value } } : signedIn;
  },
} satisfies RouteSpec<
  Awaited<ReturnType<typeof anyDevice>> & object,
  z.infer<typeof signInRequest>,
  z.infer<typeof noParams>
>;

export const signOutRoute = {
  operation: 'session.end',
  identify: signedInCashier,
  idempotent: false,
  params: noParams,
  body: noBody,
  hasBody: false,
  async handle(request) {
    const ended = await signOut(request.deps, request.identity, request.requestId);
    return ended.ok ? { ok: true, value: { status: 204 } } : ended;
  },
} satisfies RouteSpec<
  Awaited<ReturnType<typeof signedInCashier>> & object,
  undefined,
  z.infer<typeof noParams>
>;

export const listItemsRoute = {
  operation: 'item.list',
  identify: signedInCashier,
  idempotent: false,
  params: noParams,
  body: noBody,
  hasBody: false,
  async handle(request) {
    const items = await listItems(request.deps, request.identity);
    return items.ok ? { ok: true, value: { status: 200, body: items.value } } : items;
  },
} satisfies RouteSpec<
  Awaited<ReturnType<typeof signedInCashier>> & object,
  undefined,
  z.infer<typeof noParams>
>;

export const createSaleRoute = {
  operation: 'sale.create',
  identify: signedInCashier,
  idempotent: true,
  params: noParams,
  body: createSaleRequest,
  hasBody: true,
  async handle(request) {
    const created = await createSale(
      request.deps,
      request.identity,
      request.body,
      idempotentRequest(request),
    );
    return created.ok
      ? {
          ok: true,
          value: { status: created.value.status === 201 ? 201 : 200, body: created.value.sale },
        }
      : created;
  },
} satisfies RouteSpec<
  Awaited<ReturnType<typeof signedInCashier>> & object,
  z.infer<typeof createSaleRequest>,
  z.infer<typeof noParams>
>;

export const getSaleRoute = {
  operation: 'sale.get',
  identify: signedInCashier,
  idempotent: false,
  params: saleParams,
  body: noBody,
  hasBody: false,
  async handle(request) {
    const found = await getSale(request.deps, request.identity, request.params.saleId);
    return found.ok ? { ok: true, value: { status: 200, body: found.value } } : found;
  },
} satisfies RouteSpec<
  Awaited<ReturnType<typeof signedInCashier>> & object,
  undefined,
  z.infer<typeof saleParams>
>;

export const confirmSaleRoute = {
  operation: 'sale.confirm',
  identify: signedInCashier,
  idempotent: true,
  params: saleParams,
  body: confirmSaleRequest,
  hasBody: true,
  async handle(request) {
    const issued = await confirmSale(
      request.deps,
      request.identity,
      { saleId: request.params.saleId, payment: request.body },
      idempotentRequest(request),
    );
    return issued.ok ? { ok: true, value: { status: 201, body: issued.value } } : issued;
  },
} satisfies RouteSpec<
  Awaited<ReturnType<typeof signedInCashier>> & object,
  z.infer<typeof confirmSaleRequest>,
  z.infer<typeof saleParams>
>;

export const cancelSaleRoute = {
  operation: 'sale.cancel',
  identify: signedInCashier,
  idempotent: true,
  params: saleParams,
  body: noBody,
  hasBody: false,
  async handle(request) {
    const cancelled = await cancelSale(
      request.deps,
      request.identity,
      request.params.saleId,
      idempotentRequest(request),
    );
    return cancelled.ok
      ? { ok: true, value: { status: 200, body: cancelled.value.sale } }
      : cancelled;
  },
} satisfies RouteSpec<
  Awaited<ReturnType<typeof signedInCashier>> & object,
  undefined,
  z.infer<typeof saleParams>
>;

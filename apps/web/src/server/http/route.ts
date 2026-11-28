import 'server-only';
import type { z } from 'zod';
import {
  identifyCashier,
  identifyDevice,
  type CashierIdentity,
  type DeviceIdentity,
} from '../auth/identify';
import { getDependencies, type Dependencies } from '../dependencies';
import type { FieldError, Result } from '../errors/catalogue';
import { databaseErrorDetails, errorCodeForDatabaseError } from '../errors/database-error';
import { requestFingerprint } from './fingerprint';
import { emptyResponse, jsonResponse, problemResponse } from './problem';

// API-1, API-2, API-4: the one route wrapper. A route declares who may call it, the strict
// schemas of its path parameters and body, and whether it needs an Idempotency-Key. The
// wrapper authenticates, parses and checks all of that before the handler runs, maps every
// failure to a problem response, and writes one log line per request.

/** Finds who is calling; null refuses the request with 401. */
export type Identifier<I> = (request: Request, deps: Dependencies) => Promise<I | null>;

export interface Anyone {
  readonly kind: 'anyone';
}

/** For the few routes that run before a device exists (enrolment). */
export const anyone: Identifier<Anyone> = () => Promise.resolve({ kind: 'anyone' });
/** An enrolled, unrevoked device. */
export const anyDevice: Identifier<DeviceIdentity> = (request, deps) =>
  identifyDevice(deps.pool, request);
/** A cashier with a live session on an enrolled, unrevoked device. */
export const signedInCashier: Identifier<CashierIdentity> = (request, deps) =>
  identifyCashier(deps.pool, request);

export interface RouteRequest<I, B, P> {
  readonly requestId: string;
  readonly identity: I;
  readonly body: B;
  readonly params: P;
  /** A UUID on every route declared `idempotent`; empty otherwise. */
  readonly idempotencyKey: string;
  readonly fingerprint: string;
  readonly deps: Dependencies;
}

export type RouteReply =
  { readonly status: 200 | 201; readonly body: unknown } | { readonly status: 204 };

export interface RouteSpec<I, B, P> {
  /** Stable name for logs and fingerprints, written entity.verb. */
  readonly operation: string;
  readonly identify: Identifier<I>;
  readonly idempotent: boolean;
  readonly params: z.ZodType<P>;
  /** The body schema; a route without a body uses `z.undefined()` and reads nothing. */
  readonly body: z.ZodType<B>;
  readonly hasBody: boolean;
  handle(request: RouteRequest<I, B, P>): Promise<Result<RouteReply>>;
}

/** Largest accepted request body (API-4). */
export const maxBodyBytes = 16_384;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function pointerOf(path: readonly PropertyKey[]): string {
  return path
    .map((part) => `/${String(part).replaceAll('~', '~0').replaceAll('/', '~1')}`)
    .join('');
}

function fieldErrors(error: z.ZodError): readonly FieldError[] {
  return error.issues.map((issue) => ({ pointer: pointerOf(issue.path), detail: issue.message }));
}

async function readJson(request: Request): Promise<Result<unknown>> {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return { ok: false, error: { code: 'UNSUPPORTED_MEDIA_TYPE' } };
  }
  if (Number(request.headers.get('content-length') ?? '0') > maxBodyBytes) {
    return { ok: false, error: { code: 'PAYLOAD_TOO_LARGE' } };
  }
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > maxBodyBytes) {
    return { ok: false, error: { code: 'PAYLOAD_TOO_LARGE' } };
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, error: { code: 'MALFORMED_JSON' } };
  }
}

async function readBody<B>(request: Request, spec: RouteSpec<unknown, B, unknown>) {
  const json: Result<unknown> = spec.hasBody
    ? await readJson(request)
    : { ok: true, value: undefined };
  if (!json.ok) {
    return json;
  }
  const parsed = spec.body.safeParse(json.value);
  return parsed.success
    ? ({ ok: true, value: parsed.data } as const)
    : ({
        ok: false,
        error: { code: 'VALIDATION_FAILED', errors: fieldErrors(parsed.error) },
      } as const);
}

async function prepare<I, B, P>(
  spec: RouteSpec<I, B, P>,
  request: Request,
  rawParams: unknown,
  base: { readonly requestId: string; readonly deps: Dependencies },
): Promise<Result<RouteRequest<I, B, P>>> {
  const params = spec.params.safeParse(rawParams);
  if (!params.success) {
    return { ok: false, error: { code: 'NOT_FOUND' } };
  }
  const identity = await spec.identify(request, base.deps);
  if (identity === null) {
    return { ok: false, error: { code: 'UNAUTHENTICATED' } };
  }
  const idempotencyKey = (request.headers.get('idempotency-key') ?? '').toLowerCase();
  if (spec.idempotent && !uuidPattern.test(idempotencyKey)) {
    return { ok: false, error: { code: 'IDEMPOTENCY_KEY_MISSING' } };
  }
  const body = await readBody(request, spec);
  if (!body.ok) {
    return body;
  }
  return {
    ok: true,
    value: {
      ...base,
      identity,
      body: body.value,
      params: params.data,
      idempotencyKey: spec.idempotent ? idempotencyKey : '',
      fingerprint: requestFingerprint(spec.operation, params.data, body.value ?? null),
    },
  };
}

function requestIdOf(request: Request, deps: Dependencies): string {
  const given = request.headers.get('x-request-id') ?? '';
  return uuidPattern.test(given) ? given.toLowerCase() : deps.ids.uuid();
}

/** Turns a thrown error into a catalogue failure; anything unexpected is logged. */
function failureFromThrown(
  error: unknown,
  context: { readonly requestId: string; readonly operation: string; readonly deps: Dependencies },
): Result<never> {
  const code = errorCodeForDatabaseError(error);
  if (code === 'INTERNAL') {
    const details = databaseErrorDetails(error);
    context.deps.logger.log('error', 'api.unexpected_error', {
      requestId: context.requestId,
      operation: context.operation,
      errorName: error instanceof Error ? error.name : 'unknown',
      sqlState: details?.sqlState ?? null,
      constraint: details?.constraint ?? null,
    });
  }
  return { ok: false, error: { code } };
}

function responseFor(outcome: Result<RouteReply>, requestId: string): Response {
  if (!outcome.ok) {
    return problemResponse(outcome.error, requestId);
  }
  return outcome.value.status === 204
    ? emptyResponse(requestId)
    : jsonResponse(outcome.value.status, outcome.value.body, requestId);
}

/** The ids of whoever called, for the log line. */
function callerFields(identity: unknown): Readonly<Record<string, string | null>> {
  const fields = { storeId: null, deviceId: null, userId: null };
  if (typeof identity !== 'object' || identity === null) {
    return fields;
  }
  return {
    storeId: 'storeId' in identity ? String(identity.storeId) : null,
    deviceId: 'deviceId' in identity ? String(identity.deviceId) : null,
    userId: 'userId' in identity ? String(identity.userId) : null,
  };
}

/** Runs one request through the route; used by the route files and by the API tests. */
export async function runRoute<I, B, P>(
  spec: RouteSpec<I, B, P>,
  request: Request,
  rawParams: unknown,
  deps: Dependencies,
): Promise<Response> {
  const startedMs = deps.clock.monotonicMs();
  const requestId = requestIdOf(request, deps);
  let identity: unknown = null;
  let outcome: Result<RouteReply>;
  try {
    const prepared = await prepare(spec, request, rawParams, { requestId, deps });
    identity = prepared.ok ? prepared.value.identity : null;
    outcome = prepared.ok ? await spec.handle(prepared.value) : prepared;
  } catch (error) {
    outcome = failureFromThrown(error, { requestId, operation: spec.operation, deps });
  }
  const response = responseFor(outcome, requestId);
  deps.logger.log(response.status >= 500 ? 'error' : 'info', 'api.request', {
    requestId,
    operation: spec.operation,
    status: response.status,
    durationMs: Math.max(0, deps.clock.monotonicMs() - startedMs),
    ...callerFields(identity),
    errorCode: outcome.ok ? null : outcome.error.code,
  });
  return response;
}

/** The Next.js Route Handler for a route spec. */
export function toHandler<I, B, P>(spec: RouteSpec<I, B, P>) {
  return async (
    request: Request,
    context: { readonly params?: Promise<unknown> } = {},
  ): Promise<Response> => runRoute(spec, request, (await context.params) ?? {}, getDependencies());
}

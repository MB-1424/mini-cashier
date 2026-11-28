import type { Dependencies } from '../dependencies';
import { systemIds } from '../ids';
import { runRoute, type RouteSpec } from '../http/route';

// Calls a route spec the way Next.js would, without a running server.

export interface CallOptions {
  readonly body?: unknown;
  readonly rawBody?: string;
  readonly params?: Readonly<Record<string, string>>;
  readonly deviceToken?: string;
  readonly sessionToken?: string;
  /** Omitted: a fresh key. `null`: no header at all. */
  readonly idempotencyKey?: string | null;
  readonly contentType?: string;
  readonly requestId?: string;
}

export interface CallResult {
  readonly status: number;
  readonly headers: Headers;
  readonly json: unknown;
}

function requestHeaders(options: CallOptions, hasBody: boolean): Headers {
  const entries: [string, string | undefined][] = [
    ['x-device-token', options.deviceToken],
    [
      'authorization',
      options.sessionToken === undefined ? undefined : `Bearer ${options.sessionToken}`,
    ],
    [
      'idempotency-key',
      options.idempotencyKey === null ? undefined : (options.idempotencyKey ?? systemIds.uuid()),
    ],
    ['x-request-id', options.requestId],
    ['content-type', hasBody ? (options.contentType ?? 'application/json') : undefined],
  ];
  return new Headers(entries.filter((entry): entry is [string, string] => entry[1] !== undefined));
}

export async function callRoute<I, B, P>(
  spec: RouteSpec<I, B, P>,
  deps: Dependencies,
  options: CallOptions = {},
): Promise<CallResult> {
  const text =
    options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
  const request = new Request('http://localhost/api/v1/test', {
    method: text === undefined ? 'GET' : 'POST',
    headers: requestHeaders(options, text !== undefined),
    ...(text === undefined ? {} : { body: text }),
  });
  const response = await runRoute(spec, request, options.params ?? {}, deps);
  const bodyText = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    json: bodyText === '' ? null : JSON.parse(bodyText),
  };
}

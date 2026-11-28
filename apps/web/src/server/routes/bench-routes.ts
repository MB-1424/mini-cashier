import 'server-only';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { Dependencies } from '../dependencies';
import { setUpBenchStore } from '../features/bench-setup';
import type { RouteSpec } from '../http/route';

// The staging test bench. It does not exist in production, nor where no setup token is set.

export interface BenchOperator {
  readonly kind: 'bench_operator';
}

/** True when the bench may exist in this deployment. */
export function isBenchEnabled(env: Dependencies['env']): boolean {
  return env.APP_ENV !== 'production' && env.BENCH_SETUP_TOKEN !== undefined;
}

function sameSecret(given: string, expected: string): boolean {
  const left = Buffer.from(given, 'utf8');
  const right = Buffer.from(expected, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

export const benchSetupRoute = {
  operation: 'bench.setup',
  identify: (request, deps) =>
    Promise.resolve(
      isBenchEnabled(deps.env) &&
        sameSecret(request.headers.get('x-bench-token') ?? '', deps.env.BENCH_SETUP_TOKEN ?? '')
        ? { kind: 'bench_operator' }
        : null,
    ),
  idempotent: true,
  params: z.strictObject({}),
  body: z.undefined(),
  hasBody: false,
  async handle(request) {
    const store = await setUpBenchStore(request.deps, request.requestId);
    return store.ok ? { ok: true, value: { status: 201, body: store.value } } : store;
  },
} satisfies RouteSpec<BenchOperator, undefined, Record<string, never>>;

import { getEnv } from '@/server/env';
import { readHealth } from '@/server/health/read-health';

/** Public liveness check for the uptime monitor. No authentication: it exposes no data. */
export function GET(): Response {
  // API-10: nothing under /api is cached.
  return Response.json(readHealth(getEnv()), { headers: { 'Cache-Control': 'no-store' } });
}

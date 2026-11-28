import { getPool } from '@/server/database/pool';
import { getEnv } from '@/server/env';
import { readHealth } from '@/server/health/read-health';
import { logger } from '@/server/logging/logger';

/** Public health check for the uptime monitor. No authentication: it exposes no data. */
export async function GET(): Promise<Response> {
  const health = await readHealth(getEnv(), getPool(), logger);
  // API-10: nothing under /api is cached. 503 tells the monitor that the database is down.
  return Response.json(health, {
    status: health.status === 'ok' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}

import 'server-only';
import type { Pool } from 'pg';
import type { Env } from '../env';

export interface Health {
  /** `degraded` when the server is up but cannot reach the database. */
  readonly status: 'ok' | 'degraded';
  readonly environment: Env['APP_ENV'];
  /** Commit of the running build, or null when the host does not provide it (local runs). */
  readonly commit: string | null;
  readonly database: 'ok' | 'unreachable';
}

async function canReachDatabase(pool: Pick<Pool, 'query'>): Promise<boolean> {
  try {
    await pool.query('select 1');
    return true;
  } catch {
    // ERR-3: the failure is reported to the caller as `unreachable`. The reason is not exposed
    // (ERR-2); it is logged once the application logger exists (Step 2).
    return false;
  }
}

/** Reports whether the server is up, which build it runs, and whether the database answers. */
export async function readHealth(env: Env, pool: Pick<Pool, 'query'>): Promise<Health> {
  const isDatabaseUp = await canReachDatabase(pool);
  return {
    status: isDatabaseUp ? 'ok' : 'degraded',
    environment: env.APP_ENV,
    commit: env.VERCEL_GIT_COMMIT_SHA ?? null,
    database: isDatabaseUp ? 'ok' : 'unreachable',
  };
}

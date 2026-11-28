import 'server-only';
import type { Pool } from 'pg';
import type { Env } from '../env';
import type { Logger } from '../logging/logger';

export interface Health {
  /** `degraded` when the server is up but cannot reach the database. */
  readonly status: 'ok' | 'degraded';
  readonly environment: Env['APP_ENV'];
  /** Commit of the running build, or null when the host does not provide it (local runs). */
  readonly commit: string | null;
  readonly database: 'ok' | 'unreachable';
}

/** The error code of a failed connection, for example `ECONNREFUSED` or a TLS error code. */
function codeOf(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : 'unknown';
}

async function canReachDatabase(pool: Pick<Pool, 'query'>, logger: Logger): Promise<boolean> {
  try {
    await pool.query('select 1');
    return true;
  } catch (error) {
    // ERR-3: logged and reported as `unreachable`. Only the error code is logged: a database
    // error message can name hosts and users, and the client gets no detail at all (ERR-2).
    logger.log('error', 'health.database_unreachable', { errorCode: codeOf(error) });
    return false;
  }
}

/** Reports whether the server is up, which build it runs, and whether the database answers. */
export async function readHealth(
  env: Pick<Env, 'APP_ENV' | 'VERCEL_GIT_COMMIT_SHA'>,
  pool: Pick<Pool, 'query'>,
  logger: Logger,
): Promise<Health> {
  const isDatabaseUp = await canReachDatabase(pool, logger);
  return {
    status: isDatabaseUp ? 'ok' : 'degraded',
    environment: env.APP_ENV,
    commit: env.VERCEL_GIT_COMMIT_SHA ?? null,
    database: isDatabaseUp ? 'ok' : 'unreachable',
  };
}

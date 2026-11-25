import 'server-only';
import { Pool } from 'pg';
import { getEnv } from '../env';

let pool: Pool | undefined;

/**
 * The one database connection pool of the server (CODE-5). Small on purpose: hosted projects
 * are reached through Supabase's transaction pooler, which does the real pooling (D-8).
 */
export function getPool(): Pool {
  pool ??= new Pool({
    connectionString: getEnv().DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 5_000,
    // A request never waits long for a connection; it fails and the client retries (D-8).
    connectionTimeoutMillis: 3_000,
  });
  return pool;
}

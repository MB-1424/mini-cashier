import 'server-only';
import type { PoolConfig } from 'pg';
import type { Env } from '../env';

/**
 * Connection settings for the one database pool.
 * Small on purpose: hosted projects are reached through Supabase's transaction pooler, which
 * does the real pooling (D-8).
 * A hosted connection is always encrypted, and the server must present a certificate for its
 * own host name that is signed by the authority in `DATABASE_CA_CERT` (D-14). The connection
 * string must not carry `sslmode`: node-postgres would then replace these settings.
 */
export function poolConfigFor(env: Env): PoolConfig {
  return {
    connectionString: env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 5_000,
    // A request never waits long for a connection; it fails and the client retries (D-8).
    connectionTimeoutMillis: 3_000,
    ssl: env.APP_ENV === 'local' ? false : { ca: env.DATABASE_CA_CERT, rejectUnauthorized: true },
  };
}

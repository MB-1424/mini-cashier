import 'server-only';
import type { PoolConfig } from 'pg';
import type { Env } from '../env';

/**
 * Connection settings for the one database pool.
 * Small on purpose: hosted projects are reached through Supabase's transaction pooler, which
 * does the real pooling (D-8).
 * Hosted connections are always encrypted. The server certificate is not yet checked against
 * Supabase's certificate authority: that is recorded as a temporary risk in D-14 and closed in
 * Step 2, before any real data is stored.
 */
export function poolConfigFor(env: Env): PoolConfig {
  return {
    connectionString: env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 5_000,
    // A request never waits long for a connection; it fails and the client retries (D-8).
    connectionTimeoutMillis: 3_000,
    ssl: env.APP_ENV === 'local' ? false : { rejectUnauthorized: false },
  };
}

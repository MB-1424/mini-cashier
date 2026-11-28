import 'server-only';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { getEnv } from '../env';
import { poolConfigFor } from './pool-config';

let pool: Pool | undefined;

/** The one database connection pool of the server (CODE-5). */
export function getPool(): Pool {
  if (pool === undefined) {
    pool = new Pool(poolConfigFor(getEnv()));
    // Vercel's Fluid compute keeps an instance alive between requests and may suspend it;
    // this closes idle connections before it does, so no connection to the pooler leaks (D-8).
    attachDatabasePool(pool);
  }
  return pool;
}

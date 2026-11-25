import 'server-only';
import { Pool } from 'pg';
import { getEnv } from '../env';
import { poolConfigFor } from './pool-config';

let pool: Pool | undefined;

/** The one database connection pool of the server (CODE-5). */
export function getPool(): Pool {
  pool ??= new Pool(poolConfigFor(getEnv()));
  return pool;
}

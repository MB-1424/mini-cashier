import { describe, expect, it } from 'vitest';
import { poolConfigFor } from './pool-config';

const localUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

describe('poolConfigFor', () => {
  it('connects to the local database without TLS', () => {
    expect(poolConfigFor({ APP_ENV: 'local', DATABASE_URL: localUrl }).ssl).toBe(false);
  });

  it.each(['staging', 'production'] as const)('always encrypts the %s connection', (appEnv) => {
    const config = poolConfigFor({ APP_ENV: appEnv, DATABASE_URL: localUrl });

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('never lets a request wait long for a connection', () => {
    const config = poolConfigFor({ APP_ENV: 'local', DATABASE_URL: localUrl });

    expect(config).toMatchObject({ max: 5, connectionTimeoutMillis: 3_000 });
  });
});

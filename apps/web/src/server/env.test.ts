import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const localDatabaseUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

describe('parseEnv', () => {
  it('accepts a complete environment', () => {
    const env = parseEnv({
      APP_ENV: 'staging',
      DATABASE_URL: localDatabaseUrl,
      VERCEL_GIT_COMMIT_SHA: '3e5753900aa',
    });

    expect(env).toEqual({
      APP_ENV: 'staging',
      DATABASE_URL: localDatabaseUrl,
      VERCEL_GIT_COMMIT_SHA: '3e5753900aa',
    });
  });

  it('rejects missing required variables and names them', () => {
    expect(() => parseEnv({})).toThrow(
      'Invalid or missing environment variables: APP_ENV, DATABASE_URL',
    );
  });

  it('rejects a database URL that is not a Postgres URL', () => {
    expect(() => parseEnv({ APP_ENV: 'local', DATABASE_URL: 'https://example.com' })).toThrow(
      'Invalid or missing environment variables: DATABASE_URL',
    );
  });

  it('rejects an unknown deployment name', () => {
    expect(() => parseEnv({ APP_ENV: 'prod' })).toThrow('APP_ENV');
  });

  it('never puts a rejected value in the error message', () => {
    expect(() => parseEnv({ APP_ENV: 'value-that-must-stay-hidden' })).not.toThrow(
      /value-that-must-stay-hidden/,
    );
  });
});

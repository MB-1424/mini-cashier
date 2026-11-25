import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('accepts a complete environment', () => {
    const env = parseEnv({ APP_ENV: 'staging', VERCEL_GIT_COMMIT_SHA: '3e5753900aa' });

    expect(env).toEqual({ APP_ENV: 'staging', VERCEL_GIT_COMMIT_SHA: '3e5753900aa' });
  });

  it('rejects a missing required variable and names it', () => {
    expect(() => parseEnv({})).toThrow('Invalid or missing environment variables: APP_ENV');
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

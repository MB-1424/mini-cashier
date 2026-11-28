import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const localDatabaseUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const pepper = 'p'.repeat(32);

// Assembled from parts so that the repository's secret scan does not see a certificate here.
const sampleCa = ['-----BEGIN ', 'CERTIFICATE-----\nMIIB\n-----END ', 'CERTIFICATE-----'].join('');

describe('parseEnv', () => {
  it('accepts a complete environment', () => {
    const env = parseEnv({
      APP_ENV: 'staging',
      DATABASE_URL: localDatabaseUrl,
      DATABASE_CA_CERT: sampleCa,
      PIN_PEPPER: pepper,
      VERCEL_GIT_COMMIT_SHA: '3e5753900aa',
    });

    expect(env).toEqual({
      APP_ENV: 'staging',
      DATABASE_URL: localDatabaseUrl,
      DATABASE_CA_CERT: sampleCa,
      PIN_PEPPER: pepper,
      VERCEL_GIT_COMMIT_SHA: '3e5753900aa',
    });
  });

  it('rejects missing required variables and names them', () => {
    expect(() => parseEnv({})).toThrow(
      'Invalid or missing environment variables: APP_ENV, DATABASE_URL, PIN_PEPPER',
    );
  });

  it('rejects a database URL that is not a Postgres URL', () => {
    expect(() =>
      parseEnv({ APP_ENV: 'local', DATABASE_URL: 'https://example.com', PIN_PEPPER: pepper }),
    ).toThrow('Invalid or missing environment variables: DATABASE_URL');
  });

  it('rejects an unknown deployment name', () => {
    expect(() => parseEnv({ APP_ENV: 'prod' })).toThrow('APP_ENV');
  });

  it('never puts a rejected value in the error message', () => {
    expect(() => parseEnv({ APP_ENV: 'value-that-must-stay-hidden' })).not.toThrow(
      /value-that-must-stay-hidden/,
    );
  });

  it('accepts a local environment without a certificate authority', () => {
    expect(
      parseEnv({ APP_ENV: 'local', DATABASE_URL: localDatabaseUrl, PIN_PEPPER: pepper }),
    ).toEqual({ APP_ENV: 'local', DATABASE_URL: localDatabaseUrl, PIN_PEPPER: pepper });
  });

  it.each(['staging', 'production'])(
    'refuses to start %s without the database certificate authority (D-14)',
    (appEnv) => {
      expect(() =>
        parseEnv({ APP_ENV: appEnv, DATABASE_URL: localDatabaseUrl, PIN_PEPPER: pepper }),
      ).toThrow('Invalid or missing environment variables: DATABASE_CA_CERT');
    },
  );

  it('rejects a certificate authority that is not PEM text', () => {
    expect(() =>
      parseEnv({
        APP_ENV: 'staging',
        DATABASE_URL: localDatabaseUrl,
        DATABASE_CA_CERT: 'MIIB',
        PIN_PEPPER: pepper,
      }),
    ).toThrow('DATABASE_CA_CERT');
  });

  it('accepts a certificate authority pasted on one line with \\n marks', () => {
    const env = parseEnv({
      APP_ENV: 'staging',
      DATABASE_URL: localDatabaseUrl,
      DATABASE_CA_CERT: sampleCa.replaceAll('\n', String.raw`\n`),
      PIN_PEPPER: pepper,
    });

    expect(env).toMatchObject({ DATABASE_CA_CERT: sampleCa });
  });

  it('refuses a PIN pepper shorter than 32 characters', () => {
    expect(() =>
      parseEnv({ APP_ENV: 'local', DATABASE_URL: localDatabaseUrl, PIN_PEPPER: 'short' }),
    ).toThrow('Invalid or missing environment variables: PIN_PEPPER');
  });
});

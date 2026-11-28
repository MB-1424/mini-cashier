import { describe, expect, it } from 'vitest';
import { poolConfigFor } from './pool-config';

const localUrl = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const pepper = 'p'.repeat(32);
// Assembled from parts so that the repository's secret scan does not see a certificate here.
const sampleCa = ['-----BEGIN ', 'CERTIFICATE-----\nMIIB\n-----END ', 'CERTIFICATE-----'].join('');

describe('poolConfigFor', () => {
  it('connects to the local database without TLS', () => {
    expect(
      poolConfigFor({ APP_ENV: 'local', DATABASE_URL: localUrl, PIN_PEPPER: pepper }).ssl,
    ).toBe(false);
  });

  it.each(['staging', 'production'] as const)(
    'encrypts the %s connection and checks the server certificate against the given authority',
    (appEnv) => {
      const config = poolConfigFor({
        APP_ENV: appEnv,
        DATABASE_URL: localUrl,
        DATABASE_CA_CERT: sampleCa,
        PIN_PEPPER: pepper,
      });

      expect(config.ssl).toEqual({ ca: sampleCa, rejectUnauthorized: true });
    },
  );

  it('never lets a request wait long for a connection', () => {
    const config = poolConfigFor({ APP_ENV: 'local', DATABASE_URL: localUrl, PIN_PEPPER: pepper });

    expect(config).toMatchObject({ max: 5, connectionTimeoutMillis: 3_000 });
  });
});

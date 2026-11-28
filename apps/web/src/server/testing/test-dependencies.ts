import { Pool } from 'pg';
import type { Clock } from '../clock';
import type { Dependencies } from '../dependencies';
import { systemIds } from '../ids';
import { localDatabaseUrl, localPinPepper } from '../local-settings';
import { createLogger } from '../logging/logger';
import { fakeSign } from '../seams/fake-zatca-provider';
import { v1PaymentProviders } from '../seams/payment-provider';
import { SignerUnavailableError, type ZatcaProvider } from '../seams/zatca-provider';

// Test support for the API integration tests (TST-5): the real local database, as the server
// role, and fakes only at the declared seams (signer, clock, ids).

/** A signer whose speed and failures a test controls. */
export interface ControllableSigner extends ZatcaProvider {
  delayMs: number;
  /** Documents with these numbers fail as if the signer were unreachable. */
  readonly failingNumbers: Set<number>;
  signedCount: number;
}

export function controllableSigner(): ControllableSigner {
  const signer: ControllableSigner = {
    delayMs: 0,
    failingNumbers: new Set(),
    signedCount: 0,
    async sign(document) {
      if (signer.delayMs > 0) {
        await new Promise((resolve) => {
          setTimeout(resolve, signer.delayMs);
        });
      }
      if (signer.failingNumbers.has(document.number)) {
        throw new SignerUnavailableError('the fake signer is unreachable');
      }
      signer.signedCount += 1;
      return fakeSign(document);
    },
  };
  return signer;
}

const fixedClock: Clock = { monotonicMs: () => 0 };

export interface TestDependencies extends Dependencies {
  readonly signer: ControllableSigner;
  readonly logLines: string[];
}

export function testDependencies(pool: Pool): TestDependencies {
  const logLines: string[] = [];
  const signer = controllableSigner();
  return {
    env: { APP_ENV: 'local', DATABASE_URL: localDatabaseUrl, PIN_PEPPER: localPinPepper },
    pool,
    logger: createLogger((line) => logLines.push(line)),
    ids: systemIds,
    clock: fixedClock,
    zatca: signer,
    payments: v1PaymentProviders,
    signer,
    logLines,
  };
}

/** A pool on the local database whose connections act as `app_server`. */
export function serverRolePool(max = 20): Pool {
  return new Pool({ connectionString: localDatabaseUrl, max });
}

import 'server-only';
import type { Pool } from 'pg';
import { systemClock, type Clock } from './clock';
import { getPool } from './database/pool';
import { getEnv, type Env } from './env';
import { systemIds, type IdGenerator } from './ids';
import { logger as systemLogger, type Logger } from './logging/logger';
import { createFakeZatcaProvider } from './seams/fake-zatca-provider';
import {
  v1PaymentProviders,
  type PaymentMethod,
  type PaymentProvider,
} from './seams/payment-provider';
import type { ZatcaProvider } from './seams/zatca-provider';

/** Everything a feature function needs from the outside world, passed in (TST-5 seams). */
export interface Dependencies {
  readonly env: Env;
  readonly pool: Pool;
  readonly logger: Logger;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly zatca: ZatcaProvider;
  readonly payments: Readonly<Record<PaymentMethod, PaymentProvider>>;
}

let dependencies: Dependencies | undefined;

/** The server's real dependencies, made once. */
export function getDependencies(): Dependencies {
  if (dependencies === undefined) {
    const env = getEnv();
    dependencies = {
      env,
      pool: getPool(),
      logger: systemLogger,
      ids: systemIds,
      clock: systemClock,
      zatca: createFakeZatcaProvider(env.APP_ENV),
      payments: v1PaymentProviders,
    };
  }
  return dependencies;
}

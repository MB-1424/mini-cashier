import 'server-only';
import type { Env } from '../env';

export interface Health {
  readonly status: 'ok';
  readonly environment: Env['APP_ENV'];
  /** Commit of the running build, or null when the host does not provide it (local runs). */
  readonly commit: string | null;
}

/** Reports that the server is up and which build it runs. Touches no secret. */
export function readHealth(env: Env): Health {
  return {
    status: 'ok',
    environment: env.APP_ENV,
    commit: env.VERCEL_GIT_COMMIT_SHA ?? null,
  };
}

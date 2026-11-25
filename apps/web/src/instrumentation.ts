import { getEnv } from './server/env';

/** Runs once when the server starts: a missing or invalid variable stops the start (SEC-1). */
export function register(): void {
  getEnv();
}

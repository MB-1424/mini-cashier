// Settings for the developer's machine and CI only: the local Supabase database and a PIN
// pepper that protects no real PIN. A hosted deployment never uses these (its variables are
// set on the host and validated by env.ts).
// The connection starts as `app_server`, the role hosted deployments use, so that local runs
// and tests have exactly the server's privileges (DB-12).
export const localDatabaseUrl =
  'postgresql://postgres:postgres@127.0.0.1:54322/postgres?options=-c%20role%3Dapp_server';
export const localPinPepper = 'local-only-pepper-that-protects-no-real-pin';
export const localBenchToken = 'local-bench-token-that-opens-nothing-real';

import 'server-only';
import { z } from 'zod';

// SEC-1: the only module that reads environment variables. Every name here is also listed in
// `.env.example` (checked by `tools/checks`). Nothing secret is ever `NEXT_PUBLIC_`.
const envSchema = z.object({
  /** Which deployment this is. Staging builds are marked as tests everywhere (plan E7). */
  APP_ENV: z.enum(['local', 'staging', 'production']),
  /** Secret. Postgres connection string of the server role (the pooler URL on hosted projects). */
  DATABASE_URL: z.string().regex(/^postgres(?:ql)?:\/\/\S+$/),
  /**
   * The certificate authority that signs the database server's certificate, as PEM text (D-14).
   * Not a secret. Required on staging and production. A value pasted on one line with `\n`
   * marks is accepted.
   */
  DATABASE_CA_CERT: z
    .string()
    .transform((pem) => pem.replaceAll(String.raw`\n`, '\n').trim())
    .pipe(z.string().regex(/^-{5}BEGIN CERTIFICATE-{5}[\s\S]+-{5}END CERTIFICATE-{5}$/))
    .optional(),
  /** Secret. The pepper mixed into every PIN hash (SEC-2); at least 32 characters. */
  PIN_PEPPER: z.string().min(32),
  /**
   * Secret, staging only. Unlocks the test bench's setup button (plan F, Step 2). When it is
   * not set, and always in production, the bench does not exist.
   */
  BENCH_SETUP_TOKEN: z.string().min(24).optional(),
  /** Set by the host at build time; shown by `/api/health` so a deploy can be identified. */
  VERCEL_GIT_COMMIT_SHA: z
    .string()
    .regex(/^[0-9a-f]{7,40}$/)
    .optional(),
});

interface SharedEnv {
  readonly DATABASE_URL: string;
  readonly PIN_PEPPER: string;
  readonly BENCH_SETUP_TOKEN?: string;
  readonly VERCEL_GIT_COMMIT_SHA?: string;
}

/** The developer's machine and CI: the local database, no TLS. */
export interface LocalEnv extends SharedEnv {
  readonly APP_ENV: 'local';
}

/** Staging and production: the database certificate authority is always present. */
export interface HostedEnv extends SharedEnv {
  readonly APP_ENV: 'staging' | 'production';
  readonly DATABASE_CA_CERT: string;
}

export type Env = LocalEnv | HostedEnv;

function invalid(names: readonly string[]): Error {
  return new Error(`Invalid or missing environment variables: ${names.join(', ')}`);
}

/**
 * Validates the given variables. Throws an error that names the invalid variables and never
 * includes a value, so a secret cannot leak through a startup log (ERR-6).
 */
export function parseEnv(source: Readonly<Record<string, string | undefined>>): Env {
  const result = envSchema.safeParse({
    APP_ENV: source.APP_ENV,
    DATABASE_URL: source.DATABASE_URL,
    DATABASE_CA_CERT: source.DATABASE_CA_CERT,
    PIN_PEPPER: source.PIN_PEPPER,
    BENCH_SETUP_TOKEN: source.BENCH_SETUP_TOKEN,
    VERCEL_GIT_COMMIT_SHA: source.VERCEL_GIT_COMMIT_SHA,
  });
  if (!result.success) {
    throw invalid([...new Set(result.error.issues.map((issue) => issue.path.join('.')))]);
  }
  const {
    APP_ENV,
    DATABASE_URL,
    DATABASE_CA_CERT,
    PIN_PEPPER,
    BENCH_SETUP_TOKEN,
    VERCEL_GIT_COMMIT_SHA,
  } = result.data;
  const shared: SharedEnv = {
    DATABASE_URL,
    PIN_PEPPER,
    ...(BENCH_SETUP_TOKEN === undefined ? {} : { BENCH_SETUP_TOKEN }),
    ...(VERCEL_GIT_COMMIT_SHA === undefined ? {} : { VERCEL_GIT_COMMIT_SHA }),
  };
  if (APP_ENV === 'local') {
    return { APP_ENV, ...shared };
  }
  if (DATABASE_CA_CERT === undefined) {
    // D-14: a hosted server never starts without the means to check the database's identity.
    throw invalid(['DATABASE_CA_CERT']);
  }
  return { APP_ENV, DATABASE_CA_CERT, ...shared };
}

let cachedEnv: Env | undefined;

/** The validated environment. Parsed once; `instrumentation.ts` calls it at server start. */
export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}

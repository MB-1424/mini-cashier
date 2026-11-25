import 'server-only';
import { z } from 'zod';

// SEC-1: the only module that reads environment variables. Every name here is also listed in
// `.env.example` (checked by `tools/checks`). Nothing secret is ever `NEXT_PUBLIC_`.
const envSchema = z.object({
  /** Which deployment this is. Staging builds are marked as tests everywhere (plan E7). */
  APP_ENV: z.enum(['local', 'staging', 'production']),
  /** Set by the host at build time; shown by `/api/health` so a deploy can be identified. */
  VERCEL_GIT_COMMIT_SHA: z
    .string()
    .regex(/^[0-9a-f]{7,40}$/)
    .optional(),
});

export type Env = Readonly<z.infer<typeof envSchema>>;

/**
 * Validates the given variables. Throws an error that names the invalid variables and never
 * includes a value, so a secret cannot leak through a startup log (ERR-6).
 */
export function parseEnv(source: Readonly<Record<string, string | undefined>>): Env {
  const result = envSchema.safeParse({
    APP_ENV: source.APP_ENV,
    VERCEL_GIT_COMMIT_SHA: source.VERCEL_GIT_COMMIT_SHA,
  });
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Invalid or missing environment variables: ${names.join(', ')}`);
  }
  return result.data;
}

let cachedEnv: Env | undefined;

/** The validated environment. Parsed once; `instrumentation.ts` calls it at server start. */
export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}

import pg from 'pg';

// Opens one connection the way the server does on a hosted deployment (verified TLS against
// DATABASE_CA_CERT, D-14) and asks which role it is. Never logs the URL.

export type ConnectionResult =
  | { readonly ok: true; readonly currentUser: string }
  | { readonly ok: false; readonly code: string; readonly hint: string };

const hints: Readonly<Record<string, string>> = {
  '28P01': 'Wrong password for app_server, or the password was never set (RUNBOOK step 1).',
  SELF_SIGNED_CERT_IN_CHAIN: 'The certificate file is not the Supabase CA of this project.',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'The certificate file is incomplete or not the Supabase CA.',
  ERR_TLS_CERT_ALTNAME_INVALID: 'The host is not the pooler host Supabase shows.',
  ENOTFOUND: 'The host name does not exist. Copy the connection string again.',
  ETIMEDOUT: 'No answer from the host. Check the network and the host name.',
  XX000: 'The pooler refused the user. Check the project ref in the user name.',
};

function codeOf(error: unknown): string {
  if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return 'UNKNOWN';
}

export async function testConnection(url: string, ca: string): Promise<ConnectionResult> {
  const client = new pg.Client({
    connectionString: url,
    ssl: { ca, rejectUnauthorized: true },
    connectionTimeoutMillis: 10_000,
    query_timeout: 10_000,
  });
  try {
    await client.connect();
    const answer = await client.query<{ current_user: string }>('select current_user');
    return { ok: true, currentUser: answer.rows[0]?.current_user ?? '' };
  } catch (error: unknown) {
    const code = codeOf(error);
    return {
      ok: false,
      code,
      hint: hints[code] ?? 'See RUNBOOK, "Database certificate authority".',
    };
  } finally {
    await client.end().catch(() => undefined);
  }
}

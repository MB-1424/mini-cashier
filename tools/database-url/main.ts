import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { buildDatabaseUrl, passwordFromClipboard } from './build-url.ts';
import { testConnection } from './test-connection.ts';

// Usage (macOS), see docs/RUNBOOK.md "Building DATABASE_URL":
//   1. copy the app_server password from the password manager;
//   2. npm run database-url -- --ca <certificate file> '<Transaction pooler string>'
// The string is the one Supabase shows, still holding [YOUR-PASSWORD]. The script reads the
// password from the clipboard, builds the URL with the password percent-encoded, connects with
// verified TLS as the server does, and puts the URL on the clipboard. It never prints a secret.

function stop(message: string): never {
  console.error(`database-url: ${message}`);
  process.exit(1);
}

function readInputs(): { readonly template: string; readonly ca: string } {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { ca: { type: 'string' } },
  });
  const [template] = positionals;
  if (template === undefined || positionals.length !== 1 || values.ca === undefined) {
    stop("usage: npm run database-url -- --ca <certificate file> '<Transaction pooler string>'");
  }
  const ca = readFileSync(values.ca, 'utf8');
  if (!ca.includes('BEGIN CERTIFICATE')) {
    stop('the --ca file is not a certificate (download it from Supabase, SSL Configuration).');
  }
  return { template, ca };
}

async function main(): Promise<void> {
  if (process.platform !== 'darwin') {
    stop('this script uses the macOS clipboard (pbpaste, pbcopy).');
  }
  const { template, ca } = readInputs();
  const password = passwordFromClipboard(execFileSync('pbpaste', { encoding: 'utf8' }));
  if (!password.ok) {
    stop(password.error);
  }
  const built = buildDatabaseUrl(template, password.value);
  if (!built.ok) {
    stop(built.error);
  }
  const { url, user, host, port, database } = built.value;
  console.log(`user ${user}, host ${host}, port ${port}, database ${database}`);

  const connection = await testConnection(url, ca);
  if (!connection.ok) {
    stop(`connection failed (${connection.code}): ${connection.hint} Nothing was copied.`);
  }
  if (connection.currentUser !== 'app_server') {
    stop(`connected as ${connection.currentUser}, not app_server. Nothing was copied.`);
  }
  execFileSync('pbcopy', { input: url });
  console.log('connection ok as app_server, with verified TLS.');
  console.log('DATABASE_URL is on the clipboard. Paste it into Vercel, then copy something');
  console.log('else so that the clipboard no longer holds the password.');
}

await main();

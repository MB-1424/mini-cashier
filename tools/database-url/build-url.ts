// Builds the server's DATABASE_URL from Supabase's Transaction pooler string and the app_server
// password (docs/RUNBOOK.md, "Building DATABASE_URL"). Pure: no clipboard, no network.
// A password with characters such as @ : / ? # % must be percent-encoded inside a URL, or the
// URL is read wrongly; this is the lesson of the Step 2 staging setup.

export type Built<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

export interface DatabaseUrl {
  /** The finished URL. It holds the password: never print it. */
  readonly url: string;
  readonly user: string;
  readonly host: string;
  readonly port: string;
  readonly database: string;
}

const placeholder = '[YOUR-PASSWORD]';
const poolerHostSuffix = '.pooler.supabase.com';
const transactionPoolerPort = '6543';
const supabaseUser = /^(?:postgres|app_server)\.([a-z0-9]+)$/;
const shortestPassword = 12;

function fail(error: string): { readonly ok: false; readonly error: string } {
  return { ok: false, error };
}

/**
 * The password as the clipboard holds it. One trailing line break (some password managers add
 * one) is dropped; anything else that looks like a copying mistake is refused.
 */
export function passwordFromClipboard(text: string): Built<string> {
  const password = text.replace(/\r?\n$/, '');
  if (/^postgres(?:ql)?:\/\//.test(password)) {
    return fail('The clipboard holds a URL. Copy the app_server password itself.');
  }
  if (/[\r\n]/.test(password)) {
    return fail('The clipboard holds more than one line. Copy only the password.');
  }
  if (password !== password.trim()) {
    return fail('The clipboard text starts or ends with a space. Copy only the password.');
  }
  if (password.length < shortestPassword) {
    return fail(
      `The clipboard holds ${String(password.length)} characters; the password is longer.`,
    );
  }
  return { ok: true, value: password };
}

function parseTemplate(template: string): Built<URL> {
  if (!template.includes(`:${placeholder}@`)) {
    return fail(
      `The connection string must still say ${placeholder}. Never type the password into a command.`,
    );
  }
  if (!URL.canParse(template)) {
    return fail('The connection string is not a URL. Copy it again from Supabase, Connect.');
  }
  return { ok: true, value: new URL(template) };
}

function checkTemplate(url: URL): Built<string> {
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    return fail('The connection string must start with postgresql://.');
  }
  if (!url.hostname.endsWith(poolerHostSuffix) || url.port !== transactionPoolerPort) {
    return fail('Use the Transaction pooler string (host *.pooler.supabase.com, port 6543).');
  }
  if ([...url.searchParams.keys()].some((name) => name.startsWith('ssl'))) {
    return fail('Remove the sslmode parameter: the server sets TLS itself (D-14).');
  }
  const projectRef = supabaseUser.exec(decodeURIComponent(url.username))?.[1];
  return projectRef === undefined
    ? fail('The user must be postgres.<project-ref> as Supabase shows it.')
    : { ok: true, value: projectRef };
}

/**
 * The Transaction pooler string with the user changed to `app_server.<project-ref>` and the
 * percent-encoded password in place of `[YOUR-PASSWORD]`.
 */
export function buildDatabaseUrl(template: string, password: string): Built<DatabaseUrl> {
  const parsed = parseTemplate(template.trim());
  if (!parsed.ok) {
    return parsed;
  }
  const checked = checkTemplate(parsed.value);
  if (!checked.ok) {
    return checked;
  }
  const { protocol, host, hostname, port, pathname, search } = parsed.value;
  const user = `app_server.${checked.value}`;
  const url = `${protocol}//${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}${pathname}${search}`;
  const readBack = new URL(url);
  if (decodeURIComponent(readBack.password) !== password || readBack.host !== host) {
    return fail('The password could not be encoded safely. Make a new password.');
  }
  return {
    ok: true,
    value: { url, user, host: hostname, port, database: pathname.replace(/^\//, '') },
  };
}

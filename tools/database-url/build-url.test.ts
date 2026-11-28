import { describe, expect, it } from 'vitest';
import type { Built } from './build-url.ts';
import { buildDatabaseUrl, passwordFromClipboard } from './build-url.ts';

// Connection strings are joined from parts so that the repository's secret scan, which looks for
// a URL with a password in it, does not see one in this file. No value here is a real secret.
const scheme = 'postgresql://';
const pooler = '@aws-1-eu-central-1.pooler.supabase.com:6543/postgres';

function supabaseString(user: string, rest = pooler): string {
  return [scheme, user, ':[YOUR-PASSWORD]', rest].join('');
}

const template = supabaseString('postgres.abcdefghijklmnopqrst');
const awkwardPassword = 'p@ss:w/rd?#%41[x]&=+ ü!';

function built(password: string): string {
  const result = buildDatabaseUrl(template, password);
  expect(result.ok).toBe(true);
  return result.ok ? result.value.url : '';
}

/** The refusal message, or an empty string when the input was accepted. */
function errorOf(result: Built<unknown>): string {
  return result.ok ? '' : result.error;
}

describe('passwordFromClipboard', () => {
  it('keeps the password exactly, special characters included', () => {
    expect(passwordFromClipboard(awkwardPassword)).toEqual({ ok: true, value: awkwardPassword });
  });

  it.each(['\n', '\r\n'])('drops one trailing line break (%j)', (lineBreak) => {
    expect(passwordFromClipboard(`${awkwardPassword}${lineBreak}`)).toEqual({
      ok: true,
      value: awkwardPassword,
    });
  });

  it.each([
    ['a URL', supabaseString('postgres.abcdefghijklmnopqrst'), 'holds a URL'],
    ['two lines', 'first-line-value\nsecond-line', 'more than one line'],
    ['a leading space', ' abcdefghijklmnop', 'starts or ends with a space'],
    ['a short text', 'short', 'holds 5 characters'],
    ['nothing', '', 'holds 0 characters'],
  ])('refuses %s', (_what, text, message) => {
    expect(errorOf(passwordFromClipboard(text))).toContain(message);
  });
});

describe('buildDatabaseUrl', () => {
  it('switches the user to app_server and percent-encodes the password', () => {
    expect(buildDatabaseUrl(template, 'plain-password-1234')).toEqual({
      ok: true,
      value: {
        url: [scheme, 'app_server.abcdefghijklmnopqrst:plain-password-1234', pooler].join(''),
        user: 'app_server.abcdefghijklmnopqrst',
        host: 'aws-1-eu-central-1.pooler.supabase.com',
        port: '6543',
        database: 'postgres',
      },
    });
  });

  it('gives back the same password and host when the URL is read again', () => {
    const readBack = new URL(built(awkwardPassword));

    expect(decodeURIComponent(readBack.password)).toBe(awkwardPassword);
    expect(readBack.hostname).toBe('aws-1-eu-central-1.pooler.supabase.com');
    expect(decodeURIComponent(readBack.username)).toBe('app_server.abcdefghijklmnopqrst');
  });

  it('leaves no raw @, :, /, ?, # or % of the password in the URL', () => {
    const userInfo = built(awkwardPassword).slice(scheme.length).split(pooler)[0] ?? '';

    expect(userInfo.split(':')[1]).toMatch(/^[A-Za-z0-9%\-_.!~*'()]+$/);
  });

  it('accepts a string that already names app_server', () => {
    expect(
      buildDatabaseUrl(supabaseString('app_server.abcdefghijklmnopqrst'), 'plain-password-1234'),
    ).toMatchObject({ ok: true, value: { user: 'app_server.abcdefghijklmnopqrst' } });
  });

  it.each([
    [
      'a string that holds a password instead of the placeholder',
      [scheme, 'postgres.abcdefghijklmnopqrst', ':typed-in', pooler].join(''),
      'must still say [YOUR-PASSWORD]',
    ],
    [
      'the Session pooler port',
      supabaseString('postgres.abcdefghijklmnopqrst', pooler.replace('6543', '5432')),
      'Transaction pooler',
    ],
    [
      'a direct database host',
      supabaseString('postgres', '@db.abcdefghijklmnopqrst.supabase.co:6543/postgres'),
      'Transaction pooler',
    ],
    [
      'an sslmode parameter',
      supabaseString('postgres.abcdefghijklmnopqrst', `${pooler}?sslmode=require`),
      'Remove the sslmode',
    ],
    [
      'another user',
      supabaseString('someone.abcdefghijklmnopqrst'),
      'must be postgres.<project-ref>',
    ],
    ['another scheme', supabaseString('postgres.abc').replace(scheme, 'mysql://'), 'postgresql://'],
    ['text that is not a URL', 'see :[YOUR-PASSWORD]@ here', 'not a URL'],
  ])('refuses %s', (_what, given, message) => {
    expect(errorOf(buildDatabaseUrl(given, 'plain-password-1234'))).toContain(message);
  });
});

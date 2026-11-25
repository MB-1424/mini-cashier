import { describe, expect, it } from 'vitest';
import { treeOf } from '../repo/tree-fixture.ts';
import { checkSecrets } from './secrets.ts';

// Secret-shaped strings are assembled from parts so that this file passes its own scan.
const glue = (...parts: readonly string[]): string => parts.join('');

describe('checkSecrets', () => {
  it.each([
    ['a Supabase secret key', glue('sb_', 'secret_', 'A1b2C3d4E5f6G7h8')],
    [
      'a JSON Web Token',
      glue(
        'eyJ',
        'hbGciOiJIUzI1NiIsInR5cCI6',
        '.eyJ',
        'pc3MiOiJzdXBhYmFzZSIsInJlZiI6',
        '.abcDEF123456',
      ),
    ],
    ['a private key', glue('-----BEGIN EC ', 'PRIVATE KEY-----')],
    ['a certificate', glue('-----BEGIN ', 'CERTIFICATE-----')],
    ['a GitHub token', glue('github_', 'pat_', '11ABCDEFG0abcdefghijklmnopqrstuvwxyz')],
    [
      'a database URL with a password',
      glue('postgresql://postgres.ref:', 'S3cretPass', '@db.example.com:5432/postgres'),
    ],
  ])('reports %s in a tracked file', (what, text) => {
    const findings = checkSecrets(treeOf({ 'notes.md': `value: ${text}\n` }));

    expect(findings).toEqual([{ rule: 'SEC-1', file: 'notes.md', message: `contains ${what}` }]);
  });

  it('never repeats the secret in the finding', () => {
    const secret = glue('sb_', 'secret_', 'A1b2C3d4E5f6G7h8');

    const findings = checkSecrets(treeOf({ 'notes.md': secret }));

    expect(JSON.stringify(findings)).not.toContain(secret);
  });

  it.each(['.env', '.env.local', 'apps/web/.env.production', 'keys/signer.pem', 'release.jks'])(
    'reports the tracked secret-bearing file %s',
    (filePath) => {
      expect(checkSecrets(treeOf({ [filePath]: '' }))).toHaveLength(1);
    },
  );

  it('accepts the example env file and the local database URL', () => {
    const tree = treeOf({
      '.env.example': 'APP_ENV=\n',
      'README.md': 'postgresql://postgres:postgres@127.0.0.1:54322/postgres\n',
    });

    expect(checkSecrets(tree)).toEqual([]);
  });
});

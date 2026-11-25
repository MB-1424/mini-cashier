import type { CheckFinding, RepoCheck } from './check.ts';

// SEC-1 and CLAUDE.md section 2 item 8: no secret, key or certificate is ever committed.
// This scan knows the secret shapes this project handles. It never prints the matched text.

const secretFileName =
  /(?:^|\/)(?:\.env(?:\.(?!example$)[^/]*)?|[^/]*\.(?:pem|key|p12|pfx|jks|keystore|csr))$/;

const secretShapes: readonly (readonly [RegExp, string])[] = [
  [/sb_secret_[A-Za-z0-9_-]{8,}/, 'a Supabase secret key'],
  [/eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, 'a JSON Web Token'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/-----BEGIN CERTIFICATE(?: REQUEST)?-----/, 'a certificate'],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/, 'a GitHub token'],
  [
    /postgres(?:ql)?:\/\/[^\s:/@]+:(?!postgres@(?:127\.0\.0\.1|localhost)\b)[^\s@]{3,}@/,
    'a database URL with a password',
  ],
];

function scanSource(filePath: string, source: string): readonly CheckFinding[] {
  return secretShapes
    .filter(([pattern]) => pattern.test(source))
    .map(([, what]) => ({ rule: 'SEC-1', file: filePath, message: `contains ${what}` }));
}

export const checkSecrets: RepoCheck = (tree) => [
  ...[...tree.blobs.keys()]
    .filter((filePath) => secretFileName.test(filePath))
    .map((filePath) => ({
      rule: 'SEC-1',
      file: filePath,
      message: 'a secret-bearing file is tracked (env file, key or certificate)',
    })),
  ...[...tree.sources].flatMap(([filePath, source]) => scanSource(filePath, source)),
];

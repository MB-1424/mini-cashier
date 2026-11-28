import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

// SEC-4: tokens are 32 random bytes from the platform, shown once, stored only as a hash.

/** A new random token, URL-safe base64 (43 characters). */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

/** A new enrolment code: 10 characters from an alphabet without look-alike letters. */
export function newEnrolmentCode(): string {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  return [...randomBytes(10)].map((byte) => alphabet[byte % alphabet.length] ?? '2').join('');
}

/** The hex SHA-256 of a token or code: the only form the database ever sees. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Enrolment codes are typed by hand: case and spaces do not matter. */
export function normaliseEnrolmentCode(code: string): string {
  return code.replaceAll(/\s+/g, '').toUpperCase();
}

import 'server-only';
import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

// SEC-2: PINs are hashed with Argon2id at the OWASP minimum or above (m = 19456 KiB, t = 2,
// p = 1), with a pepper from the server environment, and stored in PHC format. Node's own
// implementation is used (node:crypto, Node 24.7+), so there is no extra dependency (D-17).

export const pinHashParameters = { memoryKiB: 19_456, passes: 2, parallelism: 1, tagLength: 32 };

interface PhcHash {
  readonly memoryKiB: number;
  readonly passes: number;
  readonly parallelism: number;
  readonly salt: Buffer;
  readonly tag: Buffer;
}

function derive(pin: string, pepper: string, hash: Omit<PhcHash, 'tag'>, tagLength: number) {
  return new Promise<Buffer>((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: Buffer.from(pin, 'utf8'),
        nonce: hash.salt,
        parallelism: hash.parallelism,
        tagLength,
        memory: hash.memoryKiB,
        passes: hash.passes,
        secret: Buffer.from(pepper, 'utf8'),
      },
      (error, tag) => {
        if (error === null) {
          resolve(tag);
        } else {
          reject(error);
        }
      },
    );
  });
}

const b64 = (bytes: Buffer): string => bytes.toString('base64').replace(/=+$/, '');

/** Hashes a PIN into a PHC string: $argon2id$v=19$m=...,t=...,p=...$salt$tag */
export async function hashPin(pin: string, pepper: string): Promise<string> {
  const { memoryKiB, passes, parallelism, tagLength } = pinHashParameters;
  const salt = randomBytes(16);
  const tag = await derive(pin, pepper, { memoryKiB, passes, parallelism, salt }, tagLength);
  return `$argon2id$v=19$m=${String(memoryKiB)},t=${String(passes)},p=${String(parallelism)}$${b64(salt)}$${b64(tag)}`;
}

/** Reads a PHC string; null when it is not an Argon2id hash this server can check. */
export function parsePinHash(phc: string): PhcHash | null {
  const match =
    /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(phc);
  if (match === null) {
    return null;
  }
  const [, memory, passes, parallelism, salt, tag] = match;
  return {
    memoryKiB: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    salt: Buffer.from(salt ?? '', 'base64'),
    tag: Buffer.from(tag ?? '', 'base64'),
  };
}

/** Checks a PIN against a stored PHC hash in constant time. */
export async function verifyPin(pin: string, phc: string, pepper: string): Promise<boolean> {
  const parsed = parsePinHash(phc);
  if (parsed === null || parsed.tag.length === 0) {
    return false;
  }
  const tag = await derive(pin, pepper, parsed, parsed.tag.length);
  return timingSafeEqual(tag, parsed.tag);
}

/**
 * A hash that matches no PIN. Sign-in checks it when the user is unknown, disabled or locked,
 * so that every failed sign-in takes as long as a wrong PIN (ERR-8).
 */
export const unmatchablePinHash =
  '$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

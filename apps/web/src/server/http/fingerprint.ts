import 'server-only';
import { createHash } from 'node:crypto';

// API-5: the fingerprint of a request, stored with its idempotency key. The same key with a
// different fingerprint is refused (API-6). Object keys are sorted so that key order in the
// JSON does not change the fingerprint.

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => (left < right ? -1 : 1))
        .map(([key, inner]) => [key, canonical(inner)]),
    );
  }
  return value;
}

/** Hex SHA-256 of the operation, its path parameters and its body. */
export function requestFingerprint(operation: string, params: unknown, body: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(canonical({ operation, params, body })))
    .digest('hex');
}

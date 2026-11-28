import 'server-only';
import type { ErrorCode } from './catalogue';

// ERR-4: database errors are translated in this one place. The write functions raise their
// expected business failures with SQLSTATE codes MC020 to MC039; lock and statement timeouts
// and serialisation conflicts mean "busy, try again". Anything else is a bug: INTERNAL.

export const databaseErrorCodes: Readonly<Record<string, ErrorCode>> = {
  MC020: 'VALIDATION_FAILED',
  MC021: 'PRICE_CHANGED',
  MC022: 'IDEMPOTENCY_KEY_REUSED',
  MC023: 'SALE_NOT_OPEN',
  MC024: 'CARD_REFERENCE_REQUIRED',
  MC025: 'PAYMENT_IN_PROGRESS',
  MC027: 'BUSY',
  MC028: 'PAYMENT_UNRESOLVED',
  MC029: 'REFUND_EXCEEDS_SOLD',
  MC030: 'FORBIDDEN',
  MC031: 'ENROLMENT_CODE_INVALID',
  MC032: 'ITEM_UNAVAILABLE',
  MC033: 'NOT_FOUND',
  MC034: 'USER_CODE_TAKEN',
  // lock_not_available, query_canceled (statement timeout), serialization_failure,
  // deadlock_detected: the request may succeed when repeated (D-8).
  '55P03': 'BUSY',
  '57014': 'BUSY',
  '40001': 'BUSY',
  '40P01': 'BUSY',
};

export interface DatabaseErrorDetails {
  readonly sqlState: string;
  readonly constraint: string | null;
}

/** Reads the SQLSTATE and constraint name from an error thrown by node-postgres. */
export function databaseErrorDetails(error: unknown): DatabaseErrorDetails | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return null;
  }
  const sqlState = String(error.code);
  if (!/^[0-9A-Z]{5}$/.test(sqlState)) {
    return null;
  }
  const constraint =
    'constraint' in error && typeof error.constraint === 'string' ? error.constraint : null;
  return { sqlState, constraint };
}

/** The catalogue code for a database error; INTERNAL for anything not expected. */
export function errorCodeForDatabaseError(error: unknown): ErrorCode {
  const details = databaseErrorDetails(error);
  return (details && databaseErrorCodes[details.sqlState]) ?? 'INTERNAL';
}

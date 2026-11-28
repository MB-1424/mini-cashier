import 'server-only';
import { z } from 'zod';

/** What a write function returns for an idempotent request: the response, new or replayed. */
export const storedResponse = z.object({
  status: z.int(),
  body: z.unknown(),
  replayed: z.boolean(),
});

/** Reads the one JSON value a write function returned from its result row. */
export function onlyValue(rows: readonly Readonly<Record<string, unknown>>[]): unknown {
  const [row] = rows;
  return row === undefined ? undefined : Object.values(row)[0];
}

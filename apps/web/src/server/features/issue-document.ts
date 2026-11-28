import 'server-only';
import type { issuedDocument } from '@mini-cashier/contracts';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import type { Dependencies } from '../dependencies';
import { SignerUnavailableError, type SignedDocument } from '../seams/zatca-provider';
import { onlyValue } from './stored-response';

// Shared by invoices and credit notes: what `app.begin_issue` and `app.begin_credit_note`
// return, and the call to the signer made while the store's counter is locked (plan E4).

export const nextNumber = z.object({
  invoiceNumber: z.int().min(1),
  previousHash: z.string().min(1),
  issuedAt: z.string(),
  seller: z.object({ name: z.string(), vatNumber: z.string() }),
});

export type DocumentResult =
  | { readonly kind: 'issued'; readonly document: z.infer<typeof issuedDocument> }
  | { readonly kind: 'signer_unavailable' };

/** Signs under the counter lock; a signer that cannot sign now ends the issue cleanly. */
export async function signOrStop(
  deps: Pick<Dependencies, 'zatca'>,
  document: Parameters<Dependencies['zatca']['sign']>[0],
): Promise<SignedDocument | null> {
  try {
    return await deps.zatca.sign(document);
  } catch (error) {
    if (error instanceof SignerUnavailableError) {
      return null;
    }
    throw error;
  }
}

/** Runs one write function and returns its single JSON result. */
export async function callJson(
  client: PoolClient,
  sql: string,
  values: readonly unknown[],
): Promise<unknown> {
  return onlyValue((await client.query(sql, [...values])).rows);
}

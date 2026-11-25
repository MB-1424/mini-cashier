import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

export interface SignRequest {
  readonly saleId: string;
  readonly invoiceNumber: number;
  readonly previousHash: string;
}

/** The seam the real ZATCA signer will sit behind (plan E5). Returns the document hash. */
export interface SpikeSigner {
  sign(request: SignRequest): Promise<string>;
}

export class SignerFailure extends Error {}

/**
 * A signer that takes `delayMs` to answer and fails for the given sales, like a slow or
 * unreachable signer service would.
 */
export function createFakeSigner(
  delayMs: number,
  failingSaleIds: ReadonlySet<string>,
): SpikeSigner {
  return {
    async sign(request) {
      await wait(delayMs);
      if (failingSaleIds.has(request.saleId)) {
        throw new SignerFailure(`signer failed for ${request.saleId}`);
      }
      return createHash('sha256')
        .update(`${request.previousHash}|${String(request.invoiceNumber)}|${request.saleId}`)
        .digest('hex');
    },
  };
}

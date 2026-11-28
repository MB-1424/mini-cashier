import 'server-only';

// The ZATCA seam (plan E5, CODE-4): the server hands the signer a document whose every amount
// is already final, and stores what comes back. Step 3 plugs in the real PHP signer; until
// then the fake below stands in.

export interface DocumentToSign {
  readonly kind: 'invoice' | 'credit_note';
  readonly number: number;
  readonly previousHash: string;
  /** Issue time from the database (outcome O1), ISO 8601 UTC. */
  readonly issuedAt: string;
  readonly sellerName: string;
  readonly sellerVatNumber: string;
  /** Amounts as integer halalas. */
  readonly totalWithVatHalalas: number;
  readonly vatHalalas: number;
  readonly payableHalalas: number;
}

export interface SignedDocument {
  readonly hash: string;
  readonly signedXml: string;
  readonly qr: string;
}

/** Thrown when the signer cannot sign now; the issue is rolled back and may be repeated. */
export class SignerUnavailableError extends Error {
  override readonly name = 'SignerUnavailableError';
}

export interface ZatcaProvider {
  sign(document: DocumentToSign): Promise<SignedDocument>;
}

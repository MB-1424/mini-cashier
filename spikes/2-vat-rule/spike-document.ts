import { formatHalalas } from './halalas.ts';
import type { DocumentAmounts } from './vat-rules.ts';

// The JSON handed to the PHP signing scripts of spike 1. Every amount is a ready-made decimal
// string: the signer prints amounts and never calculates one.

/** Dummy seller. The VAT number is ZATCA's published sample number, not a real shop. */
const seller = {
  name: 'Sample Shop',
  vatNumber: '399999999900003',
  commercialRegistration: '1010010000',
  street: 'Prince Sultan Street',
  buildingNumber: '2322',
  additionalNumber: '2323',
  district: 'Al Murabba',
  city: 'Riyadh',
  postalCode: '23333',
  country: 'SA',
} as const;

/** Base64 of the SHA-256 of "0": the previous-hash value ZATCA defines for a first document. */
const firstPreviousHash =
  'NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==';

export interface DocumentIdentity {
  readonly kind: 'invoice' | 'credit-note';
  readonly counter: number;
  /** For a credit note: the number of the invoice it refunds. */
  readonly refersTo: string | null;
}

/** Document numbers and ids are fixed by the counter, so a rerun writes the same files. */
export function documentNumber(counter: number): string {
  return `SPIKE-${String(counter).padStart(4, '0')}`;
}

export function toSpikeDocument(identity: DocumentIdentity, amounts: DocumentAmounts): object {
  return {
    kind: identity.kind,
    number: documentNumber(identity.counter),
    uuid: `00000000-0000-4000-8000-${String(identity.counter).padStart(12, '0')}`,
    issueDate: '2026-11-25',
    issueTime: '16:00:00',
    counter: identity.counter,
    previousHash: firstPreviousHash,
    refersTo: identity.refersTo,
    reason: identity.kind === 'credit-note' ? 'Returned goods' : null,
    seller,
    lines: amounts.lines.map((line, index) => ({
      id: index + 1,
      name: line.name,
      quantity: String(line.quantity),
      price: formatHalalas(line.priceHalalas),
      baseQuantity: line.baseQuantity === null ? null : String(line.baseQuantity),
      net: formatHalalas(line.netHalalas),
      vat: formatHalalas(line.vatHalalas),
      withVat: formatHalalas(line.withVatHalalas),
    })),
    totals: {
      net: formatHalalas(amounts.netHalalas),
      vat: formatHalalas(amounts.vatHalalas),
      inclusive: formatHalalas(amounts.inclusiveHalalas),
      rounding: formatHalalas(amounts.roundingHalalas),
      payable: formatHalalas(amounts.payableHalalas),
    },
  };
}

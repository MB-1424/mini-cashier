import 'server-only';
import { halalasToInteger, type PricedDocument } from '@mini-cashier/money';

// The priced amounts as JSON numbers for the write functions (MON-10). Every amount here was
// computed by packages/money and is checked again by the database (MON-5).

export function pricedTotalsJson(document: PricedDocument, vatRateBasisPoints: bigint) {
  return {
    vatRateBasisPoints: Number(vatRateBasisPoints),
    netHalalas: halalasToInteger(document.net),
    vatHalalas: halalasToInteger(document.vat),
    totalWithVatHalalas: halalasToInteger(document.totalWithVat),
    roundingHalalas: halalasToInteger(document.rounding),
    payableHalalas: halalasToInteger(document.payable),
  };
}

export function pricedLineJson(line: PricedDocument['lines'][number]) {
  return {
    unitPriceHalalas: halalasToInteger(line.unitPrice),
    quantity: Number(line.quantity),
    grossHalalas: halalasToInteger(line.gross),
    netHalalas: halalasToInteger(line.net),
    vatHalalas: halalasToInteger(line.vat),
    netWithVatHalalas: halalasToInteger(line.netWithVat),
  };
}

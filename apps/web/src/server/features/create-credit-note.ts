import 'server-only';
import { issuedDocument } from '@mini-cashier/contracts';
import {
  basisPoints,
  halalasFromInteger,
  priceRefund,
  quantityFromInteger,
} from '@mini-cashier/money';
import { z } from 'zod';
import { issueLimits, withTransaction } from '../database/transaction';
import type { Dependencies } from '../dependencies';
import { failure, success, type Result } from '../errors/catalogue';
import type { IdempotentRequest } from './create-sale';
import { pricedLineJson, pricedTotalsJson } from './priced-json';
import { callJson, nextNumber, signOrStop } from './issue-document';
import { storedResponse } from './stored-response';

export interface OwnerActor {
  readonly storeId: string;
  readonly userId: string;
}

export interface RefundInput {
  readonly invoiceId: string;
  readonly lines: readonly { readonly invoiceLineId: number; readonly quantity: number }[];
}

const refundLine = z.object({
  invoiceLineId: z.int(),
  unitPriceHalalas: z.int(),
  soldQuantity: z.int(),
  soldNetHalalas: z.int(),
  quantityAlreadyRefunded: z.int(),
  quantity: z.int(),
});
const begun = z.union([
  z.object({ alreadyIssued: z.literal(true), replay: storedResponse }),
  nextNumber.extend({
    alreadyIssued: z.literal(false),
    vatRateBasisPoints: z.int(),
    lines: z.array(refundLine),
  }),
]);

type Issued = z.infer<typeof issuedDocument>;
type Begun = Extract<z.infer<typeof begun>, { alreadyIssued: false }>;

function documentToSign(start: Begun, totals: ReturnType<typeof pricedTotalsJson>) {
  return {
    kind: 'credit_note',
    number: start.invoiceNumber,
    previousHash: start.previousHash,
    issuedAt: start.issuedAt,
    sellerName: start.seller.name,
    sellerVatNumber: start.seller.vatNumber,
    totalWithVatHalalas: totals.totalWithVatHalalas,
    vatHalalas: totals.vatHalalas,
    payableHalalas: totals.payableHalalas,
  } as const;
}

/** Prices the returned units with packages/money (D-16) for the signer and the database. */
function priceCreditNote(start: Begun) {
  const vatRate = basisPoints(BigInt(start.vatRateBasisPoints));
  const priced = priceRefund(
    start.lines.map((line) => ({
      unitPrice: halalasFromInteger(line.unitPriceHalalas),
      quantitySold: quantityFromInteger(line.soldQuantity),
      netSold: halalasFromInteger(line.soldNetHalalas),
      quantityAlreadyRefunded: BigInt(line.quantityAlreadyRefunded),
      quantity: quantityFromInteger(line.quantity),
    })),
    vatRate,
  );
  const totals = pricedTotalsJson(priced, vatRate);
  const note = {
    ...totals,
    lines: priced.lines.map((line, index) => ({
      invoiceLineId: start.lines[index]?.invoiceLineId,
      quantityAlreadyRefunded: start.lines[index]?.quantityAlreadyRefunded,
      ...pricedLineJson(line),
    })),
  };
  return { totals, note };
}

class SignerStopped extends Error {
  override readonly name = 'SignerStopped';
}

/**
 * Refunds units of one invoice with a credit note (plan A4, E5). Only an owner may refund
 * (outcome O13). The database knows how many units of each line were already returned and
 * refuses more than were sold (outcome O10); packages/money prices the returned units so that
 * the refunded nets of a line always add up to its invoiced net (D-16). The route that calls
 * this is part of the owner panel (Step 4).
 */
export async function createCreditNote(
  deps: Pick<Dependencies, 'pool' | 'zatca'>,
  owner: OwnerActor,
  input: RefundInput,
  request: IdempotentRequest,
): Promise<Result<Issued>> {
  return withTransaction(deps.pool, issueLimits, async (client) => {
    const start = begun.parse(
      await callJson(client, 'select app.begin_credit_note($1, $2, $3, $4, $5, $6) as begun', [
        owner.storeId,
        owner.userId,
        input.invoiceId,
        request.idempotencyKey,
        request.fingerprint,
        JSON.stringify(input.lines),
      ]),
    );
    if (start.alreadyIssued) {
      return success(issuedDocument.parse(start.replay.body));
    }
    const { totals, note } = priceCreditNote(start);
    const signed = await signOrStop(deps, documentToSign(start, totals));
    if (signed === null) {
      throw new SignerStopped();
    }
    const created = storedResponse.parse(
      await callJson(
        client,
        'select app.finish_credit_note($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) as created',
        [
          owner.storeId,
          owner.userId,
          input.invoiceId,
          request.idempotencyKey,
          request.fingerprint,
          request.requestId,
          start.invoiceNumber,
          start.previousHash,
          signed.hash,
          signed.signedXml,
          signed.qr,
          JSON.stringify(note),
        ],
      ),
    );
    return success(issuedDocument.parse(created.body));
  }).catch((error: unknown) => {
    if (error instanceof SignerStopped) {
      return failure('SIGNER_UNAVAILABLE');
    }
    throw error;
  });
}

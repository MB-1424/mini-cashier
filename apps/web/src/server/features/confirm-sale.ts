import 'server-only';
import type { confirmSaleRequest } from '@mini-cashier/contracts';
import { issuedDocument, sale } from '@mini-cashier/contracts';
import { z } from 'zod';
import type { CashierIdentity } from '../auth/identify';
import { issueLimits, withTransaction } from '../database/transaction';
import type { Dependencies } from '../dependencies';
import { failure, success, type Result } from '../errors/catalogue';
import type { IdempotentRequest } from './create-sale';
import { callJson, nextNumber, signOrStop } from './issue-document';

const recordedPayment = z.object({
  paymentId: z.uuid(),
  state: z.enum(['pending', 'approved', 'declined', 'unknown']),
});
const begun = z.union([
  z.object({ alreadyIssued: z.literal(true), document: z.unknown() }),
  nextNumber.extend({
    alreadyIssued: z.literal(false),
    sale,
    payment: z.object({ method: z.string(), reference: z.string().nullable() }),
  }),
]);

type Issued = z.infer<typeof issuedDocument>;

/**
 * Pays a sale and issues its invoice (plan E4, E8).
 * 1. The payment is stored as pending, in its own transaction, before any provider is asked
 *    (outcome O9). Its intent id is the request's Idempotency-Key.
 * 2. The payment provider confirms it (V1: the cashier, plus the card reference).
 * 3. One transaction locks the store's counter, has the document signed, and stores the
 *    invoice, the approved payment and the paid sale together (outcomes O6 to O8). If the
 *    signer cannot sign, nothing is stored and no number is used; the payment stays pending
 *    and the same request can be repeated.
 * A repeated request after success returns the same invoice (outcome O4).
 */
export async function confirmSale(
  deps: Pick<Dependencies, 'pool' | 'zatca' | 'payments'>,
  cashier: CashierIdentity,
  command: { readonly saleId: string; readonly payment: z.infer<typeof confirmSaleRequest> },
  request: IdempotentRequest,
): Promise<Result<Issued>> {
  const { saleId, payment: input } = command;
  const reference = input.method === 'card_recorded' ? input.reference : null;
  const payment = recordedPayment.parse(
    (
      await deps.pool.query<{ payment: unknown }>(
        'select app.record_payment($1, $2, $3, $4, $5, $6, $7, $8, $9) as payment',
        [
          cashier.storeId,
          cashier.userId,
          cashier.deviceId,
          saleId,
          request.idempotencyKey,
          request.fingerprint,
          input.method,
          reference,
          request.requestId,
        ],
      )
    ).rows[0]?.payment,
  );
  if (payment.state === 'pending') {
    const outcome = await deps.payments[input.method].confirm({
      paymentId: payment.paymentId,
      method: input.method,
      reference,
    });
    if (outcome !== 'approved') {
      return failure('PAYMENT_NOT_APPROVED');
    }
  }
  return issueInvoice(deps, cashier, payment.paymentId, request.requestId);
}

async function issueInvoice(
  deps: Pick<Dependencies, 'pool' | 'zatca'>,
  cashier: CashierIdentity,
  paymentId: string,
  requestId: string,
): Promise<Result<Issued>> {
  return withTransaction(deps.pool, issueLimits, async (client) => {
    const start = begun.parse(
      await callJson(client, 'select app.begin_issue($1, $2) as begun', [
        cashier.storeId,
        paymentId,
      ]),
    );
    if (start.alreadyIssued) {
      return success(issuedDocument.parse(start.document));
    }
    const signed = await signOrStop(deps, {
      kind: 'invoice',
      number: start.invoiceNumber,
      previousHash: start.previousHash,
      issuedAt: start.issuedAt,
      sellerName: start.seller.name,
      sellerVatNumber: start.seller.vatNumber,
      totalWithVatHalalas: start.sale.totalWithVatHalalas,
      vatHalalas: start.sale.vatHalalas,
      payableHalalas: start.sale.payableHalalas,
    });
    if (signed === null) {
      // Thrown so that the transaction rolls back; caught below.
      throw new SignerStopped();
    }
    return success(
      issuedDocument.parse(
        await callJson(
          client,
          'select app.finish_issue($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as document',
          [
            cashier.storeId,
            paymentId,
            cashier.userId,
            cashier.deviceId,
            requestId,
            start.invoiceNumber,
            start.previousHash,
            signed.hash,
            signed.signedXml,
            signed.qr,
          ],
        ),
      ),
    );
  }).catch((error: unknown) => {
    if (error instanceof SignerStopped) {
      return failure('SIGNER_UNAVAILABLE');
    }
    throw error;
  });
}

/** Ends the issuing transaction when the signer is unavailable. */
class SignerStopped extends Error {
  override readonly name = 'SignerStopped';
}

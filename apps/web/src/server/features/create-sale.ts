import 'server-only';
import type { createSaleRequest } from '@mini-cashier/contracts';
import { sale } from '@mini-cashier/contracts';
import {
  basisPoints,
  halalasFromInteger,
  priceDocument,
  quantityFromInteger,
} from '@mini-cashier/money';
import type { PoolClient } from 'pg';
import type { z } from 'zod';
import type { CashierIdentity } from '../auth/identify';
import { withTransaction, writeLimits } from '../database/transaction';
import type { Dependencies } from '../dependencies';
import { failure, success, type Result } from '../errors/catalogue';
import { pricedLineJson, pricedTotalsJson } from './priced-json';
import { onlyValue, storedResponse } from './stored-response';

export interface IdempotentRequest {
  readonly idempotencyKey: string;
  readonly fingerprint: string;
  readonly requestId: string;
}

/**
 * Reads the current prices of the sale's items (locked for the moment, so that a price edit
 * waits) and prices the sale with the one VAT rule (D-13). Null when an item is not for sale.
 */
async function priceFromCurrentItems(
  client: PoolClient,
  storeId: string,
  input: z.infer<typeof createSaleRequest>,
) {
  const items = await client.query<{ id: string; price: string; vat_rate_bp: number }>(
    `select i.id, i.price_halalas::text as price, s.vat_rate_bp
       from app.items i join app.stores s on s.id = i.store_id
      where i.store_id = $1 and i.id = any($2::uuid[]) and i.is_active
      order by i.id
        for share of i`,
    [storeId, input.lines.map((line) => line.itemId)],
  );
  const priceOf = new Map(items.rows.map((row) => [row.id, row.price]));
  const vatRate = items.rows[0]?.vat_rate_bp;
  if (vatRate === undefined || input.lines.some((line) => !priceOf.has(line.itemId))) {
    return null;
  }
  const vatRateBasisPoints = basisPoints(BigInt(vatRate));
  const priced = priceDocument(
    input.lines.map((line) => ({
      unitPrice: halalasFromInteger(Number(priceOf.get(line.itemId))),
      quantity: quantityFromInteger(line.quantity),
    })),
    vatRateBasisPoints,
  );
  return {
    ...pricedTotalsJson(priced, vatRateBasisPoints),
    lines: priced.lines.map((line, index) => ({
      itemId: input.lines[index]?.itemId,
      ...pricedLineJson(line),
    })),
  };
}

export interface CreatedSale {
  readonly status: number;
  readonly sale: z.infer<typeof sale>;
}

/**
 * Creates a sale from item ids and quantities only (outcome O1). The server reads the items'
 * current prices, locks them for the moment, prices the sale with the one VAT rule
 * (packages/money, D-13) and stores it through `app.create_sale`, which checks every amount
 * again. The same Idempotency-Key returns the first sale, however often it is repeated or
 * however many copies arrive at once (outcome O4).
 */
export async function createSale(
  deps: Pick<Dependencies, 'pool'>,
  cashier: CashierIdentity,
  input: z.infer<typeof createSaleRequest>,
  request: IdempotentRequest,
): Promise<Result<CreatedSale>> {
  return withTransaction(deps.pool, writeLimits, async (client) => {
    const replay = onlyValue(
      (
        await client.query('select app.claim_idempotency_key($1, $2, $3, $4) as replay', [
          cashier.storeId,
          request.idempotencyKey,
          'sale.create',
          request.fingerprint,
        ])
      ).rows,
    );
    if (replay !== null && replay !== undefined) {
      const stored = storedResponse.parse(replay);
      return success({ status: stored.status, sale: sale.parse(stored.body) });
    }

    const saleJson = await priceFromCurrentItems(client, cashier.storeId, input);
    if (saleJson === null) {
      return failure('ITEM_UNAVAILABLE');
    }
    const created = storedResponse.parse(
      onlyValue(
        (
          await client.query('select app.create_sale($1, $2, $3, $4, $5, $6, $7) as created', [
            cashier.storeId,
            cashier.userId,
            cashier.deviceId,
            request.idempotencyKey,
            request.fingerprint,
            request.requestId,
            JSON.stringify(saleJson),
          ])
        ).rows,
      ),
    );
    return success({ status: created.status, sale: sale.parse(created.body) });
  });
}

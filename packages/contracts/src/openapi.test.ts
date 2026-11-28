import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildOpenApi } from './openapi.ts';
import { confirmSaleRequest, createSaleRequest } from './schemas.ts';

const committed = path.join(import.meta.dirname, '..', 'openapi.json');

describe('the OpenAPI document (API-8)', () => {
  it('is exactly what the schemas produce; run `npm run contracts` after changing them', () => {
    expect(JSON.parse(readFileSync(committed, 'utf8'))).toEqual(buildOpenApi());
  });
});

describe('request schemas refuse what a device must never send (O1, API-3)', () => {
  it('refuses a price sent with a sale line', () => {
    const result = createSaleRequest.safeParse({
      lines: [{ itemId: '00000000-0000-4000-8000-000000000001', quantity: 1, priceHalalas: 1 }],
    });

    expect(result.success).toBe(false);
  });

  it('refuses a total sent with a sale', () => {
    const result = createSaleRequest.safeParse({
      lines: [{ itemId: '00000000-0000-4000-8000-000000000001', quantity: 1 }],
      payableHalalas: 1,
    });

    expect(result.success).toBe(false);
  });

  it.each([0, -1, 1.5, '2'])('refuses the quantity %j', (quantity) => {
    const result = createSaleRequest.safeParse({
      lines: [{ itemId: '00000000-0000-4000-8000-000000000001', quantity }],
    });

    expect(result.success).toBe(false);
  });

  it('refuses the same item on two lines', () => {
    const line = { itemId: '00000000-0000-4000-8000-000000000001', quantity: 1 };

    expect(createSaleRequest.safeParse({ lines: [line, line] }).success).toBe(false);
  });

  it('refuses a card payment without its reference', () => {
    expect(confirmSaleRequest.safeParse({ method: 'card_recorded' }).success).toBe(false);
  });

  it('refuses a cash payment that carries an amount', () => {
    expect(confirmSaleRequest.safeParse({ method: 'cash', amountHalalas: 100 }).success).toBe(
      false,
    );
  });
});

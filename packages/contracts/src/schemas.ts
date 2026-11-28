import { z } from 'zod';

// The /api/v1 contract. Requests are strict: an unknown field is refused (API-4), so a device
// can never send a price, a total, a store, an actor or a time (outcome O1, API-3).

const maxSafe = Number.MAX_SAFE_INTEGER;

export const id = z.uuid();
/** An amount of money in integer halalas (MON-10). */
export const halalas = z.int().min(0).max(maxSafe);
/** The payable rounding amount, the only amount that may be negative. */
export const signedHalalas = z.int().min(-maxSafe).max(maxSafe);
export const timestamp = z.iso.datetime({ offset: false });
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

// ------------------------------------------------------------------------------- devices
export const enrolDeviceRequest = z.strictObject({
  enrolmentCode: z.string().trim().min(6).max(20),
});
export const enrolDeviceResponse = z.strictObject({
  deviceId: id,
  deviceName: z.string(),
  /** Shown once. The device keeps it; the server keeps only its hash. */
  deviceToken: token,
});

// ------------------------------------------------------------------------------ sessions
export const signInRequest = z.strictObject({
  userCode: z.string().regex(/^[0-9]{3,8}$/),
  pin: z.string().regex(/^[0-9]{4,8}$/),
});
export const signInResponse = z.strictObject({
  /** Shown once. The device keeps it; the server keeps only its hash. */
  sessionToken: token,
  expiresAt: timestamp,
  cashier: z.strictObject({ id, code: z.string(), displayName: z.string() }),
});

// --------------------------------------------------------------------------------- items
export const itemListResponse = z.strictObject({
  items: z.array(z.strictObject({ id, name: z.string(), priceHalalas: halalas })),
});

// --------------------------------------------------------------------------------- sales
export const createSaleRequest = z
  .strictObject({
    lines: z
      .array(z.strictObject({ itemId: id, quantity: z.int().min(1).max(100_000) }))
      .min(1)
      .max(200),
  })
  .refine((sale) => new Set(sale.lines.map((line) => line.itemId)).size === sale.lines.length, {
    error: 'each item appears once; use its quantity',
    path: ['lines'],
  });

const amounts = {
  netHalalas: halalas,
  vatHalalas: halalas,
  totalWithVatHalalas: halalas,
  roundingHalalas: signedHalalas,
  payableHalalas: halalas,
};
const lineAmounts = {
  unitPriceHalalas: halalas,
  quantity: z.int().min(1),
  grossHalalas: halalas,
  netHalalas: halalas,
  vatHalalas: halalas,
  netWithVatHalalas: halalas,
};

export const sale = z.strictObject({
  id,
  status: z.enum(['open', 'paid', 'cancelled']),
  currency: z.literal('SAR'),
  vatRateBasisPoints: z.int(),
  lines: z.array(
    z.strictObject({ lineNo: z.int(), itemId: id, itemName: z.string(), ...lineAmounts }),
  ),
  ...amounts,
  createdAt: timestamp,
});

export const confirmSaleRequest = z.discriminatedUnion('method', [
  z.strictObject({ method: z.literal('cash') }),
  z.strictObject({
    method: z.literal('card_recorded'),
    /** The approval reference printed by the shop's card terminal. */
    reference: z.string().trim().min(1).max(64),
  }),
]);

/** An issued document: everything a receipt prints, as stored (outcome O12). */
export const issuedDocument = z.strictObject({
  id,
  kind: z.enum(['invoice', 'credit_note']),
  number: z.int().min(1),
  saleId: id.nullable(),
  refersToDocumentId: id.nullable(),
  issuedAt: timestamp,
  issuedBy: z.strictObject({ id, displayName: z.string() }),
  seller: z.strictObject({
    name: z.string(),
    vatNumber: z.string(),
    street: z.string(),
    buildingNumber: z.string(),
    district: z.string(),
    city: z.string(),
    postalCode: z.string(),
  }),
  currency: z.literal('SAR'),
  vatRateBasisPoints: z.int(),
  lines: z.array(z.strictObject({ lineNo: z.int(), itemName: z.string(), ...lineAmounts })),
  ...amounts,
  payment: z
    .strictObject({
      method: z.enum(['cash', 'card_recorded']),
      reference: z.string().nullable(),
    })
    .nullable(),
  qr: z.string(),
});

// ------------------------------------------------------------------------------ problems
/** Every non-2xx response (RFC 9457, API-7). */
export const problem = z.strictObject({
  type: z.literal('about:blank'),
  title: z.string(),
  status: z.int(),
  code: z.string(),
  retryable: z.boolean(),
  requestId: id,
  errors: z.array(z.strictObject({ pointer: z.string(), detail: z.string() })).optional(),
});

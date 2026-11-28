import 'server-only';

// The payment seam (plan E8). V1 has two providers and neither talks to a card network: the
// cashier is the approval for cash, and the cashier plus the reference from the shop's own
// terminal is the approval for a recorded card payment (plan A4, outcome O9). The later
// SoftPOS provider asks its SDK about the payment's intent id, after the pending payment has
// been stored.

export type PaymentMethod = 'cash' | 'card_recorded';

export interface PaymentToConfirm {
  readonly paymentId: string;
  readonly method: PaymentMethod;
  readonly reference: string | null;
}

export type PaymentOutcome = 'approved' | 'declined' | 'unknown';

export interface PaymentProvider {
  confirm(payment: PaymentToConfirm): Promise<PaymentOutcome>;
}

/** Cash: the cashier who confirms the sale has the money in hand. */
export const cashProvider: PaymentProvider = {
  confirm: () => Promise.resolve('approved'),
};

/** A card payment taken on the shop's terminal: approved when its reference was given. */
export const cardRecordedProvider: PaymentProvider = {
  confirm: (payment) =>
    Promise.resolve(
      payment.reference !== null && payment.reference !== '' ? 'approved' : 'declined',
    ),
};

export const v1PaymentProviders: Readonly<Record<PaymentMethod, PaymentProvider>> = {
  cash: cashProvider,
  card_recorded: cardRecordedProvider,
};

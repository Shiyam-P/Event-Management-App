import { randomReference } from '../../lib/security';

/**
 * Payment provider boundary. EventHub never sees raw card/UPI credentials: the customer completes
 * payment on the provider's hosted page, and the provider reports the authoritative result.
 * Only a sandbox provider is implemented; a real one (Razorpay, Stripe, ...) implements the same shape
 * and confirms results through signed webhooks instead of `sandboxOutcome`.
 */
export interface PaymentProvider {
  name: string;
  createIntent(input: { amount: number; reference: string }): Promise<{ providerRef: string }>;
  /** Ask the provider for the final state of a payment whose result was uncertain. */
  verify(providerRef: string): Promise<'SUCCESSFUL' | 'FAILED' | 'PENDING'>;
}

export const sandboxProvider: PaymentProvider = {
  name: 'sandbox',
  async createIntent() {
    return { providerRef: randomReference('SBX', 12) };
  },
  async verify() {
    // The sandbox bank always settles a delayed transaction successfully on re-check.
    return 'SUCCESSFUL';
  },
};

export const SANDBOX_FAILURES = {
  declined: 'Payment declined by the bank',
  bank_timeout: 'Bank timeout',
  network: 'Network failure',
  gateway_error: 'Payment gateway error',
} as const;

export const paymentProvider = sandboxProvider;

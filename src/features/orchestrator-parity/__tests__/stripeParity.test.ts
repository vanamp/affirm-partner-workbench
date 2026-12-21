import { describe, expect, it } from 'vitest';
import { evaluateStripeAffirmParity } from '../adapters/stripeParity.adapter';

describe('evaluateStripeAffirmParity — Stripe manual capture vs Affirm Direct split-capture', () => {
  it('Contrasts Stripe single-capture lock against Affirm Direct multi-shipment remaining_capturable_amount', async () => {
    const result = await evaluateStripeAffirmParity({
      orderId: 'ORD-PARITY-1000',
      totalAmountCents: 100_000,
      trancheOneCents: 18_000,
      trancheTwoCents: 82_000,
    });

    expect(result.httpStatus).toBe(200);
    expect(result.body.ok).toBe(true);
    if (result.body.ok) {
      expect(result.body.stripePaymentIntentComparison.supportsMultiplePartialCaptures).toBe(false);
      expect(result.body.affirmDirectApiComparison.supportsMultiplePartialCaptures).toBe(true);
      expect(
        result.body.affirmDirectApiComparison.remainingCapturableAfterTrancheOneCents
      ).toBe(82_000);
      expect(
        result.body.affirmDirectApiComparison.remainingCapturableAfterTrancheTwoCents
      ).toBe(0);
    }
  });

  it('Rejects split tranches whose sum exceeds totalAmountCents with 422', async () => {
    const result = await evaluateStripeAffirmParity({
      orderId: 'ORD-PARITY-OVER',
      totalAmountCents: 100_000,
      trancheOneCents: 50_000,
      trancheTwoCents: 60_000,
    });

    expect(result.httpStatus).toBe(422);
    expect(result.body.ok).toBe(false);
  });
});

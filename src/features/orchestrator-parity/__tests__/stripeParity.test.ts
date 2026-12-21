import { describe, expect, it } from 'vitest';
import {
  ShopifyInstallmentsSpecAdapter,
  evaluateShopifyAffirmParity,
} from '../adapters/shopifyParity.adapter';
import { evaluateStripeAffirmParity } from '../adapters/stripeParity.adapter';

describe('3-Way Orchestrator Parity — Affirm Direct API vs Stripe PaymentIntents vs Shopify Plus OMS', () => {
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

  it('Models Shopify Plus FulfillmentOrder split capture, auth-expiry constraints, and webhook ERP indirection', () => {
    const adapter = new ShopifyInstallmentsSpecAdapter();
    const result = adapter.evaluateSplitFulfillment({
      orderId: 'ORD-SHOPIFY-1000',
      totalAmountCents: 100_000,
      trancheOneCents: 18_000,
      trancheTwoCents: 82_000,
    });

    expect(result.httpStatus).toBe(200);
    expect(result.body.ok).toBe(true);
    if (result.body.ok) {
      expect(result.body.shopifyComparison.platformModel).toBe(
        'SHOPIFY_PLUS_FULFILLMENT_ORDER_OMS'
      );
      expect(result.body.shopifyComparison.supportsMultiplePartialCaptures).toBe(true);
      expect(result.body.shopifyComparison.directCentControlExposedToErp).toBe(false);
      expect(result.body.shopifyComparison.firstFulfillmentOutcome).toContain('82000c');
    }
  });

  it('Rejects split tranches whose sum exceeds totalAmountCents with 422 across both Stripe and Shopify adapters', async () => {
    const overInput = {
      orderId: 'ORD-PARITY-OVER',
      totalAmountCents: 100_000,
      trancheOneCents: 50_000,
      trancheTwoCents: 60_000,
    };

    const stripeRes = await evaluateStripeAffirmParity(overInput);
    expect(stripeRes.httpStatus).toBe(422);
    expect(stripeRes.body.ok).toBe(false);

    const shopifyRes = evaluateShopifyAffirmParity(overInput);
    expect(shopifyRes.httpStatus).toBe(422);
    expect(shopifyRes.body.ok).toBe(false);
  });
});

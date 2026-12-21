import { describe, expect, it } from 'vitest';
import { buildCanonicalWatersportsCheckoutPayload } from '../schemas/checkout.schema';
import { validateAffirmPayload } from '../services/validateAffirmPayload';

describe('validateAffirmPayload — 6-rule Layer 1 pre-flight checkout guardrails', () => {
  it('accepts the canonical $1,000.00 (100,000c) watersports split-shipment payload with $20.00 discount deducted', () => {
    const payload = buildCanonicalWatersportsCheckoutPayload();
    const result = validateAffirmPayload(payload);

    expect(result.valid).toBe(true);
    expect(result.computedItemsSubtotalCents).toBe(102_000);
    expect(result.computedDiscountTotalCents).toBe(2_000);
    expect(result.expectedTotalCents).toBe(100_000);
    expect(result.actualTotalCents).toBe(100_000);
    expect(result.violations).toHaveLength(0);
  });

  it('rejects floating-point or negative currency values (Rule 1)', () => {
    const payload = buildCanonicalWatersportsCheckoutPayload();
    const mutated = {
      ...payload,
      shipping_amount: 14.99,
    };

    const result = validateAffirmPayload(mutated);
    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.rule === 'NON_INTEGER_OR_NEGATIVE_CENTS')).toBe(true);
  });

  it('rejects unsubtracted discount drift when total omits - sum(discounts) (Rule 2)', () => {
    const payload = buildCanonicalWatersportsCheckoutPayload({
      omitDiscountFromTotal: true, // total = 102,000c instead of 100,000c
    });

    const result = validateAffirmPayload(payload);
    expect(result.valid).toBe(false);
    expect(result.expectedTotalCents).toBe(100_000);
    expect(result.actualTotalCents).toBe(102_000);
    expect(result.violations.some((v) => v.rule === 'TOTAL_DISCOUNT_MATH_MISMATCH')).toBe(true);
  });

  it('rejects missing SKU, blank display_name, invalid item_url, or non-positive qty (Rule 3)', () => {
    const payload = buildCanonicalWatersportsCheckoutPayload();
    const firstItem = payload.items[0]!;
    const mutated = {
      ...payload,
      items: [
        {
          ...firstItem,
          sku: '   ',
          qty: 0,
        },
        ...payload.items.slice(1),
      ],
    };

    const result = validateAffirmPayload(mutated);
    expect(result.valid).toBe(false);
    expect(
      result.violations.filter((v) => v.rule === 'INVALID_LINE_ITEM_METADATA').length
    ).toBeGreaterThanOrEqual(2);
  });

  it('rejects P.O. Box shipping street lines on physical freight shipments (Rule 4)', () => {
    for (const poBoxLine of ['P.O. Box 442', 'PO Box 19', 'Post Office Box 880']) {
      const payload = buildCanonicalWatersportsCheckoutPayload({
        shippingLine1: poBoxLine,
      });
      const result = validateAffirmPayload(payload);
      expect(result.valid).toBe(false);
      expect(result.violations.some((v) => v.rule === 'PO_BOX_SHIPPING_PROHIBITED')).toBe(true);
    }
  });

  it('rejects malformed merchant callback URLs or blank order_id (Rule 5)', () => {
    const payload = buildCanonicalWatersportsCheckoutPayload({ orderId: '  ' });
    const mutated = {
      ...payload,
      merchant: {
        ...payload.merchant,
        user_confirmation_url: 'not-a-valid-url',
      },
    };

    const result = validateAffirmPayload(mutated);
    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.rule === 'INVALID_MERCHANT_CONFIG')).toBe(true);
  });

  it('rejects non-USD currency codes (Rule 6)', () => {
    const payload = buildCanonicalWatersportsCheckoutPayload({ currency: 'CAD' });
    const result = validateAffirmPayload(payload);

    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.rule === 'UNSUPPORTED_CURRENCY')).toBe(true);
  });
});

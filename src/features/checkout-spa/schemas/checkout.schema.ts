import { z } from 'zod';

export const SafeCentIntegerSchema = z
  .number()
  .int('Currency values must be integer cents')
  .nonnegative('Currency values cannot be negative')
  .refine((val) => Number.isSafeInteger(val), 'Currency value must be a safe integer');

export const AffirmAddressSchema = z.object({
  line1: z.string().trim().min(1, 'Street address line1 is required'),
  line2: z.string().trim().optional(),
  city: z.string().trim().min(1, 'City is required'),
  state: z.string().trim().min(2, 'State code is required'),
  zipcode: z.string().trim().min(5, 'Postal code is required'),
  country: z.string().trim().min(2).default('US'),
});

export const AffirmCustomerNameSchema = z.object({
  first: z.string().trim().min(1),
  last: z.string().trim().min(1),
});

export const AffirmContactSchema = z.object({
  name: AffirmCustomerNameSchema,
  address: AffirmAddressSchema,
  phone_number: z.string().trim().optional(),
  email: z.string().email().optional(),
});

export const AffirmLineItemSchema = z.object({
  display_name: z.string().trim().min(1),
  sku: z.string().trim().min(1),
  unit_price: SafeCentIntegerSchema,
  qty: z.number().int().positive(),
  item_image_url: z.string().url(),
  item_url: z.string().url(),
  fulfillment_window: z.enum(['DAY_1_WAREHOUSE', 'DAY_21_CUSTOM_SHAPER']).optional(),
});

export const AffirmDiscountSchema = z.object({
  discount_amount: SafeCentIntegerSchema,
  discount_display_name: z.string().trim().min(1),
});

export const AffirmMerchantSchema = z.object({
  name: z.string().trim().min(1),
  user_confirmation_url: z.string().url(),
  user_cancel_url: z.string().url(),
  user_confirmation_url_action: z.enum(['POST', 'GET']).default('POST'),
});

export const AffirmCheckoutPayloadSchema = z.object({
  merchant: AffirmMerchantSchema,
  shipping: AffirmContactSchema,
  billing: AffirmContactSchema,
  items: z.array(AffirmLineItemSchema).min(1),
  discounts: z.record(z.string(), AffirmDiscountSchema).default({}),
  metadata: z.record(z.string(), z.string()).optional(),
  order_id: z.string().trim().min(1),
  currency: z.string().trim().min(1),
  shipping_amount: SafeCentIntegerSchema,
  tax_amount: SafeCentIntegerSchema,
  total: SafeCentIntegerSchema,
});

export type AffirmCheckoutPayload = z.infer<typeof AffirmCheckoutPayloadSchema>;
export type AffirmLineItem = z.infer<typeof AffirmLineItemSchema>;
export type AffirmDiscount = z.infer<typeof AffirmDiscountSchema>;

export interface BuildWatersportsPayloadOptions {
  readonly orderId?: string;
  readonly shippingLine1?: string;
  readonly shippingLine2?: string;
  readonly omitDiscountFromTotal?: boolean;
  readonly currency?: string;
}

/**
 * Canonical $1,000.00 (100,000c) split-shipment watersports order:
 * - Shipment 1 (Day-1 In-Stock): Rope & Comp Vest ($200.00 - $20.00 bundle promo = $180.00 / 18,000c)
 * - Shipment 2 (Day-21 Custom Shaper): Carbon Matrix Wakesurf Board ($820.00 / 82,000c)
 */
export function buildCanonicalWatersportsCheckoutPayload(
  options: BuildWatersportsPayloadOptions = {}
): AffirmCheckoutPayload {
  const orderId = options.orderId ?? 'ORD-WAKE-1000';
  const streetLine1 = options.shippingLine1 ?? '742 Lakefront Embarcadero';
  const computedTotal = options.omitDiscountFromTotal ? 102_000 : 100_000;

  return {
    merchant: {
      name: 'Pacific Wake & Surf Co.',
      user_confirmation_url: 'http://localhost:3000/api/oms/authorize',
      user_cancel_url: 'http://localhost:3000/?checkout=cancelled',
      user_confirmation_url_action: 'POST',
    },
    shipping: {
      name: { first: 'Jordan', last: 'Mercer' },
      address: {
        line1: streetLine1,
        ...(options.shippingLine2 ? { line2: options.shippingLine2 } : {}),
        city: 'Austin',
        state: 'TX',
        zipcode: '78701',
        country: 'US',
      },
      email: 'jordan.mercer@example.com',
      phone_number: '5125550148',
    },
    billing: {
      name: { first: 'Jordan', last: 'Mercer' },
      address: {
        line1: '742 Lakefront Embarcadero',
        city: 'Austin',
        state: 'TX',
        zipcode: '78701',
        country: 'US',
      },
      email: 'jordan.mercer@example.com',
      phone_number: '5125550148',
    },
    items: [
      {
        display_name: 'Pro Dyneema Wakesurf Rope & Comp Vest Bundle (Day-1 Dispatch)',
        sku: 'SKU-WAKE-ROPE-VEST-DAY1',
        unit_price: 20_000,
        qty: 1,
        item_image_url: 'https://localhost:3000/assets/rope-vest.png',
        item_url: 'http://localhost:3000/products/pro-dyneema-rope-vest',
        fulfillment_window: 'DAY_1_WAREHOUSE',
      },
      {
        display_name: 'Custom 5ft 4in Carbon Matrix Wakesurf Board (Day-21 Shaper Dispatch)',
        sku: 'SKU-CARBON-BOARD-DAY21',
        unit_price: 82_000,
        qty: 1,
        item_image_url: 'https://localhost:3000/assets/carbon-board.png',
        item_url: 'http://localhost:3000/products/custom-carbon-wakesurf-board',
        fulfillment_window: 'DAY_21_CUSTOM_SHAPER',
      },
    ],
    discounts: {
      BUNDLE_RIGGING_20: {
        discount_amount: 2_000,
        discount_display_name: 'Day-1 Rigging Bundle Promo ($20.00 Off)',
      },
    },
    metadata: {
      fulfillment_profile: 'SPLIT_SHIPMENT_DAY1_180_DAY21_820',
      tranche_1_cents: '18000',
      tranche_2_cents: '82000',
    },
    order_id: orderId,
    currency: options.currency ?? 'USD',
    shipping_amount: 0,
    tax_amount: 0,
    total: computedTotal,
  };
}

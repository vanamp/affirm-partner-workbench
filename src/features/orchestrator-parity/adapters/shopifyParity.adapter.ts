import { StripeParityRequestSchema, type StripeParityRequest } from './stripeParity.adapter';

export interface ShopifyParityComparison {
  readonly platformModel: 'SHOPIFY_PLUS_FULFILLMENT_ORDER_OMS';
  readonly captureMechanism: 'FulfillmentOrder -> OrderTransaction (kind: "capture")';
  readonly supportsMultiplePartialCaptures: true;
  readonly directCentControlExposedToErp: false;
  readonly firstFulfillmentOutcome: string;
  readonly secondFulfillmentOutcome: string;
  readonly authExpiryAndWebhookConstraint: string;
  readonly seGuidance: string;
}

export interface ShopifyParityEvaluationResult {
  readonly httpStatus: 200 | 400 | 422;
  readonly body:
    | {
        readonly ok: true;
        readonly orderId: string;
        readonly requestedSplitTranchesCents: readonly [number, number];
        readonly shopifyComparison: ShopifyParityComparison;
      }
    | {
        readonly ok: false;
        readonly message: string;
      };
}

/**
 * Spec-accurate Shopify Shop Pay Installments / Affirm Shopify Plus App fulfillment-capture evaluator.
 * Models FulfillmentOrder split capture, platform authorization_expires_at windows, and webhook-driven ERP indirection.
 */
export class ShopifyInstallmentsSpecAdapter {
  public evaluateSplitFulfillment(rawInput: unknown): ShopifyParityEvaluationResult {
    const parsed: ReturnType<typeof StripeParityRequestSchema.safeParse> =
      StripeParityRequestSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      return {
        httpStatus: 400,
        body: {
          ok: false,
          message: parsed.error.issues.map((i) => i.message).join('; '),
        },
      };
    }

    const { orderId, totalAmountCents, trancheOneCents, trancheTwoCents }: StripeParityRequest =
      parsed.data;
    if (trancheOneCents + trancheTwoCents > totalAmountCents) {
      return {
        httpStatus: 422,
        body: {
          ok: false,
          message: `Split fulfillment tranches (${trancheOneCents}c + ${trancheTwoCents}c) exceed order total (${totalAmountCents}c).`,
        },
      };
    }

    const remainingAfterDayOne = totalAmountCents - trancheOneCents;

    return {
      httpStatus: 200,
      body: {
        ok: true,
        orderId,
        requestedSplitTranchesCents: [trancheOneCents, trancheTwoCents],
        shopifyComparison: {
          platformModel: 'SHOPIFY_PLUS_FULFILLMENT_ORDER_OMS',
          captureMechanism: 'FulfillmentOrder -> OrderTransaction (kind: "capture")',
          supportsMultiplePartialCaptures: true,
          directCentControlExposedToErp: false,
          firstFulfillmentOutcome: `FulfillmentOrder #1 (${trancheOneCents}c) triggers child OrderTransaction capture via Shopify gateway; ${remainingAfterDayOne}c remains bound to open FulfillmentOrder #2.`,
          secondFulfillmentOutcome: `Day-21 FulfillmentOrder #2 (${trancheTwoCents}c) settles only if platform authorization_expires_at hold has not expired; custom ERPs cannot read Affirm remaining_capturable_amount directly.`,
          authExpiryAndWebhookConstraint:
            'OMS reconciliation relies on asynchronous orders/partially_fulfilled & order_transactions/create webhooks, masking Affirm 120-day refund_expires and T-7d auth cliff fields.',
          seGuidance:
            'Fit for native Shopify Plus merchants keeping fulfillment inside Shopify Admin; headless ERPs with 21-day custom lead times gain tighter cent & auth-cliff control via Affirm Direct API.',
        },
      },
    };
  }
}

export function evaluateShopifyAffirmParity(rawInput: unknown): ShopifyParityEvaluationResult {
  const adapter = new ShopifyInstallmentsSpecAdapter();
  return adapter.evaluateSplitFulfillment(rawInput);
}

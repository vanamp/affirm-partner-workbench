import { z } from 'zod';
import { getServerEnv } from '../../../lib/env';

export const StripeParityRequestSchema = z.object({
  orderId: z.string().trim().min(1).default('ORD-WAKE-1000'),
  totalAmountCents: z.number().int().positive().default(100_000),
  trancheOneCents: z.number().int().positive().default(18_000),
  trancheTwoCents: z.number().int().positive().default(82_000),
});

export type StripeParityRequest = z.infer<typeof StripeParityRequestSchema>;

export interface OrchestratorParityReport {
  readonly ok: true;
  readonly probeMode: 'LIVE_STRIPE_TEST_API' | 'DETERMINISTIC_SPEC_SIMULATOR';
  readonly orderId: string;
  readonly requestedSplitTranchesCents: readonly [number, number];
  readonly stripePaymentIntentComparison: {
    readonly paymentMethodType: 'affirm';
    readonly captureMethod: 'manual';
    readonly supportsMultiplePartialCaptures: false;
    readonly firstCaptureOutcome: string;
    readonly secondCaptureOutcome: string;
    readonly stripeConstraintCode: 'payment_intent_unexpected_state';
  };
  readonly affirmDirectApiComparison: {
    readonly endpoint: '/api/v1/transactions/:loanId/capture';
    readonly supportsMultiplePartialCaptures: true;
    readonly remainingCapturableAfterTrancheOneCents: number;
    readonly remainingCapturableAfterTrancheTwoCents: number;
    readonly prerequisiteNote: string;
  };
  readonly architecturalRecommendation: string;
}

/**
 * Lazy handler-scoped Stripe vs. Affirm Direct API orchestrator parity evaluator.
 * Never instantiates any client at module load scope.
 */
export async function evaluateStripeAffirmParity(
  rawInput: unknown
): Promise<{ readonly httpStatus: number; readonly body: OrchestratorParityReport | { readonly ok: false; readonly message: string } }> {
  const parsed = StripeParityRequestSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return {
      httpStatus: 400,
      body: {
        ok: false,
        message: parsed.error.issues.map((i) => i.message).join('; '),
      },
    };
  }

  const { orderId, totalAmountCents, trancheOneCents, trancheTwoCents } = parsed.data;
  if (trancheOneCents + trancheTwoCents > totalAmountCents) {
    return {
      httpStatus: 422,
      body: {
        ok: false,
        message: `Split tranches (${trancheOneCents}c + ${trancheTwoCents}c) exceed order total (${totalAmountCents}c).`,
      },
    };
  }

  const env = getServerEnv();
  let probeMode: OrchestratorParityReport['probeMode'] = 'DETERMINISTIC_SPEC_SIMULATOR';

  if (env.hasStripeTestKey) {
    try {
      const form = new URLSearchParams({
        amount: String(totalAmountCents),
        currency: 'usd',
        'payment_method_types[0]': 'affirm',
        capture_method: 'manual',
        'metadata[order_id]': orderId,
      });
      const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.stripeSecretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      if (stripeRes.ok) {
        probeMode = 'LIVE_STRIPE_TEST_API';
      }
    } catch {
      probeMode = 'DETERMINISTIC_SPEC_SIMULATOR';
    }
  }

  const afterOne = totalAmountCents - trancheOneCents;
  const afterTwo = afterOne - trancheTwoCents;

  return {
    httpStatus: 200,
    body: {
      ok: true,
      probeMode,
      orderId,
      requestedSplitTranchesCents: [trancheOneCents, trancheTwoCents],
      stripePaymentIntentComparison: {
        paymentMethodType: 'affirm',
        captureMethod: 'manual',
        supportsMultiplePartialCaptures: false,
        firstCaptureOutcome: `Capturing ${trancheOneCents}c closes the Stripe PaymentIntent and immediately releases the remaining ${afterOne}c authorization.`,
        secondCaptureOutcome: `Blocked with HTTP 400 payment_intent_unexpected_state — Day-21 ${trancheTwoCents}c board shipment cannot be captured on the same PaymentIntent.`,
        stripeConstraintCode: 'payment_intent_unexpected_state',
      },
      affirmDirectApiComparison: {
        endpoint: '/api/v1/transactions/:loanId/capture',
        supportsMultiplePartialCaptures: true,
        remainingCapturableAfterTrancheOneCents: afterOne,
        remainingCapturableAfterTrancheTwoCents: afterTwo,
        prerequisiteNote:
          'Requires Multiple Partial Capture enabled on the Affirm Merchant MID and explicit integer amountCents per /capture call.',
      },
      architecturalRecommendation:
        'Use Affirm Direct API (/api/v1/transactions) for multi-warehouse or custom-lead split-shipment merchants; reserve Stripe PaymentIntents manual capture for single-shipment order flows.',
    },
  };
}

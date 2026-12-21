import { getServerEnv } from '../../../lib/env';
import {
  configureSimulatedLoanChaosFlags,
  seedSimulatedInFlightIdempotencyLock,
} from '../adapters/localSimulator.adapter';
import { resolveAffirmAdapter } from '../adapters/resolveAdapter';
import type {
  AdapterMode,
  AdapterResult,
  AuthorizedLoanDTO,
  ReadLoanDTO,
  TransactionEventDTO,
} from '../adapters/types';
import {
  AuthorizeOrderRequestSchema,
  CaptureShipmentRequestSchema,
  LoanAdjustmentRequestSchema,
} from '../schemas/oms.schema';
import {
  assertExplicitPositiveAmountCents,
  evaluateAuthExpirationWatchdog,
  planBifurcatedAdjustment,
  type AuthWatchdogTelemetry,
} from './omsGuardrails.service';
import {
  verifyAffirmWebhookSignature,
  type WebhookVerificationResult,
} from './webhookSignature.service';

export interface HttpServiceEnvelope<T> {
  readonly httpStatus: number;
  readonly body: AdapterResult<T> & {
    readonly watchdog?: AuthWatchdogTelemetry;
    readonly adjustmentRoute?: 'VOID_LOAN' | 'REFUND_LOAN';
  };
}

export interface SystemHealthSnapshot {
  readonly status: 'ok';
  readonly adapterMode: AdapterMode;
  readonly capabilities: {
    readonly hasAffirmSandboxKeys: boolean;
    readonly hasStripeTestKey: boolean;
    readonly hasWebhookSecret: boolean;
  };
  readonly timestampIso: string;
}

export function getSystemHealthSnapshot(): SystemHealthSnapshot {
  const env = getServerEnv();
  const adapter = resolveAffirmAdapter();
  return {
    status: 'ok',
    adapterMode: adapter.adapterMode,
    capabilities: {
      hasAffirmSandboxKeys: env.hasAffirmSandboxKeys,
      hasStripeTestKey: env.hasStripeTestKey,
      hasWebhookSecret: env.hasWebhookSecret,
    },
    timestampIso: new Date().toISOString(),
  };
}

function requireIdempotencyKey(headerValue: string | null): string {
  const trimmed = (headerValue ?? '').trim();
  return trimmed.length > 0 ? trimmed : `idem-auto-${Date.now()}`;
}

export async function executeAuthorizeOrder(
  rawPayload: unknown,
  idempotencyKeyHeader: string | null
): Promise<HttpServiceEnvelope<AuthorizedLoanDTO>> {
  const adapter = resolveAffirmAdapter();
  const parsed = AuthorizeOrderRequestSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return {
      httpStatus: 400,
      body: {
        ok: false,
        adapterMode: adapter.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 400,
          message: parsed.error.issues.map((i) => i.message).join('; '),
        },
      },
    };
  }

  const idempotencyKey = requireIdempotencyKey(idempotencyKeyHeader);
  const result = await adapter.authorize({
    checkoutToken: parsed.data.checkoutToken,
    orderId: parsed.data.orderId,
    expectedTotalCents: parsed.data.expectedTotalCents,
    idempotencyKey,
    mismatchKeyFault: parsed.data.mismatchKeyFault,
  });

  if (!result.ok) {
    return {
      httpStatus: result.error.httpStatus,
      body: result,
    };
  }

  if (adapter.adapterMode === 'LOCAL_DETERMINISTIC_SIMULATOR') {
    configureSimulatedLoanChaosFlags(result.data.loanId, {
      ...(parsed.data.simulateNearExpiryCliff ? { nearAuthCliff7d: true } : {}),
      ...(parsed.data.simulateSplitCaptureDisabled ? { splitCaptureDisabled: true } : {}),
      ...(parsed.data.simulateDisputeFreeze ? { disputeFrozen: true } : {}),
    });
  }

  const refreshed = await adapter.readLoanWithEvents(result.data.loanId);
  const authExpiresAtIso = refreshed.ok
    ? refreshed.data.authExpiresAtIso
    : result.data.authExpiresAtIso;
  const data: AuthorizedLoanDTO = {
    ...result.data,
    authExpiresAtIso,
  };

  return {
    httpStatus: 200,
    body: {
      ...result,
      data,
      watchdog: evaluateAuthExpirationWatchdog(data),
    },
  };
}

export async function executeCaptureShipment(
  shipmentId: string,
  rawPayload: unknown,
  idempotencyKeyHeader: string | null
): Promise<HttpServiceEnvelope<TransactionEventDTO>> {
  const adapter = resolveAffirmAdapter();
  const parsed = CaptureShipmentRequestSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return {
      httpStatus: 400,
      body: {
        ok: false,
        adapterMode: adapter.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 400,
          message: parsed.error.issues.map((i) => i.message).join('; '),
        },
      },
    };
  }

  // Fail-closed explicit amountCents guardrail BEFORE calling upstream provider
  const explicitAmount = assertExplicitPositiveAmountCents(parsed.data.amountCents, 'CAPTURE');
  if (!explicitAmount.ok) {
    return {
      httpStatus: explicitAmount.error.httpStatus,
      body: {
        ok: false,
        adapterMode: adapter.adapterMode,
        error: explicitAmount.error,
      },
    };
  }

  const idempotencyKey = requireIdempotencyKey(idempotencyKeyHeader);

  if (adapter.adapterMode === 'LOCAL_DETERMINISTIC_SIMULATOR') {
    if (parsed.data.simulateSplitCaptureDisabled !== undefined) {
      configureSimulatedLoanChaosFlags(parsed.data.loanId, {
        splitCaptureDisabled: parsed.data.simulateSplitCaptureDisabled,
      });
    }
    if (parsed.data.simulateInFlightConflict) {
      seedSimulatedInFlightIdempotencyLock(`capture:${parsed.data.loanId}`, idempotencyKey, {
        loanId: parsed.data.loanId,
        orderId: parsed.data.orderId,
        shipmentId,
        amountCents: explicitAmount.value,
      });
    }
  }

  const result = await adapter.capture({
    loanId: parsed.data.loanId,
    orderId: parsed.data.orderId,
    shipmentId,
    amountCents: explicitAmount.value,
    carrier: parsed.data.carrier,
    trackingNumber: parsed.data.trackingNumber,
    idempotencyKey,
  });

  return {
    httpStatus: result.ok ? 200 : result.error.httpStatus,
    body: result,
  };
}

export async function executeLoanAdjustment(
  rawPayload: unknown,
  idempotencyKeyHeader: string | null
): Promise<HttpServiceEnvelope<TransactionEventDTO>> {
  const adapter = resolveAffirmAdapter();
  const parsed = LoanAdjustmentRequestSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return {
      httpStatus: 400,
      body: {
        ok: false,
        adapterMode: adapter.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 400,
          message: parsed.error.issues.map((i) => i.message).join('; '),
        },
      },
    };
  }

  const idempotencyKey = requireIdempotencyKey(idempotencyKeyHeader);

  if (adapter.adapterMode === 'LOCAL_DETERMINISTIC_SIMULATOR') {
    configureSimulatedLoanChaosFlags(parsed.data.loanId, {
      ...(parsed.data.simulateExpired120d !== undefined
        ? { expiredRefund120d: parsed.data.simulateExpired120d }
        : {}),
      ...(parsed.data.simulateDisputeFreeze !== undefined
        ? { disputeFrozen: parsed.data.simulateDisputeFreeze }
        : {}),
    });
  }

  const currentLoan = await adapter.readLoanWithEvents(parsed.data.loanId);
  if (!currentLoan.ok) {
    return {
      httpStatus: currentLoan.error.httpStatus,
      body: currentLoan,
    };
  }

  const plan = planBifurcatedAdjustment(currentLoan.data, {
    intent: parsed.data.intent,
    amountCents: parsed.data.amountCents,
  });

  if (!plan.ok) {
    return {
      httpStatus: plan.error.httpStatus,
      body: {
        ok: false,
        adapterMode: adapter.adapterMode,
        error: plan.error,
      },
    };
  }

  if (
    adapter.adapterMode === 'LOCAL_DETERMINISTIC_SIMULATOR' &&
    parsed.data.simulateInFlightConflict
  ) {
    const scope =
      plan.value.route === 'VOID_LOAN'
        ? `void:${parsed.data.loanId}`
        : `refund:${parsed.data.loanId}`;
    const fp =
      plan.value.route === 'VOID_LOAN'
        ? { loanId: parsed.data.loanId, amountCents: plan.value.amountCents ?? 'FULL_REMAINING' }
        : { loanId: parsed.data.loanId, amountCents: plan.value.amountCents };
    seedSimulatedInFlightIdempotencyLock(scope, idempotencyKey, fp);
  }

  const result =
    plan.value.route === 'VOID_LOAN'
      ? await adapter.voidLoan(parsed.data.loanId, plan.value.amountCents, idempotencyKey)
      : await adapter.refundLoan(parsed.data.loanId, plan.value.amountCents!, idempotencyKey);

  return {
    httpStatus: result.ok ? 200 : result.error.httpStatus,
    body: {
      ...result,
      adjustmentRoute: plan.value.route,
    },
  };
}

export async function executeReconcileLoan(
  loanId: string
): Promise<HttpServiceEnvelope<ReadLoanDTO>> {
  const adapter = resolveAffirmAdapter();
  const result = await adapter.readLoanWithEvents(loanId);
  if (!result.ok) {
    return {
      httpStatus: result.error.httpStatus,
      body: result,
    };
  }

  return {
    httpStatus: 200,
    body: {
      ...result,
      watchdog: evaluateAuthExpirationWatchdog(result.data),
    },
  };
}

export function executeWebhookIngestion(
  rawBody: string,
  signatureHeader: string | null
): { readonly httpStatus: number; readonly body: WebhookVerificationResult } {
  const verification = verifyAffirmWebhookSignature({
    rawBody,
    signatureHeader,
  });

  return {
    httpStatus: verification.ok ? 200 : verification.error.httpStatus,
    body: verification,
  };
}

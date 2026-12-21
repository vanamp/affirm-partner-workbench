import { isPositiveSafeIntCents } from '../../../lib/money';
import type { AdapterError, ReadLoanDTO, TransactionEventDTO } from '../adapters/types';
import type { AdjustmentIntent } from '../schemas/oms.schema';

export const AUTH_EXPIRATION_DAYS = 30;
export const AUTH_CLIFF_WARNING_THRESHOLD_DAYS = 7;
export const REFUND_CUTOFF_DAYS = 120;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type GuardrailCheck<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: AdapterError };

/**
 * Fail-closed explicit positive integer cent check for multi-shipment capture & partial refund.
 * Rejects undefined, null, 0, negative numbers, and floats with 400 EXPLICIT_AMOUNT_REQUIRED.
 */
export function assertExplicitPositiveAmountCents(
  amountCents: unknown,
  operation: 'CAPTURE' | 'REFUND'
): GuardrailCheck<number> {
  if (amountCents === undefined || amountCents === null) {
    return {
      ok: false,
      error: {
        code: 'EXPLICIT_AMOUNT_REQUIRED',
        httpStatus: 400,
        message: `${operation} requires an explicit positive integer amountCents; omitting amount defaults Affirm Direct API to a 100% full-loan mutation.`,
        diagnosticHint:
          'Pass an explicit safe positive integer amountCents (e.g., 18000 for $180.00 Day-1 tranche).',
      },
    };
  }

  if (!isPositiveSafeIntCents(amountCents)) {
    return {
      ok: false,
      error: {
        code: 'EXPLICIT_AMOUNT_REQUIRED',
        httpStatus: 400,
        message: `${operation} amountCents must be a positive safe integer in cents; received ${String(amountCents)}.`,
        diagnosticHint: 'Convert dollars via Math.round(dollars * 100) and verify amountCents > 0.',
      },
    };
  }

  return { ok: true, value: amountCents };
}

/**
 * Verifies authorized loan total against server-side expected cart total.
 * On mismatch, caller must execute immediate compensating voidLoan.
 */
export function verifyPostAuthAmountParity(
  authorizedAmountCents: number,
  expectedTotalCents: number
): GuardrailCheck<true> {
  if (authorizedAmountCents !== expectedTotalCents) {
    return {
      ok: false,
      error: {
        code: 'POST_AUTH_AMOUNT_MISMATCH_VOIDED',
        httpStatus: 422,
        message: `Authorized loan amount (${authorizedAmountCents}c) diverged from expected order total (${expectedTotalCents}c). Loan was immediately voided.`,
        diagnosticHint:
          'Freeze cart state before opening the Affirm modal and re-verify total server-side during /authorize before persisting OMS order state.',
      },
    };
  }
  return { ok: true, value: true };
}

export interface CaptureGuardrailOptions {
  readonly splitCaptureDisabledOnMerchant?: boolean;
}

export function evaluateCaptureGuardrails(
  loan: ReadLoanDTO,
  amountCents: number,
  options: CaptureGuardrailOptions = {}
): GuardrailCheck<true> {
  if (loan.status === 'DISPUTE_FROZEN') {
    return {
      ok: false,
      error: {
        code: 'DISPUTE_FREEZE_ACTIVE',
        httpStatus: 403,
        message: `Loan ${loan.loanId} is frozen due to an active consumer chargeback/dispute.`,
        diagnosticHint:
          'Pause OMS automated captures and resolve dispute evidence in the Affirm Merchant Portal before mutating loan state.',
      },
    };
  }

  if (options.splitCaptureDisabledOnMerchant && amountCents < loan.authorizedAmountCents) {
    return {
      ok: false,
      error: {
        code: 'SPLIT_CAPTURE_DISABLED_ON_MERCHANT',
        httpStatus: 409,
        upstreamRawStatus: 409,
        message: `Upstream 409 capture_not_equal_to_auth: partial capture (${amountCents}c of ${loan.authorizedAmountCents}c) is disabled on this self-serve sandbox MID.`,
        diagnosticHint:
          'Self-serve Affirm sandbox MIDs default to single full-capture mode. Ask Affirm Partner Engineering / Merchant Ops to enable Multiple Partial Capture (split-capture) on your merchant account.',
      },
    };
  }

  if (amountCents > loan.remainingCapturableCents) {
    return {
      ok: false,
      error: {
        code: 'CAPTURE_EXCEEDS_REMAINING_AUTH',
        httpStatus: 422,
        message: `Requested capture (${amountCents}c) exceeds remaining_capturable_amount (${loan.remainingCapturableCents}c) on loan ${loan.loanId}.`,
        diagnosticHint:
          'Affirm authorizations are non-revolving ceiling holds; capture tranches cannot exceed remainingCapturableCents.',
      },
    };
  }

  return { ok: true, value: true };
}

export interface BifurcatedAdjustmentPlan {
  readonly route: 'VOID_LOAN' | 'REFUND_LOAN';
  readonly amountCents: number | undefined;
  readonly expectedEventType: TransactionEventDTO['type'];
}

/**
 * Routes cancellations and returns strictly via `remaining_capturable_amount` (`remainingCapturableCents`):
 * - Unshipped cancellations route to `voidLoan` (`VOID` or `PARTIAL_VOID`).
 * - Captured returns route to `refundLoan` (`REFUND` or `PARTIAL_REFUND`) enforcing the 120-day cutoff
 *   and explicit positive `amountCents`.
 */
export function planBifurcatedAdjustment(
  loan: ReadLoanDTO,
  params: {
    readonly intent: AdjustmentIntent;
    readonly amountCents?: unknown;
    readonly nowMs?: number;
  }
): GuardrailCheck<BifurcatedAdjustmentPlan> {
  if (loan.status === 'DISPUTE_FROZEN') {
    return {
      ok: false,
      error: {
        code: 'DISPUTE_FREEZE_ACTIVE',
        httpStatus: 403,
        message: `Loan ${loan.loanId} has an active chargeback dispute; void and refund mutations are locked.`,
        diagnosticHint:
          'Wait for Affirm dispute adjudication before issuing OMS adjustments to prevent double-credit loss.',
      },
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const shouldRouteToVoid =
    params.intent === 'CANCEL_UNSHIPPED' ||
    (params.intent === 'AUTO_BIFURCATE' &&
      loan.remainingCapturableCents > 0 &&
      (params.amountCents === undefined ||
        params.amountCents === null ||
        loan.capturedAmountCents === 0));

  if (shouldRouteToVoid) {
    if (loan.remainingCapturableCents <= 0) {
      return {
        ok: false,
        error: {
          code: 'CAPTURE_EXCEEDS_REMAINING_AUTH',
          httpStatus: 422,
          message: `Loan ${loan.loanId} has 0c remaining_capturable_amount; use RETURN_CAPTURED (refundLoan) for shipped merchandise.`,
          diagnosticHint:
            'Once 100% of an authorization is captured, subsequent customer credits must route to refundLoan.',
        },
      };
    }

    if (params.amountCents !== undefined && params.amountCents !== null) {
      const explicitCheck = assertExplicitPositiveAmountCents(params.amountCents, 'REFUND');
      if (!explicitCheck.ok) {
        return explicitCheck;
      }
      if (explicitCheck.value > loan.remainingCapturableCents) {
        return {
          ok: false,
          error: {
            code: 'CAPTURE_EXCEEDS_REMAINING_AUTH',
            httpStatus: 422,
            message: `Requested void (${explicitCheck.value}c) exceeds uncaptured remaining_capturable_amount (${loan.remainingCapturableCents}c).`,
          },
        };
      }
      const isFullUnshippedVoid =
        loan.capturedAmountCents === 0 && explicitCheck.value === loan.remainingCapturableCents;
      return {
        ok: true,
        value: {
          route: 'VOID_LOAN',
          amountCents: isFullUnshippedVoid ? undefined : explicitCheck.value,
          expectedEventType: isFullUnshippedVoid ? 'VOID' : 'PARTIAL_VOID',
        },
      };
    }

    const isFullUnshippedVoid = loan.capturedAmountCents === 0;
    return {
      ok: true,
      value: {
        route: 'VOID_LOAN',
        amountCents: isFullUnshippedVoid ? undefined : loan.remainingCapturableCents,
        expectedEventType: isFullUnshippedVoid ? 'VOID' : 'PARTIAL_VOID',
      },
    };
  }

  // Captured return branch -> refundLoan
  const explicitRefund = assertExplicitPositiveAmountCents(params.amountCents, 'REFUND');
  if (!explicitRefund.ok) {
    return explicitRefund;
  }

  if (loan.refundExpiresAtIso) {
    const expiresMs = Date.parse(loan.refundExpiresAtIso);
    if (!Number.isNaN(expiresMs) && nowMs > expiresMs) {
      return {
        ok: false,
        error: {
          code: 'REFUND_WINDOW_EXPIRED_120D',
          httpStatus: 422,
          message: `Refund window expired at ${loan.refundExpiresAtIso} (> ${REFUND_CUTOFF_DAYS} days post-capture).`,
          diagnosticHint:
            'Affirm Direct API enforces a hard 120-day post-capture refund_expires cliff. Settle late returns via off-system merchant store credit or ACH/check.',
        },
      };
    }
  }

  const refundableCents = loan.capturedAmountCents - loan.refundedAmountCents;
  if (explicitRefund.value > refundableCents) {
    return {
      ok: false,
      error: {
        code: 'UPSTREAM_PROVIDER_ERROR',
        httpStatus: 422,
        message: `Requested refund (${explicitRefund.value}c) exceeds net captured refundable balance (${refundableCents}c).`,
        diagnosticHint: 'Refunds can only credit settled captured tranches minus prior refunds.',
      },
    };
  }

  const isFullRefund =
    explicitRefund.value === loan.capturedAmountCents &&
    loan.refundedAmountCents === 0 &&
    loan.voidedAmountCents === 0 &&
    loan.remainingCapturableCents === 0;

  return {
    ok: true,
    value: {
      route: 'REFUND_LOAN',
      amountCents: explicitRefund.value,
      expectedEventType: isFullRefund ? 'REFUND' : 'PARTIAL_REFUND',
    },
  };
}

export interface AuthWatchdogTelemetry {
  readonly authExpiresAtIso: string;
  readonly daysRemaining: number;
  readonly isNearCliffWarning: boolean;
  readonly isExpired: boolean;
  readonly watchdogBanner: string | null;
}

export function evaluateAuthExpirationWatchdog(
  loan: Pick<ReadLoanDTO, 'authExpiresAtIso' | 'remainingCapturableCents' | 'status'>,
  nowMs = Date.now()
): AuthWatchdogTelemetry {
  const expiresMs = Date.parse(loan.authExpiresAtIso);
  const deltaMs = Number.isNaN(expiresMs) ? 0 : expiresMs - nowMs;
  const daysRemaining = Math.max(0, Number((deltaMs / MS_PER_DAY).toFixed(2)));
  const hasOpenAuth = loan.remainingCapturableCents > 0 && loan.status !== 'VOIDED';
  const isExpired = hasOpenAuth && deltaMs <= 0;
  const isNearCliffWarning =
    hasOpenAuth && deltaMs > 0 && deltaMs <= AUTH_CLIFF_WARNING_THRESHOLD_DAYS * MS_PER_DAY;

  let watchdogBanner: string | null = null;
  if (isExpired) {
    watchdogBanner =
      '30-Day Authorization Expired: Uncaptured balance can no longer be settled without re-authorizing the shopper.';
  } else if (isNearCliffWarning) {
    watchdogBanner = `T-7d Auth Cliff Alert: ${daysRemaining} days remaining before the 30-day Affirm authorization hold expires.`;
  }

  return {
    authExpiresAtIso: loan.authExpiresAtIso,
    daysRemaining,
    isNearCliffWarning,
    isExpired,
    watchdogBanner,
  };
}

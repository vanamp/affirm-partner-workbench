import type {
  AdapterResult,
  AuthorizedLoanDTO,
  AuthorizeLoanInput,
  CaptureShipmentInput,
  PaymentProviderAdapter,
  ReadLoanDTO,
  TransactionEventDTO,
} from './types';
import {
  AUTH_EXPIRATION_DAYS,
  REFUND_CUTOFF_DAYS,
  assertExplicitPositiveAmountCents,
  evaluateCaptureGuardrails,
} from '../services/omsGuardrails.service';

function requireNodeCrypto(): typeof import('node:crypto') {
  const mod = process.getBuiltinModule('node:crypto');
  if (!mod) {
    throw new Error('node:crypto builtin module is required on the server runtime.');
  }
  return mod;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface SimulatedLoanChaosFlags {
  splitCaptureDisabled?: boolean;
  disputeFrozen?: boolean;
  expiredRefund120d?: boolean;
  nearAuthCliff7d?: boolean;
}

interface MutableSimulatedLoan {
  loanId: string;
  orderId: string;
  authorizedAmountCents: number;
  remainingCapturableCents: number;
  capturedAmountCents: number;
  refundedAmountCents: number;
  voidedAmountCents: number;
  authExpiresAtIso: string;
  createdAtIso: string;
  refundExpiresAtIso?: string;
  status: ReadLoanDTO['status'];
  events: TransactionEventDTO[];
  flags: SimulatedLoanChaosFlags;
}

interface IdempotencyRecord {
  fingerprint: string;
  state: 'IN_FLIGHT' | 'COMPLETED';
  expiresAtMs: number;
  result?: AdapterResult<unknown>;
}

interface SimulatorGlobalState {
  loans: Map<string, MutableSimulatedLoan>;
  idempotency: Map<string, IdempotencyRecord>;
}

const GLOBAL_KEY = '__AFFIRM_PARTNER_WORKBENCH_SIMULATOR_STATE__' as const;

function getSimulatorState(): SimulatorGlobalState {
  const g = globalThis as unknown as Record<string, SimulatorGlobalState | undefined>;
  if (!g[GLOBAL_KEY]) {
    g[GLOBAL_KEY] = {
      loans: new Map<string, MutableSimulatedLoan>(),
      idempotency: new Map<string, IdempotencyRecord>(),
    };
  }
  return g[GLOBAL_KEY]!;
}

export function resetLocalSimulatorState(): void {
  const state = getSimulatorState();
  state.loans.clear();
  state.idempotency.clear();
}

export function configureSimulatedLoanChaosFlags(
  loanId: string,
  flags: SimulatedLoanChaosFlags
): boolean {
  const loan = getSimulatorState().loans.get(loanId);
  if (!loan) {
    return false;
  }
  loan.flags = { ...loan.flags, ...flags };
  if (flags.disputeFrozen === true) {
    loan.status = 'DISPUTE_FROZEN';
  } else if (flags.disputeFrozen === false && loan.status === 'DISPUTE_FROZEN') {
    if (loan.capturedAmountCents === 0 && loan.voidedAmountCents === loan.authorizedAmountCents) {
      loan.status = 'VOIDED';
    } else if (loan.voidedAmountCents > 0 && loan.refundedAmountCents > 0) {
      loan.status = 'PARTIALLY_VOIDED_AND_REFUNDED';
    } else if (loan.refundedAmountCents > 0 && loan.refundedAmountCents === loan.capturedAmountCents) {
      loan.status = 'REFUNDED';
    } else if (loan.remainingCapturableCents === 0 && loan.capturedAmountCents > 0) {
      loan.status = 'CAPTURED';
    } else if (loan.capturedAmountCents > 0) {
      loan.status = 'PARTIALLY_CAPTURED';
    } else {
      loan.status = 'AUTHORIZED_PENDING_SHIP';
    }
  }

  if (flags.nearAuthCliff7d === true) {
    loan.authExpiresAtIso = new Date(Date.now() + 3 * MS_PER_DAY).toISOString();
  }

  if (flags.expiredRefund120d === true) {
    loan.refundExpiresAtIso = new Date(Date.now() - 2 * MS_PER_DAY).toISOString();
  }

  return true;
}

export function seedSimulatedInFlightIdempotencyLock(
  operationScope: string,
  idempotencyKey: string,
  payloadForFingerprint: unknown
): void {
  const state = getSimulatorState();
  const compositeKey = `${operationScope}:${idempotencyKey}`;
  state.idempotency.set(compositeKey, {
    fingerprint: hashPayload(payloadForFingerprint),
    state: 'IN_FLIGHT',
    expiresAtMs: Date.now() + IDEMPOTENCY_TTL_MS,
  });
}

function hashPayload(payload: unknown): string {
  return requireNodeCrypto().createHash('sha256').update(JSON.stringify(payload), 'utf8').digest('hex');
}

function toReadLoanDTO(loan: MutableSimulatedLoan): ReadLoanDTO {
  return {
    loanId: loan.loanId,
    orderId: loan.orderId,
    authorizedAmountCents: loan.authorizedAmountCents,
    remainingCapturableCents: loan.remainingCapturableCents,
    capturedAmountCents: loan.capturedAmountCents,
    refundedAmountCents: loan.refundedAmountCents,
    voidedAmountCents: loan.voidedAmountCents,
    authExpiresAtIso: loan.authExpiresAtIso,
    createdAtIso: loan.createdAtIso,
    status: loan.status,
    ...(loan.refundExpiresAtIso ? { refundExpiresAtIso: loan.refundExpiresAtIso } : {}),
    events: [...loan.events],
  };
}

async function runWithIdempotency<T>(
  scope: string,
  idempotencyKey: string,
  fingerprintPayload: unknown,
  work: () => Promise<AdapterResult<T>>
): Promise<AdapterResult<T>> {
  const state = getSimulatorState();
  const compositeKey = `${scope}:${idempotencyKey}`;
  const now = Date.now();
  const fingerprint = hashPayload(fingerprintPayload);
  const existing = state.idempotency.get(compositeKey);

  if (existing && existing.expiresAtMs > now) {
    if (existing.fingerprint !== fingerprint) {
      return {
        ok: false,
        adapterMode: 'LOCAL_DETERMINISTIC_SIMULATOR',
        error: {
          code: 'IDEMPOTENCY_KEY_PARAMETER_MISMATCH',
          httpStatus: 403,
          message: `Idempotency-Key "${idempotencyKey}" was reused with different request parameters within the 24-hour window.`,
          diagnosticHint:
            'Generate a distinct deterministic Idempotency-Key per shipment tranche or refund adjustment (e.g., `${orderId}:${shipmentId}:capture`).',
        },
      };
    }

    if (existing.state === 'IN_FLIGHT') {
      return {
        ok: false,
        adapterMode: 'LOCAL_DETERMINISTIC_SIMULATOR',
        error: {
          code: 'IDEMPOTENCY_KEY_IN_FLIGHT',
          httpStatus: 409,
          message: `Concurrent mutation with Idempotency-Key "${idempotencyKey}" is currently in flight.`,
          diagnosticHint:
            'Back off with jittered retry and reconcile loan state via GET /api/oms/reconcile/:loanId before re-submitting.',
        },
      };
    }

    if (existing.state === 'COMPLETED' && existing.result) {
      const cached = existing.result as AdapterResult<T>;
      if (cached.ok) {
        return {
          ...cached,
          idempotentReplay: true,
        };
      }
      return cached;
    }
  }

  state.idempotency.set(compositeKey, {
    fingerprint,
    state: 'IN_FLIGHT',
    expiresAtMs: now + IDEMPOTENCY_TTL_MS,
  });

  try {
    const outcome = await work();
    state.idempotency.set(compositeKey, {
      fingerprint,
      state: 'COMPLETED',
      expiresAtMs: Date.now() + IDEMPOTENCY_TTL_MS,
      result: outcome as AdapterResult<unknown>,
    });
    return outcome;
  } catch (err) {
    state.idempotency.delete(compositeKey);
    throw err;
  }
}

export class LocalSimulatorAdapter implements PaymentProviderAdapter {
  public readonly adapterMode = 'LOCAL_DETERMINISTIC_SIMULATOR' as const;

  public async authorize(input: AuthorizeLoanInput): Promise<AdapterResult<AuthorizedLoanDTO>> {
    return runWithIdempotency(
      'authorize',
      input.idempotencyKey,
      {
        checkoutToken: input.checkoutToken,
        orderId: input.orderId,
        expectedTotalCents: input.expectedTotalCents,
        mismatchKeyFault: Boolean(input.mismatchKeyFault),
      },
      async () => {
        const now = Date.now();
        const createdAtIso = new Date(now).toISOString();
        const authExpiresAtIso = new Date(now + AUTH_EXPIRATION_DAYS * MS_PER_DAY).toISOString();
        const crypto = requireNodeCrypto();
        const loanSuffix = crypto
          .createHash('sha1')
          .update(`${input.orderId}:${input.checkoutToken}`)
          .digest('hex')
          .slice(0, 10)
          .toUpperCase();
        const loanId = `LOAN-SIM-${loanSuffix}`;

        const upstreamAuthorizedAmountCents = input.mismatchKeyFault
          ? input.expectedTotalCents + 5_000
          : input.expectedTotalCents;

        const loan: MutableSimulatedLoan = {
          loanId,
          orderId: input.orderId,
          authorizedAmountCents: upstreamAuthorizedAmountCents,
          remainingCapturableCents: upstreamAuthorizedAmountCents,
          capturedAmountCents: 0,
          refundedAmountCents: 0,
          voidedAmountCents: 0,
          authExpiresAtIso,
          createdAtIso,
          status: 'AUTHORIZED_PENDING_SHIP',
          events: [],
          flags: {},
        };

        getSimulatorState().loans.set(loanId, loan);

        if (upstreamAuthorizedAmountCents !== input.expectedTotalCents) {
          // Immediate compensating auto-void so consumer credit is never stranded
          loan.remainingCapturableCents = 0;
          loan.voidedAmountCents = upstreamAuthorizedAmountCents;
          loan.status = 'VOIDED';
          loan.events.push({
            eventId: `EVT-VOID-${requireNodeCrypto().randomUUID().slice(0, 8).toUpperCase()}`,
            loanId,
            type: 'VOID',
            amountCents: upstreamAuthorizedAmountCents,
            remainingCapturableCents: 0,
            capturedAmountCents: 0,
            refundedAmountCents: 0,
            createdAtIso,
          });

          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'POST_AUTH_AMOUNT_MISMATCH_VOIDED',
              httpStatus: 422,
              message: `Post-auth amount tamper detected on ${loanId}: authorized ${upstreamAuthorizedAmountCents}c vs expected ${input.expectedTotalCents}c. Compensating /void executed automatically.`,
              diagnosticHint:
                'Lock checkout session totals prior to modal launch and verify authorized transaction.amount === expectedTotalCents before order creation.',
            },
          };
        }

        return {
          ok: true,
          adapterMode: this.adapterMode,
          data: {
            loanId: loan.loanId,
            orderId: loan.orderId,
            authorizedAmountCents: loan.authorizedAmountCents,
            remainingCapturableCents: loan.remainingCapturableCents,
            capturedAmountCents: 0,
            refundedAmountCents: 0,
            voidedAmountCents: 0,
            authExpiresAtIso: loan.authExpiresAtIso,
            createdAtIso: loan.createdAtIso,
            status: 'AUTHORIZED_PENDING_SHIP',
          },
        };
      }
    );
  }

  public async capture(input: CaptureShipmentInput): Promise<AdapterResult<TransactionEventDTO>> {
    const explicitAmountCheck = assertExplicitPositiveAmountCents(input.amountCents, 'CAPTURE');
    if (!explicitAmountCheck.ok) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: explicitAmountCheck.error,
      };
    }

    return runWithIdempotency(
      `capture:${input.loanId}`,
      input.idempotencyKey,
      {
        loanId: input.loanId,
        orderId: input.orderId,
        shipmentId: input.shipmentId,
        amountCents: explicitAmountCheck.value,
      },
      async () => {
        const loan = getSimulatorState().loans.get(input.loanId);
        if (!loan) {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'UPSTREAM_PROVIDER_ERROR',
              httpStatus: 422,
              message: `Unknown loanId "${input.loanId}" in LocalSimulatorAdapter.`,
            },
          };
        }

        const guardrail = evaluateCaptureGuardrails(
          toReadLoanDTO(loan),
          explicitAmountCheck.value,
          {
            splitCaptureDisabledOnMerchant: Boolean(loan.flags.splitCaptureDisabled),
          }
        );
        if (!guardrail.ok) {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: guardrail.error,
          };
        }

        const now = Date.now();
        const createdAtIso = new Date(now).toISOString();
        const refundExpiresAtIso = loan.flags.expiredRefund120d
          ? new Date(now - 2 * MS_PER_DAY).toISOString()
          : new Date(now + REFUND_CUTOFF_DAYS * MS_PER_DAY).toISOString();

        loan.capturedAmountCents += explicitAmountCheck.value;
        loan.remainingCapturableCents -= explicitAmountCheck.value;
        loan.refundExpiresAtIso = refundExpiresAtIso;
        loan.status = loan.remainingCapturableCents === 0 ? 'CAPTURED' : 'PARTIALLY_CAPTURED';

        const event: TransactionEventDTO = {
          eventId: `EVT-CAP-${requireNodeCrypto().randomUUID().slice(0, 8).toUpperCase()}`,
          loanId: loan.loanId,
          type: 'CAPTURE',
          amountCents: explicitAmountCheck.value,
          remainingCapturableCents: loan.remainingCapturableCents,
          capturedAmountCents: loan.capturedAmountCents,
          refundedAmountCents: loan.refundedAmountCents,
          refundExpiresAtIso,
          createdAtIso,
        };
        loan.events.push(event);

        return {
          ok: true,
          adapterMode: this.adapterMode,
          data: event,
        };
      }
    );
  }

  public async voidLoan(
    loanId: string,
    amountCents: number | undefined,
    idempotencyKey: string
  ): Promise<AdapterResult<TransactionEventDTO>> {
    return runWithIdempotency(
      `void:${loanId}`,
      idempotencyKey,
      { loanId, amountCents: amountCents ?? 'FULL_REMAINING' },
      async () => {
        const loan = getSimulatorState().loans.get(loanId);
        if (!loan) {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'UPSTREAM_PROVIDER_ERROR',
              httpStatus: 422,
              message: `Unknown loanId "${loanId}" in LocalSimulatorAdapter.`,
            },
          };
        }

        if (loan.status === 'DISPUTE_FROZEN') {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'DISPUTE_FREEZE_ACTIVE',
              httpStatus: 403,
              message: `Loan ${loanId} is frozen due to an active chargeback dispute.`,
            },
          };
        }

        const targetVoidCents = amountCents ?? loan.remainingCapturableCents;
        if (
          typeof targetVoidCents !== 'number' ||
          !Number.isSafeInteger(targetVoidCents) ||
          targetVoidCents <= 0 ||
          targetVoidCents > loan.remainingCapturableCents
        ) {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'CAPTURE_EXCEEDS_REMAINING_AUTH',
              httpStatus: 422,
              message: `Cannot void ${String(targetVoidCents)}c against remaining_capturable_amount of ${loan.remainingCapturableCents}c.`,
            },
          };
        }

        loan.remainingCapturableCents -= targetVoidCents;
        loan.voidedAmountCents += targetVoidCents;

        const eventType: TransactionEventDTO['type'] =
          loan.capturedAmountCents === 0 && loan.remainingCapturableCents === 0
            ? 'VOID'
            : 'PARTIAL_VOID';

        if (loan.capturedAmountCents === 0 && loan.remainingCapturableCents === 0) {
          loan.status = 'VOIDED';
        } else if (loan.refundedAmountCents > 0) {
          loan.status = 'PARTIALLY_VOIDED_AND_REFUNDED';
        } else if (loan.remainingCapturableCents === 0 && loan.capturedAmountCents > 0) {
          loan.status = 'CAPTURED';
        } else if (loan.capturedAmountCents > 0) {
          loan.status = 'PARTIALLY_CAPTURED';
        }

        const event: TransactionEventDTO = {
          eventId: `EVT-VOID-${requireNodeCrypto().randomUUID().slice(0, 8).toUpperCase()}`,
          loanId: loan.loanId,
          type: eventType,
          amountCents: targetVoidCents,
          remainingCapturableCents: loan.remainingCapturableCents,
          capturedAmountCents: loan.capturedAmountCents,
          refundedAmountCents: loan.refundedAmountCents,
          ...(loan.refundExpiresAtIso ? { refundExpiresAtIso: loan.refundExpiresAtIso } : {}),
          createdAtIso: new Date().toISOString(),
        };
        loan.events.push(event);

        return {
          ok: true,
          adapterMode: this.adapterMode,
          data: event,
        };
      }
    );
  }

  public async refundLoan(
    loanId: string,
    amountCents: number,
    idempotencyKey: string
  ): Promise<AdapterResult<TransactionEventDTO>> {
    const explicitAmountCheck = assertExplicitPositiveAmountCents(amountCents, 'REFUND');
    if (!explicitAmountCheck.ok) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: explicitAmountCheck.error,
      };
    }

    return runWithIdempotency(
      `refund:${loanId}`,
      idempotencyKey,
      { loanId, amountCents: explicitAmountCheck.value },
      async () => {
        const loan = getSimulatorState().loans.get(loanId);
        if (!loan) {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'UPSTREAM_PROVIDER_ERROR',
              httpStatus: 422,
              message: `Unknown loanId "${loanId}" in LocalSimulatorAdapter.`,
            },
          };
        }

        if (loan.status === 'DISPUTE_FROZEN') {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'DISPUTE_FREEZE_ACTIVE',
              httpStatus: 403,
              message: `Loan ${loanId} is frozen due to an active chargeback dispute.`,
            },
          };
        }

        if (loan.refundExpiresAtIso && Date.now() > Date.parse(loan.refundExpiresAtIso)) {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'REFUND_WINDOW_EXPIRED_120D',
              httpStatus: 422,
              message: `Refund window expired at ${loan.refundExpiresAtIso} (120-day post-capture cutoff exceeded).`,
              diagnosticHint:
                'Issue off-system merchant store credit or check when Affirm refund_expires has elapsed.',
            },
          };
        }

        const netRefundable = loan.capturedAmountCents - loan.refundedAmountCents;
        if (explicitAmountCheck.value > netRefundable) {
          return {
            ok: false,
            adapterMode: this.adapterMode,
            error: {
              code: 'UPSTREAM_PROVIDER_ERROR',
              httpStatus: 422,
              message: `Refund amount (${explicitAmountCheck.value}c) exceeds refundable captured balance (${netRefundable}c).`,
            },
          };
        }

        loan.refundedAmountCents += explicitAmountCheck.value;

        const isFullRefund =
          loan.refundedAmountCents === loan.capturedAmountCents &&
          loan.voidedAmountCents === 0 &&
          loan.remainingCapturableCents === 0;

        if (loan.voidedAmountCents > 0) {
          loan.status = 'PARTIALLY_VOIDED_AND_REFUNDED';
        } else if (isFullRefund) {
          loan.status = 'REFUNDED';
        } else {
          loan.status = loan.remainingCapturableCents > 0 ? 'PARTIALLY_CAPTURED' : 'CAPTURED';
        }

        const event: TransactionEventDTO = {
          eventId: `EVT-REF-${requireNodeCrypto().randomUUID().slice(0, 8).toUpperCase()}`,
          loanId: loan.loanId,
          type: isFullRefund ? 'REFUND' : 'PARTIAL_REFUND',
          amountCents: explicitAmountCheck.value,
          remainingCapturableCents: loan.remainingCapturableCents,
          capturedAmountCents: loan.capturedAmountCents,
          refundedAmountCents: loan.refundedAmountCents,
          ...(loan.refundExpiresAtIso ? { refundExpiresAtIso: loan.refundExpiresAtIso } : {}),
          createdAtIso: new Date().toISOString(),
        };
        loan.events.push(event);

        return {
          ok: true,
          adapterMode: this.adapterMode,
          data: event,
        };
      }
    );
  }

  public async readLoanWithEvents(loanId: string): Promise<AdapterResult<ReadLoanDTO>> {
    const loan = getSimulatorState().loans.get(loanId);
    if (!loan) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 422,
          message: `Loan "${loanId}" was not found in LocalSimulatorAdapter.`,
        },
      };
    }

    return {
      ok: true,
      adapterMode: this.adapterMode,
      data: toReadLoanDTO(loan),
    };
  }
}

import { getServerEnv } from '../../../lib/env';
import {
  AUTH_EXPIRATION_DAYS,
  REFUND_CUTOFF_DAYS,
  assertExplicitPositiveAmountCents,
  verifyPostAuthAmountParity,
} from '../services/omsGuardrails.service';
import type {
  AdapterError,
  AdapterResult,
  AuthorizedLoanDTO,
  AuthorizeLoanInput,
  CaptureShipmentInput,
  PaymentProviderAdapter,
  ReadLoanDTO,
  TransactionEventDTO,
} from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface AffirmUpstreamTransactionResponse {
  id?: string;
  order_id?: string;
  amount?: number;
  amount_refunded?: number;
  remaining_capturable_amount?: number;
  created?: string;
  authorization_expiration?: string;
  refund_expires?: string;
  status?: string;
  code?: string;
  message?: string;
  events?: Array<{
    id?: string;
    type?: string;
    amount?: number;
    created?: string;
  }>;
}

/**
 * Live Affirm Direct Transactions API (`/api/v1/transactions`) adapter.
 * Instantiated strictly inside request handlers via `resolveAffirmAdapter()` when sandbox keys exist.
 */
export class AffirmDirectAdapter implements PaymentProviderAdapter {
  public readonly adapterMode = 'LIVE_AFFIRM_SANDBOX' as const;

  private buildHeaders(idempotencyKey?: string): Record<string, string> {
    const env = getServerEnv();
    const basicToken = Buffer.from(
      `${env.affirmPublicKey}:${env.affirmPrivateKey}`,
      'utf8'
    ).toString('base64');

    return {
      Authorization: `Basic ${basicToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    };
  }

  private resolveTransactionsUrl(suffix = ''): string {
    const env = getServerEnv();
    return `${env.affirmApiBaseUrl}/api/v1/transactions${suffix}`;
  }

  private mapUpstreamError(status: number, body: AffirmUpstreamTransactionResponse): AdapterError {
    const rawCode = (body.code ?? '').toLowerCase();
    const rawMessage = body.message ?? `Affirm Direct API returned HTTP ${status}`;

    if (status === 409 && rawCode.includes('capture_not_equal_to_auth')) {
      return {
        code: 'SPLIT_CAPTURE_DISABLED_ON_MERCHANT',
        httpStatus: 409,
        upstreamRawStatus: status,
        message: `Affirm Sandbox rejected partial capture (409 capture_not_equal_to_auth): ${rawMessage}`,
        diagnosticHint:
          'Self-serve Affirm sandbox merchant accounts require Affirm Merchant Ops / Partner SE enablement for Multiple Partial Capture.',
      };
    }

    if (status === 409) {
      return {
        code: 'IDEMPOTENCY_KEY_IN_FLIGHT',
        httpStatus: 409,
        upstreamRawStatus: status,
        message: rawMessage,
      };
    }

    if (status === 403 && rawCode.includes('idempotency')) {
      return {
        code: 'IDEMPOTENCY_KEY_PARAMETER_MISMATCH',
        httpStatus: 403,
        upstreamRawStatus: status,
        message: rawMessage,
      };
    }

    if (status === 403) {
      return {
        code: 'DISPUTE_FREEZE_ACTIVE',
        httpStatus: 403,
        upstreamRawStatus: status,
        message: rawMessage,
      };
    }

    return {
      code: 'UPSTREAM_PROVIDER_ERROR',
      httpStatus: status === 400 ? 400 : status === 422 ? 422 : 502,
      upstreamRawStatus: status,
      message: rawMessage,
    };
  }

  public async authorize(input: AuthorizeLoanInput): Promise<AdapterResult<AuthorizedLoanDTO>> {
    try {
      const response = await fetch(this.resolveTransactionsUrl(), {
        method: 'POST',
        headers: this.buildHeaders(input.idempotencyKey),
        body: JSON.stringify({
          transaction_id: input.checkoutToken,
          order_id: input.orderId,
        }),
      });

      const body = (await response.json()) as AffirmUpstreamTransactionResponse;
      if (!response.ok || !body.id) {
        return {
          ok: false,
          adapterMode: this.adapterMode,
          error: this.mapUpstreamError(response.status, body),
        };
      }

      const authorizedAmountCents =
        typeof body.amount === 'number' ? body.amount : input.expectedTotalCents;

      const parityCheck = verifyPostAuthAmountParity(
        authorizedAmountCents,
        input.expectedTotalCents
      );
      if (!parityCheck.ok) {
        await this.voidLoan(body.id, undefined, `${input.idempotencyKey}:compensating-void`);
        return {
          ok: false,
          adapterMode: this.adapterMode,
          error: parityCheck.error,
        };
      }

      const createdAtIso = body.created ?? new Date().toISOString();
      const authExpiresAtIso =
        body.authorization_expiration ??
        new Date(Date.now() + AUTH_EXPIRATION_DAYS * MS_PER_DAY).toISOString();

      return {
        ok: true,
        adapterMode: this.adapterMode,
        data: {
          loanId: body.id,
          orderId: body.order_id ?? input.orderId,
          authorizedAmountCents,
          remainingCapturableCents:
            typeof body.remaining_capturable_amount === 'number'
              ? body.remaining_capturable_amount
              : authorizedAmountCents,
          capturedAmountCents: 0,
          refundedAmountCents: 0,
          voidedAmountCents: 0,
          authExpiresAtIso,
          createdAtIso,
          status: 'AUTHORIZED_PENDING_SHIP',
        },
      };
    } catch (err) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 502,
          message: err instanceof Error ? err.message : 'Affirm Direct network failure',
        },
      };
    }
  }

  public async capture(input: CaptureShipmentInput): Promise<AdapterResult<TransactionEventDTO>> {
    const explicitCheck = assertExplicitPositiveAmountCents(input.amountCents, 'CAPTURE');
    if (!explicitCheck.ok) {
      return { ok: false, adapterMode: this.adapterMode, error: explicitCheck.error };
    }

    try {
      const response = await fetch(this.resolveTransactionsUrl(`/${input.loanId}/capture`), {
        method: 'POST',
        headers: this.buildHeaders(input.idempotencyKey),
        body: JSON.stringify({
          order_id: input.orderId,
          amount: explicitCheck.value,
          shipping_carrier: input.carrier,
          shipping_confirmation: input.trackingNumber,
        }),
      });

      const body = (await response.json()) as AffirmUpstreamTransactionResponse;
      if (!response.ok) {
        return {
          ok: false,
          adapterMode: this.adapterMode,
          error: this.mapUpstreamError(response.status, body),
        };
      }

      const nowIso = body.created ?? new Date().toISOString();
      const refundExpiresAtIso =
        body.refund_expires ??
        new Date(Date.now() + REFUND_CUTOFF_DAYS * MS_PER_DAY).toISOString();

      return {
        ok: true,
        adapterMode: this.adapterMode,
        data: {
          eventId: body.id ?? `EVT-CAP-${Date.now()}`,
          loanId: input.loanId,
          type: 'CAPTURE',
          amountCents: explicitCheck.value,
          remainingCapturableCents: body.remaining_capturable_amount ?? 0,
          capturedAmountCents: explicitCheck.value,
          refundedAmountCents: body.amount_refunded ?? 0,
          refundExpiresAtIso,
          createdAtIso: nowIso,
        },
      };
    } catch (err) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 502,
          message: err instanceof Error ? err.message : 'Affirm Direct capture request failed',
        },
      };
    }
  }

  public async voidLoan(
    loanId: string,
    amountCents: number | undefined,
    idempotencyKey: string
  ): Promise<AdapterResult<TransactionEventDTO>> {
    try {
      const payload = amountCents !== undefined ? { amount: amountCents } : {};
      const response = await fetch(this.resolveTransactionsUrl(`/${loanId}/void`), {
        method: 'POST',
        headers: this.buildHeaders(idempotencyKey),
        body: JSON.stringify(payload),
      });

      const body = (await response.json()) as AffirmUpstreamTransactionResponse;
      if (!response.ok) {
        return {
          ok: false,
          adapterMode: this.adapterMode,
          error: this.mapUpstreamError(response.status, body),
        };
      }

      return {
        ok: true,
        adapterMode: this.adapterMode,
        data: {
          eventId: body.id ?? `EVT-VOID-${Date.now()}`,
          loanId,
          type: amountCents !== undefined ? 'PARTIAL_VOID' : 'VOID',
          amountCents: amountCents ?? body.amount ?? 0,
          remainingCapturableCents: body.remaining_capturable_amount ?? 0,
          capturedAmountCents: 0,
          refundedAmountCents: body.amount_refunded ?? 0,
          createdAtIso: body.created ?? new Date().toISOString(),
        },
      };
    } catch (err) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 502,
          message: err instanceof Error ? err.message : 'Affirm Direct void request failed',
        },
      };
    }
  }

  public async refundLoan(
    loanId: string,
    amountCents: number,
    idempotencyKey: string
  ): Promise<AdapterResult<TransactionEventDTO>> {
    const explicitCheck = assertExplicitPositiveAmountCents(amountCents, 'REFUND');
    if (!explicitCheck.ok) {
      return { ok: false, adapterMode: this.adapterMode, error: explicitCheck.error };
    }

    try {
      const response = await fetch(this.resolveTransactionsUrl(`/${loanId}/refund`), {
        method: 'POST',
        headers: this.buildHeaders(idempotencyKey),
        body: JSON.stringify({ amount: explicitCheck.value }),
      });

      const body = (await response.json()) as AffirmUpstreamTransactionResponse;
      if (!response.ok) {
        return {
          ok: false,
          adapterMode: this.adapterMode,
          error: this.mapUpstreamError(response.status, body),
        };
      }

      return {
        ok: true,
        adapterMode: this.adapterMode,
        data: {
          eventId: body.id ?? `EVT-REF-${Date.now()}`,
          loanId,
          type: 'PARTIAL_REFUND',
          amountCents: explicitCheck.value,
          remainingCapturableCents: body.remaining_capturable_amount ?? 0,
          capturedAmountCents: body.amount ?? explicitCheck.value,
          refundedAmountCents: body.amount_refunded ?? explicitCheck.value,
          createdAtIso: body.created ?? new Date().toISOString(),
        },
      };
    } catch (err) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 502,
          message: err instanceof Error ? err.message : 'Affirm Direct refund request failed',
        },
      };
    }
  }

  public async readLoanWithEvents(loanId: string): Promise<AdapterResult<ReadLoanDTO>> {
    try {
      const response = await fetch(this.resolveTransactionsUrl(`/${loanId}`), {
        method: 'GET',
        headers: this.buildHeaders(),
      });

      const body = (await response.json()) as AffirmUpstreamTransactionResponse;
      if (!response.ok || !body.id) {
        return {
          ok: false,
          adapterMode: this.adapterMode,
          error: this.mapUpstreamError(response.status, body),
        };
      }

      const authorizedAmountCents = body.amount ?? 0;
      const remainingCapturableCents = body.remaining_capturable_amount ?? 0;
      const refundedAmountCents = body.amount_refunded ?? 0;
      const events: TransactionEventDTO[] = (body.events ?? []).map((ev, index) => {
        const rawType = (ev.type ?? '').toLowerCase();
        const mappedType: TransactionEventDTO['type'] = rawType.includes('partial_void')
          ? 'PARTIAL_VOID'
          : rawType.includes('void')
            ? 'VOID'
            : rawType.includes('refund')
              ? 'PARTIAL_REFUND'
              : 'CAPTURE';

        return {
          eventId: ev.id ?? `EVT-${index}`,
          loanId: body.id!,
          type: mappedType,
          amountCents: ev.amount ?? 0,
          remainingCapturableCents,
          capturedAmountCents: authorizedAmountCents - remainingCapturableCents,
          refundedAmountCents,
          createdAtIso: ev.created ?? new Date().toISOString(),
        };
      });

      const capturedAmountCents = events
        .filter((e) => e.type === 'CAPTURE')
        .reduce((acc, e) => acc + e.amountCents, 0);
      const voidedAmountCents = events
        .filter((e) => e.type === 'VOID' || e.type === 'PARTIAL_VOID')
        .reduce((acc, e) => acc + e.amountCents, 0);

      let status: ReadLoanDTO['status'] = 'AUTHORIZED_PENDING_SHIP';
      if (capturedAmountCents === 0 && voidedAmountCents > 0 && remainingCapturableCents === 0) {
        status = 'VOIDED';
      } else if (voidedAmountCents > 0 && refundedAmountCents > 0) {
        status = 'PARTIALLY_VOIDED_AND_REFUNDED';
      } else if (refundedAmountCents > 0 && refundedAmountCents === capturedAmountCents) {
        status = 'REFUNDED';
      } else if (capturedAmountCents > 0 && remainingCapturableCents === 0) {
        status = 'CAPTURED';
      } else if (capturedAmountCents > 0) {
        status = 'PARTIALLY_CAPTURED';
      }

      return {
        ok: true,
        adapterMode: this.adapterMode,
        data: {
          loanId: body.id,
          orderId: body.order_id ?? '',
          authorizedAmountCents,
          remainingCapturableCents,
          capturedAmountCents,
          refundedAmountCents,
          voidedAmountCents,
          authExpiresAtIso:
            body.authorization_expiration ??
            new Date(Date.now() + AUTH_EXPIRATION_DAYS * MS_PER_DAY).toISOString(),
          createdAtIso: body.created ?? new Date().toISOString(),
          status,
          ...(body.refund_expires ? { refundExpiresAtIso: body.refund_expires } : {}),
          events,
        },
      };
    } catch (err) {
      return {
        ok: false,
        adapterMode: this.adapterMode,
        error: {
          code: 'UPSTREAM_PROVIDER_ERROR',
          httpStatus: 502,
          message: err instanceof Error ? err.message : 'Affirm Direct read loan failed',
        },
      };
    }
  }
}

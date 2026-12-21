export type AdapterMode = 'LIVE_AFFIRM_SANDBOX' | 'LOCAL_DETERMINISTIC_SIMULATOR';

export type OmsErrorCode =
  | 'EXPLICIT_AMOUNT_REQUIRED'
  | 'POST_AUTH_AMOUNT_MISMATCH_VOIDED'
  | 'SPLIT_CAPTURE_DISABLED_ON_MERCHANT'
  | 'CAPTURE_EXCEEDS_REMAINING_AUTH'
  | 'REFUND_WINDOW_EXPIRED_120D'
  | 'DISPUTE_FREEZE_ACTIVE'
  | 'IDEMPOTENCY_KEY_IN_FLIGHT'
  | 'IDEMPOTENCY_KEY_PARAMETER_MISMATCH'
  | 'INVALID_WEBHOOK_SIGNATURE'
  | 'UPSTREAM_PROVIDER_ERROR';

export interface AdapterError {
  readonly code: OmsErrorCode;
  readonly httpStatus: 400 | 401 | 403 | 409 | 422 | 502;
  readonly message: string;
  readonly diagnosticHint?: string;
  readonly upstreamRawStatus?: number;
}

export type AdapterResult<T> =
  | { readonly ok: true; readonly data: T; readonly adapterMode: AdapterMode; readonly idempotentReplay?: boolean }
  | { readonly ok: false; readonly error: AdapterError; readonly adapterMode: AdapterMode };

export interface AuthorizeLoanInput {
  readonly checkoutToken: string; // Mapped strictly to Affirm Direct API body `transaction_id`
  readonly orderId: string;
  readonly expectedTotalCents: number;
  readonly idempotencyKey: string;
  readonly mismatchKeyFault?: boolean;
}

export interface CaptureShipmentInput {
  readonly loanId: string; // Permanent Affirm loan `id` returned from authorize()
  readonly orderId: string;
  readonly shipmentId: string;
  readonly amountCents: number; // Mandatory safe positive integer; undefined/null rejected upstream
  readonly carrier: string;
  readonly trackingNumber: string;
  readonly idempotencyKey: string;
}

export interface AuthorizedLoanDTO {
  readonly loanId: string;
  readonly orderId: string;
  readonly authorizedAmountCents: number;
  readonly remainingCapturableCents: number;
  readonly capturedAmountCents: number;
  readonly refundedAmountCents: number;
  readonly voidedAmountCents: number;
  readonly authExpiresAtIso: string; // T+30d cliff (T-7d watchdog threshold)
  readonly createdAtIso: string;
  readonly status: 'AUTHORIZED_PENDING_SHIP';
}

export interface TransactionEventDTO {
  readonly eventId: string;
  readonly loanId: string;
  readonly type: 'CAPTURE' | 'VOID' | 'PARTIAL_VOID' | 'REFUND' | 'PARTIAL_REFUND';
  readonly amountCents: number;
  readonly remainingCapturableCents: number;
  readonly capturedAmountCents: number;
  readonly refundedAmountCents: number;
  readonly refundExpiresAtIso?: string; // T+120d cutoff from capture timestamp
  readonly createdAtIso: string;
}

export interface ReadLoanDTO extends Omit<AuthorizedLoanDTO, 'status'> {
  readonly status:
    | 'AUTHORIZED_PENDING_SHIP'
    | 'PARTIALLY_CAPTURED'
    | 'CAPTURED'
    | 'VOIDED'
    | 'PARTIALLY_VOIDED_AND_REFUNDED'
    | 'REFUNDED'
    | 'DISPUTE_FROZEN';
  readonly refundExpiresAtIso?: string;
  readonly events: readonly TransactionEventDTO[];
}

export interface PaymentProviderAdapter {
  readonly adapterMode: AdapterMode;
  authorize(input: AuthorizeLoanInput): Promise<AdapterResult<AuthorizedLoanDTO>>;
  capture(input: CaptureShipmentInput): Promise<AdapterResult<TransactionEventDTO>>;
  voidLoan(
    loanId: string,
    amountCents: number | undefined,
    idempotencyKey: string
  ): Promise<AdapterResult<TransactionEventDTO>>;
  refundLoan(
    loanId: string,
    amountCents: number,
    idempotencyKey: string
  ): Promise<AdapterResult<TransactionEventDTO>>;
  readLoanWithEvents(loanId: string): Promise<AdapterResult<ReadLoanDTO>>;
}

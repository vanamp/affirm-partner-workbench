# API CONTRACTS — Next.js 15 OMS, System Diagnostics, Parity & Webhook Endpoints

All HTTP route controllers reside under `affirm-partner-workbench/src/app/api/**/route.ts`, declare `export const runtime = 'nodejs'`, enforce `<= 45` lines per controller, and represent monetary values strictly as non-negative safe integer USD cents.

---

## 1. Deterministic Error Code Catalog (`OmsErrorCode`)

| Error Code | HTTP Status | Trigger Invariant |
| :--- | :--- | :--- |
| `EXPLICIT_AMOUNT_REQUIRED` | `400` | `amountCents` omitted, `null`, `undefined`, `<= 0`, or non-integer on partial capture or refund. |
| `INVALID_WEBHOOK_SIGNATURE` | `401` | Missing, malformed, tampered, or replay-expired (`> 300s`) `X-Affirm-Signature` `v0` HMAC-SHA512 digest. |
| `DISPUTE_FREEZE_ACTIVE` | `403` | Capture, void, or refund attempted while loan is locked under an active consumer chargeback dispute. |
| `IDEMPOTENCY_KEY_PARAMETER_MISMATCH` | `403` | Reusing an `Idempotency-Key` within 24 hours with different request parameters. |
| `SPLIT_CAPTURE_DISABLED_ON_MERCHANT` | `409` | Self-serve Affirm sandbox MID returned `409 capture_not_equal_to_auth` because Multiple Partial Capture is disabled. |
| `IDEMPOTENCY_KEY_IN_FLIGHT` | `409` | Concurrent duplicate request arrived while the original `Idempotency-Key` mutation is still in flight. |
| `POST_AUTH_AMOUNT_MISMATCH_VOIDED` | `422` | Authorized loan amount diverged from `expectedTotalCents`; compensating `voidLoan` executed immediately. |
| `CAPTURE_EXCEEDS_REMAINING_AUTH` | `422` | Capture or void amount exceeds `remainingCapturableCents` (`remaining_capturable_amount`). |
| `REFUND_WINDOW_EXPIRED_120D` | `422` | Refund attempted more than 120 days after capture (`refundExpiresAtIso` elapsed). |
| `UPSTREAM_PROVIDER_ERROR` | `400` / `422` / `502` | Malformed request schema, unknown `loanId`, refund exceeding net captured balance, or upstream gateway outage. |

---

## 2. Canonical Response Envelope & Core DTOs

Defined authoritatively in [types.ts](src/features/oms-ledger/adapters/types.ts) and [sandboxSmokeProbe.service.ts](src/features/oms-ledger/services/sandboxSmokeProbe.service.ts):

- **`AdapterResult<T>`**:
  - Success: `{ ok: true, data: T, adapterMode: 'LIVE_AFFIRM_SANDBOX' | 'LOCAL_DETERMINISTIC_SIMULATOR', idempotentReplay?: boolean }`
  - Failure: `{ ok: false, error: { code: OmsErrorCode, httpStatus: 400 | 401 | 403 | 409 | 422 | 502, message: string, diagnosticHint?: string, upstreamRawStatus?: number }, adapterMode }`
- **`AuthorizedLoanDTO`**: `{ loanId, orderId, authorizedAmountCents, remainingCapturableCents, capturedAmountCents, refundedAmountCents, voidedAmountCents, authExpiresAtIso, createdAtIso, status: 'AUTHORIZED_PENDING_SHIP' }`
- **`TransactionEventDTO`**: `{ eventId, loanId, type: 'CAPTURE' | 'VOID' | 'PARTIAL_VOID' | 'REFUND' | 'PARTIAL_REFUND', amountCents, remainingCapturableCents, capturedAmountCents, refundedAmountCents, refundExpiresAtIso?, createdAtIso }`
- **`ReadLoanDTO`**: Extends `AuthorizedLoanDTO` with lifecycle `status` (`AUTHORIZED_PENDING_SHIP | PARTIALLY_CAPTURED | CAPTURED | VOIDED | PARTIALLY_VOIDED_AND_REFUNDED | REFUNDED | DISPUTE_FROZEN`), optional `refundExpiresAtIso`, and `events: readonly TransactionEventDTO[]`.
- **`SandboxSmokeProbeReport`**: `{ ok: boolean, timestampIso: string, affirmProbe: AffirmSmokeProbeOutcome, stripeProbe: StripeSmokeProbeOutcome }` (strictly redacted key fingerprints; zero private key values).

---

## 3. Endpoint Reference (8 Route Controllers)

### 3.1 `GET /api/system/health`
- **Controller**: [route.ts](src/app/api/system/health/route.ts)
- **Required Headers**: None
- **Purpose**: Reports active `PaymentProviderAdapter` mode and boolean environment capability flags without exposing secret values.
- **Response (`200 OK`)**:
```json
{
  "status": "ok",
  "adapterMode": "LOCAL_DETERMINISTIC_SIMULATOR",
  "capabilities": {
    "hasAffirmSandboxKeys": false,
    "hasStripeTestKey": false,
    "hasWebhookSecret": false
  },
  "timestampIso": "2026-12-21T15:00:00.000Z"
}
```

---

### 3.2 `POST /api/system/smoke-probe`
- **Controller**: [route.ts](src/app/api/system/smoke-probe/route.ts)
- **Service**: `runSandboxSmokeProbe` ([sandboxSmokeProbe.service.ts](src/features/oms-ledger/services/sandboxSmokeProbe.service.ts))
- **Required Headers**: None
- **Behavior**: Executes a non-mutating live credential & connectivity check with a 5,000ms `AbortSignal.timeout`. When `.env.local` keys are absent, returns `OFFLINE_SIMULATOR_READY` and `OFFLINE_SPEC_FALLBACK` with zero outbound HTTP calls. When keys are present, performs a read-only `GET /api/v1/transactions/probe-nonexistent-smoke-check` against Affirm Sandbox (`404`/`400` -> `LIVE_AUTH_VERIFIED`, `401`/`403` -> `LIVE_AUTH_REJECTED`) and `GET /v1/payment_intents?limit=1` against Stripe (`200` -> `LIVE_STRIPE_TEST_VERIFIED`, `401`/`403` -> `LIVE_STRIPE_AUTH_REJECTED`). Private keys are never returned or logged (`CONFIGURED_REDACTED` / `NOT_CONFIGURED`).
- **Response (`200 OK`)**: `SandboxSmokeProbeReport`.

---

### 3.3 `POST /api/oms/authorize`
- **Controller**: [route.ts](src/app/api/oms/authorize/route.ts)
- **Zod Request Schema**: `AuthorizeOrderRequestSchema` ([oms.schema.ts](src/features/oms-ledger/schemas/oms.schema.ts))
- **Required Headers**: `Content-Type: application/json`, `Idempotency-Key: <unique-24h-key>`
- **Behavior**: Maps `checkoutToken` strictly to Affirm Direct `transaction_id`, verifies `authorizedAmountCents === expectedTotalCents` (issuing immediate compensating `voidLoan` and returning `422 POST_AUTH_AMOUNT_MISMATCH_VOIDED` on drift), and returns `AuthorizedLoanDTO` plus `T-7d` auth cliff watchdog telemetry.
- **Request Body**:
```json
{
  "checkoutToken": "CHK-SIM-1000",
  "orderId": "ORD-WAKE-1000",
  "expectedTotalCents": 100000,
  "mismatchKeyFault": false
}
```
- **Response (`200 OK` / `403` / `409` / `422`)**: `AdapterResult<AuthorizedLoanDTO> & { watchdog?: AuthWatchdogTelemetry }`.

---

### 3.4 `POST /api/oms/shipments/[shipmentId]/capture`
- **Controller**: [route.ts](src/app/api/oms/shipments/[shipmentId]/capture/route.ts)
- **Zod Request Schema**: `CaptureShipmentRequestSchema` ([oms.schema.ts](src/features/oms-ledger/schemas/oms.schema.ts))
- **Required Headers**: `Content-Type: application/json`, `Idempotency-Key: <unique-24h-key>`
- **Behavior**: Fails closed with `400 EXPLICIT_AMOUNT_REQUIRED` if `amountCents` is `undefined`, `null`, `<= 0`, or non-integer. Validates against `DISPUTE_FROZEN` (`403`), self-serve `SPLIT_CAPTURE_DISABLED_ON_MERCHANT` (`409`), and `remainingCapturableCents` ceiling (`422`), then records a `CAPTURE` event with a `T+120d` `refundExpiresAtIso` cutoff.
- **Request Body**:
```json
{
  "loanId": "LOAN-SIM-A1B2C3D4E5",
  "orderId": "ORD-WAKE-1000",
  "amountCents": 18000,
  "carrier": "UPS Ground",
  "trackingNumber": "1Z999AA10123456784"
}
```
- **Response (`200 OK` / `400` / `403` / `409` / `422`)**: `AdapterResult<TransactionEventDTO>`.

---

### 3.5 `POST /api/oms/adjustments`
- **Controller**: [route.ts](src/app/api/oms/adjustments/route.ts)
- **Zod Request Schema**: `LoanAdjustmentRequestSchema` ([oms.schema.ts](src/features/oms-ledger/schemas/oms.schema.ts))
- **Required Headers**: `Content-Type: application/json`, `Idempotency-Key: <unique-24h-key>`
- **Behavior**: Inspects `remainingCapturableCents` (`remaining_capturable_amount`) via `planBifurcatedAdjustment`:
  - Routes unshipped cancellations (`CANCEL_UNSHIPPED`) strictly to `voidLoan` (`VOID` or `PARTIAL_VOID`).
  - Routes shipped returns (`RETURN_CAPTURED`) strictly to `refundLoan` (`REFUND` or `PARTIAL_REFUND`), requiring explicit positive integer `amountCents` (`400 EXPLICIT_AMOUNT_REQUIRED`), checking `refundExpiresAtIso` (`422 REFUND_WINDOW_EXPIRED_120D`), and honoring `DISPUTE_FROZEN` (`403 DISPUTE_FREEZE_ACTIVE`).
- **Request Body**:
```json
{
  "loanId": "LOAN-SIM-A1B2C3D4E5",
  "intent": "RETURN_CAPTURED",
  "amountCents": 18000
}
```
- **Response (`200 OK` / `400` / `403` / `409` / `422`)**: `AdapterResult<TransactionEventDTO> & { adjustmentRoute?: 'VOID_LOAN' | 'REFUND_LOAN' }`.

---

### 3.6 `GET /api/oms/reconcile/[loanId]`
- **Controller**: [route.ts](src/app/api/oms/reconcile/[loanId]/route.ts)
- **Required Headers**: None
- **Behavior**: Returns full `ReadLoanDTO` including immutable `events[]` history (`CAPTURE`, `VOID`, `PARTIAL_VOID`, `REFUND`, `PARTIAL_REFUND`) and `T-7d` 30-day authorization cliff `watchdog` telemetry.
- **Response (`200 OK` / `422`)**: `AdapterResult<ReadLoanDTO> & { watchdog?: AuthWatchdogTelemetry }`.

---

### 3.7 `POST /api/parity/stripe-intent`
- **Controller**: [route.ts](src/app/api/parity/stripe-intent/route.ts)
- **Zod Request Schema**: `StripeParityRequestSchema` ([stripeParity.adapter.ts](src/features/orchestrator-parity/adapters/stripeParity.adapter.ts))
- **Required Headers**: `Content-Type: application/json`
- **Behavior**: Evaluates multi-tranche split capture (`18,000`c + `82,000`c) against Stripe `PaymentIntents` (`payment_method_types: ['affirm']`, `capture_method: 'manual'`) versus Affirm Direct `/api/v1/transactions/:loanId/capture` (paired with client/spec `ShopifyInstallmentsSpecAdapter` in the 3-Way Orchestrator Parity Lab). Uses live Stripe test probe only when `STRIPE_SECRET_KEY` is configured and otherwise runs in `DETERMINISTIC_SPEC_SIMULATOR` mode.
- **Response (`200 OK` / `400` / `422`)**: `OrchestratorParityReport`.

---

### 3.8 `POST /api/webhooks/affirm`
- **Controller**: [route.ts](src/app/api/webhooks/affirm/route.ts)
- **Required Headers**: `X-Affirm-Signature: t=<unix_seconds>,v0=<128_char_hmac_sha512_hex>`
- **Behavior**: Reads raw unparsed request text, verifies timestamp skew `<= 300` seconds, computes `HMAC-SHA512(secret, "${t}.${rawBody}")`, and compares digests via `crypto.timingSafeEqual`. Rejects missing, stale, or tampered signatures with `401 INVALID_WEBHOOK_SIGNATURE`.
- **Response (`200 OK` / `401`)**: `WebhookVerificationResult`.

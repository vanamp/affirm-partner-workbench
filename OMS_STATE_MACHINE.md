# OMS STATE MACHINE & FINANCIAL INVARIANTS

## 1. Loan Lifecycle State Machine (`ReadLoanDTO['status']`)

```mermaid
stateDiagram-v2
    [*] --> AUTHORIZED_PENDING_SHIP: POST /api/oms/authorize (Amount matches expectedTotalCents)
    [*] --> VOIDED: POST /api/oms/authorize (422 POST_AUTH_AMOUNT_MISMATCH_VOIDED auto-void)

    AUTHORIZED_PENDING_SHIP --> VOIDED: Full Unshipped Cancel (voidLoan)
    AUTHORIZED_PENDING_SHIP --> PARTIALLY_CAPTURED: Partial Shipment Capture (amountCents < remainingCapturableCents)
    AUTHORIZED_PENDING_SHIP --> CAPTURED: Single 100% Capture (amountCents == remainingCapturableCents)
    AUTHORIZED_PENDING_SHIP --> DISPUTE_FROZEN: Consumer Chargeback Opened

    PARTIALLY_CAPTURED --> PARTIALLY_CAPTURED: Additional Partial Capture (< remaining)
    PARTIALLY_CAPTURED --> CAPTURED: Final Shipment Capture OR Partial Void of Unshipped Remainder
    PARTIALLY_CAPTURED --> PARTIALLY_VOIDED_AND_REFUNDED: Partial Void Unshipped + Refund Captured
    PARTIALLY_CAPTURED --> DISPUTE_FROZEN: Consumer Chargeback Opened

    CAPTURED --> CAPTURED: Partial Refund (< capturedAmountCents, voided == 0)
    CAPTURED --> REFUNDED: 100% Captured Balance Refunded (<= 120d cutoff)
    CAPTURED --> PARTIALLY_VOIDED_AND_REFUNDED: Refund After Prior Partial Void (<= 120d cutoff)
    CAPTURED --> DISPUTE_FROZEN: Consumer Chargeback Opened
```

---

## 2. Canonical Time Cliffs & Watchdogs

### 2.1 30-Day Authorization Hold & `T-7d` Watchdog
- Standard Affirm Direct authorizations expire at **`T + 30 days`** (`authExpiresAtIso`).
- Custom fabrication orders (such as the Day-21 Custom Carbon Matrix Wakesurf Board) must dispatch and capture before the 30-day cliff.
- `evaluateAuthExpirationWatchdog` in [omsGuardrails.service.ts](src/features/oms-ledger/services/omsGuardrails.service.ts) raises an active **`T-7d` Auth Cliff Alert** (`isNearCliffWarning: true`) whenever `remainingCapturableCents > 0` and `<= 7` days remain prior to `authExpiresAtIso`.

### 2.2 120-Day Post-Capture Refund Cutoff (`refund_expires`)
- Every successful capture establishes a **`T + 120 days`** `refundExpiresAtIso` window.
- Any `RETURN_CAPTURED` adjustment arriving after `refundExpiresAtIso` fails closed with **`422 REFUND_WINDOW_EXPIRED_120D`** so OMS operators settle late returns off-system (store credit or ACH/check) rather than desynchronizing ledger accounting.

---

## 3. Six Mandatory Financial Guardrails (`TC-01`..`TC-07`)
1. **Integer-Cent Arithmetic (`TC-01`, `TC-02`)**: All monetary amounts are safe non-negative integer cents (`Math.round(dollars * 100)`).
2. **Explicit Discount Subtraction & Freight Street Check (`TC-02`)**: `validateAffirmPayload` ([validateAffirmPayload.ts](src/features/checkout-spa/services/validateAffirmPayload.ts)) enforces `total === sum(items) + shipping_amount + tax_amount - sum(discounts)` and blocks P.O. Box delivery on physical split-shipment freight.
3. **Post-Auth Tamper Compensating Void (`TC-03`)**: Server-side `/api/oms/authorize` verifies `authorizedAmountCents === expectedTotalCents` and immediately executes `voidLoan` on drift (`422 POST_AUTH_AMOUNT_MISMATCH_VOIDED`).
4. **Fail-Closed Explicit Partial Amounts & 409 MID Diagnostic (`TC-04`)**: Omitting `amountCents` (`undefined` or `null`) on partial capture or refund fails closed with `400 EXPLICIT_AMOUNT_REQUIRED`, preventing accidental 100% full-loan capture. Self-serve sandbox `409 capture_not_equal_to_auth` responses map to `409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT`.
5. **Bifurcated Void vs. Refund Routing (`TC-05`)**: `planBifurcatedAdjustment` inspects `remainingCapturableCents` (`remaining_capturable_amount`), routing unshipped cancellations to `voidLoan` (`VOID` / `PARTIAL_VOID`) and shipped returns to `refundLoan` (`REFUND` / `PARTIAL_REFUND`).
6. **Chargeback Freeze, 24h Idempotency & `v0` HMAC-SHA512 Webhooks (`TC-06`, `TC-07`)**: Open disputes lock mutations (`403 DISPUTE_FREEZE_ACTIVE`); `Idempotency-Key` enforces 24-hour replay, `409 IDEMPOTENCY_KEY_IN_FLIGHT`, and `403 IDEMPOTENCY_KEY_PARAMETER_MISMATCH`; webhooks enforce `crypto.timingSafeEqual` `v0` HMAC-SHA512 within a 300-second replay window (`401 INVALID_WEBHOOK_SIGNATURE`).

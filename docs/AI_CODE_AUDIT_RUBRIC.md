# 6-POINT FINANCIAL CODE CORRECTNESS & AI-GENERATED INTEGRATION AUDIT RUBRIC

- **Audience:** Affirm Partner Solutions Engineers, Merchant Staff Engineers, Automated PR Review Pipelines
- **Purpose:** Deterministic audit checklist for reviewing merchant OMS payment PRs—specifically engineered to catch high-frequency failure modes in AI/LLM-generated Affirm Direct API integrations.

---

## Quick Scoring Summary (Zero-Tolerance Gate)

A merchant integration PR **must score `PASS` on all 6 points** prior to production MID promotion. Any `BLOCK` finding represents direct financial loss, stranded consumer credit holds, or webhook spoofing exposure.

| # | Audit Dimension | Common LLM / Naive Integration Bug | Authoritative Workbench Guardrail | Drill Link |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Integer-Cent Purity & Explicit Discount Math** | `price * 100` IEEE-754 float drift (`1999.0000000002`) or omitting `- sum(discounts)` from `total`. | `Math.round(dollars * 100)`, `Number.isSafeInteger`, explicit discount subtraction in [validateAffirmPayload.ts](../src/features/checkout-spa/services/validateAffirmPayload.ts). | [TC-02](/?scenario=TC-02) |
| **2** | **`checkout_token` -> `transaction_id` & Post-Auth Tamper Void** | Passing `checkout_token` as field `checkout_token` instead of `transaction_id`, or trusting client total without comparing `transaction.amount`. | Maps to `transaction_id`, verifies `authorizedAmountCents === expectedTotalCents`, auto-calls `voidLoan` on drift (`422`). | [TC-03](/?scenario=TC-03) |
| **3** | **Fail-Closed Explicit Amount on Partial Capture & Refund** | Passing `amount: undefined` into `JSON.stringify`, silently triggering a **100% full-loan capture** or **100% full refund**. | `assertExplicitPositiveAmountCents` rejects `undefined`/`null`/`<= 0` with `400 EXPLICIT_AMOUNT_REQUIRED`. | [TC-04](/?scenario=TC-04) |
| **4** | **Bifurcated `remaining_capturable_amount` Void vs. Refund + 120d Cliff** | Calling `/refund` on uncaptured backorders, or issuing API refunds `> 120` days post-capture / during active chargebacks. | `planBifurcatedAdjustment` routes unshipped cancellations to `voidLoan` and shipped returns to `refundLoan` (`<= 120d`, `403` dispute lock). | [TC-05](/?scenario=TC-05), [TC-06](/?scenario=TC-06) |
| **5** | **24-Hour Deterministic `Idempotency-Key` (`200`/`409`/`403`)** | Generating `uuidv4()` per HTTP retry (causing double capture on timeout) or retrying `409` with a brand-new key. | Deterministic entity-scoped keys (`200` cached replay, `409 IDEMPOTENCY_KEY_IN_FLIGHT`, `403 IDEMPOTENCY_KEY_PARAMETER_MISMATCH`). | [TC-07](/?scenario=TC-07) |
| **6** | **`v0` HMAC-SHA512 `timingSafeEqual` Webhooks & `T-7d` Auth Watchdog** | Computing HMAC over re-serialized `JSON.stringify(req.body)`, using `===` string comparison, or ignoring 30-day auth expiry. | Raw `request.text()` `${t}.${rawBody}` SHA-512 digest compared via `crypto.timingSafeEqual` (`<= 300s` window) + `T-7d` cliff alert. | [TC-06](/?scenario=TC-06), [TC-07](/?scenario=TC-07) |

---

## Detailed 6-Point SE Code Audit Checklist

### Point 1: Integer-Cent Purity & Explicit Discount Subtraction
- **What to Inspect:** Cart-to-Affirm checkout mappers and promotional discount calculators.
- **Red Flags (`BLOCK`):**
  - Unrounded multiplication (`unitPriceDollars * 100`) without `Math.round(...)` and `Number.isSafeInteger(...)`.
  - Populating `discounts: { PROMO: { discount_amount: 2000 } }` while leaving `total = sum(items) + shipping_amount + tax_amount`.
  - Allowing P.O. Box delivery lines on physical freight shipments that require carrier street signatures.
- **Required Standard (`PASS`):** Every monetary field passes `isNonNegativeSafeIntCents`, and `total` equals `sum(items[i].unit_price * items[i].qty) + shipping_amount + tax_amount - sum(discounts[k].discount_amount)`.

---

### Point 2: `checkout_token` -> `transaction_id` Mapping & Post-Auth Amount Tamper Void
- **What to Inspect:** Server-side `POST /authorize` controller invoked after `affirm.checkout.open` `onSuccess`.
- **Red Flags (`BLOCK`):**
  - Sending `{ checkout_token }` instead of `{ transaction_id: checkoutToken, order_id }` to `POST /api/v1/transactions`.
  - Persisting an OMS order without asserting that the upstream authorized `amount` matches the merchant's server-computed `expectedTotalCents`.
  - Returning an HTTP error on total mismatch **without** voiding the newly authorized Affirm loan (stranding the consumer's credit line for 30 days).
- **Required Standard (`PASS`):** Immediate compensating `POST /api/v1/transactions/:loanId/void` before returning `422 POST_AUTH_AMOUNT_MISMATCH_VOIDED`.

---

### Point 3: Fail-Closed Explicit Amount Guard on Multi-Shipment Capture & Partial Refund
- **What to Inspect:** Warehouse fulfillment event consumers and RMA return-refund workers.
- **Red Flags (`BLOCK`):**
  - Optional `amount?: number` TypeScript signatures passed straight into `fetch(..., { body: JSON.stringify({ amount }) })`.
  - Zero protection against `409 capture_not_equal_to_auth` on newly provisioned sandbox MIDs.
- **Required Standard (`PASS`):** Upstream OMS service asserts `typeof amountCents === 'number' && Number.isSafeInteger(amountCents) && amountCents > 0` and fails closed with `400 EXPLICIT_AMOUNT_REQUIRED` if nullish.

---

### Point 4: Bifurcated `remaining_capturable_amount` Routing, 120-Day Cutoff & Dispute Freeze
- **What to Inspect:** Order cancellation and customer return adjustment routers.
- **Red Flags (`BLOCK`):**
  - Single `/refund` codepath invoked when cancelling an unshipped backorder tranche (such as the Day-21 `$820.00` custom wakesurf board after Day-1 `$180.00` gear has shipped).
  - Attempting API refunds after the 120-day post-capture `refund_expires` timestamp or mutating loans flagged under an open consumer chargeback.
- **Required Standard (`PASS`):**
  - Inspect `remaining_capturable_amount`: route uncaptured cancellations to `voidLoan` (`VOID` / `PARTIAL_VOID`) and settled returns to `refundLoan` (`REFUND` / `PARTIAL_REFUND`).
  - Fail closed with `422 REFUND_WINDOW_EXPIRED_120D` past 120 days (routing to off-system store credit/ACH) and `403 DISPUTE_FREEZE_ACTIVE` during open disputes.

---

### Point 5: 24-Hour Deterministic `Idempotency-Key` (`200` / `409` / `403`) State Handling
- **What to Inspect:** Outbound HTTP client headers and queue retry policies.
- **Red Flags (`BLOCK`):**
  - `Idempotency-Key: crypto.randomUUID()` generated *inside* the HTTP retry loop.
  - Treating `409 Conflict` as a terminal failure and immediately re-issuing the mutation with a fresh `Idempotency-Key`.
  - Reusing the same `Idempotency-Key` across Shipment 1 (`18,000`c) and Shipment 2 (`82,000`c).
- **Required Standard (`PASS`):** Deterministic domain keys (`${orderId}:${shipmentId}:capture`), `200` idempotent replay recognition, jittered backoff + `/reconcile` read on `409 IDEMPOTENCY_KEY_IN_FLIGHT`, and hard alert on `403 IDEMPOTENCY_KEY_PARAMETER_MISMATCH`.

---

### Point 6: `v0` HMAC-SHA512 `crypto.timingSafeEqual` Webhooks & 30-Day Auth Cliff Polling
- **What to Inspect:** `POST /webhooks/affirm` route handler and open-authorization scheduled jobs.
- **Red Flags (`BLOCK`):**
  - Parsing `await request.json()` first and recomputing HMAC over `JSON.stringify(body)` (breaks key ordering/whitespace integrity).
  - Comparing hex digests with `expected === received` (vulnerable to timing side-channels) or omitting timestamp replay checks.
  - No alerting when custom-fabrication backorders approach the 30-day authorization expiration cliff.
- **Required Standard (`PASS`):**
  - Read `rawBody = await request.text()`, parse `X-Affirm-Signature` (`t=<sec>,v0=<hex>`), reject `|now - t| > 300s`, compute `HMAC-SHA512(secret, "${t}.${rawBody}")`, check buffer byte-length parity, and verify via `crypto.timingSafeEqual`.
  - Trigger `T-7d` operational alerts (`evaluateAuthExpirationWatchdog`) whenever `remainingCapturableCents > 0` within 7 days of `authExpiresAtIso`.

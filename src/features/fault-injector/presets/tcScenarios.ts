export type ScenarioId = 'TC-01' | 'TC-02' | 'TC-03' | 'TC-04' | 'TC-05' | 'TC-06' | 'TC-07';

export interface ChaosSwitchState {
  readonly omitDiscountMath: boolean;
  readonly postAuthTamper: boolean;
  readonly omitCaptureAmount: boolean;
  readonly expiredRefund120d: boolean;
  readonly disputeFreeze: boolean;
  readonly splitCaptureDisabled: boolean;
  readonly nearAuthCliff7d: boolean;
}

export interface ScenarioPreset {
  readonly id: ScenarioId;
  readonly shortTitle: string;
  readonly headline: string;
  readonly financialInvariant: string;
  readonly expectedHttpOutcome: string;
  readonly defaultPersona: 'MERCHANT_STOREFRONT' | 'PARTNER_SE_LAB';
  readonly switches: ChaosSwitchState;
}

export const DEFAULT_CHAOS_SWITCH_STATE: ChaosSwitchState = {
  omitDiscountMath: false,
  postAuthTamper: false,
  omitCaptureAmount: false,
  expiredRefund120d: false,
  disputeFreeze: false,
  splitCaptureDisabled: false,
  nearAuthCliff7d: false,
};

export const TC_SCENARIO_PRESETS: readonly ScenarioPreset[] = [
  {
    id: 'TC-01',
    shortTitle: 'TC-01 Golden Split-Ship',
    headline: '$1,000.00 Authorize -> $180.00 Day-1 Capture -> $820.00 Day-21 Capture',
    financialInvariant:
      'Preserves integer-cent parity across multi-shipment tranches until remainingCapturableCents reaches 0c.',
    expectedHttpOutcome: '200 OK -> AUTHORIZED_PENDING_SHIP -> PARTIALLY_CAPTURED -> CAPTURED',
    defaultPersona: 'PARTNER_SE_LAB',
    switches: { ...DEFAULT_CHAOS_SWITCH_STATE },
  },
  {
    id: 'TC-02',
    shortTitle: 'TC-02 Pre-Modal Math & P.O. Box',
    headline: 'Checkout Discount Subtraction Drift & Physical Freight P.O. Box Guardrail',
    financialInvariant:
      'Enforces total === sum(items) + shipping + tax - sum(discounts) and blocks P.O. Box street lines pre-modal.',
    expectedHttpOutcome: 'Layer 1 Pre-Flight Block (TOTAL_DISCOUNT_MATH_MISMATCH / PO_BOX_SHIPPING_PROHIBITED)',
    defaultPersona: 'MERCHANT_STOREFRONT',
    switches: {
      ...DEFAULT_CHAOS_SWITCH_STATE,
      omitDiscountMath: true,
    },
  },
  {
    id: 'TC-03',
    shortTitle: 'TC-03 Post-Auth Tamper Void',
    headline: 'Mid-Flight Total Drift Compensating /void Guardrail',
    financialInvariant:
      'Compares authorized loan total against expectedTotalCents and issues immediate voidLoan on mismatch.',
    expectedHttpOutcome: '422 POST_AUTH_AMOUNT_MISMATCH_VOIDED (Loan immediately VOIDED)',
    defaultPersona: 'PARTNER_SE_LAB',
    switches: {
      ...DEFAULT_CHAOS_SWITCH_STATE,
      postAuthTamper: true,
    },
  },
  {
    id: 'TC-04',
    shortTitle: 'TC-04 Nullish Capture & 409 MID',
    headline: 'Fail-Closed Explicit Partial Capture Amount & Self-Serve Sandbox 409 Detection',
    financialInvariant:
      'Rejects nullish amountCents before Affirm defaults to 100% capture, and surfaces 409 split-capture MID lock.',
    expectedHttpOutcome: '400 EXPLICIT_AMOUNT_REQUIRED / 409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT',
    defaultPersona: 'PARTNER_SE_LAB',
    switches: {
      ...DEFAULT_CHAOS_SWITCH_STATE,
      omitCaptureAmount: true,
    },
  },
  {
    id: 'TC-05',
    shortTitle: 'TC-05 Bifurcated Void vs Refund',
    headline: 'Partial Void Unshipped Board ($820) + Refund Returned Day-1 Gear ($180)',
    financialInvariant:
      'Routes unshipped cancellations via remaining_capturable_amount to voidLoan and captured returns to refundLoan.',
    expectedHttpOutcome: '200 OK -> PARTIALLY_VOIDED_AND_REFUNDED',
    defaultPersona: 'PARTNER_SE_LAB',
    switches: { ...DEFAULT_CHAOS_SWITCH_STATE },
  },
  {
    id: 'TC-06',
    shortTitle: 'TC-06 120d Cliff & Dispute Freeze',
    headline: '120-Day Refund Expiration, 403 Chargeback Freeze & T-7d Auth Watchdog',
    financialInvariant:
      'Blocks refunds past 120d refund_expires, freezes mutations during disputes, and alerts 7d prior to 30d auth cliff.',
    expectedHttpOutcome: '422 REFUND_WINDOW_EXPIRED_120D / 403 DISPUTE_FREEZE_ACTIVE',
    defaultPersona: 'PARTNER_SE_LAB',
    switches: {
      ...DEFAULT_CHAOS_SWITCH_STATE,
      expiredRefund120d: true,
      nearAuthCliff7d: true,
    },
  },
  {
    id: 'TC-07',
    shortTitle: 'TC-07 Idempotency & Webhook HMAC',
    headline: '24h Idempotency Concurrency/Drift Lock & X-Affirm-Signature v0 HMAC-SHA512',
    financialInvariant:
      'Replays identical retries, blocks 409 in-flight & 403 payload drift, and verifies timing-safe v0 HMAC-SHA512.',
    expectedHttpOutcome: '200 Replay / 409 IN_FLIGHT / 403 MISMATCH / 401 INVALID_WEBHOOK_SIGNATURE',
    defaultPersona: 'PARTNER_SE_LAB',
    switches: { ...DEFAULT_CHAOS_SWITCH_STATE },
  },
];

export function getScenarioPresetById(id: string | null | undefined): ScenarioPreset {
  const normalized = (id ?? '').trim().toUpperCase();
  const found = TC_SCENARIO_PRESETS.find((preset) => preset.id === normalized);
  return found ?? TC_SCENARIO_PRESETS[0]!;
}

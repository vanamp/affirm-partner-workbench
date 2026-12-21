import type { InteractiveDocEntry } from './types';

export const REFERENCE_DOCS: readonly InteractiveDocEntry[] = [
  {
    slug: 'reference/api-contracts',
    slugSegments: ['reference', 'api-contracts'],
    href: '/docs/reference/api-contracts',
    title: 'Reference: OMS HTTP Endpoints, Error Codes & Webhook cURL Builder',
    quadrant: 'REFERENCE',
    readingTimeMinutes: 8,
    summary:
      'Authoritative reference for all 8 Next.js 15 Node.js API route handlers, deterministic OmsErrorCode mappings, Copy-as-cURL examples, and live Web Crypto v0 HMAC-SHA512 signing.',
    linkedScenarioIds: ['TC-01', 'TC-03', 'TC-04', 'TC-07'],
    canonicalContractFile: 'API_CONTRACTS.md',
    sections: [
      {
        id: 'endpoint-inventory',
        heading: '1. Eight Thin App Router Endpoints (runtime = "nodejs")',
        paragraphs: [
          'Every HTTP endpoint in affirm-partner-workbench is implemented as a <= 45-line controller under src/app/api/**/route.ts and verified against API_CONTRACTS.md during npm run lint:boundaries.',
        ],
        table: {
          caption: 'Canonical Next.js 15 API Route Matrix',
          headers: ['Method & Path', 'Required Headers', 'Request Schema / Input', 'Primary Success / Guardrail Codes'],
          rows: [
            [
              'GET /api/system/health',
              'None',
              'None',
              '200 OK (SystemHealthSnapshot + active AdapterMode)',
            ],
            [
              'POST /api/system/smoke-probe',
              'None',
              'None (Non-mutating 5s read probe)',
              '200 OK (OFFLINE_SIMULATOR_READY | LIVE_AUTH_VERIFIED | LIVE_AUTH_REJECTED)',
            ],
            [
              'POST /api/oms/authorize',
              'Content-Type, Idempotency-Key',
              '{ checkoutToken, orderId, expectedTotalCents, mismatchKeyFault? }',
              '200 OK | 403 Drift | 409 In-Flight | 422 POST_AUTH_AMOUNT_MISMATCH_VOIDED',
            ],
            [
              'POST /api/oms/shipments/[shipmentId]/capture',
              'Content-Type, Idempotency-Key',
              '{ loanId, orderId, amountCents, carrier, trackingNumber }',
              '200 OK | 400 EXPLICIT_AMOUNT_REQUIRED | 409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT | 422 Over-Capture',
            ],
            [
              'POST /api/oms/adjustments',
              'Content-Type, Idempotency-Key',
              '{ loanId, intent: CANCEL_UNSHIPPED | RETURN_CAPTURED, amountCents? }',
              '200 OK | 400 Explicit Amt | 403 DISPUTE_FREEZE_ACTIVE | 422 REFUND_WINDOW_EXPIRED_120D',
            ],
            [
              'GET /api/oms/reconcile/[loanId]',
              'None',
              'Path param loanId',
              '200 OK (ReadLoanDTO + events[] + T-7d AuthWatchdogTelemetry)',
            ],
            [
              'POST /api/parity/stripe-intent',
              'Content-Type',
              '{ orderId, totalAmountCents, trancheOneCents, trancheTwoCents }',
              '200 OK (OrchestratorParityReport) | 422 Tranche Sum Exceeds Total',
            ],
            [
              'POST /api/webhooks/affirm',
              'X-Affirm-Signature',
              'Raw JSON event body signed as "${t}.${rawBody}"',
              '200 OK (WebhookVerificationSuccess) | 401 INVALID_WEBHOOK_SIGNATURE',
            ],
          ],
        },
      },
      {
        id: 'copy-curl-quickstart',
        heading: '2. Copy-as-cURL Split-Shipment Authorize & Capture Sequence',
        paragraphs: [
          'Run these cURL commands against a running local server (http://localhost:3000) to exercise the $1,000.00 authorize and Day-1 $180.00 partial capture endpoints directly from your terminal:',
        ],
        codeBlock: {
          label: 'cURL — Authorize 100,000c & Capture Day-1 18,000c Tranche',
          language: 'bash',
          code: [
            'curl -sS -X POST http://localhost:3000/api/oms/authorize \\',
            '  -H "Content-Type: application/json" \\',
            '  -H "Idempotency-Key: idem-ord-1000-auth" \\',
            '  -d \'{"checkoutToken":"CHK-CURL-1000","orderId":"ORD-WAKE-1000","expectedTotalCents":100000}\'',
            '',
            'curl -sS -X POST http://localhost:3000/api/oms/shipments/SHP-DAY1/capture \\',
            '  -H "Content-Type: application/json" \\',
            '  -H "Idempotency-Key: idem-ord-1000-shp-day1" \\',
            '  -d \'{"loanId":"LOAN-SIM-REPLACE_WITH_ID","orderId":"ORD-WAKE-1000","amountCents":18000,"carrier":"UPS Ground","trackingNumber":"1Z180"}\'',
          ].join('\n'),
        },
      },
      {
        id: 'interactive-webhook-curl-builder',
        heading: '3. Interactive v0 HMAC-SHA512 Signed Webhook cURL Generator',
        paragraphs: [
          'Affirm signs webhook deliveries using X-Affirm-Signature: t=<unix_seconds>,v0=<hmac_sha512_hex> computed over "${t}.${rawBody}". Use the browser Web Crypto builder below to generate a valid timestamped cURL command within the 300-second replay window:',
        ],
        widget: 'WEBHOOK_CURL_GENERATOR',
      },
    ],
  },
  {
    slug: 'reference/oms-state-machine',
    slugSegments: ['reference', 'oms-state-machine'],
    href: '/docs/reference/oms-state-machine',
    title: 'Reference: Integer-Cent OMS State Machine, Idempotency & Time Cliffs',
    quadrant: 'REFERENCE',
    readingTimeMinutes: 7,
    summary:
      'Complete integer-cent loan state transition matrix, visual lifecycle sequence, 24-hour Idempotency-Key 200/409/403 contract, 30-day auth cliff watchdog, and 120-day refund cutoff.',
    linkedScenarioIds: ['TC-01', 'TC-03', 'TC-05', 'TC-06', 'TC-07'],
    canonicalContractFile: 'OMS_STATE_MACHINE.md',
    sections: [
      {
        id: 'visual-state-flow',
        heading: '1. Split-Shipment Lifecycle & Bifurcated Adjustment Flow',
        paragraphs: [
          'Every loan progresses deterministically through seven typed states in ReadLoanDTO["status"]. Unshipped cancellations inspect remainingCapturableCents to execute voidLoan, while post-capture returns execute refundLoan:',
        ],
        sequenceFlow: [
          {
            stepNumber: 1,
            sourceActor: 'Checkout SPA',
            targetActor: 'POST /api/oms/authorize',
            message: 'checkoutToken -> transaction_id (100,000c)',
            detail: 'Transitions to AUTHORIZED_PENDING_SHIP (or VOIDED + 422 if total tampered).',
          },
          {
            stepNumber: 2,
            sourceActor: 'Austin Warehouse',
            targetActor: 'POST /api/oms/shipments/SHP-DAY1/capture',
            message: 'amountCents: 18,000c (explicit integer)',
            detail: 'Transitions to PARTIALLY_CAPTURED; remainingCapturableCents = 82,000c; sets T+120d refundExpiresAtIso.',
          },
          {
            stepNumber: 3,
            sourceActor: 'Shaper Bay OR Cancellation',
            targetActor: 'Capture (82,000c) OR Void Remainder (82,000c)',
            message: 'Bifurcated via remaining_capturable_amount',
            detail: 'Full dispatch reaches CAPTURED (100,000c); cancelling unshipped board emits PARTIAL_VOID (82,000c).',
          },
          {
            stepNumber: 4,
            sourceActor: 'Customer RMA Return',
            targetActor: 'POST /api/oms/adjustments (RETURN_CAPTURED)',
            message: 'amountCents: 18,000c (<= 120d window, no dispute)',
            detail: 'Transitions to REFUNDED (or PARTIALLY_VOIDED_AND_REFUNDED after prior partial void).',
          },
        ],
      },
      {
        id: 'state-transition-matrix',
        heading: '2. Deterministic Cent & Status Transition Table',
        paragraphs: [
          'At every point in the loan lifecycle, the conservation invariant holds: authorizedAmountCents === capturedAmountCents + voidedAmountCents + remainingCapturableCents.',
        ],
        table: {
          caption: 'ReadLoanDTO Status & Integer-Cent Conservation Matrix ($1,000.00 Order)',
          headers: ['Current Status', 'OMS Operation', 'Authorized', 'Captured', 'Voided', 'Refunded', 'Remaining', 'Next Status'],
          rows: [
            ['(New Token)', 'Authorize (Parity Match)', '100,000c', '0c', '0c', '0c', '100,000c', 'AUTHORIZED_PENDING_SHIP'],
            ['(New Token)', 'Authorize (Tamper +5,000c)', '105,000c', '0c', '105,000c', '0c', '0c', 'VOIDED (HTTP 422)'],
            ['AUTHORIZED_PENDING_SHIP', 'Capture Day-1 (18,000c)', '100,000c', '18,000c', '0c', '0c', '82,000c', 'PARTIALLY_CAPTURED'],
            ['PARTIALLY_CAPTURED', 'Capture Day-21 (82,000c)', '100,000c', '100,000c', '0c', '0c', '0c', 'CAPTURED'],
            ['PARTIALLY_CAPTURED', 'Cancel Unshipped (82,000c)', '100,000c', '18,000c', '82,000c', '0c', '0c', 'CAPTURED (PARTIAL_VOID logged)'],
            ['CAPTURED (after 82k void)', 'Refund Day-1 (18,000c)', '100,000c', '18,000c', '82,000c', '18,000c', '0c', 'PARTIALLY_VOIDED_AND_REFUNDED'],
            ['ANY_OPEN_STATE', 'Chargeback Opened', '100,000c', 'varies', 'varies', 'varies', 'locked', 'DISPUTE_FROZEN (HTTP 403)'],
          ],
        },
      },
      {
        id: 'idempotency-and-time-cliffs',
        heading: '3. 24-Hour Idempotency Matrix & 30d / 120d Time Cliffs',
        paragraphs: [
          'Mutations store a SHA-256 parameter fingerprint per scoped Idempotency-Key for 24 hours, alongside two non-negotiable financial time boundaries:',
        ],
        table: {
          caption: '24-Hour Idempotency-Key & Time-Cliff Enforcement Rules',
          headers: ['Condition / Window', 'HTTP Status', 'Error / Flag', 'Required OMS Recovery Action'],
          rows: [
            ['Identical retry of completed key (< 24h)', '200 OK', 'idempotentReplay: true', 'Consume cached DTO safely without re-emitting ledger entries.'],
            ['Concurrent duplicate while request active', '409 Conflict', 'IDEMPOTENCY_KEY_IN_FLIGHT', 'Exponential backoff with jitter; query GET /api/oms/reconcile/:loanId.'],
            ['Same key reused with mutated parameters', '403 Forbidden', 'IDEMPOTENCY_KEY_PARAMETER_MISMATCH', 'Halt pipeline and fix key generation scope (${orderId}:${shipmentId}).'],
            ['<= 7 days left on 30-day auth hold', '200 OK', 'watchdog.isNearCliffWarning: true', 'Expedite custom shaper capture or contact shopper prior to T+30d expiry.'],
            ['Refund requested > 120 days post-capture', '422 Unprocessable', 'REFUND_WINDOW_EXPIRED_120D', 'Settle customer credit off-system via store credit or ACH/check.'],
          ],
        },
      },
    ],
  },
  {
    slug: 'reference/secrets-and-env-matrix',
    slugSegments: ['reference', 'secrets-and-env-matrix'],
    href: '/docs/reference/secrets-and-env-matrix',
    title: 'Reference: Secrets, Environment Matrix & Dashboard Key Paths',
    quadrant: 'REFERENCE',
    readingTimeMinutes: 5,
    summary:
      'Standardized environment variable classification across Local, CI, and Vercel deployments, zero-key offline fallback rules, and exact Affirm/Stripe Dashboard navigation paths.',
    linkedScenarioIds: ['TC-01', 'TC-04', 'TC-07'],
    canonicalContractFile: 'ENV_AUDIT.md',
    sections: [
      {
        id: 'env-classification-table',
        heading: '1. Standardized Secrets & Environment Variable Matrix',
        paragraphs: [
          'src/lib/env.ts evaluates environment variables lazily inside request handlers. Public variables carry the NEXT_PUBLIC_ prefix and contain zero secrets; server-only credentials never enter client bundles or Merchant Storefront DOM nodes.',
        ],
        table: {
          caption: 'Environment Variable Scope, Classification & Offline Fallback Matrix',
          headers: ['Variable Name', 'Scope', 'Classification', 'Offline Fallback When Blank', 'Dashboard Retrieval Path'],
          rows: [
            [
              'NEXT_PUBLIC_APP_BASE_URL',
              'Local / CI / Vercel',
              'Public URL',
              'http://localhost:3000',
              'Deployment origin URL (Vercel Project Settings -> Domains).',
            ],
            [
              'NEXT_PUBLIC_AFFIRM_PUBLIC_KEY',
              'Local / CI / Vercel',
              'Public Key',
              'Activates HEADLESS_LOCAL_PREVIEW & LocalSimulatorAdapter',
              'Affirm Sandbox Portal -> Merchant Dashboard -> API Keys -> Public API Key.',
            ],
            [
              'NEXT_PUBLIC_AFFIRM_SCRIPT_URL',
              'Local / CI / Vercel',
              'Public CDN URL',
              'https://cdn1-sandbox.affirm.com/js/v2/affirm.js',
              'Sandbox: cdn1-sandbox.affirm.com | Prod: cdn1.affirm.com.',
            ],
            [
              'AFFIRM_PRIVATE_KEY',
              'Local / Vercel Server',
              'Server Secret (Never NEXT_PUBLIC_)',
              'hasAffirmSandboxKeys = false (LocalSimulatorAdapter)',
              'Affirm Sandbox Portal -> Merchant Dashboard -> API Keys -> Private API Key.',
            ],
            [
              'AFFIRM_API_BASE_URL',
              'Local / CI / Vercel Server',
              'Server Config',
              'https://sandbox.affirm.com',
              'Sandbox: https://sandbox.affirm.com | Prod: https://api.affirm.com.',
            ],
            [
              'AFFIRM_WEBHOOK_SECRET',
              'Local / Vercel Server',
              'Server Secret (Never NEXT_PUBLIC_)',
              'Uses deterministic whsec_local_affirm_simulator_v0_secret',
              'Affirm Sandbox Portal -> Merchant Dashboard -> Webhooks -> Signing Secret.',
            ],
            [
              'STRIPE_SECRET_KEY',
              'Local / Vercel Server',
              'Server Secret (Never NEXT_PUBLIC_)',
              'hasStripeTestKey = false (DETERMINISTIC_SPEC_SIMULATOR)',
              'Stripe Dashboard (Test Mode) -> Developers -> API keys -> Secret key (sk_test_...).',
            ],
          ],
        },
        callout: {
          tone: 'info',
          title: 'Automated Lexicon Protection',
          body: 'scripts/scan-lexicon.mjs fails npm run lint:boundaries if AFFIRM_PRIVATE_KEY, STRIPE_SECRET_KEY, or AFFIRM_WEBHOOK_SECRET ever appear inside src/features/checkout-spa/components/.',
        },
      },
    ],
  },
];

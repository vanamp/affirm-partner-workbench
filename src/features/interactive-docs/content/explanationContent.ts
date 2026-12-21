import type { InteractiveDocEntry } from './types';

export const EXPLANATION_DOCS: readonly InteractiveDocEntry[] = [
  {
    slug: 'explanation/headless-spa-affirm-js-lifecycle',
    slugSegments: ['explanation', 'headless-spa-affirm-js-lifecycle'],
    href: '/docs/explanation/headless-spa-affirm-js-lifecycle',
    title: 'Explanation: React 19 Headless SPA Hydration, affirm.js & PCI-DSS 4.0 CSP',
    quadrant: 'EXPLANATION',
    readingTimeMinutes: 8,
    summary:
      'Architectural deep-dive into coordinating React 19 virtual DOM hydration with affirm.js global mutation (affirm.ui.ready / affirm.ui.refresh), PCI-DSS 4.0 CSP rules, and pre-modal payload validation.',
    linkedScenarioIds: ['TC-02', 'TC-03'],
    canonicalContractFile: 'PROJECT_CONTEXT.md',
    sections: [
      {
        id: 'spa-hydration-sequence',
        heading: '1. Coordinating React 19 Hydration with Global affirm.js Mutation',
        paragraphs: [
          'In a headless Next.js 15 Single-Page Application, bag quantities, shipping addresses, and promotional codes mutate dynamically in client state without full document reloads. Because affirm.js scans DOM nodes asynchronously after script bootstrap, naive integrations either suffer React hydration mismatches or display stale monthly installment estimates after cart updates.',
          'useAffirmPromo isolates external SDK side effects strictly inside a post-hydration useEffect boundary:',
        ],
        sequenceFlow: [
          {
            stepNumber: 1,
            sourceActor: 'React 19 Client Tree',
            targetActor: 'MerchantStorefrontView',
            message: 'Initial deterministic render (100,000c)',
            detail: 'Renders pure integer-cent formatted installment preview with zero SSR/CSR DOM divergence.',
          },
          {
            stepNumber: 2,
            sourceActor: 'Shopper Action',
            targetActor: 'useAffirmPromo(totalCents)',
            message: 'Toggles +$60.00 EVA Tow Handle (106,000c)',
            detail: 'Triggers window.affirm.ui.ready(() => window.affirm.ui.refresh()) without reloading page.',
          },
          {
            stepNumber: 3,
            sourceActor: 'Checkout Submit',
            targetActor: 'validateAffirmPayload(payload)',
            message: '6-Rule Synchronous Pre-Modal Gate',
            detail: 'Blocks float cents, unsubtracted discounts, blank SKUs, or P.O. Box freight streets pre-modal.',
          },
          {
            stepNumber: 4,
            sourceActor: 'affirm.checkout.open',
            targetActor: 'POST /api/oms/authorize',
            message: 'onSuccess({ checkout_token }) -> transaction_id',
            detail: 'Server re-verifies authorized amount against expectedTotalCents and auto-voids on drift.',
          },
        ],
      },
      {
        id: 'pci-dss-4-csp-directives',
        heading: '2. PCI-DSS 4.0 Content Security Policy (CSP) Directives for Affirm.js',
        paragraphs: [
          'PCI-DSS 4.0 Requirements 6.4.3 and 11.6.1 mandate strict script inventorying and Content Security Policy enforcement on payment-initiating pages. Avoid wildcard script-src *; scope directives explicitly to Affirm Sandbox or Production origins:',
        ],
        codeBlock: {
          label: 'HTTP Response Header — Strict Affirm Direct CSP Baseline',
          language: 'text',
          code: [
            "Content-Security-Policy:",
            "  default-src 'self';",
            "  script-src 'self' https://cdn1-sandbox.affirm.com https://cdn1.affirm.com;",
            "  frame-src 'self' https://sandbox.affirm.com https://api.affirm.com https://www.affirm.com;",
            "  connect-src 'self' https://sandbox.affirm.com https://api.affirm.com;",
            "  img-src 'self' data: https://cdn-assets.affirm.com;",
          ].join('\n'),
        },
      },
      {
        id: 'live-payload-diff-playground',
        heading: '3. Interactive Payload Diff & Pre-Flight Rule Playground',
        paragraphs: [
          'Select any fault preset or edit the raw JSON payload directly to observe how validateAffirmPayload protects the Affirm modal boundary:',
        ],
        widget: 'PAYLOAD_DIFF_PLAYGROUND',
      },
    ],
  },
  {
    slug: 'explanation/direct-api-vs-orchestrators',
    slugSegments: ['explanation', 'direct-api-vs-orchestrators'],
    href: '/docs/explanation/direct-api-vs-orchestrators',
    title: 'Explanation: Affirm Direct API vs. Stripe Manual Capture, Shopify & VCN',
    quadrant: 'EXPLANATION',
    readingTimeMinutes: 6,
    summary:
      'Architectural decision matrix comparing Affirm Direct Transactions API against Stripe PaymentIntents manual capture, Shopify Shop Pay Installments, and Virtual Card Network (VCN).',
    linkedScenarioIds: ['TC-01', 'TC-04', 'TC-05'],
    canonicalContractFile: 'PROJECT_CONTEXT.md',
    sections: [
      {
        id: 'integration-modality-comparison',
        heading: '1. Why Multi-Shipment Retailers Require Affirm Direct API',
        paragraphs: [
          'Choosing an Affirm integration modality is fundamentally an Order Management System fulfillment topology decision. When an order ships in a single parcel within 7 days, an orchestrator wrapper can suffice. When an order spans multiple warehouses or combines in-stock accessories ($180.00 Day-1) with made-to-order goods ($820.00 Day-21), single-capture orchestrator locks break fulfillment accounting.',
        ],
        table: {
          caption: 'Enterprise Modality Comparison Matrix',
          headers: ['Capability', 'Affirm Direct API (/api/v1/transactions)', 'Stripe PaymentIntents (capture_method: manual)', 'Platform Native (Shopify Installments)', 'Virtual Card Network (VCN)'],
          rows: [
            [
              'Multiple Partial Captures per Auth',
              'Native (tracks remaining_capturable_amount across N shipments once MID enabled)',
              'Unsupported — first partial capture closes PaymentIntent and releases remaining hold',
              'Managed by platform fulfillment splits within platform OMS constraints',
              'Depends on card network multi-clearing rules & MCC auth window (often 7–14 days)',
            ],
            [
              'Authorization Window',
              'Up to 30 days standard (configurable for custom lead-time merchants)',
              'Constrained by orchestrator PaymentIntent manual capture window',
              'Platform-managed',
              'Constrained by card network issuer hold expiry (typically 7 days)',
            ],
            [
              'Bifurcated Partial Void vs. Refund',
              'Explicit /void (unshipped remainder) + /refund (captured tranches <= 120d)',
              'Single automatic release on first capture; refunds only thereafter',
              'Abstracted via Shopify Order Cancel / Refund workflows',
              'Standard card reversal vs. clearing refund rails',
            ],
            [
              'Line-Item & Promo SKU Telemetry',
              'Full SKU, item_url, fulfillment metadata & promotional APR eligibility',
              'Reduced payment_method_options metadata',
              'Native Shopify catalog sync',
              'Card-rail level L2/L3 data only',
            ],
          ],
        },
        callout: {
          tone: 'warn',
          title: 'Live Parity Probe Available in Workbench',
          body: 'Open the Partner SE Diagnostic Lab and run the Orchestrator Parity Lab tab (POST /api/parity/stripe-intent) to compare Day-1 ($180.00) + Day-21 ($820.00) execution side by side.',
        },
        relatedLinks: [
          { label: 'Test Split-Shipment Golden Path (TC-01)', href: '/?scenario=TC-01' },
          { label: 'Test Sandbox 409 Split-Capture MID Diagnostic (TC-04)', href: '/?scenario=TC-04' },
        ],
      },
    ],
  },
  {
    slug: 'explanation/product-feedback-rfc-and-ai-rubric',
    slugSegments: ['explanation', 'product-feedback-rfc-and-ai-rubric'],
    href: '/docs/explanation/product-feedback-rfc-and-ai-rubric',
    title: 'Executive Review: Product Feedback RFC & 6-Point AI Code Audit Rubric',
    quadrant: 'EXPLANATION',
    readingTimeMinutes: 7,
    summary:
      'Interactive executive summary of docs/PRODUCT_FEEDBACK_RFC.md (RFC-01..RFC-03) and docs/AI_CODE_AUDIT_RUBRIC.md for Partner Engineering leadership and SE PR audits.',
    linkedScenarioIds: ['TC-02', 'TC-03', 'TC-04', 'TC-05', 'TC-06', 'TC-07'],
    canonicalContractFile: 'docs/PRODUCT_FEEDBACK_RFC.md',
    sections: [
      {
        id: 'product-rfc-findings',
        heading: '1. Product Feedback RFC (RFC-01 through RFC-03)',
        paragraphs: [
          'Synthesized from building and stress-testing affirm-partner-workbench, these three product enhancements directly target top Partner Engineering ticket drivers and Proof-of-Concept delays:',
        ],
        table: {
          caption: 'Affirm Direct API & Sandbox DX Product Recommendations (docs/PRODUCT_FEEDBACK_RFC.md)',
          headers: ['RFC ID', 'Observed Developer Friction', 'Business / SE Impact', 'Concrete Product Recommendation'],
          rows: [
            [
              'RFC-01',
              'Fresh self-serve sandbox MIDs reject partial capture with 409 capture_not_equal_to_auth.',
              '1–3 business day Merchant Ops ticket delay during split-shipment PoCs.',
              'Add self-serve Sandbox Dashboard Split-Capture toggle + structured merchant_capability_required in 409 JSON.',
            ],
            [
              'RFC-02',
              'Checkout total checks do not reconcile discounts[], permitting silent promo cent drift.',
              'Over-authorized loans or post-auth voids during seasonal promo launches; >60% LLM codegen error rate.',
              'Emit structured pre-auth discount reconciliation warning header and optional Sandbox strict_discount_math flag.',
            ],
            [
              'RFC-03',
              'Omitted/undefined amount on /capture or /refund defaults to 100% full mutation.',
              'Premature capture of unshipped backorders or accidental 100% refund on partial returns.',
              'Introduce opt-in require_explicit_amount: true MID safety flag or X-Affirm-Require-Explicit-Amount header.',
            ],
          ],
        },
      },
      {
        id: 'six-point-ai-audit-rubric',
        heading: '2. Six-Point Financial & AI-Generated Integration Audit Rubric',
        paragraphs: [
          'Sales Engineers use docs/AI_CODE_AUDIT_RUBRIC.md to audit merchant and LLM-authored payment pull requests prior to production go-live. Every PR must pass all six deterministic gates:',
        ],
        table: {
          caption: '6-Point SE Financial Code Review Gate (docs/AI_CODE_AUDIT_RUBRIC.md)',
          headers: ['Gate', 'Mandatory Invariant', 'Fail-Closed Guardrail / HTTP Code', 'Live Drill'],
          rows: [
            ['1. Cent & Promo Math', 'Math.round(dollars * 100) & total subtracts sum(discounts)', 'TOTAL_DISCOUNT_MATH_MISMATCH', '/?scenario=TC-02'],
            ['2. Post-Auth Parity', 'checkout_token -> transaction_id + server total match or auto-void', '422 POST_AUTH_AMOUNT_MISMATCH_VOIDED', '/?scenario=TC-03'],
            ['3. Explicit Partial Amt', 'Reject null/undefined amountCents before JSON serialization', '400 EXPLICIT_AMOUNT_REQUIRED', '/?scenario=TC-04'],
            ['4. Bifurcated Routing', 'remaining_capturable_amount -> voidLoan vs refundLoan (<= 120d)', '422 REFUND_WINDOW_EXPIRED_120D / 403 Dispute', '/?scenario=TC-05'],
            ['5. 24h Idempotency', 'Entity-scoped Idempotency-Key with 200/409/403 state handling', '409 IN_FLIGHT / 403 PARAMETER_MISMATCH', '/?scenario=TC-07'],
            ['6. v0 HMAC & Cliff', 'Raw-body SHA-512 crypto.timingSafeEqual (<= 300s) + T-7d alert', '401 INVALID_WEBHOOK_SIGNATURE', '/?scenario=TC-06'],
          ],
        },
        relatedLinks: [
          { label: 'Launch TC-02 Discount Drift Drill', href: '/?scenario=TC-02' },
          { label: 'Launch TC-04 Explicit Capture Amount Drill', href: '/?scenario=TC-04' },
          { label: 'Launch TC-07 Idempotency & Webhook HMAC Drill', href: '/?scenario=TC-07' },
        ],
      },
    ],
  },
];

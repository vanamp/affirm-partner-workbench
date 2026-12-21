import type { InteractiveDocEntry } from './types';

export const HOW_TO_DOCS: readonly InteractiveDocEntry[] = [
  {
    slug: 'how-to/se-devtools-fault-drills',
    slugSegments: ['how-to', 'se-devtools-fault-drills'],
    href: '/docs/how-to/se-devtools-fault-drills',
    title: 'How-To: Run Sales Engineering Chrome DevTools Break-Fix Drills',
    quadrant: 'HOW_TO_GUIDE',
    readingTimeMinutes: 7,
    summary:
      'Step-by-step Sales Engineering coach playbook for leading live technical discovery and break-fix drills across TC-01 through TC-07 with Chrome DevTools.',
    linkedScenarioIds: ['TC-01', 'TC-02', 'TC-03', 'TC-04', 'TC-05', 'TC-06', 'TC-07'],
    canonicalContractFile: 'OMS_STATE_MACHINE.md',
    sections: [
      {
        id: 'devtools-prep',
        heading: '1. Coaching Setup & Chrome DevTools Network Filter',
        paragraphs: [
          'Before starting a partner technical workshop or internal SE mock review, open Chrome DevTools (F12 -> Network -> Fetch/XHR) alongside the Partner SE Diagnostic Lab. Every button in the OMS Console fires a real HTTP request to Next.js 15 Node.js route handlers—no client-side mocked responses are used.',
        ],
        bullets: [
          'Filter Network requests by /api/ to isolate authorize, capture, adjustments, reconcile, parity, and webhooks calls.',
          'Keep the DevTools Telemetry & Redacted Auth Header Inspector visible on the right column to verify Idempotency-Key propagation and Basic Auth secret redaction.',
          'Use the ?scenario=TC-0X URL query bar to bookmark or paste exact failure states into technical review notes.',
        ],
      },
      {
        id: 'drill-execution-script',
        heading: '2. Seven-Scenario SE Live Demonstration Script',
        paragraphs: [
          'Walk merchant architects through the seven deterministic drills in sequence to prove both Golden Path split settlement and fail-closed guardrail recovery:',
        ],
        table: {
          caption: 'Partner SE Live Drill Playbook (TC-01..TC-07)',
          headers: ['Scenario', 'Fault Switch / Trigger', 'Expected HTTP / Guardrail Code', 'Key Coaching Point'],
          rows: [
            [
              'TC-01',
              'All chaos switches OFF',
              '200 OK -> PARTIALLY_CAPTURED -> CAPTURED',
              'Day-1 $180.00 capture leaves $820.00 remainingCapturableCents intact for Day-21 custom board dispatch.',
            ],
            [
              'TC-02',
              'Switch 1 (Omit Discount Math) or P.O. Box Street',
              'Pre-Flight Block (TOTAL_DISCOUNT_MATH_MISMATCH / PO_BOX_SHIPPING_PROHIBITED)',
              'Catch cent drift and freight P.O. Box restrictions before launching affirm.checkout.open().',
            ],
            [
              'TC-03',
              'Switch 2 (Post-Auth Total Tamper)',
              '422 POST_AUTH_AMOUNT_MISMATCH_VOIDED',
              'Never strand a shopper credit hold: mismatch triggers an immediate compensating voidLoan.',
            ],
            [
              'TC-04',
              'Switch 3 (Nullish Capture Amt) / 409 MID Lock',
              '400 EXPLICIT_AMOUNT_REQUIRED / 409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT',
              'Prevent JSON.stringify(undefined) from silently capturing 100% of an unshipped backorder.',
            ],
            [
              'TC-05',
              'Capture Day-1 -> Cancel Board -> Return Day-1',
              '200 OK -> PARTIALLY_VOIDED_AND_REFUNDED',
              'Bifurcate via remaining_capturable_amount: void uncaptured balance, refund settled tranches.',
            ],
            [
              'TC-06',
              'Switch 4 (T+121d Cliff) & Switch 5 (Dispute Freeze)',
              '422 REFUND_WINDOW_EXPIRED_120D / 403 DISPUTE_FREEZE_ACTIVE',
              'Route >120d returns to store credit/ACH and freeze OMS mutations while chargebacks are open.',
            ],
            [
              'TC-07',
              'Probe Idempotency Drift & Tampered Webhook',
              '403 IDEMPOTENCY_KEY_PARAMETER_MISMATCH / 401 INVALID_WEBHOOK_SIGNATURE',
              'Scope Idempotency-Key per shipment tranche and verify raw-body v0 HMAC-SHA512 via timingSafeEqual.',
            ],
          ],
        },
      },
      {
        id: 'interactive-drill-launcher',
        heading: '3. Launch Any Scenario Directly in the Workbench',
        paragraphs: [
          'Click any card below to navigate directly to /?scenario=TC-0X and hydrate the corresponding persona, order ID, and chaos switches:',
        ],
        widget: 'SCENARIO_LAUNCHER',
      },
    ],
  },
  {
    slug: 'how-to/adding-a-gateway-adapter',
    slugSegments: ['how-to', 'adding-a-gateway-adapter'],
    href: '/docs/how-to/adding-a-gateway-adapter',
    title: 'How-To: Add a New PaymentProviderAdapter in Under 30 Minutes',
    quadrant: 'HOW_TO_GUIDE',
    readingTimeMinutes: 6,
    summary:
      'Step-by-step Feature-First DDD extension recipe implementing a new gateway strategy behind PaymentProviderAdapter with zero edits to Next.js route handlers.',
    linkedScenarioIds: ['TC-01', 'TC-03', 'TC-04'],
    canonicalContractFile: 'PROJECT_CONTEXT.md',
    sections: [
      {
        id: 'strategy-boundary-contract',
        heading: '1. Implement the PaymentProviderAdapter Interface',
        paragraphs: [
          'All OMS route controllers (authorize, capture, adjustments, reconcile) depend exclusively on omsLedger.service.ts and the PaymentProviderAdapter interface in src/features/oms-ledger/adapters/types.ts.',
          'To add an enterprise orchestrator or regional gateway adapter (for example, AdyenAffirmAdapter), create a class inside src/features/oms-ledger/adapters/ implementing the five canonical methods without instantiating any SDK at module top-level scope:',
        ],
        codeBlock: {
          label: 'src/features/oms-ledger/adapters/adyenAffirm.adapter.ts (Extension Pattern)',
          language: 'typescript',
          code: [
            "import { getServerEnv } from '../../../lib/env';",
            "import { assertExplicitPositiveAmountCents, verifyPostAuthAmountParity } from '../services/omsGuardrails.service';",
            "import type { AdapterResult, AuthorizedLoanDTO, AuthorizeLoanInput, CaptureShipmentInput, PaymentProviderAdapter, ReadLoanDTO, TransactionEventDTO } from './types';",
            '',
            'export class AdyenAffirmAdapter implements PaymentProviderAdapter {',
            "  public readonly adapterMode = 'LIVE_AFFIRM_SANDBOX' as const;",
            '',
            '  public async authorize(input: AuthorizeLoanInput): Promise<AdapterResult<AuthorizedLoanDTO>> {',
            '    const env = getServerEnv(); // Read credentials lazily inside handler call',
            '    // Map checkoutToken -> provider reference & enforce verifyPostAuthAmountParity(...)',
            "    throw new Error(`Configure endpoint ${env.affirmApiBaseUrl} for ${input.orderId}`);",
            '  }',
            '  // Implement capture(), voidLoan(), refundLoan(), readLoanWithEvents() returning AdapterResult<T>',
            '}',
          ].join('\n'),
        },
      },
      {
        id: 'lazy-resolver-registration',
        heading: '2. Register Handler-Scoped Selection in resolveAdapter.ts',
        paragraphs: [
          'Update resolveAffirmAdapter() inside src/features/oms-ledger/adapters/resolveAdapter.ts so the new adapter is chosen only when its server-only credentials are present in getServerEnv(), preserving automatic zero-key fallback to LocalSimulatorAdapter:',
        ],
        bullets: [
          'Never call new AdyenAffirmAdapter() at module top-level scope—scripts/verify-guardrails.mjs parses TypeScript AST statements and fails CI on eager top-level adapter instantiation.',
          'Reuse assertExplicitPositiveAmountCents and planBifurcatedAdjustment from omsGuardrails.service.ts rather than writing gateway-specific cent checks.',
          'Run npm run typecheck && npm run lint:boundaries && npm test to validate Thin Controller and Public Barrel compliance.',
        ],
        relatedLinks: [
          { label: 'Review OMS HTTP & DTO Reference', href: '/docs/reference/api-contracts' },
          { label: 'Inspect State Machine Transitions', href: '/docs/reference/oms-state-machine' },
        ],
      },
    ],
  },
];

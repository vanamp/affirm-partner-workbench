import type { InteractiveDocEntry } from './types';

export const TUTORIALS_DOCS: readonly InteractiveDocEntry[] = [
  {
    slug: '01-five-minute-cold-start',
    slugSegments: [],
    href: '/docs',
    title: '5-Minute Cold-Start & Split-Shipment System Context',
    quadrant: 'TUTORIAL',
    readingTimeMinutes: 5,
    summary:
      'Zero-key bootstrap guide, live runtime capability check, and interactive walkthrough of the $1,000.00 (100,000c) 2-tranche watersports order ($180.00 Day-1 Rope/Vest + $820.00 Day-21 Custom Carbon Wakesurf Board).',
    linkedScenarioIds: ['TC-01', 'TC-02', 'TC-04', 'TC-07'],
    canonicalContractFile: 'LOCAL_SETUP.md',
    topWidgets: ['COLD_START_HEALTH_BANNER'],
    sections: [
      {
        id: 'three-command-bootstrap',
        heading: '1. Three-Command Zero-Key Bootstrap',
        paragraphs: [
          'The Affirm Partner Workbench is engineered for instant offline evaluation on Windows PowerShell, macOS, and Linux CI. You do not need live Affirm Sandbox keys or Stripe test credentials to execute any of the seven financial state-machine scenarios.',
          'When .env.local private keys are empty, resolveAffirmAdapter() automatically routes all server mutations through LocalSimulatorAdapter with full 24-hour idempotency, post-auth amount verification, 120-day refund cutoff enforcement, and timing-safe v0 HMAC-SHA512 webhook verification.',
        ],
        codeBlock: {
          label: 'Terminal — Cross-Platform Cold Start',
          language: 'bash',
          code: ['npm run setup', 'npm test', 'npm run dev'].join('\n'),
        },
        callout: {
          tone: 'ok',
          title: 'Zero-Splash Developer Entry',
          body: 'Landing on /docs drops you directly into executable live telemetry, payload schema validation, signed webhook cURL generation, and one-click Workbench scenario hydration.',
        },
      },
      {
        id: 'watersports-split-order-walkthrough',
        heading: '2. Canonical $1,000.00 (100,000c) Split-Shipment Order Model',
        paragraphs: [
          'Standard payment orchestrator manual holds lock merchants into a single partial capture and immediately release the remaining authorization. Multi-warehouse retailers and custom-built equipment brands require Affirm Direct Transactions API (/api/v1/transactions) so each physical shipment settles independently as it leaves the dock.',
          'Every financial drill in this workbench operates on Pacific Wake & Surf Co. Order ORD-WAKE-1000:',
        ],
        table: {
          caption: 'Integer-Cent Fulfillment Schedule (ORD-WAKE-1000)',
          headers: ['Line / Tranche', 'SKU / Code', 'Gross Cents', 'Promo Delta', 'Net Settlement Cents', 'OMS Trigger'],
          rows: [
            [
              'Shipment 1 (Day-1 Austin Warehouse)',
              'SKU-WAKE-ROPE-VEST-DAY1 + BUNDLE_RIGGING_20',
              '20,000c ($200.00)',
              '-2,000c (-$20.00)',
              '18,000c ($180.00)',
              'POST /api/oms/shipments/SHP-DAY1-ROPE/capture',
            ],
            [
              'Shipment 2 (Day-21 Custom Shaper Bay)',
              'SKU-CARBON-BOARD-DAY21',
              '82,000c ($820.00)',
              '0c ($0.00)',
              '82,000c ($820.00)',
              'POST /api/oms/shipments/SHP-DAY21-BOARD/capture',
            ],
            [
              'Authorized Loan Ceiling',
              'ORD-WAKE-1000 (USD)',
              '102,000c ($1,020.00)',
              '-2,000c (-$20.00)',
              '100,000c ($1,000.00)',
              'POST /api/oms/authorize (transaction_id)',
            ],
          ],
        },
        relatedLinks: [
          { label: 'Launch TC-01 Golden Split-Ship in Workbench', href: '/?scenario=TC-01' },
          { label: 'Open Dual-Persona Workbench Root', href: '/' },
        ],
      },
      {
        id: 'cold-start-payload-sandbox',
        heading: '3. Interactive Pre-Flight Checkout Payload Validator',
        paragraphs: [
          'Test Layer 1 pre-modal checkout guardrails live in your browser using the exact validateAffirmPayload engine imported from the checkout-spa public barrel. Inject unsubtracted WAKE50 promo drift, blank SKUs, P.O. Box freight addresses, or floating-point cents to inspect real-time violations.',
        ],
        widget: 'PAYLOAD_DIFF_PLAYGROUND',
      },
      {
        id: 'cold-start-webhook-signer',
        heading: '4. Live Web Crypto v0 HMAC-SHA512 Webhook cURL Builder',
        paragraphs: [
          'Generate an authentic X-Affirm-Signature header (t=<unix_ts>,v0=<hex_hmac_sha512>) in-browser via Web Crypto SHA-512 and copy a ready-to-run curl command targeting POST /api/webhooks/affirm.',
        ],
        widget: 'WEBHOOK_CURL_GENERATOR',
      },
      {
        id: 'cold-start-scenario-launcher',
        heading: '5. One-Click Break-Fix Scenario Hydration (TC-01 through TC-07)',
        paragraphs: [
          'Select any canonical test case below to deep-link straight into the Partner SE Diagnostic Lab with the corresponding chaos switches pre-armed via ?scenario=TC-0X.',
        ],
        widget: 'SCENARIO_LAUNCHER',
      },
    ],
  },
];

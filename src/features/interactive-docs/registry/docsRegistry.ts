export type DiataxisQuadrant = 'TUTORIAL' | 'HOW_TO_GUIDE' | 'REFERENCE' | 'EXPLANATION';

export interface InteractiveDocEntry {
  readonly slug: string;
  readonly title: string;
  readonly quadrant: DiataxisQuadrant;
  readonly summary: string;
  readonly linkedScenarioIds: readonly string[];
  readonly canonicalContractFile: string;
}

export const INTERACTIVE_DOCS_REGISTRY: readonly InteractiveDocEntry[] = [
  {
    slug: 'split-shipment-golden-path',
    title: 'Walkthrough: $1,000.00 Multi-Tranche Split Capture Lifecycle',
    quadrant: 'TUTORIAL',
    summary:
      'Step-by-step guide authorizing a $1,000.00 watersports cart and settling Day-1 ($180.00) and Day-21 ($820.00) fulfillment tranches.',
    linkedScenarioIds: ['TC-01', 'TC-02'],
    canonicalContractFile: 'OMS_STATE_MACHINE.md',
  },
  {
    slug: 'bifurcated-cancellations-and-returns',
    title: 'How-To: Route Unshipped Cancellations vs. Post-Capture Returns',
    quadrant: 'HOW_TO_GUIDE',
    summary:
      'Operational playbook inspecting remaining_capturable_amount to route unshipped cancellations to voidLoan and captured returns to refundLoan within 120 days.',
    linkedScenarioIds: ['TC-04', 'TC-05', 'TC-06'],
    canonicalContractFile: 'OMS_STATE_MACHINE.md',
  },
  {
    slug: 'oms-http-and-webhook-contracts',
    title: 'Reference: OMS HTTP Endpoints, Idempotency-Key & v0 HMAC-SHA512 Webhooks',
    quadrant: 'REFERENCE',
    summary:
      'Complete schema reference for /api/oms/*, 24-hour idempotency replay/conflict semantics, and timing-safe X-Affirm-Signature verification.',
    linkedScenarioIds: ['TC-03', 'TC-07'],
    canonicalContractFile: 'API_CONTRACTS.md',
  },
  {
    slug: 'direct-api-vs-stripe-manual-capture',
    title: 'Architecture: Affirm Direct API vs. Payment Orchestrator Manual Capture',
    quadrant: 'EXPLANATION',
    summary:
      'Explains why multi-warehouse merchants require Affirm Direct /api/v1/transactions instead of single-capture Stripe manual PaymentIntents.',
    linkedScenarioIds: ['TC-01', 'TC-04'],
    canonicalContractFile: 'PROJECT_CONTEXT.md',
  },
];

export function listInteractiveDocsByQuadrant(
  quadrant?: DiataxisQuadrant
): readonly InteractiveDocEntry[] {
  if (!quadrant) {
    return INTERACTIVE_DOCS_REGISTRY;
  }
  return INTERACTIVE_DOCS_REGISTRY.filter((entry) => entry.quadrant === quadrant);
}

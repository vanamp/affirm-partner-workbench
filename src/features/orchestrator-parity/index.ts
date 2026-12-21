export {
  StripeParityRequestSchema,
  evaluateStripeAffirmParity,
  type OrchestratorParityReport,
  type StripeParityRequest,
} from './adapters/stripeParity.adapter';

export {
  ShopifyInstallmentsSpecAdapter,
  evaluateShopifyAffirmParity,
  type ShopifyParityComparison,
  type ShopifyParityEvaluationResult,
} from './adapters/shopifyParity.adapter';

export { OrchestratorParityTab } from './components/OrchestratorParityTab';

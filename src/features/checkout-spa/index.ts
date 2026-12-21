export {
  AffirmAddressSchema,
  AffirmCheckoutPayloadSchema,
  AffirmContactSchema,
  AffirmDiscountSchema,
  AffirmLineItemSchema,
  AffirmMerchantSchema,
  SafeCentIntegerSchema,
  buildCanonicalWatersportsCheckoutPayload,
  type AffirmCheckoutPayload,
  type AffirmDiscount,
  type AffirmLineItem,
  type BuildWatersportsPayloadOptions,
} from './schemas/checkout.schema';

export {
  validateAffirmPayload,
  type CheckoutValidationResult,
  type CheckoutValidationRuleCode,
  type CheckoutValidationViolation,
} from './services/validateAffirmPayload';

export { useAffirmPromo, type AffirmPromoLifecycleState } from './hooks/useAffirmPromo';

export {
  MerchantStorefrontView,
  type MerchantStorefrontViewProps,
  type StorefrontOrderConfirmation,
} from './components/MerchantStorefrontView';

export type {
  AdapterError,
  AdapterMode,
  AdapterResult,
  AuthorizedLoanDTO,
  AuthorizeLoanInput,
  CaptureShipmentInput,
  OmsErrorCode,
  PaymentProviderAdapter,
  ReadLoanDTO,
  TransactionEventDTO,
} from './adapters/types';

export { AffirmDirectAdapter } from './adapters/affirmDirect.adapter';
export {
  LocalSimulatorAdapter,
  configureSimulatedLoanChaosFlags,
  resetLocalSimulatorState,
  seedSimulatedInFlightIdempotencyLock,
  type SimulatedLoanChaosFlags,
} from './adapters/localSimulator.adapter';
export { resolveAffirmAdapter } from './adapters/resolveAdapter';

export {
  AdjustmentIntentSchema,
  AuthorizeOrderRequestSchema,
  CaptureShipmentRequestSchema,
  LoanAdjustmentRequestSchema,
  type AdjustmentIntent,
  type AuthorizeOrderRequest,
  type CaptureShipmentRequest,
  type LoanAdjustmentRequest,
} from './schemas/oms.schema';

export {
  AUTH_CLIFF_WARNING_THRESHOLD_DAYS,
  AUTH_EXPIRATION_DAYS,
  REFUND_CUTOFF_DAYS,
  assertExplicitPositiveAmountCents,
  evaluateAuthExpirationWatchdog,
  evaluateCaptureGuardrails,
  planBifurcatedAdjustment,
  verifyPostAuthAmountParity,
  type AuthWatchdogTelemetry,
  type BifurcatedAdjustmentPlan,
  type CaptureGuardrailOptions,
  type GuardrailCheck,
} from './services/omsGuardrails.service';

export {
  DEFAULT_WEBHOOK_REPLAY_TOLERANCE_SECONDS,
  LOCAL_SIMULATOR_WEBHOOK_SECRET,
  signAffirmWebhookPayload,
  verifyAffirmWebhookSignature,
  type WebhookVerificationFailure,
  type WebhookVerificationResult,
  type WebhookVerificationSuccess,
} from './services/webhookSignature.service';

export {
  executeAuthorizeOrder,
  executeCaptureShipment,
  executeLoanAdjustment,
  executeReconcileLoan,
  executeWebhookIngestion,
  getSystemHealthSnapshot,
  type HttpServiceEnvelope,
  type SystemHealthSnapshot,
} from './services/omsLedger.service';

export {
  formatPublicKeyFingerprint,
  runSandboxSmokeProbe,
  type AffirmSmokeProbeOutcome,
  type AffirmSmokeProbeStatus,
  type RunSandboxSmokeProbeOptions,
  type SandboxSmokeProbeReport,
  type StripeSmokeProbeOutcome,
  type StripeSmokeProbeStatus,
} from './services/sandboxSmokeProbe.service';

export {
  OmsLedgerConsole,
  type OmsChaosSwitchesView,
  type OmsLedgerConsoleProps,
  type OmsTelemetryRecord,
} from './components/OmsLedgerConsole';

import { getServerEnv } from '../../../lib/env';
import { AffirmDirectAdapter } from './affirmDirect.adapter';
import { LocalSimulatorAdapter } from './localSimulator.adapter';
import type { PaymentProviderAdapter } from './types';

/**
 * Lazy handler-scoped strategy resolver.
 * Never called at module top-level scope; selects `AffirmDirectAdapter` only when
 * `NEXT_PUBLIC_AFFIRM_PUBLIC_KEY` and `AFFIRM_PRIVATE_KEY` are both present, and
 * falls back automatically to `LocalSimulatorAdapter` on zero-key cold starts.
 */
export function resolveAffirmAdapter(): PaymentProviderAdapter {
  const env = getServerEnv();
  if (env.hasAffirmSandboxKeys) {
    return new AffirmDirectAdapter();
  }
  return new LocalSimulatorAdapter();
}

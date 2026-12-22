import { getServerEnv } from '../../../lib/env';

export type AffirmSmokeProbeStatus =
  | 'OFFLINE_SIMULATOR_READY'
  | 'LIVE_AUTH_VERIFIED'
  | 'LIVE_AUTH_REJECTED'
  | 'UPSTREAM_UNREACHABLE';

export type StripeSmokeProbeStatus =
  | 'OFFLINE_SPEC_FALLBACK'
  | 'LIVE_STRIPE_TEST_VERIFIED'
  | 'LIVE_STRIPE_AUTH_REJECTED'
  | 'UPSTREAM_UNREACHABLE';

export interface AffirmSmokeProbeOutcome {
  readonly status: AffirmSmokeProbeStatus;
  readonly publicKeyFingerprint: string;
  readonly privateKeyState: 'CONFIGURED_REDACTED' | 'NOT_CONFIGURED';
  readonly apiBaseUrl: string;
  readonly latencyMs: number;
  readonly upstreamHttpStatus?: number;
  readonly message: string;
  readonly remediation?: string;
}

export interface StripeSmokeProbeOutcome {
  readonly status: StripeSmokeProbeStatus;
  readonly keyFingerprint: 'sk_test_...REDACTED' | 'NOT_CONFIGURED';
  readonly secretKeyState: 'CONFIGURED_REDACTED' | 'NOT_CONFIGURED';
  readonly latencyMs: number;
  readonly upstreamHttpStatus?: number;
  readonly message: string;
  readonly remediation?: string;
}

export interface SandboxSmokeProbeReport {
  readonly ok: boolean;
  readonly checkedAtIso: string;
  readonly timestampIso: string;
  readonly adapterMode: 'LIVE_AFFIRM_SANDBOX' | 'LOCAL_DETERMINISTIC_SIMULATOR';
  readonly affirmProbe: AffirmSmokeProbeOutcome;
  readonly stripeProbe: StripeSmokeProbeOutcome;
}

export interface RunSandboxSmokeProbeOptions {
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
}

const PROBE_TRANSACTION_ID = 'probe-nonexistent-smoke-check';
const DEFAULT_PROBE_TIMEOUT_MS = 5_000;

/**
 * Produces a non-sensitive public key fingerprint (`pub_...last4` or `NOT_CONFIGURED`).
 * Never feed private keys into any output field; private keys are reported strictly as
 * `CONFIGURED_REDACTED` or `NOT_CONFIGURED`.
 */
export function formatPublicKeyFingerprint(publicKey: string): string {
  const trimmed = publicKey.trim();
  if (!trimmed) {
    return 'NOT_CONFIGURED';
  }
  if (trimmed.length <= 4) {
    return 'pub_...****';
  }
  return `pub_...${trimmed.slice(-4)}`;
}

async function probeAffirmSandbox(
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<AffirmSmokeProbeOutcome> {
  const env = getServerEnv();
  const publicKeyFingerprint = formatPublicKeyFingerprint(env.affirmPublicKey);
  const privateKeyState = env.affirmPrivateKey ? 'CONFIGURED_REDACTED' : 'NOT_CONFIGURED';

  if (!env.hasAffirmSandboxKeys) {
    return {
      status: 'OFFLINE_SIMULATOR_READY',
      publicKeyFingerprint,
      privateKeyState,
      apiBaseUrl: env.affirmApiBaseUrl,
      latencyMs: 0,
      message:
        'Zero-key cold-start mode active; LocalSimulatorAdapter serves TC-01..TC-07 with zero outbound network calls.',
      remediation:
        'To test live Affirm Sandbox credentials, set NEXT_PUBLIC_AFFIRM_PUBLIC_KEY and AFFIRM_PRIVATE_KEY in .env.local and re-run this probe.',
    };
  }

  const basicAuth = Buffer.from(
    `${env.affirmPublicKey}:${env.affirmPrivateKey}`,
    'utf8'
  ).toString('base64');
  const probeUrl = `${env.affirmApiBaseUrl}/api/v1/transactions/${PROBE_TRANSACTION_ID}`;
  const startedAt = Date.now();

  try {
    const response = await fetchFn(probeUrl, {
      method: 'GET',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Math.max(0, Date.now() - startedAt);

    // HTTP 404 or 400 on a synthetic transaction ID proves Basic Auth succeeded without mutating state
    if (response.status === 404 || response.status === 400 || response.status === 200) {
      return {
        status: 'LIVE_AUTH_VERIFIED',
        publicKeyFingerprint,
        privateKeyState,
        apiBaseUrl: env.affirmApiBaseUrl,
        latencyMs,
        upstreamHttpStatus: response.status,
        message: `Affirm Sandbox Basic Auth verified via non-mutating read probe (HTTP ${response.status} in ${latencyMs}ms).`,
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        status: 'LIVE_AUTH_REJECTED',
        publicKeyFingerprint,
        privateKeyState,
        apiBaseUrl: env.affirmApiBaseUrl,
        latencyMs,
        upstreamHttpStatus: response.status,
        message: `Affirm Sandbox rejected Basic Auth credentials (HTTP ${response.status}).`,
        remediation:
          'Verify NEXT_PUBLIC_AFFIRM_PUBLIC_KEY and AFFIRM_PRIVATE_KEY in Affirm Sandbox Merchant Dashboard -> API Keys, and confirm AFFIRM_API_BASE_URL targets https://sandbox.affirm.com.',
      };
    }

    return {
      status: 'UPSTREAM_UNREACHABLE',
      publicKeyFingerprint,
      privateKeyState,
      apiBaseUrl: env.affirmApiBaseUrl,
      latencyMs,
      upstreamHttpStatus: response.status,
      message: `Affirm Sandbox returned unexpected HTTP ${response.status} during smoke probe.`,
    };
  } catch {
    const latencyMs = Math.max(0, Date.now() - startedAt);
    return {
      status: 'UPSTREAM_UNREACHABLE',
      publicKeyFingerprint,
      privateKeyState,
      apiBaseUrl: env.affirmApiBaseUrl,
      latencyMs,
      message: `Affirm Sandbox endpoint (${env.affirmApiBaseUrl}) was unreachable or timed out after ${timeoutMs}ms.`,
      remediation:
        'Check outbound network connectivity to https://sandbox.affirm.com or clear sandbox keys in .env.local to use LocalSimulatorAdapter.',
    };
  }
}

async function probeStripeTestMode(
  fetchFn: typeof fetch,
  timeoutMs: number
): Promise<StripeSmokeProbeOutcome> {
  const env = getServerEnv();
  if (!env.hasStripeTestKey) {
    return {
      status: 'OFFLINE_SPEC_FALLBACK',
      keyFingerprint: 'NOT_CONFIGURED',
      secretKeyState: 'NOT_CONFIGURED',
      latencyMs: 0,
      message:
        'STRIPE_SECRET_KEY not configured; Orchestrator Parity Lab uses deterministic single-capture spec fallback.',
      remediation:
        'Optional: add STRIPE_SECRET_KEY (sk_test_...) in .env.local to verify live Stripe Test Mode read connectivity.',
    };
  }

  const startedAt = Date.now();
  try {
    const response = await fetchFn('https://api.stripe.com/v1/payment_intents?limit=1', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${env.stripeSecretKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Math.max(0, Date.now() - startedAt);

    if (response.status === 200) {
      return {
        status: 'LIVE_STRIPE_TEST_VERIFIED',
        keyFingerprint: 'sk_test_...REDACTED',
        secretKeyState: 'CONFIGURED_REDACTED',
        latencyMs,
        upstreamHttpStatus: 200,
        message: `Stripe Test API read probe verified (HTTP 200 in ${latencyMs}ms).`,
      };
    }

    if (response.status === 401 || response.status === 403) {
      return {
        status: 'LIVE_STRIPE_AUTH_REJECTED',
        keyFingerprint: 'sk_test_...REDACTED',
        secretKeyState: 'CONFIGURED_REDACTED',
        latencyMs,
        upstreamHttpStatus: response.status,
        message: `Stripe API rejected STRIPE_SECRET_KEY (HTTP ${response.status}).`,
        remediation:
          'Copy a valid sk_test_... key from Stripe Dashboard (Test Mode) -> Developers -> API keys.',
      };
    }

    return {
      status: 'UPSTREAM_UNREACHABLE',
      keyFingerprint: 'sk_test_...REDACTED',
      secretKeyState: 'CONFIGURED_REDACTED',
      latencyMs,
      upstreamHttpStatus: response.status,
      message: `Stripe API returned unexpected HTTP ${response.status} during smoke probe.`,
    };
  } catch {
    const latencyMs = Math.max(0, Date.now() - startedAt);
    return {
      status: 'UPSTREAM_UNREACHABLE',
      keyFingerprint: 'sk_test_...REDACTED',
      secretKeyState: 'CONFIGURED_REDACTED',
      latencyMs,
      message: `Stripe API endpoint was unreachable or timed out after ${timeoutMs}ms.`,
    };
  }
}

/**
 * Lazy handler-scoped, non-mutating connectivity & credential smoke probe.
 * Guarantees zero secret leakage across all return branches.
 */
export async function runSandboxSmokeProbe(
  options: RunSandboxSmokeProbeOptions = {}
): Promise<SandboxSmokeProbeReport> {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
  const env = getServerEnv();

  const [affirmProbe, stripeProbe] = await Promise.all([
    probeAffirmSandbox(fetchFn, timeoutMs),
    probeStripeTestMode(fetchFn, timeoutMs),
  ]);

  const affirmHealthy =
    affirmProbe.status === 'OFFLINE_SIMULATOR_READY' ||
    affirmProbe.status === 'LIVE_AUTH_VERIFIED';
  const stripeHealthy =
    stripeProbe.status === 'OFFLINE_SPEC_FALLBACK' ||
    stripeProbe.status === 'LIVE_STRIPE_TEST_VERIFIED';
  const checkedAtIso = new Date().toISOString();

  return {
    ok: affirmHealthy && stripeHealthy,
    checkedAtIso,
    timestampIso: checkedAtIso,
    adapterMode: env.hasAffirmSandboxKeys
      ? 'LIVE_AFFIRM_SANDBOX'
      : 'LOCAL_DETERMINISTIC_SIMULATOR',
    affirmProbe,
    stripeProbe,
  };
}

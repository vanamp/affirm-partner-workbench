'use client';

import React, { useEffect, useState } from 'react';
import { StatusBadge } from '../../../components/ui';
import type {
  AffirmSmokeProbeStatus,
  SandboxSmokeProbeReport,
  StripeSmokeProbeStatus,
} from '../../oms-ledger';

interface HealthApiPayload {
  readonly status?: string;
  readonly adapterMode?: 'LIVE_AFFIRM_SANDBOX' | 'LOCAL_DETERMINISTIC_SIMULATOR';
  readonly capabilities?: {
    readonly hasAffirmSandboxKeys?: boolean;
    readonly hasStripeTestKey?: boolean;
    readonly hasWebhookSecret?: boolean;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isSandboxSmokeProbeReport(value: unknown): value is SandboxSmokeProbeReport {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.ok !== 'boolean' || typeof value.checkedAtIso !== 'string') {
    return false;
  }
  const affirm = value.affirmProbe;
  const stripe = value.stripeProbe;
  if (!isRecord(affirm) || !isRecord(stripe)) {
    return false;
  }
  return (
    typeof affirm.status === 'string' &&
    typeof affirm.publicKeyFingerprint === 'string' &&
    typeof affirm.privateKeyState === 'string' &&
    typeof affirm.latencyMs === 'number' &&
    typeof affirm.message === 'string' &&
    typeof stripe.status === 'string' &&
    typeof stripe.keyFingerprint === 'string' &&
    typeof stripe.secretKeyState === 'string' &&
    typeof stripe.latencyMs === 'number' &&
    typeof stripe.message === 'string'
  );
}

function getAffirmBadgeTone(status: AffirmSmokeProbeStatus): 'ok' | 'info' | 'err' {
  if (status === 'LIVE_AUTH_REJECTED' || status === 'UPSTREAM_UNREACHABLE') {
    return 'err';
  }
  return 'ok';
}

function getStripeBadgeTone(status: StripeSmokeProbeStatus): 'ok' | 'info' | 'err' {
  if (status === 'LIVE_STRIPE_AUTH_REJECTED' || status === 'UPSTREAM_UNREACHABLE') {
    return 'err';
  }
  if (status === 'LIVE_STRIPE_TEST_VERIFIED') {
    return 'ok';
  }
  return 'info';
}

function formatCheckedAtLabel(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return `${parsed.toLocaleTimeString('en-US', { hour12: false })} (${iso})`;
}

export function ColdStartHealthBanner() {
  const [health, setHealth] = useState<HealthApiPayload | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [smokeProbe, setSmokeProbe] = useState<SandboxSmokeProbeReport | null>(null);
  const [smokeProbeError, setSmokeProbeError] = useState<string | null>(null);
  const [isProbing, setIsProbing] = useState<boolean>(false);
  const [probeCount, setProbeCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    void fetch('/api/system/health', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Health check returned HTTP ${res.status}.`);
        }
        return (await res.json()) as HealthApiPayload;
      })
      .then((json: HealthApiPayload) => {
        if (active) {
          setHealth(json);
          setHealthError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const message =
            err instanceof Error
              ? err.message
              : 'Health endpoint unreachable — verify local server is running.';
          setHealthError(message);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRunSmokeProbe() {
    setIsProbing(true);
    setSmokeProbeError(null);

    try {
      const res = await fetch('/api/system/smoke-probe', {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
        },
      });
      const rawBody = await res.text();
      if (!rawBody.trim()) {
        throw new Error(`Smoke-probe endpoint returned an empty body (HTTP ${res.status}).`);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawBody) as unknown;
      } catch {
        throw new Error(`Smoke-probe endpoint returned non-JSON payload (HTTP ${res.status}).`);
      }

      if (!res.ok) {
        throw new Error(`Smoke-probe request failed with HTTP ${res.status}.`);
      }

      if (!isSandboxSmokeProbeReport(parsed)) {
        throw new Error(
          'Smoke-probe response violated SandboxSmokeProbeReport contract.'
        );
      }

      setSmokeProbe(parsed);
      setProbeCount((prev) => prev + 1);
    } catch (err: unknown) {
      const detail =
        err instanceof Error
          ? err.message
          : 'Network error while invoking POST /api/system/smoke-probe.';
      setSmokeProbeError(detail);
      setProbeCount((prev) => prev + 1);
    } finally {
      setIsProbing(false);
    }
  }

  const isLiveAffirm = health?.adapterMode === 'LIVE_AFFIRM_SANDBOX';
  const affirmBadgeLabel = isLiveAffirm
    ? 'Live Affirm Sandbox Connected'
    : 'Deterministic Simulator Active';

  const stripeBadgeLabel = health?.capabilities?.hasStripeTestKey
    ? 'Stripe Parity Probe Mode: Live Test Key'
    : 'Stripe Parity Probe Mode: Spec Simulator';

  const showResultPanel = probeCount > 0 || smokeProbe !== null || smokeProbeError !== null;

  return (
    <div
      className="docs-widget-box"
      data-testid="cold-start-health-banner"
      style={{ marginTop: 0, marginBottom: '1.5rem' }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              color: '#67e8f9',
              textTransform: 'uppercase',
            }}
          >
            Live Cold-Start Environment Health (/api/system/health)
          </div>
          <div style={{ fontSize: '0.86rem', color: '#cbd5e1', marginTop: '0.2rem' }}>
            {healthError
              ? `Health endpoint unreachable (${healthError})`
              : health
                ? `Runtime healthy (${health.adapterMode ?? 'LOCAL_DETERMINISTIC_SIMULATOR'}). Zero API keys required for TC-01..TC-07 verification.`
                : 'Inspecting active PaymentProviderAdapter capabilities...'}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          <StatusBadge
            label={affirmBadgeLabel}
            tone={isLiveAffirm ? 'ok' : 'info'}
            testId="health-affirm-mode-badge"
          />
          <StatusBadge
            label={stripeBadgeLabel}
            tone="info"
            testId="health-stripe-mode-badge"
          />
          <StatusBadge
            label="Strict TypeScript + CSP Guardrails Active"
            tone="ok"
            testId="health-guardrails-badge"
          />
          <button
            type="button"
            className="wb-btn wb-btn-secondary"
            style={{ padding: '0.32rem 0.75rem', fontSize: '0.78rem' }}
            disabled={isProbing}
            aria-busy={isProbing}
            data-testid="run-smoke-probe-btn"
            onClick={handleRunSmokeProbe}
          >
            {isProbing ? 'Probing Credentials...' : 'Run Live Credential Probe'}
          </button>
        </div>
      </div>

      {showResultPanel ? (
        <section
          className="docs-probe-panel"
          data-testid="smoke-probe-result-panel"
          aria-live="polite"
        >
          <div className="docs-probe-panel-header">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.55rem' }}>
              <span className="docs-probe-run-pill" data-testid="smoke-probe-run-count">
                Probe Run #{probeCount}
              </span>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#f8fafc' }}>
                Live Credential &amp; Connectivity Diagnostic Report
              </span>
              {isProbing ? (
                <StatusBadge label="REFRESHING PROBE..." tone="info" />
              ) : smokeProbeError ? (
                <StatusBadge label="PROBE REQUEST ERROR" tone="err" />
              ) : smokeProbe ? (
                <StatusBadge
                  label={smokeProbe.ok ? 'DIAGNOSTIC PASS' : 'CREDENTIAL ATTENTION REQUIRED'}
                  tone={smokeProbe.ok ? 'ok' : 'err'}
                />
              ) : null}
            </div>

            {smokeProbe ? (
              <div
                data-testid="smoke-probe-checked-at"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.74rem',
                  color: '#94a3b8',
                }}
              >
                Checked: {formatCheckedAtLabel(smokeProbe.checkedAtIso)}
              </div>
            ) : null}
          </div>

          {smokeProbeError ? (
            <div
              role="alert"
              className="docs-probe-alert"
              data-testid="smoke-probe-error-alert"
            >
              <strong>Smoke Probe Execution Error:</strong> {smokeProbeError}
            </div>
          ) : null}

          {smokeProbe ? (
            <div className="docs-probe-grid" data-testid="smoke-probe-report">
              <div className="docs-probe-card" data-testid="smoke-probe-affirm-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <strong>Affirm Direct API Probe</strong>
                  <StatusBadge
                    label={smokeProbe.affirmProbe.status}
                    tone={getAffirmBadgeTone(smokeProbe.affirmProbe.status)}
                  />
                </div>
                <div className="docs-probe-meta">
                  Public Key: {smokeProbe.affirmProbe.publicKeyFingerprint} | Private Key:{' '}
                  {smokeProbe.affirmProbe.privateKeyState} | HTTP:{' '}
                  {smokeProbe.affirmProbe.upstreamHttpStatus !== undefined
                    ? smokeProbe.affirmProbe.upstreamHttpStatus
                    : 'SIMULATOR (0 calls)'}{' '}
                  | Latency: {smokeProbe.affirmProbe.latencyMs}ms
                </div>
                <div style={{ marginTop: '0.35rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                  {smokeProbe.affirmProbe.message}
                </div>
                {smokeProbe.affirmProbe.remediation ? (
                  <div className="docs-probe-note">
                    {smokeProbe.affirmProbe.remediation}
                  </div>
                ) : null}
              </div>

              <div className="docs-probe-card" data-testid="smoke-probe-stripe-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  <strong>Stripe Test API Probe</strong>
                  <StatusBadge
                    label={smokeProbe.stripeProbe.status}
                    tone={getStripeBadgeTone(smokeProbe.stripeProbe.status)}
                  />
                </div>
                <div className="docs-probe-meta">
                  Key: {smokeProbe.stripeProbe.keyFingerprint} | Secret State:{' '}
                  {smokeProbe.stripeProbe.secretKeyState} | HTTP:{' '}
                  {smokeProbe.stripeProbe.upstreamHttpStatus !== undefined
                    ? smokeProbe.stripeProbe.upstreamHttpStatus
                    : 'SPEC FALLBACK (0 calls)'}{' '}
                  | Latency: {smokeProbe.stripeProbe.latencyMs}ms
                </div>
                <div style={{ marginTop: '0.35rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                  {smokeProbe.stripeProbe.message}
                </div>
                {smokeProbe.stripeProbe.remediation ? (
                  <div className="docs-probe-note">
                    {smokeProbe.stripeProbe.remediation}
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

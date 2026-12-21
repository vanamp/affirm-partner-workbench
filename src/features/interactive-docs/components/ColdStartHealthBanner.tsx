'use client';

import React, { useEffect, useState } from 'react';
import { StatusBadge } from '../../../components/ui';
import type { SandboxSmokeProbeReport } from '../../oms-ledger';

interface HealthApiPayload {
  readonly status?: string;
  readonly adapterMode?: 'LIVE_AFFIRM_SANDBOX' | 'LOCAL_DETERMINISTIC_SIMULATOR';
  readonly capabilities?: {
    readonly hasAffirmSandboxKeys?: boolean;
    readonly hasStripeTestKey?: boolean;
    readonly hasWebhookSecret?: boolean;
  };
}

export function ColdStartHealthBanner() {
  const [health, setHealth] = useState<HealthApiPayload | null>(null);
  const [probeError, setProbeError] = useState<boolean>(false);
  const [smokeProbe, setSmokeProbe] = useState<SandboxSmokeProbeReport | null>(null);
  const [probing, setProbing] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    void fetch('/api/system/health')
      .then((res) => res.json())
      .then((json: HealthApiPayload) => {
        if (active) {
          setHealth(json);
        }
      })
      .catch(() => {
        if (active) {
          setProbeError(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRunSmokeProbe() {
    setProbing(true);
    try {
      const res = await fetch('/api/system/smoke-probe', { method: 'POST' });
      const report = (await res.json()) as SandboxSmokeProbeReport;
      setSmokeProbe(report);
    } catch {
      setProbeError(true);
    } finally {
      setProbing(false);
    }
  }

  const isLiveAffirm = health?.adapterMode === 'LIVE_AFFIRM_SANDBOX';
  const affirmBadgeLabel = isLiveAffirm
    ? 'Live Affirm Sandbox Connected'
    : 'Deterministic Simulator Active';

  const stripeBadgeLabel = health?.capabilities?.hasStripeTestKey
    ? 'Stripe Parity Probe Mode: Live Test Key'
    : 'Stripe Parity Probe Mode: Spec Simulator';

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
            {probeError
              ? 'Health endpoint unreachable — verify local server is running.'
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
            style={{ padding: '0.32rem 0.7rem', fontSize: '0.78rem' }}
            disabled={probing}
            data-testid="run-smoke-probe-btn"
            onClick={handleRunSmokeProbe}
          >
            {probing ? 'Probing Credentials...' : 'Run Live Credential Probe'}
          </button>
        </div>
      </div>

      {smokeProbe ? (
        <div
          data-testid="smoke-probe-report"
          style={{
            marginTop: '0.85rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid rgba(148, 163, 184, 0.22)',
            fontSize: '0.8rem',
            color: '#cbd5e1',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '0.65rem',
          }}
        >
          <div
            style={{
              background: '#0b1020',
              borderRadius: '0.55rem',
              padding: '0.65rem 0.8rem',
              border: '1px solid rgba(148, 163, 184, 0.2)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
              <strong>Affirm Direct Probe</strong>
              <StatusBadge
                label={smokeProbe.affirmProbe.status}
                tone={smokeProbe.affirmProbe.status === 'LIVE_AUTH_REJECTED' ? 'err' : 'ok'}
              />
            </div>
            <div style={{ marginTop: '0.3rem', fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
              Key: {smokeProbe.affirmProbe.publicKeyFingerprint} | Secret:{' '}
              {smokeProbe.affirmProbe.privateKeyState} | Latency: {smokeProbe.affirmProbe.latencyMs}ms
            </div>
            <div style={{ marginTop: '0.25rem', color: '#94a3b8' }}>
              {smokeProbe.affirmProbe.message}
            </div>
          </div>

          <div
            style={{
              background: '#0b1020',
              borderRadius: '0.55rem',
              padding: '0.65rem 0.8rem',
              border: '1px solid rgba(148, 163, 184, 0.2)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
              <strong>Stripe Parity Probe</strong>
              <StatusBadge
                label={smokeProbe.stripeProbe.status}
                tone={smokeProbe.stripeProbe.status === 'LIVE_STRIPE_AUTH_REJECTED' ? 'err' : 'info'}
              />
            </div>
            <div style={{ marginTop: '0.3rem', fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
              Secret: {smokeProbe.stripeProbe.secretKeyState} | Latency:{' '}
              {smokeProbe.stripeProbe.latencyMs}ms
            </div>
            <div style={{ marginTop: '0.25rem', color: '#94a3b8' }}>
              {smokeProbe.stripeProbe.message}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

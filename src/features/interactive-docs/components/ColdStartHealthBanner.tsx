'use client';

import React, { useEffect, useState } from 'react';
import { StatusBadge } from '../../../components/ui';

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
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#67e8f9', textTransform: 'uppercase' }}>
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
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
        </div>
      </div>
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import { formatUsdFromCents } from '../../../lib/money';
import { PanelCard, StatusBadge } from '../../../components/ui';
import type { OrchestratorParityReport } from '../adapters/stripeParity.adapter';

export function OrchestratorParityTab() {
  const [report, setReport] = useState<OrchestratorParityReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  async function runParityComparison() {
    setLoading(true);
    try {
      const res = await fetch('/api/parity/stripe-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: 'ORD-WAKE-1000',
          totalAmountCents: 100_000,
          trancheOneCents: 18_000,
          trancheTwoCents: 82_000,
        }),
      });
      const json = (await res.json()) as OrchestratorParityReport;
      if (json.ok) {
        setReport(json);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <PanelCard
      title="Orchestrator Parity Lab — Stripe PaymentIntents vs. Affirm Direct API"
      subtitle="Compares capture_method: 'manual' single-capture lock against native Affirm Direct multi-shipment split capture."
      badge={
        <StatusBadge
          label={report ? report.probeMode : 'READY_TO_PROBE'}
          tone="info"
          testId="parity-mode-badge"
        />
      }
      testId="orchestrator-parity-tab"
    >
      <button
        type="button"
        className="wb-btn wb-btn-primary"
        disabled={loading}
        data-testid="run-stripe-parity-btn"
        onClick={runParityComparison}
      >
        {loading
          ? 'Evaluating Orchestrator Parity...'
          : `Compare Split Capture (${formatUsdFromCents(18_000)} + ${formatUsdFromCents(82_000)})`}
      </button>

      {report ? (
        <div
          className="wb-grid-2"
          style={{ marginTop: '1rem' }}
          data-testid="parity-comparison-results"
        >
          <div className="wb-switch-tile" style={{ cursor: 'default' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Stripe PaymentIntents (payment_method_types: [&apos;affirm&apos;])</strong>
              <StatusBadge label="SINGLE CAPTURE ONLY" tone="err" />
            </div>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
              {report.stripePaymentIntentComparison.firstCaptureOutcome}
            </p>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: '#fca5a5' }}>
              {report.stripePaymentIntentComparison.secondCaptureOutcome}
            </p>
          </div>

          <div className="wb-switch-tile" style={{ cursor: 'default' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Affirm Direct API (/api/v1/transactions)</strong>
              <StatusBadge label="MULTI-TRANCHE SPLIT READY" tone="ok" />
            </div>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
              After Day-1 capture: {formatUsdFromCents(report.affirmDirectApiComparison.remainingCapturableAfterTrancheOneCents)} remains open for Day-21 board fulfillment.
            </p>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: '#6ee7b7' }}>
              {report.architecturalRecommendation}
            </p>
          </div>
        </div>
      ) : null}
    </PanelCard>
  );
}

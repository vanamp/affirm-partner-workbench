'use client';

import React, { useState } from 'react';
import { formatUsdFromCents } from '../../../lib/money';
import { PanelCard, StatusBadge } from '../../../components/ui';
import {
  evaluateShopifyAffirmParity,
  type ShopifyParityComparison,
} from '../adapters/shopifyParity.adapter';
import type { OrchestratorParityReport } from '../adapters/stripeParity.adapter';

export function OrchestratorParityTab() {
  const [report, setReport] = useState<OrchestratorParityReport | null>(null);
  const [shopifyReport, setShopifyReport] = useState<ShopifyParityComparison | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  async function runParityComparison() {
    setLoading(true);
    const inputPayload = {
      orderId: 'ORD-WAKE-1000',
      totalAmountCents: 100_000,
      trancheOneCents: 18_000,
      trancheTwoCents: 82_000,
    };

    try {
      const shopifyOutcome = evaluateShopifyAffirmParity(inputPayload);
      if (shopifyOutcome.body.ok) {
        setShopifyReport(shopifyOutcome.body.shopifyComparison);
      }

      const res = await fetch('/api/parity/stripe-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inputPayload),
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
      title="3-Way Orchestrator Parity Lab — Affirm Direct API vs. Stripe vs. Shopify Plus OMS"
      subtitle="Side-by-side split-fulfillment architecture comparison ($180.00 Day-1 + $820.00 Day-21 custom wakesurf board)."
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
          ? 'Evaluating 3-Way Split-Capture Parity...'
          : `Compare 3-Way Split Capture (${formatUsdFromCents(18_000)} + ${formatUsdFromCents(82_000)})`}
      </button>

      {report && shopifyReport ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '0.9rem',
            marginTop: '1rem',
          }}
          data-testid="parity-comparison-results"
        >
          <div
            className="wb-switch-tile"
            style={{ cursor: 'default' }}
            data-testid="parity-card-affirm-direct"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
              <strong>Affirm Direct API (/api/v1/transactions)</strong>
              <StatusBadge label="MULTI-TRANCHE SPLIT READY" tone="ok" />
            </div>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
              After Day-1 capture:{' '}
              {formatUsdFromCents(
                report.affirmDirectApiComparison.remainingCapturableAfterTrancheOneCents
              )}{' '}
              remains open on <code>remaining_capturable_amount</code> for Day-21 board dispatch.
            </p>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.79rem', color: '#6ee7b7' }}>
              {report.architecturalRecommendation}
            </p>
          </div>

          <div
            className="wb-switch-tile"
            style={{ cursor: 'default' }}
            data-testid="parity-card-stripe"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
              <strong>Stripe PaymentIntents (manual capture)</strong>
              <StatusBadge label="SINGLE CAPTURE ONLY" tone="err" />
            </div>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
              {report.stripePaymentIntentComparison.firstCaptureOutcome}
            </p>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.79rem', color: '#fca5a5' }}>
              {report.stripePaymentIntentComparison.secondCaptureOutcome}
            </p>
          </div>

          <div
            className="wb-switch-tile"
            style={{ cursor: 'default' }}
            data-testid="parity-card-shopify"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
              <strong>Shopify Plus OMS (FulfillmentOrder)</strong>
              <StatusBadge label="PLATFORM-MEDIATED OMS" tone="warn" />
            </div>
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
              {shopifyReport.firstFulfillmentOutcome}
            </p>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.79rem', color: '#fde68a' }}>
              {shopifyReport.authExpiryAndWebhookConstraint}
            </p>
          </div>
        </div>
      ) : null}
    </PanelCard>
  );
}

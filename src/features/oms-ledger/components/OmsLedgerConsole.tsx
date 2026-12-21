'use client';

import React, { useState } from 'react';
import { formatUsdFromCents } from '../../../lib/money';
import { PanelCard, StatusBadge } from '../../../components/ui';
import type { AdapterMode, ReadLoanDTO } from '../adapters/types';
import type { AuthWatchdogTelemetry } from '../services/omsGuardrails.service';

export interface OmsTelemetryRecord {
  readonly endpoint: string;
  readonly method: 'GET' | 'POST';
  readonly httpStatus: number;
  readonly idempotencyKey?: string;
  readonly adapterMode?: AdapterMode;
  readonly requestBody?: unknown;
  readonly responseBody: unknown;
  readonly timestampIso: string;
}

export interface OmsChaosSwitchesView {
  readonly omitDiscountMath: boolean;
  readonly postAuthTamper: boolean;
  readonly omitCaptureAmount: boolean;
  readonly expiredRefund120d: boolean;
  readonly disputeFreeze: boolean;
  readonly splitCaptureDisabled?: boolean;
  readonly nearAuthCliff7d?: boolean;
}

export interface OmsLedgerConsoleProps {
  readonly orderId: string;
  readonly activeLoanId: string | null;
  readonly chaos: OmsChaosSwitchesView;
  readonly onLoanChanged: (loanId: string) => void;
  readonly onRecordTelemetry: (entry: OmsTelemetryRecord) => void;
}

export function OmsLedgerConsole({
  orderId,
  activeLoanId,
  chaos,
  onLoanChanged,
  onRecordTelemetry,
}: OmsLedgerConsoleProps) {
  const [loanSnapshot, setLoanSnapshot] = useState<ReadLoanDTO | null>(null);
  const [watchdog, setWatchdog] = useState<AuthWatchdogTelemetry | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Ready: Authorize the $1,000.00 split-shipment order or execute scenario steps.'
  );
  const [isBusy, setIsBusy] = useState<boolean>(false);

  async function refreshLoanReconciliation(targetLoanId: string) {
    const res = await fetch(`/api/oms/reconcile/${encodeURIComponent(targetLoanId)}`);
    const json = (await res.json()) as {
      ok?: boolean;
      adapterMode?: AdapterMode;
      data?: ReadLoanDTO;
      watchdog?: AuthWatchdogTelemetry;
    };
    onRecordTelemetry({
      endpoint: `/api/oms/reconcile/${targetLoanId}`,
      method: 'GET',
      httpStatus: res.status,
      adapterMode: json.adapterMode,
      responseBody: json,
      timestampIso: new Date().toISOString(),
    });
    if (json.ok && json.data) {
      setLoanSnapshot(json.data);
      setWatchdog(json.watchdog ?? null);
    }
  }

  async function handleAuthorizeOrder() {
    setIsBusy(true);
    try {
      const idempotencyKey = `idem-auth-${orderId}-${Date.now()}`;
      const payload = {
        checkoutToken: `CHK-LAB-${Date.now()}`,
        orderId,
        expectedTotalCents: 100_000,
        mismatchKeyFault: chaos.postAuthTamper,
        simulateNearExpiryCliff: Boolean(chaos.nearAuthCliff7d),
        simulateSplitCaptureDisabled: Boolean(chaos.splitCaptureDisabled),
        simulateDisputeFreeze: chaos.disputeFreeze,
      };

      const res = await fetch('/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        adapterMode?: AdapterMode;
        data?: { loanId: string };
        error?: { code: string; message: string };
      };

      onRecordTelemetry({
        endpoint: '/api/oms/authorize',
        method: 'POST',
        httpStatus: res.status,
        idempotencyKey,
        adapterMode: json.adapterMode,
        requestBody: payload,
        responseBody: json,
        timestampIso: new Date().toISOString(),
      });

      if (!json.ok || !json.data) {
        setStatusMessage(
          `Authorize blocked (${res.status} ${json.error?.code ?? 'ERROR'}): ${json.error?.message ?? ''}`
        );
        return;
      }

      onLoanChanged(json.data.loanId);
      setStatusMessage(`Loan ${json.data.loanId} authorized for $1,000.00 (100,000c).`);
      await refreshLoanReconciliation(json.data.loanId);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCaptureShipment(
    shipmentId: string,
    defaultAmountCents: number,
    carrier: string
  ) {
    const loanId = loanSnapshot?.loanId ?? activeLoanId;
    if (!loanId) {
      setStatusMessage('Authorize a loan first before capturing a shipment tranche.');
      return;
    }

    setIsBusy(true);
    try {
      const idempotencyKey = `idem-cap-${loanId}-${shipmentId}-${Date.now()}`;
      const payload = {
        loanId,
        orderId,
        amountCents: chaos.omitCaptureAmount ? null : defaultAmountCents,
        carrier,
        trackingNumber: `TRK-${shipmentId}`,
        simulateSplitCaptureDisabled: Boolean(chaos.splitCaptureDisabled),
      };

      const res = await fetch(`/api/oms/shipments/${encodeURIComponent(shipmentId)}/capture`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        adapterMode?: AdapterMode;
        error?: { code: string; message: string };
      };

      onRecordTelemetry({
        endpoint: `/api/oms/shipments/${shipmentId}/capture`,
        method: 'POST',
        httpStatus: res.status,
        idempotencyKey,
        adapterMode: json.adapterMode,
        requestBody: payload,
        responseBody: json,
        timestampIso: new Date().toISOString(),
      });

      if (!json.ok) {
        setStatusMessage(
          `Capture rejected (${res.status} ${json.error?.code ?? 'ERROR'}): ${json.error?.message ?? ''}`
        );
        return;
      }

      setStatusMessage(
        `Captured ${shipmentId} (${formatUsdFromCents(defaultAmountCents)}) on ${loanId}.`
      );
      await refreshLoanReconciliation(loanId);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleAdjustment(
    intent: 'CANCEL_UNSHIPPED' | 'RETURN_CAPTURED',
    amountCents?: number
  ) {
    const loanId = loanSnapshot?.loanId ?? activeLoanId;
    if (!loanId) {
      setStatusMessage('Authorize a loan first before executing void/refund adjustments.');
      return;
    }

    setIsBusy(true);
    try {
      const idempotencyKey = `idem-adj-${loanId}-${intent}-${Date.now()}`;
      const effectiveAmount =
        intent === 'RETURN_CAPTURED' && chaos.omitCaptureAmount ? null : amountCents;
      const payload = {
        loanId,
        intent,
        ...(effectiveAmount !== undefined ? { amountCents: effectiveAmount } : {}),
        simulateExpired120d: chaos.expiredRefund120d,
        simulateDisputeFreeze: chaos.disputeFreeze,
      };

      const res = await fetch('/api/oms/adjustments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        adapterMode?: AdapterMode;
        adjustmentRoute?: string;
        error?: { code: string; message: string };
      };

      onRecordTelemetry({
        endpoint: '/api/oms/adjustments',
        method: 'POST',
        httpStatus: res.status,
        idempotencyKey,
        adapterMode: json.adapterMode,
        requestBody: payload,
        responseBody: json,
        timestampIso: new Date().toISOString(),
      });

      if (!json.ok) {
        setStatusMessage(
          `Adjustment rejected (${res.status} ${json.error?.code ?? 'ERROR'}): ${json.error?.message ?? ''}`
        );
      } else {
        setStatusMessage(
          `Adjustment routed to ${json.adjustmentRoute ?? intent} on ${loanId}.`
        );
      }
      await refreshLoanReconciliation(loanId);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <PanelCard
      title="OMS Split-Capture & Bifurcated Adjustment Console"
      subtitle="Executes real HTTP requests through Next.js 15 route handlers and PaymentProviderAdapter."
      badge={
        loanSnapshot ? (
          <StatusBadge
            label={loanSnapshot.status}
            tone={
              loanSnapshot.status === 'CAPTURED' || loanSnapshot.status === 'PARTIALLY_CAPTURED'
                ? 'ok'
                : loanSnapshot.status === 'DISPUTE_FROZEN'
                  ? 'err'
                  : 'warn'
            }
            testId="oms-loan-status-badge"
          />
        ) : (
          <StatusBadge label="NO_ACTIVE_LOAN" tone="info" testId="oms-loan-status-badge" />
        )
      }
      testId="oms-ledger-console"
    >
      <div
        data-testid="oms-console-status-banner"
        style={{
          background: '#0b1020',
          border: '1px solid rgba(148, 163, 184, 0.25)',
          borderRadius: '0.6rem',
          padding: '0.75rem 0.9rem',
          fontSize: '0.84rem',
          marginBottom: '1rem',
        }}
      >
        {statusMessage}
      </div>

      {watchdog?.watchdogBanner ? (
        <div
          role="alert"
          data-testid="oms-auth-watchdog-alert"
          style={{
            background: 'rgba(245, 158, 11, 0.16)',
            border: '1px solid rgba(245, 158, 11, 0.45)',
            color: '#fde68a',
            borderRadius: '0.6rem',
            padding: '0.7rem 0.9rem',
            fontSize: '0.82rem',
            marginBottom: '1rem',
          }}
        >
          {watchdog.watchdogBanner}
        </div>
      ) : null}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.6rem',
          marginBottom: '1.1rem',
        }}
      >
        <button
          type="button"
          className="wb-btn wb-btn-primary"
          disabled={isBusy}
          data-testid="oms-btn-authorize"
          onClick={handleAuthorizeOrder}
        >
          1. Authorize $1,000.00 Loan
        </button>
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          disabled={isBusy}
          data-testid="oms-btn-capture-day1"
          onClick={() => handleCaptureShipment('SHP-DAY1-ROPE', 18_000, 'UPS Ground')}
        >
          2. Capture Day-1 ($180.00)
        </button>
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          disabled={isBusy}
          data-testid="oms-btn-capture-day21"
          onClick={() => handleCaptureShipment('SHP-DAY21-BOARD', 82_000, 'FedEx Freight')}
        >
          3. Capture Day-21 ($820.00)
        </button>
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          disabled={isBusy}
          data-testid="oms-btn-void-unshipped"
          onClick={() => handleAdjustment('CANCEL_UNSHIPPED')}
        >
          Cancel Unshipped Remainder (Void)
        </button>
        <button
          type="button"
          className="wb-btn wb-btn-danger"
          disabled={isBusy}
          data-testid="oms-btn-refund-captured"
          onClick={() => handleAdjustment('RETURN_CAPTURED', 18_000)}
        >
          Return Day-1 Shipment ($180.00 Refund)
        </button>
      </div>

      {loanSnapshot ? (
        <div data-testid="oms-ledger-metrics">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '0.65rem',
              marginBottom: '0.9rem',
            }}
          >
            <div className="wb-switch-tile">
              <span style={{ fontSize: '0.73rem', color: '#94a3b8' }}>Authorized Hold</span>
              <strong data-testid="metric-authorized">
                {formatUsdFromCents(loanSnapshot.authorizedAmountCents)}
              </strong>
            </div>
            <div className="wb-switch-tile">
              <span style={{ fontSize: '0.73rem', color: '#94a3b8' }}>Remaining Capturable</span>
              <strong data-testid="metric-remaining">
                {formatUsdFromCents(loanSnapshot.remainingCapturableCents)}
              </strong>
            </div>
            <div className="wb-switch-tile">
              <span style={{ fontSize: '0.73rem', color: '#94a3b8' }}>Captured Total</span>
              <strong data-testid="metric-captured">
                {formatUsdFromCents(loanSnapshot.capturedAmountCents)}
              </strong>
            </div>
            <div className="wb-switch-tile">
              <span style={{ fontSize: '0.73rem', color: '#94a3b8' }}>Voided / Released</span>
              <strong data-testid="metric-voided">
                {formatUsdFromCents(loanSnapshot.voidedAmountCents)}
              </strong>
            </div>
            <div className="wb-switch-tile">
              <span style={{ fontSize: '0.73rem', color: '#94a3b8' }}>Refunded Total</span>
              <strong data-testid="metric-refunded">
                {formatUsdFromCents(loanSnapshot.refundedAmountCents)}
              </strong>
            </div>
          </div>

          <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.35rem' }}>
            Immutable Transaction Event Ledger ({loanSnapshot.events.length} events)
          </div>
          <pre className="wb-pre" data-testid="oms-events-json">
            {JSON.stringify(loanSnapshot.events, null, 2)}
          </pre>
        </div>
      ) : null}
    </PanelCard>
  );
}

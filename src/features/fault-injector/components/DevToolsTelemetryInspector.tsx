'use client';

import React, { useState } from 'react';
import { PanelCard, StatusBadge } from '../../../components/ui';
import type { OmsTelemetryRecord } from '../../oms-ledger';

export interface DevToolsTelemetryInspectorProps {
  readonly adapterMode: string;
  readonly publicKeyPreview: string;
  readonly activeOrderId: string;
  readonly latestTelemetry: OmsTelemetryRecord | null;
  readonly onRecordTelemetry: (entry: OmsTelemetryRecord) => void;
}

async function computeBrowserHmacSha512Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const sigBuf = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, enc.encode(message));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function DevToolsTelemetryInspector({
  adapterMode,
  publicKeyPreview,
  activeOrderId,
  latestTelemetry,
  onRecordTelemetry,
}: DevToolsTelemetryInspectorProps) {
  const [probeBusy, setProbeBusy] = useState<boolean>(false);

  const redactedKeyId = publicKeyPreview.length > 4
    ? `${publicKeyPreview.slice(0, 6)}...`
    : 'SIM_PUB_KEY';
  const redactedAuthHeader = `Authorization: Basic base64("${redactedKeyId}:••••••••REDACTED_PRIVATE_KEY••••••••")`;

  async function runIdempotencyDriftProbe() {
    setProbeBusy(true);
    try {
      const sharedKey = `idem-tc07-probe-${Date.now()}`;
      const firstBody = {
        checkoutToken: `CHK-IDEM-${Date.now()}`,
        orderId: `${activeOrderId}-TC07`,
        expectedTotalCents: 100_000,
      };
      await fetch('/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': sharedKey,
        },
        body: JSON.stringify(firstBody),
      });

      // Mutate expectedTotalCents under the SAME Idempotency-Key -> triggers 403 IDEMPOTENCY_KEY_PARAMETER_MISMATCH
      const driftedBody = {
        ...firstBody,
        expectedTotalCents: 82_000,
      };
      const driftRes = await fetch('/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': sharedKey,
        },
        body: JSON.stringify(driftedBody),
      });
      const json = (await driftRes.json()) as { adapterMode?: 'LIVE_AFFIRM_SANDBOX' | 'LOCAL_DETERMINISTIC_SIMULATOR' };

      onRecordTelemetry({
        endpoint: '/api/oms/authorize',
        method: 'POST',
        httpStatus: driftRes.status,
        idempotencyKey: sharedKey,
        adapterMode: json.adapterMode,
        requestBody: driftedBody,
        responseBody: json,
        timestampIso: new Date().toISOString(),
      });
    } finally {
      setProbeBusy(false);
    }
  }

  async function runWebhookHmacProbe(tamperPayload: boolean) {
    setProbeBusy(true);
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const canonicalPayload = JSON.stringify({
        id: `evt_sim_${nowSec}`,
        type: 'transaction.captured',
        order_id: activeOrderId,
        amount: 18_000,
      });
      const simulatorSecret = 'whsec_local_affirm_simulator_v0_secret';
      const digest = await computeBrowserHmacSha512Hex(
        simulatorSecret,
        `${nowSec}.${canonicalPayload}`
      );
      const signatureHeader = `t=${nowSec},v0=${digest}`;
      const wireBody = tamperPayload
        ? canonicalPayload.replace('18000', '99900')
        : canonicalPayload;

      const res = await fetch('/api/webhooks/affirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Affirm-Signature': signatureHeader,
        },
        body: wireBody,
      });
      const json = await res.json();

      onRecordTelemetry({
        endpoint: '/api/webhooks/affirm',
        method: 'POST',
        httpStatus: res.status,
        requestBody: {
          signatureHeader: `${signatureHeader.slice(0, 34)}...`,
          tamperPayload,
          rawBody: JSON.parse(wireBody),
        },
        responseBody: json,
        timestampIso: new Date().toISOString(),
      });
    } finally {
      setProbeBusy(false);
    }
  }

  return (
    <PanelCard
      title="DevTools Telemetry, Redacted Auth Header & TC-07 Security Probes"
      subtitle="Inspects wire headers, active PaymentProviderAdapter mode, 24h Idempotency-Key locks, and v0 HMAC-SHA512 webhooks."
      badge={<StatusBadge label={adapterMode} tone="info" testId="inspector-adapter-badge" />}
      testId="devtools-telemetry-inspector"
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginBottom: '0.9rem' }}>
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          disabled={probeBusy}
          data-testid="probe-idempotency-drift-btn"
          onClick={runIdempotencyDriftProbe}
        >
          Probe TC-07 Idempotency Drift (403)
        </button>
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          disabled={probeBusy}
          data-testid="probe-webhook-valid-btn"
          onClick={() => runWebhookHmacProbe(false)}
        >
          Probe Signed Webhook v0 (200)
        </button>
        <button
          type="button"
          className="wb-btn wb-btn-danger"
          disabled={probeBusy}
          data-testid="probe-webhook-tampered-btn"
          onClick={() => runWebhookHmacProbe(true)}
        >
          Probe Tampered Webhook (401)
        </button>
      </div>

      <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: '0.3rem' }}>
        Redacted Outbound Affirm Direct API Wire Headers
      </div>
      <pre className="wb-pre" data-testid="redacted-headers-preview">
        {[
          'POST /api/v1/transactions HTTP/1.1',
          redactedAuthHeader,
          `Idempotency-Key: ${latestTelemetry?.idempotencyKey ?? 'idem-pending-mutation'}`,
          'Content-Type: application/json',
        ].join('\n')}
      </pre>

      <div
        style={{
          fontSize: '0.78rem',
          color: '#94a3b8',
          marginTop: '0.85rem',
          marginBottom: '0.3rem',
        }}
      >
        Latest Route Controller Telemetry{' '}
        {latestTelemetry
          ? `(${latestTelemetry.method} ${latestTelemetry.endpoint} -> HTTP ${latestTelemetry.httpStatus})`
          : '(No request recorded yet)'}
      </div>
      <pre className="wb-pre" data-testid="latest-telemetry-json">
        {latestTelemetry
          ? JSON.stringify(
              {
                endpoint: latestTelemetry.endpoint,
                httpStatus: latestTelemetry.httpStatus,
                request: latestTelemetry.requestBody,
                response: latestTelemetry.responseBody,
              },
              null,
              2
            )
          : '{ "status": "Awaiting OMS or webhook invocation" }'}
      </pre>
    </PanelCard>
  );
}

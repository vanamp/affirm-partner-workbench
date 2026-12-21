'use client';

import React, { useState } from 'react';
import { StatusBadge } from '../../../components/ui';

const DEFAULT_SIMULATOR_SECRET = 'whsec_local_affirm_simulator_v0_secret';

const DEFAULT_WEBHOOK_EVENT_JSON = JSON.stringify(
  {
    id: 'evt_affirm_wake_1000',
    type: 'transaction.captured',
    transaction_id: 'LOAN-SIM-A1B2C3D4E5',
    order_id: 'ORD-WAKE-1000',
    amount: 18_000,
    currency: 'USD',
  },
  null,
  2
);

async function signWebCryptoHmacSha512Hex(secret: string, signingInput: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  const signatureBuffer = await globalThis.crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(signingInput)
  );
  return Array.from(new Uint8Array(signatureBuffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function WebhookCurlGenerator() {
  const [secret, setSecret] = useState<string>(DEFAULT_SIMULATOR_SECRET);
  const [eventJson, setEventJson] = useState<string>(DEFAULT_WEBHOOK_EVENT_JSON);
  const [signedHeader, setSignedHeader] = useState<string>('');
  const [curlCommand, setCurlCommand] = useState<string>('');
  const [copyFeedback, setCopyFeedback] = useState<string>('Copy Signed curl Command');

  async function handleGenerateSignedCurl() {
    const compactPayload = (() => {
      try {
        return JSON.stringify(JSON.parse(eventJson));
      } catch {
        return eventJson.trim();
      }
    })();

    const timestampSec = Math.floor(Date.now() / 1000);
    const signingPayload = `${timestampSec}.${compactPayload}`;
    const v0Hex = await signWebCryptoHmacSha512Hex(secret, signingPayload);
    const headerValue = `t=${timestampSec},v0=${v0Hex}`;
    const escapedSingleQuotes = compactPayload.replace(/'/g, "'\\''");

    const builtCurl = [
      'curl -i -X POST http://localhost:3000/api/webhooks/affirm \\',
      '  -H "Content-Type: application/json" \\',
      `  -H "X-Affirm-Signature: ${headerValue}" \\`,
      `  --data-raw '${escapedSingleQuotes}'`,
    ].join('\n');

    setSignedHeader(headerValue);
    setCurlCommand(builtCurl);
    setCopyFeedback('Copy Signed curl Command');
  }

  async function handleCopyCurl() {
    if (!curlCommand) {
      await handleGenerateSignedCurl();
      return;
    }
    try {
      await navigator.clipboard?.writeText(curlCommand);
      setCopyFeedback('Copied to Clipboard');
    } catch {
      setCopyFeedback('Ready Below (Select & Copy)');
    }
  }

  return (
    <div className="docs-widget-box" data-testid="webhook-curl-generator">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.5rem',
          marginBottom: '0.85rem',
        }}
      >
        <div>
          <strong style={{ fontSize: '0.95rem' }}>
            Web Crypto v0 HMAC-SHA512 Webhook Signature &amp; cURL Generator
          </strong>
          <div style={{ fontSize: '0.79rem', color: '#94a3b8' }}>
            Computes HMAC-SHA512 over &quot;{'${t}.${rawBody}'}&quot; via crypto.subtle.sign for timingSafeEqual verification.
          </div>
        </div>
        <StatusBadge
          label={signedHeader ? 'v0 SHA-512 SIGNED' : 'READY TO SIGN'}
          tone={signedHeader ? 'ok' : 'info'}
          testId="webhook-generator-badge"
        />
      </div>

      <div style={{ marginBottom: '0.75rem' }}>
        <label
          htmlFor="webhook-secret-input"
          style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: '0.25rem' }}
        >
          Test Webhook Signing Secret (Defaults to Local Simulator Secret)
        </label>
        <input
          id="webhook-secret-input"
          data-testid="webhook-secret-input"
          className="wb-input-dark"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
        />
      </div>

      <div style={{ marginBottom: '0.75rem' }}>
        <label
          htmlFor="webhook-payload-textarea"
          style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: '0.25rem' }}
        >
          Raw Webhook Event Body JSON
        </label>
        <textarea
          id="webhook-payload-textarea"
          data-testid="webhook-payload-input"
          className="docs-textarea"
          style={{ minHeight: '130px' }}
          value={eventJson}
          onChange={(e) => setEventJson(e.target.value)}
        />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginBottom: '0.75rem' }}>
        <button
          type="button"
          className="wb-btn wb-btn-primary"
          data-testid="generate-webhook-curl-btn"
          onClick={handleGenerateSignedCurl}
        >
          Generate Signed Webhook cURL
        </button>
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          disabled={!curlCommand}
          data-testid="copy-webhook-curl-btn"
          onClick={handleCopyCurl}
        >
          {copyFeedback}
        </button>
      </div>

      <pre className="wb-pre" data-testid="webhook-curl-output">
        {curlCommand ||
          '# Click "Generate Signed Webhook cURL" to compute a live t=<unix_ts>,v0=<hmac_sha512> command.'}
      </pre>
    </div>
  );
}

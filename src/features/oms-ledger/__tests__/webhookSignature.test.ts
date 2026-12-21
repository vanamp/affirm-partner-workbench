import { describe, expect, it } from 'vitest';
import {
  signAffirmWebhookPayload,
  verifyAffirmWebhookSignature,
} from '../services/webhookSignature.service';

describe('webhookSignature.service — X-Affirm-Signature v0 HMAC-SHA512 & replay window', () => {
  const testSecret = 'whsec_unit_test_affirm_direct_v0_secret';
  const sampleBody = JSON.stringify({
    id: 'evt_affirm_9901',
    type: 'transaction.captured',
    transaction_id: 'LOAN-SIM-1000',
    amount: 18_000,
  });

  it('verifies an authentic v0 HMAC-SHA512 signature within the 300s replay window', () => {
    const nowUnixSec = 1_765_000_000;
    const header = signAffirmWebhookPayload(sampleBody, testSecret, nowUnixSec - 45);

    const result = verifyAffirmWebhookSignature({
      rawBody: sampleBody,
      signatureHeader: header,
      secretOverride: testSecret,
      nowUnixSec,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.timestampSec).toBe(nowUnixSec - 45);
      expect(result.eventPayload.transaction_id).toBe('LOAN-SIM-1000');
    }
  });

  it('rejects tampered webhook payloads with 401 INVALID_WEBHOOK_SIGNATURE', () => {
    const nowUnixSec = 1_765_000_000;
    const header = signAffirmWebhookPayload(sampleBody, testSecret, nowUnixSec);
    const tamperedBody = sampleBody.replace('18000', '100000');

    const result = verifyAffirmWebhookSignature({
      rawBody: tamperedBody,
      signatureHeader: header,
      secretOverride: testSecret,
      nowUnixSec,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
      expect(result.error.httpStatus).toBe(401);
    }
  });

  it('rejects stale webhook timestamps outside the 300-second replay window', () => {
    const nowUnixSec = 1_765_000_000;
    const staleHeader = signAffirmWebhookPayload(sampleBody, testSecret, nowUnixSec - 600);

    const result = verifyAffirmWebhookSignature({
      rawBody: sampleBody,
      signatureHeader: staleHeader,
      secretOverride: testSecret,
      nowUnixSec,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
      expect(result.error.httpStatus).toBe(401);
    }
  });
});

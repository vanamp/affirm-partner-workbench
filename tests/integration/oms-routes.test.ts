import crypto from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getHealth } from '../../src/app/api/system/health/route';
import { POST as postSmokeProbe } from '../../src/app/api/system/smoke-probe/route';
import { POST as postAuthorize } from '../../src/app/api/oms/authorize/route';
import { POST as postCaptureShipment } from '../../src/app/api/oms/shipments/[shipmentId]/capture/route';
import { POST as postAdjustments } from '../../src/app/api/oms/adjustments/route';
import { GET as getReconcileLoan } from '../../src/app/api/oms/reconcile/[loanId]/route';
import { POST as postStripeParity } from '../../src/app/api/parity/stripe-intent/route';
import { POST as postAffirmWebhook } from '../../src/app/api/webhooks/affirm/route';
import {
  LOCAL_SIMULATOR_WEBHOOK_SECRET,
  resetLocalSimulatorState,
  signAffirmWebhookPayload,
} from '../../src/features/oms-ledger';

function createDynamicOrderId(tag: string): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-TEST-${tag}-${Date.now()}-${rand}`;
}

describe('Layer 2 Next.js 15 App Router HTTP Route Integration Suite (Zero Guardrail Mocks)', () => {
  beforeEach(() => {
    resetLocalSimulatorState();
  });

  it('GET /api/system/health and POST /api/system/smoke-probe report deterministic zero-key cold-start readiness with zero secret leakage', async () => {
    const response = await getHealth();
    expect(response.status).toBe(200);
    const body = (await response.json()) as { status: string; adapterMode: string };
    expect(body.status).toBe('ok');
    expect(body.adapterMode).toBe('LOCAL_DETERMINISTIC_SIMULATOR');

    const probeRes = await postSmokeProbe();
    expect(probeRes.status).toBe(200);
    const probeJson = (await probeRes.json()) as {
      ok: boolean;
      affirmProbe: { status: string; publicKeyFingerprint: string; privateKeyState: string };
      stripeProbe: { status: string; secretKeyState: string };
    };
    expect(probeJson.ok).toBe(true);
    expect(probeJson.affirmProbe.status).toBe('OFFLINE_SIMULATOR_READY');
    expect(probeJson.affirmProbe.publicKeyFingerprint).toBe('NOT_CONFIGURED');
    expect(probeJson.affirmProbe.privateKeyState).toBe('NOT_CONFIGURED');
    expect(probeJson.stripeProbe.status).toBe('OFFLINE_SPEC_FALLBACK');
    expect(probeJson.stripeProbe.secretKeyState).toBe('NOT_CONFIGURED');
  });

  it('TC-01: Executes full $1,000.00 split-shipment authorize -> $180.00 capture -> $820.00 capture -> reconcile', async () => {
    const orderId = createDynamicOrderId('TC01');

    const authRes = await postAuthorize(
      new Request('http://localhost:3000/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-auth`,
        },
        body: JSON.stringify({
          checkoutToken: `CHK-${orderId}`,
          orderId,
          expectedTotalCents: 100_000,
        }),
      })
    );
    expect(authRes.status).toBe(200);
    const authJson = (await authRes.json()) as {
      ok: boolean;
      data: { loanId: string; remainingCapturableCents: number };
    };
    expect(authJson.ok).toBe(true);
    expect(authJson.data.remainingCapturableCents).toBe(100_000);
    const loanId = authJson.data.loanId;

    const cap1Res = await postCaptureShipment(
      new Request('http://localhost:3000/api/oms/shipments/SHP-DAY1/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-cap1`,
        },
        body: JSON.stringify({
          loanId,
          orderId,
          amountCents: 18_000,
          carrier: 'UPS Ground',
          trackingNumber: '1Z-DAY1-180',
        }),
      }),
      { params: Promise.resolve({ shipmentId: 'SHP-DAY1' }) }
    );
    expect(cap1Res.status).toBe(200);

    const cap2Res = await postCaptureShipment(
      new Request('http://localhost:3000/api/oms/shipments/SHP-DAY21/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-cap2`,
        },
        body: JSON.stringify({
          loanId,
          orderId,
          amountCents: 82_000,
          carrier: 'FedEx Freight',
          trackingNumber: 'FX-DAY21-820',
        }),
      }),
      { params: Promise.resolve({ shipmentId: 'SHP-DAY21' }) }
    );
    expect(cap2Res.status).toBe(200);

    const reconcileRes = await getReconcileLoan(
      new Request(`http://localhost:3000/api/oms/reconcile/${loanId}`),
      { params: Promise.resolve({ loanId }) }
    );
    expect(reconcileRes.status).toBe(200);
    const reconcileJson = (await reconcileRes.json()) as {
      ok: boolean;
      data: {
        status: string;
        capturedAmountCents: number;
        remainingCapturableCents: number;
        events: Array<{ type: string; amountCents: number }>;
      };
    };
    expect(reconcileJson.ok).toBe(true);
    expect(reconcileJson.data.status).toBe('CAPTURED');
    expect(reconcileJson.data.capturedAmountCents).toBe(100_000);
    expect(reconcileJson.data.remainingCapturableCents).toBe(0);
    expect(reconcileJson.data.events).toHaveLength(2);
  });

  it('TC-03 & TC-04: Enforces 422 post-auth tamper auto-void, 400 explicit amountCents, and 409 split-capture MID lock', async () => {
    const tamperOrderId = createDynamicOrderId('TC03');
    const tamperRes = await postAuthorize(
      new Request('http://localhost:3000/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${tamperOrderId}-auth`,
        },
        body: JSON.stringify({
          checkoutToken: `CHK-${tamperOrderId}`,
          orderId: tamperOrderId,
          expectedTotalCents: 100_000,
          mismatchKeyFault: true,
        }),
      })
    );
    expect(tamperRes.status).toBe(422);
    const tamperJson = (await tamperRes.json()) as { error: { code: string } };
    expect(tamperJson.error.code).toBe('POST_AUTH_AMOUNT_MISMATCH_VOIDED');

    const tc04OrderId = createDynamicOrderId('TC04');
    const authRes = await postAuthorize(
      new Request('http://localhost:3000/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${tc04OrderId}-auth`,
        },
        body: JSON.stringify({
          checkoutToken: `CHK-${tc04OrderId}`,
          orderId: tc04OrderId,
          expectedTotalCents: 100_000,
        }),
      })
    );
    const authJson = (await authRes.json()) as { data: { loanId: string } };
    const loanId = authJson.data.loanId;

    // Nullish amountCents must fail closed with 400 EXPLICIT_AMOUNT_REQUIRED
    const nullCaptureRes = await postCaptureShipment(
      new Request('http://localhost:3000/api/oms/shipments/SHP-NULL/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${tc04OrderId}-nullcap`,
        },
        body: JSON.stringify({
          loanId,
          orderId: tc04OrderId,
          amountCents: null,
        }),
      }),
      { params: Promise.resolve({ shipmentId: 'SHP-NULL' }) }
    );
    expect(nullCaptureRes.status).toBe(400);
    const nullCaptureJson = (await nullCaptureRes.json()) as { error: { code: string } };
    expect(nullCaptureJson.error.code).toBe('EXPLICIT_AMOUNT_REQUIRED');

    // Self-serve sandbox split-capture disabled simulation -> 409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT
    const splitDisabledRes = await postCaptureShipment(
      new Request('http://localhost:3000/api/oms/shipments/SHP-409/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${tc04OrderId}-409`,
        },
        body: JSON.stringify({
          loanId,
          orderId: tc04OrderId,
          amountCents: 18_000,
          simulateSplitCaptureDisabled: true,
        }),
      }),
      { params: Promise.resolve({ shipmentId: 'SHP-409' }) }
    );
    expect(splitDisabledRes.status).toBe(409);
    const splitDisabledJson = (await splitDisabledRes.json()) as { error: { code: string } };
    expect(splitDisabledJson.error.code).toBe('SPLIT_CAPTURE_DISABLED_ON_MERCHANT');
  });

  it('TC-05 & TC-06: Bifurcates partial void vs refund, blocks 120d expired refunds (422), and locks disputes (403)', async () => {
    const orderId = createDynamicOrderId('TC05');
    const authRes = await postAuthorize(
      new Request('http://localhost:3000/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-auth`,
        },
        body: JSON.stringify({
          checkoutToken: `CHK-${orderId}`,
          orderId,
          expectedTotalCents: 100_000,
          simulateNearExpiryCliff: true,
        }),
      })
    );
    const authJson = (await authRes.json()) as {
      data: { loanId: string };
      watchdog: { isNearCliffWarning: boolean };
    };
    expect(authJson.watchdog.isNearCliffWarning).toBe(true);
    const loanId = authJson.data.loanId;

    await postCaptureShipment(
      new Request('http://localhost:3000/api/oms/shipments/SHP-DAY1/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-cap1`,
        },
        body: JSON.stringify({
          loanId,
          orderId,
          amountCents: 18_000,
        }),
      }),
      { params: Promise.resolve({ shipmentId: 'SHP-DAY1' }) }
    );

    // Cancel unshipped $820.00 board -> routes to VOID_LOAN
    const voidRes = await postAdjustments(
      new Request('http://localhost:3000/api/oms/adjustments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-void`,
        },
        body: JSON.stringify({
          loanId,
          intent: 'CANCEL_UNSHIPPED',
        }),
      })
    );
    expect(voidRes.status).toBe(200);
    const voidJson = (await voidRes.json()) as { adjustmentRoute: string };
    expect(voidJson.adjustmentRoute).toBe('VOID_LOAN');

    // Nullish refund amountCents fails closed with 400 EXPLICIT_AMOUNT_REQUIRED
    const nullRefundRes = await postAdjustments(
      new Request('http://localhost:3000/api/oms/adjustments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-null-ref`,
        },
        body: JSON.stringify({
          loanId,
          intent: 'RETURN_CAPTURED',
          amountCents: null,
        }),
      })
    );
    expect(nullRefundRes.status).toBe(400);

    // Partial refund $100.00 (10,000c) within 120d window succeeds via REFUND_LOAN
    const refundRes = await postAdjustments(
      new Request('http://localhost:3000/api/oms/adjustments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-ref-ok`,
        },
        body: JSON.stringify({
          loanId,
          intent: 'RETURN_CAPTURED',
          amountCents: 10_000,
        }),
      })
    );
    expect(refundRes.status).toBe(200);
    const refundJson = (await refundRes.json()) as { adjustmentRoute: string };
    expect(refundJson.adjustmentRoute).toBe('REFUND_LOAN');

    // Remaining $80.00 attempted past 120-day cliff -> 422 REFUND_WINDOW_EXPIRED_120D
    const expiredRes = await postAdjustments(
      new Request('http://localhost:3000/api/oms/adjustments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-ref-expired`,
        },
        body: JSON.stringify({
          loanId,
          intent: 'RETURN_CAPTURED',
          amountCents: 8_000,
          simulateExpired120d: true,
        }),
      })
    );
    expect(expiredRes.status).toBe(422);
    const expiredJson = (await expiredRes.json()) as { error: { code: string } };
    expect(expiredJson.error.code).toBe('REFUND_WINDOW_EXPIRED_120D');

    // Active chargeback dispute -> 403 DISPUTE_FREEZE_ACTIVE
    const frozenRes = await postAdjustments(
      new Request('http://localhost:3000/api/oms/adjustments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-frozen`,
        },
        body: JSON.stringify({
          loanId,
          intent: 'RETURN_CAPTURED',
          amountCents: 8_000,
          simulateDisputeFreeze: true,
        }),
      })
    );
    expect(frozenRes.status).toBe(403);
    const frozenJson = (await frozenRes.json()) as { error: { code: string } };
    expect(frozenJson.error.code).toBe('DISPUTE_FREEZE_ACTIVE');
  });

  it('TC-07 & Parity: Enforces Idempotency-Key replay, 409 in-flight, 403 drift, v0 HMAC webhooks, and Stripe parity', async () => {
    const orderId = createDynamicOrderId('TC07');
    const sharedKey = `idem-${orderId}-shared`;

    const firstAuth = await postAuthorize(
      new Request('http://localhost:3000/api/oms/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': sharedKey },
        body: JSON.stringify({
          checkoutToken: `CHK-${orderId}`,
          orderId,
          expectedTotalCents: 100_000,
        }),
      })
    );
    expect(firstAuth.status).toBe(200);
    const firstJson = (await firstAuth.json()) as { data: { loanId: string } };

    // Identical retry replays cached result
    const replayAuth = await postAuthorize(
      new Request('http://localhost:3000/api/oms/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': sharedKey },
        body: JSON.stringify({
          checkoutToken: `CHK-${orderId}`,
          orderId,
          expectedTotalCents: 100_000,
        }),
      })
    );
    expect(replayAuth.status).toBe(200);
    const replayJson = (await replayAuth.json()) as { idempotentReplay?: boolean };
    expect(replayJson.idempotentReplay).toBe(true);

    // Mutated payload under same key -> 403 IDEMPOTENCY_KEY_PARAMETER_MISMATCH
    const driftAuth = await postAuthorize(
      new Request('http://localhost:3000/api/oms/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': sharedKey },
        body: JSON.stringify({
          checkoutToken: `CHK-${orderId}`,
          orderId,
          expectedTotalCents: 90_000,
        }),
      })
    );
    expect(driftAuth.status).toBe(403);
    const driftJson = (await driftAuth.json()) as { error: { code: string } };
    expect(driftJson.error.code).toBe('IDEMPOTENCY_KEY_PARAMETER_MISMATCH');

    // Concurrent in-flight lock -> 409 IDEMPOTENCY_KEY_IN_FLIGHT
    const inFlightRes = await postCaptureShipment(
      new Request('http://localhost:3000/api/oms/shipments/SHP-LOCK/capture', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `idem-${orderId}-inflight`,
        },
        body: JSON.stringify({
          loanId: firstJson.data.loanId,
          orderId,
          amountCents: 18_000,
          simulateInFlightConflict: true,
        }),
      }),
      { params: Promise.resolve({ shipmentId: 'SHP-LOCK' }) }
    );
    expect(inFlightRes.status).toBe(409);
    const inFlightJson = (await inFlightRes.json()) as { error: { code: string } };
    expect(inFlightJson.error.code).toBe('IDEMPOTENCY_KEY_IN_FLIGHT');

    // Webhook v0 HMAC-SHA512 verification
    const rawEvent = JSON.stringify({ id: 'evt_tc07', type: 'transaction.captured', orderId });
    const validSig = signAffirmWebhookPayload(rawEvent, LOCAL_SIMULATOR_WEBHOOK_SECRET);

    const webhookOk = await postAffirmWebhook(
      new Request('http://localhost:3000/api/webhooks/affirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Affirm-Signature': validSig },
        body: rawEvent,
      })
    );
    expect(webhookOk.status).toBe(200);

    const webhookBad = await postAffirmWebhook(
      new Request('http://localhost:3000/api/webhooks/affirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Affirm-Signature': validSig },
        body: rawEvent.replace('evt_tc07', 'evt_forged'),
      })
    );
    expect(webhookBad.status).toBe(401);

    // Stripe vs Affirm Direct Orchestrator Parity route
    const parityRes = await postStripeParity(
      new Request('http://localhost:3000/api/parity/stripe-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          totalAmountCents: 100_000,
          trancheOneCents: 18_000,
          trancheTwoCents: 82_000,
        }),
      })
    );
    expect(parityRes.status).toBe(200);
  });
});

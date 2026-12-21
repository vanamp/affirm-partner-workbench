import { beforeEach, describe, expect, it } from 'vitest';
import {
  LocalSimulatorAdapter,
  configureSimulatedLoanChaosFlags,
  resetLocalSimulatorState,
} from '../adapters/localSimulator.adapter';
import {
  assertExplicitPositiveAmountCents,
  evaluateAuthExpirationWatchdog,
  evaluateCaptureGuardrails,
  planBifurcatedAdjustment,
  verifyPostAuthAmountParity,
} from '../services/omsGuardrails.service';

describe('omsGuardrails.service & LocalSimulatorAdapter — TC-01 through TC-07 invariants', () => {
  beforeEach(() => {
    resetLocalSimulatorState();
  });

  it('fails closed with 400 EXPLICIT_AMOUNT_REQUIRED when capture or refund amountCents is undefined, null, 0, or float', () => {
    for (const invalid of [undefined, null, 0, -500, 180.55]) {
      const cap = assertExplicitPositiveAmountCents(invalid, 'CAPTURE');
      expect(cap.ok).toBe(false);
      if (!cap.ok) {
        expect(cap.error.code).toBe('EXPLICIT_AMOUNT_REQUIRED');
        expect(cap.error.httpStatus).toBe(400);
      }
    }
  });

  it('executes compensating auto-void and returns 422 POST_AUTH_AMOUNT_MISMATCH_VOIDED on post-auth total drift (TC-03)', async () => {
    const parity = verifyPostAuthAmountParity(105_000, 100_000);
    expect(parity.ok).toBe(false);

    const simulator = new LocalSimulatorAdapter();
    const res = await simulator.authorize({
      checkoutToken: 'CHK-TAMPER-1',
      orderId: 'ORD-TC03',
      expectedTotalCents: 100_000,
      idempotencyKey: 'idem-tc03-auth',
      mismatchKeyFault: true,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('POST_AUTH_AMOUNT_MISMATCH_VOIDED');
      expect(res.error.httpStatus).toBe(422);
    }
  });

  it('completes TC-01 $1,000.00 split-shipment capture ($180.00 Day-1 + $820.00 Day-21) and blocks over-capture', async () => {
    const simulator = new LocalSimulatorAdapter();
    const auth = await simulator.authorize({
      checkoutToken: 'CHK-TC01',
      orderId: 'ORD-TC01',
      expectedTotalCents: 100_000,
      idempotencyKey: 'idem-tc01-auth',
    });
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;

    const cap1 = await simulator.capture({
      loanId: auth.data.loanId,
      orderId: 'ORD-TC01',
      shipmentId: 'SHP-1',
      amountCents: 18_000,
      carrier: 'UPS',
      trackingNumber: '1Z999',
      idempotencyKey: 'idem-tc01-cap1',
    });
    expect(cap1.ok).toBe(true);
    if (cap1.ok) {
      expect(cap1.data.remainingCapturableCents).toBe(82_000);
      expect(cap1.data.capturedAmountCents).toBe(18_000);
    }

    const overCap = await simulator.capture({
      loanId: auth.data.loanId,
      orderId: 'ORD-TC01',
      shipmentId: 'SHP-OVER',
      amountCents: 90_000,
      carrier: 'FedEx',
      trackingNumber: 'FX999',
      idempotencyKey: 'idem-tc01-over',
    });
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) {
      expect(overCap.error.code).toBe('CAPTURE_EXCEEDS_REMAINING_AUTH');
      expect(overCap.error.httpStatus).toBe(422);
    }

    const cap2 = await simulator.capture({
      loanId: auth.data.loanId,
      orderId: 'ORD-TC01',
      shipmentId: 'SHP-2',
      amountCents: 82_000,
      carrier: 'FedEx Freight',
      trackingNumber: 'FX820',
      idempotencyKey: 'idem-tc01-cap2',
    });
    expect(cap2.ok).toBe(true);

    const reconciled = await simulator.readLoanWithEvents(auth.data.loanId);
    expect(reconciled.ok).toBe(true);
    if (reconciled.ok) {
      expect(reconciled.data.status).toBe('CAPTURED');
      expect(reconciled.data.capturedAmountCents).toBe(100_000);
      expect(reconciled.data.remainingCapturableCents).toBe(0);
      expect(reconciled.data.events).toHaveLength(2);
    }
  });

  it('detects self-serve sandbox 409 SPLIT_CAPTURE_DISABLED_ON_MERCHANT (TC-04)', async () => {
    const simulator = new LocalSimulatorAdapter();
    const auth = await simulator.authorize({
      checkoutToken: 'CHK-TC04',
      orderId: 'ORD-TC04',
      expectedTotalCents: 100_000,
      idempotencyKey: 'idem-tc04-auth',
    });
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;

    const read = await simulator.readLoanWithEvents(auth.data.loanId);
    expect(read.ok).toBe(true);
    if (!read.ok) return;

    const check = evaluateCaptureGuardrails(read.data, 18_000, {
      splitCaptureDisabledOnMerchant: true,
    });
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.error.code).toBe('SPLIT_CAPTURE_DISABLED_ON_MERCHANT');
      expect(check.error.httpStatus).toBe(409);
    }
  });

  it('bifurcates unshipped cancellation to PARTIAL_VOID and shipped return to PARTIAL_REFUND (TC-05)', async () => {
    const simulator = new LocalSimulatorAdapter();
    const auth = await simulator.authorize({
      checkoutToken: 'CHK-TC05',
      orderId: 'ORD-TC05',
      expectedTotalCents: 100_000,
      idempotencyKey: 'idem-tc05-auth',
    });
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;

    await simulator.capture({
      loanId: auth.data.loanId,
      orderId: 'ORD-TC05',
      shipmentId: 'SHP-DAY1',
      amountCents: 18_000,
      carrier: 'UPS',
      trackingNumber: '1Z180',
      idempotencyKey: 'idem-tc05-cap1',
    });

    const afterCap1 = await simulator.readLoanWithEvents(auth.data.loanId);
    expect(afterCap1.ok).toBe(true);
    if (!afterCap1.ok) return;

    const voidPlan = planBifurcatedAdjustment(afterCap1.data, {
      intent: 'CANCEL_UNSHIPPED',
    });
    expect(voidPlan.ok).toBe(true);
    if (voidPlan.ok) {
      expect(voidPlan.value.route).toBe('VOID_LOAN');
      expect(voidPlan.value.amountCents).toBe(82_000);
      expect(voidPlan.value.expectedEventType).toBe('PARTIAL_VOID');
    }

    const voidRes = await simulator.voidLoan(auth.data.loanId, 82_000, 'idem-tc05-void');
    expect(voidRes.ok).toBe(true);

    const afterVoid = await simulator.readLoanWithEvents(auth.data.loanId);
    expect(afterVoid.ok).toBe(true);
    if (!afterVoid.ok) return;

    const refundPlan = planBifurcatedAdjustment(afterVoid.data, {
      intent: 'RETURN_CAPTURED',
      amountCents: 18_000,
    });
    expect(refundPlan.ok).toBe(true);
    if (refundPlan.ok) {
      expect(refundPlan.value.route).toBe('REFUND_LOAN');
      expect(refundPlan.value.amountCents).toBe(18_000);
    }

    const refundRes = await simulator.refundLoan(auth.data.loanId, 18_000, 'idem-tc05-ref');
    expect(refundRes.ok).toBe(true);

    const finalLoan = await simulator.readLoanWithEvents(auth.data.loanId);
    expect(finalLoan.ok).toBe(true);
    if (finalLoan.ok) {
      expect(finalLoan.data.status).toBe('PARTIALLY_VOIDED_AND_REFUNDED');
      expect(finalLoan.data.voidedAmountCents).toBe(82_000);
      expect(finalLoan.data.refundedAmountCents).toBe(18_000);
      expect(finalLoan.data.remainingCapturableCents).toBe(0);
    }
  });

  it('enforces 120-day refund cutoff (422), dispute freeze (403), and T-7d auth cliff watchdog (TC-06)', async () => {
    const simulator = new LocalSimulatorAdapter();
    const auth = await simulator.authorize({
      checkoutToken: 'CHK-TC06',
      orderId: 'ORD-TC06',
      expectedTotalCents: 100_000,
      idempotencyKey: 'idem-tc06-auth',
    });
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;

    configureSimulatedLoanChaosFlags(auth.data.loanId, { nearAuthCliff7d: true });
    const nearCliffLoan = await simulator.readLoanWithEvents(auth.data.loanId);
    expect(nearCliffLoan.ok).toBe(true);
    if (nearCliffLoan.ok) {
      const watchdog = evaluateAuthExpirationWatchdog(nearCliffLoan.data);
      expect(watchdog.isNearCliffWarning).toBe(true);
      expect(watchdog.watchdogBanner).toContain('T-7d Auth Cliff Alert');
    }

    configureSimulatedLoanChaosFlags(auth.data.loanId, { expiredRefund120d: true });
    await simulator.capture({
      loanId: auth.data.loanId,
      orderId: 'ORD-TC06',
      shipmentId: 'SHP-1',
      amountCents: 18_000,
      carrier: 'UPS',
      trackingNumber: '1Z180',
      idempotencyKey: 'idem-tc06-cap1',
    });

    const expiredRefund = await simulator.refundLoan(
      auth.data.loanId,
      18_000,
      'idem-tc06-expired-refund'
    );
    expect(expiredRefund.ok).toBe(false);
    if (!expiredRefund.ok) {
      expect(expiredRefund.error.code).toBe('REFUND_WINDOW_EXPIRED_120D');
      expect(expiredRefund.error.httpStatus).toBe(422);
    }

    configureSimulatedLoanChaosFlags(auth.data.loanId, { disputeFrozen: true });
    const frozenVoid = await simulator.voidLoan(auth.data.loanId, 82_000, 'idem-tc06-frozen-void');
    expect(frozenVoid.ok).toBe(false);
    if (!frozenVoid.ok) {
      expect(frozenVoid.error.code).toBe('DISPUTE_FREEZE_ACTIVE');
      expect(frozenVoid.error.httpStatus).toBe(403);
    }
  });
});

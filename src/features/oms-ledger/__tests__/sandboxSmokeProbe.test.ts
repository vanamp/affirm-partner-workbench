import { afterEach, describe, expect, it } from 'vitest';
import {
  formatPublicKeyFingerprint,
  runSandboxSmokeProbe,
} from '../services/sandboxSmokeProbe.service';

describe('sandboxSmokeProbe.service — Non-mutating credential probe & zero secret leakage', () => {
  const originalPub = process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY;
  const originalPriv = process.env.AFFIRM_PRIVATE_KEY;
  const originalStripe = process.env.STRIPE_SECRET_KEY;

  afterEach(() => {
    if (originalPub === undefined) delete process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY;
    else process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY = originalPub;

    if (originalPriv === undefined) delete process.env.AFFIRM_PRIVATE_KEY;
    else process.env.AFFIRM_PRIVATE_KEY = originalPriv;

    if (originalStripe === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalStripe;
  });

  it('Returns OFFLINE_SIMULATOR_READY and OFFLINE_SPEC_FALLBACK with zero outbound network calls when keys are absent', async () => {
    delete process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY;
    delete process.env.AFFIRM_PRIVATE_KEY;
    delete process.env.STRIPE_SECRET_KEY;

    let fetchCalls = 0;
    const stubFetch: typeof fetch = async () => {
      fetchCalls += 1;
      return new Response('{}', { status: 200 });
    };

    const report = await runSandboxSmokeProbe({ fetchImpl: stubFetch });
    expect(fetchCalls).toBe(0);
    expect(report.ok).toBe(true);
    expect(report.affirmProbe.status).toBe('OFFLINE_SIMULATOR_READY');
    expect(report.affirmProbe.publicKeyFingerprint).toBe('NOT_CONFIGURED');
    expect(report.affirmProbe.privateKeyState).toBe('NOT_CONFIGURED');
    expect(report.stripeProbe.status).toBe('OFFLINE_SPEC_FALLBACK');
  });

  it('Maps Affirm HTTP 404 on synthetic lookup to LIVE_AUTH_VERIFIED and redacts all private secrets', async () => {
    process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY = 'PUBLIC_SANDBOX_KEY_9876';
    process.env.AFFIRM_PRIVATE_KEY = 'PRIVATE_ULTRA_SECRET_VALUE_DO_NOT_LEAK_4455';
    process.env.STRIPE_SECRET_KEY = 'sk_test_STRIPE_PRIVATE_DO_NOT_LEAK_7788';

    const stubFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/api/v1/transactions/probe-nonexistent-smoke-check')) {
        return new Response(JSON.stringify({ status_code: 404, code: 'not-found' }), {
          status: 404,
        });
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    };

    const report = await runSandboxSmokeProbe({ fetchImpl: stubFetch });
    expect(report.ok).toBe(true);
    expect(report.affirmProbe.status).toBe('LIVE_AUTH_VERIFIED');
    expect(report.affirmProbe.publicKeyFingerprint).toBe('pub_...9876');
    expect(report.affirmProbe.privateKeyState).toBe('CONFIGURED_REDACTED');
    expect(report.stripeProbe.status).toBe('LIVE_STRIPE_TEST_VERIFIED');

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain('PRIVATE_ULTRA_SECRET_VALUE_DO_NOT_LEAK_4455');
    expect(serialized).not.toContain('4455');
    expect(serialized).not.toContain('sk_test_STRIPE_PRIVATE_DO_NOT_LEAK_7788');
    expect(serialized).not.toContain('7788');
  });

  it('Maps HTTP 401/403 to LIVE_AUTH_REJECTED and LIVE_STRIPE_AUTH_REJECTED with Dashboard remediation', async () => {
    process.env.NEXT_PUBLIC_AFFIRM_PUBLIC_KEY = 'PUBLIC_SANDBOX_BAD_1122';
    process.env.AFFIRM_PRIVATE_KEY = 'INVALID_PRIVATE_SECRET_KEY';
    process.env.STRIPE_SECRET_KEY = 'sk_test_INVALID_STRIPE_KEY';

    const stubFetch: typeof fetch = async () => new Response('Unauthorized', { status: 401 });

    const report = await runSandboxSmokeProbe({ fetchImpl: stubFetch });
    expect(report.ok).toBe(false);
    expect(report.affirmProbe.status).toBe('LIVE_AUTH_REJECTED');
    expect(report.affirmProbe.remediation).toContain('Affirm Sandbox Merchant Dashboard');
    expect(report.stripeProbe.status).toBe('LIVE_STRIPE_AUTH_REJECTED');
    expect(report.stripeProbe.remediation).toContain('Stripe Dashboard');
    expect(formatPublicKeyFingerprint('')).toBe('NOT_CONFIGURED');
  });
});

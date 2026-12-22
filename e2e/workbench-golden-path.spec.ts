import { expect, test } from '@playwright/test';

function attachRuntimeErrorSpies(
  page: import('@playwright/test').Page,
  options: { allowIntentional4xxNetworkStatuses?: boolean } = {}
) {
  const pageErrors: string[] = [];
  const unexpectedConsoleErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    if (msg.type() !== 'error') {
      return;
    }
    const text = msg.text();
    if (
      options.allowIntentional4xxNetworkStatuses &&
      /^Failed to load resource: the server responded with a status of 4\d\d\b/i.test(text)
    ) {
      return;
    }
    unexpectedConsoleErrors.push(text);
  });

  return { pageErrors, unexpectedConsoleErrors };
}

test.describe.serial('Affirm Partner Workbench — Serial Golden Path, PCI-DSS 4.0 CSP, /docs & TC-01..TC-07 Verification', () => {
  test('Merchant Storefront: enforces PCI-DSS 4.0 CSP headers, P.O. Box guardrail, dynamic SPA promo refresh, and clean $1,000.00 authorization', async ({
    page,
  }) => {
    const spies = attachRuntimeErrorSpies(page);

    const rootResponse = await page.goto('/');
    expect(rootResponse).not.toBeNull();
    const rootHeaders = rootResponse!.headers();
    expect(rootHeaders['content-security-policy']).toContain('cdn1-sandbox.affirm.com');
    expect(rootHeaders['content-security-policy']).not.toContain("'unsafe-eval'");
    expect(rootHeaders['x-content-type-options']).toBe('nosniff');
    expect(rootHeaders['x-frame-options']).toBe('DENY');

    await expect(page.getByTestId('merchant-storefront-view')).toBeVisible();
    await expect(page.getByTestId('topbar-adapter-mode')).toContainText(
      'LOCAL_DETERMINISTIC_SIMULATOR'
    );
    await expect(page.getByTestId('topnav-docs-link')).toBeVisible();

    // Dynamic SPA cart mutation triggers useAffirmPromo refresh without reload
    const initialRefreshes = Number(
      await page.getByTestId('affirm-promo-refresh-count').innerText()
    );
    await page.getByTestId('spa-dynamic-addon-toggle').check();
    await expect(page.getByTestId('storefront-order-total')).toHaveText('$1,060.00');
    const updatedRefreshes = Number(
      await page.getByTestId('affirm-promo-refresh-count').innerText()
    );
    expect(updatedRefreshes).toBeGreaterThan(initialRefreshes);
    await page.getByTestId('spa-dynamic-addon-toggle').uncheck();
    await expect(page.getByTestId('storefront-order-total')).toHaveText('$1,000.00');

    // TC-02 P.O. Box physical freight rejection with customer-friendly commercial UX
    await page.getByTestId('preset-pobox-street-btn').click();
    await page.getByTestId('merchant-checkout-submit').click();
    await expect(page.getByTestId('storefront-customer-notice')).toContainText('P.O. Box');

    // Restore valid street and authorize $1,000.00 split-shipment financing
    await page.getByTestId('preset-valid-street-btn').click();
    await page.getByTestId('merchant-checkout-submit').click();
    await expect(page.getByTestId('storefront-order-confirmation')).toContainText(
      'Financing Authorized'
    );

    await page.getByTestId('open-lab-from-confirmation').click();
    await expect(page.getByTestId('partner-se-lab-view')).toBeVisible();

    expect(spies.pageErrors).toEqual([]);
    expect(spies.unexpectedConsoleErrors).toEqual([]);
  });

  test('TC-01 Golden Path Split-Shipment Lifecycle via ?scenario=TC-01 query hydration', async ({
    page,
  }) => {
    const spies = attachRuntimeErrorSpies(page);

    await page.goto('/?scenario=TC-01');
    await expect(page.getByTestId('partner-se-lab-view')).toBeVisible();
    await expect(page.getByTestId('chaos-armed-badge')).toHaveText('GOLDEN_PATH_CLEAN');

    await page.getByTestId('oms-btn-authorize').click();
    await expect(page.getByTestId('oms-loan-status-badge')).toHaveText('AUTHORIZED_PENDING_SHIP');
    await expect(page.getByTestId('metric-authorized')).toHaveText('$1,000.00');
    await expect(page.getByTestId('metric-remaining')).toHaveText('$1,000.00');

    await page.getByTestId('oms-btn-capture-day1').click();
    await expect(page.getByTestId('oms-loan-status-badge')).toHaveText('PARTIALLY_CAPTURED');
    await expect(page.getByTestId('metric-captured')).toHaveText('$180.00');
    await expect(page.getByTestId('metric-remaining')).toHaveText('$820.00');

    await page.getByTestId('oms-btn-capture-day21').click();
    await expect(page.getByTestId('oms-loan-status-badge')).toHaveText('CAPTURED');
    await expect(page.getByTestId('metric-captured')).toHaveText('$1,000.00');
    await expect(page.getByTestId('metric-remaining')).toHaveText('$0.00');

    expect(spies.pageErrors).toEqual([]);
    expect(spies.unexpectedConsoleErrors).toEqual([]);
  });

  test('TC-03 through TC-07 Break-Fix Chaos Guardrails, Bifurcated Adjustments & 3-Way Orchestrator Parity', async ({
    page,
  }) => {
    const spies = attachRuntimeErrorSpies(page, { allowIntentional4xxNetworkStatuses: true });

    // TC-03 Post-Auth Tamper Auto-Void (422)
    await page.goto('/?scenario=TC-03');
    await expect(page.getByTestId('partner-se-lab-view')).toBeVisible();
    await page.getByTestId('oms-btn-authorize').click();
    await expect(page.getByTestId('oms-console-status-banner')).toContainText(
      'POST_AUTH_AMOUNT_MISMATCH_VOIDED'
    );

    // TC-05 Bifurcated Partial Void ($820.00) + Captured Refund ($180.00) & TC-04 Nullish Amount Check
    await page.getByTestId('scenario-pill-TC-05').click();
    await expect(page).toHaveURL(/scenario=TC-05/);
    await page.getByTestId('oms-btn-authorize').click();
    await expect(page.getByTestId('oms-loan-status-badge')).toHaveText('AUTHORIZED_PENDING_SHIP');

    // Toggle Switch 3 (omitCaptureAmount) to verify 400 EXPLICIT_AMOUNT_REQUIRED
    await page.getByTestId('chaos-switch-omitCaptureAmount').click();
    await page.getByTestId('oms-btn-capture-day1').click();
    await expect(page.getByTestId('oms-console-status-banner')).toContainText(
      'EXPLICIT_AMOUNT_REQUIRED'
    );

    // Disarm Switch 3, capture Day-1 $180.00, void unshipped $820.00, refund $180.00
    await page.getByTestId('chaos-switch-omitCaptureAmount').click();
    await page.getByTestId('oms-btn-capture-day1').click();
    await expect(page.getByTestId('oms-loan-status-badge')).toHaveText('PARTIALLY_CAPTURED');

    await page.getByTestId('oms-btn-void-unshipped').click();
    await expect(page.getByTestId('metric-voided')).toHaveText('$820.00');

    await page.getByTestId('oms-btn-refund-captured').click();
    await expect(page.getByTestId('oms-loan-status-badge')).toHaveText(
      'PARTIALLY_VOIDED_AND_REFUNDED'
    );
    await expect(page.getByTestId('metric-refunded')).toHaveText('$180.00');

    // TC-06 T-7d Auth Watchdog, 120d Refund Cliff (422) & Dispute Freeze (403)
    await page.getByTestId('scenario-pill-TC-06').click();
    await page.getByTestId('oms-btn-authorize').click();
    await expect(page.getByTestId('oms-auth-watchdog-alert')).toContainText('T-7d Auth Cliff Alert');
    await page.getByTestId('oms-btn-capture-day1').click();
    await page.getByTestId('oms-btn-refund-captured').click();
    await expect(page.getByTestId('oms-console-status-banner')).toContainText(
      'REFUND_WINDOW_EXPIRED_120D'
    );

    await page.getByTestId('chaos-switch-disputeFreeze').click();
    await page.getByTestId('oms-btn-void-unshipped').click();
    await expect(page.getByTestId('oms-console-status-banner')).toContainText(
      'DISPUTE_FREEZE_ACTIVE'
    );

    // TC-07 Idempotency Drift (403), Webhook v0 HMAC-SHA512 (200 & 401), and 3-Way Parity
    await page.getByTestId('scenario-pill-TC-07').click();
    await page.getByTestId('probe-idempotency-drift-btn').click();
    await expect(page.getByTestId('latest-telemetry-json')).toContainText(
      'IDEMPOTENCY_KEY_PARAMETER_MISMATCH'
    );

    await page.getByTestId('probe-webhook-valid-btn').click();
    await expect(page.getByTestId('latest-telemetry-json')).toContainText('"httpStatus": 200');

    await page.getByTestId('probe-webhook-tampered-btn').click();
    await expect(page.getByTestId('latest-telemetry-json')).toContainText(
      'INVALID_WEBHOOK_SIGNATURE'
    );

    await page.getByTestId('run-stripe-parity-btn').click();
    await expect(page.getByTestId('parity-card-affirm-direct')).toContainText(
      'MULTI-TRANCHE SPLIT READY'
    );
    await expect(page.getByTestId('parity-card-stripe')).toContainText('SINGLE CAPTURE ONLY');
    await expect(page.getByTestId('parity-card-shopify')).toContainText('PLATFORM-MEDIATED OMS');

    expect(spies.pageErrors).toEqual([]);
    expect(spies.unexpectedConsoleErrors).toEqual([]);
  });

  test('Interactive Diataxis /docs Cold-Start Reviewer Journey -> CSP Headers, Smoke Probe, Payload Playground, Signed Webhook cURL & Launch TC-04 Deep-Link', async ({
    page,
  }) => {
    const spies = attachRuntimeErrorSpies(page);

    // 1. Navigate directly to /docs and assert PCI-DSS 4.0 CSP (no 'unsafe-eval' in prod) & nosniff headers
    const docsResponse = await page.goto('/docs');
    expect(docsResponse).not.toBeNull();
    const docsHeaders = docsResponse!.headers();
    expect(docsHeaders['content-security-policy']).toContain('cdn1-sandbox.affirm.com');
    expect(docsHeaders['content-security-policy']).not.toContain("'unsafe-eval'");
    expect(docsHeaders['x-content-type-options']).toBe('nosniff');

    await expect(page.getByTestId('docs-sidebar-layout')).toBeVisible();
    await expect(page.getByTestId('cold-start-health-banner')).toContainText('Runtime healthy');
    await expect(page.getByTestId('health-affirm-mode-badge')).toHaveText(
      'Deterministic Simulator Active'
    );

    // 2. Trigger inline Live Credential Smoke Probe inside ColdStartHealthBanner (Run #1 -> Run #2)
    await expect(page.getByTestId('smoke-probe-result-panel')).toHaveCount(0);
    await page.getByTestId('run-smoke-probe-btn').click();
    const smokeProbePanel = page.getByTestId('smoke-probe-result-panel');
    await expect(smokeProbePanel).toBeVisible();
    await expect(smokeProbePanel).toContainText('Probe Run #1');
    await expect(smokeProbePanel).toContainText('OFFLINE_SIMULATOR_READY');
    await expect(smokeProbePanel).toContainText('OFFLINE_SPEC_FALLBACK');
    await expect(page.getByTestId('smoke-probe-checked-at')).toContainText('Checked:');

    await page.getByTestId('run-smoke-probe-btn').click();
    await expect(smokeProbePanel).toContainText('Probe Run #2');
    await expect(smokeProbePanel).toContainText('OFFLINE_SIMULATOR_READY');
    await expect(smokeProbePanel).toContainText('OFFLINE_SPEC_FALLBACK');

    // 3. Toggle a fault preset in PayloadDiffPlayground and assert live validation error renders
    await expect(page.getByTestId('payload-playground')).toBeVisible();
    await expect(page.getByTestId('playground-status-badge')).toHaveText(
      'PRE-FLIGHT PASS (6/6 RULES)'
    );
    await page.getByTestId('playground-preset-WAKE50_DISCOUNT_DRIFT').click();
    await expect(page.getByTestId('playground-status-badge')).toHaveText('PRE-FLIGHT BLOCKED');
    await expect(page.getByTestId('playground-validation-output')).toContainText(
      'TOTAL_DISCOUNT_MATH_MISMATCH'
    );

    // 4. Generate a Web Crypto v0 HMAC-SHA512 signed webhook curl command
    await page.getByTestId('generate-webhook-curl-btn').click();
    await expect(page.getByTestId('webhook-generator-badge')).toHaveText('v0 SHA-512 SIGNED');
    await expect(page.getByTestId('webhook-curl-output')).toContainText(
      'X-Affirm-Signature: t='
    );
    await expect(page.getByTestId('webhook-curl-output')).toContainText(',v0=');

    // 5. Traverse Diataxis sidebar to How-To Fault Drills and launch TC-04 into Workbench
    await page.getByTestId('docs-nav-how-to-se-devtools-fault-drills').click();
    await expect(page).toHaveURL(/\/docs\/how-to\/se-devtools-fault-drills$/);
    await page.getByTestId('launch-scenario-TC-04').click();

    await expect(page).toHaveURL(/\/\?scenario=TC-04$/);
    await expect(page.getByTestId('partner-se-lab-view')).toBeVisible();
    await expect(page.getByTestId('chaos-switch-omitCaptureAmount')).toHaveAttribute(
      'data-enabled',
      'true'
    );

    expect(spies.pageErrors).toEqual([]);
    expect(spies.unexpectedConsoleErrors).toEqual([]);
  });
});

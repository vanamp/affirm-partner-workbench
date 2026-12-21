'use client';

import React, { useMemo, useState } from 'react';
import { formatUsdFromCents } from '../../../lib/money';
import { PanelCard, StatusBadge } from '../../../components/ui';
import {
  buildCanonicalWatersportsCheckoutPayload,
  type AffirmCheckoutPayload,
} from '../schemas/checkout.schema';
import { validateAffirmPayload } from '../services/validateAffirmPayload';
import { useAffirmPromo } from '../hooks/useAffirmPromo';

export interface StorefrontOrderConfirmation {
  readonly orderId: string;
  readonly loanId: string;
  readonly authorizedTotalCents: number;
}

export interface MerchantStorefrontViewProps {
  readonly activeOrderId: string;
  readonly omitDiscountFaultActive: boolean;
  readonly postAuthTamperFaultActive: boolean;
  readonly onLoanAuthorized: (confirmation: StorefrontOrderConfirmation) => void;
  readonly onOpenDiagnosticLab: () => void;
}

export function MerchantStorefrontView({
  activeOrderId,
  omitDiscountFaultActive,
  postAuthTamperFaultActive,
  onLoanAuthorized,
  onOpenDiagnosticLab,
}: MerchantStorefrontViewProps) {
  const [shippingStreet, setShippingStreet] = useState<string>('742 Lakefront Embarcadero');
  const [includeAccessoryTowHandle, setIncludeAccessoryTowHandle] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [customerNotice, setCustomerNotice] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<StorefrontOrderConfirmation | null>(null);

  const checkoutPayload: AffirmCheckoutPayload = useMemo(() => {
    const base = buildCanonicalWatersportsCheckoutPayload({
      orderId: activeOrderId,
      shippingLine1: shippingStreet,
      omitDiscountFromTotal: omitDiscountFaultActive,
    });
    if (!includeAccessoryTowHandle) {
      return base;
    }
    const extraCents = 6_000;
    return {
      ...base,
      items: [
        ...base.items,
        {
          display_name: 'EVA Floating Carbon Tow Handle Upgrade (Day-1 Dispatch)',
          sku: 'SKU-TOW-HANDLE-EVA',
          unit_price: extraCents,
          qty: 1,
          item_image_url: 'https://localhost:3000/assets/tow-handle.png',
          item_url: 'http://localhost:3000/products/eva-tow-handle',
          fulfillment_window: 'DAY_1_WAREHOUSE',
        },
      ],
      total: base.total + extraCents,
    };
  }, [activeOrderId, shippingStreet, omitDiscountFaultActive, includeAccessoryTowHandle]);

  const promo = useAffirmPromo(checkoutPayload.total);

  async function handleAffirmCheckoutSubmit() {
    setCustomerNotice(null);
    const validation = validateAffirmPayload(checkoutPayload);

    if (!validation.valid) {
      const primaryMessage =
        validation.violations[0]?.customerMessage ??
        'Please review your shipping and bag details before continuing.';
      setCustomerNotice(primaryMessage);
      return;
    }

    setIsSubmitting(true);
    try {
      const simulatedCheckoutToken = `CHK-SIM-${Date.now()}`;
      const idempotencyKey = `idem-storefront-auth-${checkoutPayload.order_id}-${checkoutPayload.total}`;

      const response = await fetch('/api/oms/authorize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          checkoutToken: simulatedCheckoutToken,
          orderId: checkoutPayload.order_id,
          expectedTotalCents: checkoutPayload.total,
          mismatchKeyFault: postAuthTamperFaultActive,
        }),
      });

      const body = (await response.json()) as {
        ok?: boolean;
        data?: { loanId?: string; authorizedAmountCents?: number };
      };

      if (!response.ok || !body.ok || !body.data?.loanId) {
        setCustomerNotice(
          'We detected a change in your order summary while confirming financing. No charge was placed—please review your bag and try again.'
        );
        return;
      }

      const confirmed: StorefrontOrderConfirmation = {
        orderId: checkoutPayload.order_id,
        loanId: body.data.loanId,
        authorizedTotalCents: body.data.authorizedAmountCents ?? checkoutPayload.total,
      };
      setConfirmation(confirmed);
      onLoanAuthorized(confirmed);
    } catch {
      setCustomerNotice(
        'Financing checkout is temporarily unreachable. Please try again in a moment.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="wb-container" data-testid="merchant-storefront-view">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div>
          <span
            style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: '#4f46e5',
            }}
          >
            Pacific Wake &amp; Surf Co. — Flagship Split-Shipment Checkout
          </span>
          <h1 style={{ margin: '0.25rem 0 0', fontSize: '1.65rem', color: '#0f172a' }}>
            Custom Quiver &amp; Pro Rigging Bag
          </h1>
        </div>
        <StatusBadge label="0% APR Promotional Financing Eligible" tone="info" />
      </div>

      <div className="wb-grid-2">
        <PanelCard
          variant="light"
          title="Split-Fulfillment Bag Summary"
          subtitle="Items ship as soon as each warehouse or custom shaper bay completes prep."
          testId="storefront-cart-panel"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div
              style={{
                padding: '0.9rem',
                borderRadius: '0.65rem',
                background: '#f1f5f9',
                border: '1px solid #e2e8f0',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Shipment 1 — Ships Today (Austin Warehouse)</span>
                <span>{formatUsdFromCents(includeAccessoryTowHandle ? 24_000 : 18_000)}</span>
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', color: '#334155' }}>
                Pro Dyneema Wakesurf Rope &amp; Comp Vest Bundle ($200.00 less $20.00 Rigging
                Promo)
                {includeAccessoryTowHandle ? ' + EVA Carbon Tow Handle ($60.00)' : ''}
              </p>
            </div>

            <div
              style={{
                padding: '0.9rem',
                borderRadius: '0.65rem',
                background: '#f1f5f9',
                border: '1px solid #e2e8f0',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Shipment 2 — Ships in 21 Days (Custom Shaper Bay)</span>
                <span>{formatUsdFromCents(82_000)}</span>
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', color: '#334155' }}>
                Custom 5&apos;4&quot; Carbon Matrix Wakesurf Board — Hand-Laminated to Spec
              </p>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '0.5rem',
                borderTop: '1px solid #e2e8f0',
              }}
            >
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={includeAccessoryTowHandle}
                  onChange={(e) => setIncludeAccessoryTowHandle(e.target.checked)}
                  data-testid="spa-dynamic-addon-toggle"
                />
                Add EVA Floating Carbon Tow Handle (+$60.00)
              </label>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                Promo refreshes: <strong data-testid="affirm-promo-refresh-count">{promo.refreshCount}</strong>
              </span>
            </div>

            <div
              style={{
                background: '#eef2ff',
                border: '1px solid #c7d2fe',
                borderRadius: '0.65rem',
                padding: '0.85rem 1rem',
              }}
              data-testid="affirm-as-low-as-banner"
            >
              <div style={{ fontWeight: 700, color: '#312e81', fontSize: '0.92rem' }}>
                Pay over time with Affirm — as low as {promo.formattedMonthlyEstimate}/mo
              </div>
              <div style={{ fontSize: '0.8rem', color: '#4338ca', marginTop: '0.2rem' }}>
                12 monthly payments at 0% APR on {formatUsdFromCents(checkoutPayload.total)}. You
                are only captured as each shipment leaves our dock.
              </div>
            </div>
          </div>
        </PanelCard>

        <PanelCard
          variant="light"
          title="Freight Delivery & Financing Authorization"
          subtitle={`Order reference: ${checkoutPayload.order_id}`}
          testId="storefront-shipping-panel"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div>
              <label
                htmlFor="shipping-street-input"
                style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.35rem' }}
              >
                Street Delivery Address (Physical Carrier Required)
              </label>
              <input
                id="shipping-street-input"
                data-testid="storefront-shipping-street"
                className="wb-input-light"
                value={shippingStreet}
                onChange={(e) => setShippingStreet(e.target.value)}
              />
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="wb-btn wb-btn-outline-light"
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                  data-testid="preset-valid-street-btn"
                  onClick={() => setShippingStreet('742 Lakefront Embarcadero')}
                >
                  Use Valid Street
                </button>
                <button
                  type="button"
                  className="wb-btn wb-btn-outline-light"
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                  data-testid="preset-pobox-street-btn"
                  onClick={() => setShippingStreet('P.O. Box 442')}
                >
                  Test P.O. Box Address
                </button>
              </div>
            </div>

            <div
              style={{
                borderTop: '1px solid #e2e8f0',
                paddingTop: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.35rem',
                fontSize: '0.9rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Merchandise Subtotal</span>
                <span>{formatUsdFromCents(includeAccessoryTowHandle ? 108_000 : 102_000)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669' }}>
                <span>Day-1 Rigging Bundle Promo</span>
                <span>-{formatUsdFromCents(2_000)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>White-Glove Board Freight</span>
                <span>Free</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 800,
                  fontSize: '1.08rem',
                  marginTop: '0.35rem',
                }}
              >
                <span>Order Total</span>
                <span data-testid="storefront-order-total">
                  {formatUsdFromCents(checkoutPayload.total)}
                </span>
              </div>
            </div>

            {customerNotice ? (
              <div
                role="alert"
                data-testid="storefront-customer-notice"
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#991b1b',
                  borderRadius: '0.6rem',
                  padding: '0.75rem 0.9rem',
                  fontSize: '0.86rem',
                  fontWeight: 500,
                }}
              >
                {customerNotice}
              </div>
            ) : null}

            {confirmation ? (
              <div
                data-testid="storefront-order-confirmation"
                style={{
                  background: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  color: '#065f46',
                  borderRadius: '0.65rem',
                  padding: '0.9rem 1rem',
                  fontSize: '0.86rem',
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>
                  Financing Authorized — Order {confirmation.orderId}
                </div>
                <div>
                  Your {formatUsdFromCents(confirmation.authorizedTotalCents)} Affirm plan is
                  reserved. Shipment 1 dispatches today and Shipment 2 dispatches once custom board
                  curing finishes.
                </div>
                <button
                  type="button"
                  className="wb-btn wb-btn-primary"
                  style={{ marginTop: '0.65rem' }}
                  data-testid="open-lab-from-confirmation"
                  onClick={onOpenDiagnosticLab}
                >
                  Manage Split Fulfillment in Partner SE Lab
                </button>
              </div>
            ) : null}

            <button
              type="button"
              className="wb-btn wb-btn-primary"
              style={{ width: '100%', padding: '0.8rem 1rem', fontSize: '0.95rem' }}
              disabled={isSubmitting}
              data-testid="merchant-checkout-submit"
              onClick={handleAffirmCheckoutSubmit}
            >
              {isSubmitting
                ? 'Confirming with Affirm...'
                : `Continue with Affirm — ${formatUsdFromCents(checkoutPayload.total)}`}
            </button>
          </div>
        </PanelCard>
      </div>
    </div>
  );
}

'use client';

import React, { useMemo, useState } from 'react';
import { StatusBadge } from '../../../components/ui';
import {
  buildCanonicalWatersportsCheckoutPayload,
  validateAffirmPayload,
  type CheckoutValidationResult,
  type CheckoutValidationRuleCode,
} from '../../checkout-spa';

export interface PlaygroundPresetDefinition {
  readonly id:
    | 'VALID_SPLIT_CART'
    | 'WAKE50_DISCOUNT_DRIFT'
    | 'EMPTY_SKU'
    | 'PO_BOX_STREET'
    | 'FLOAT_DOLLAR_CENTS';
  readonly label: string;
  readonly expectedValid: boolean;
  readonly expectedRule?: CheckoutValidationRuleCode;
  readonly buildPayload: () => Record<string, unknown>;
}

export const PAYLOAD_PLAYGROUND_PRESETS: readonly PlaygroundPresetDefinition[] = [
  {
    id: 'VALID_SPLIT_CART',
    label: 'Valid $1,000.00 Split Cart',
    expectedValid: true,
    buildPayload: () =>
      buildCanonicalWatersportsCheckoutPayload() as unknown as Record<string, unknown>,
  },
  {
    id: 'WAKE50_DISCOUNT_DRIFT',
    label: 'Unsubtracted WAKE50 Discount Drift',
    expectedValid: false,
    expectedRule: 'TOTAL_DISCOUNT_MATH_MISMATCH',
    buildPayload: () => {
      const base = buildCanonicalWatersportsCheckoutPayload();
      return {
        ...base,
        discounts: {
          ...base.discounts,
          WAKE50: {
            discount_amount: 5_000,
            discount_display_name: 'WAKE50 Seasonal Flash Promo ($50.00 Off)',
          },
        },
        // Intentional fault: total stays 100,000c instead of subtracting 5,000c -> 95,000c
        total: 100_000,
      };
    },
  },
  {
    id: 'EMPTY_SKU',
    label: 'Null/Empty sku',
    expectedValid: false,
    expectedRule: 'INVALID_LINE_ITEM_METADATA',
    buildPayload: () => {
      const base = buildCanonicalWatersportsCheckoutPayload();
      const first = base.items[0]!;
      return {
        ...base,
        items: [{ ...first, sku: '' }, ...base.items.slice(1)],
      };
    },
  },
  {
    id: 'PO_BOX_STREET',
    label: 'P.O. Box Shipping Street',
    expectedValid: false,
    expectedRule: 'PO_BOX_SHIPPING_PROHIBITED',
    buildPayload: () =>
      buildCanonicalWatersportsCheckoutPayload({
        shippingLine1: 'P.O. Box 90210',
      }) as unknown as Record<string, unknown>,
  },
  {
    id: 'FLOAT_DOLLAR_CENTS',
    label: 'Float Dollar Cents',
    expectedValid: false,
    expectedRule: 'NON_INTEGER_OR_NEGATIVE_CENTS',
    buildPayload: () => {
      const base = buildCanonicalWatersportsCheckoutPayload();
      const first = base.items[0]!;
      return {
        ...base,
        items: [{ ...first, unit_price: 199.99 }, ...base.items.slice(1)],
      };
    },
  },
];

const REMEDIATION_BY_RULE: Readonly<Record<CheckoutValidationRuleCode, string>> = {
  NON_INTEGER_OR_NEGATIVE_CENTS:
    'Convert every dollar value using Math.round(dollars * 100) and verify Number.isSafeInteger(cents) && cents >= 0.',
  TOTAL_DISCOUNT_MATH_MISMATCH:
    'Recompute total = sum(items[i].unit_price * items[i].qty) + shipping_amount + tax_amount - sum(discounts[k].discount_amount).',
  INVALID_LINE_ITEM_METADATA:
    'Populate non-empty trimmed sku, display_name, valid HTTP/HTTPS item_url, and integer qty >= 1 on every line item.',
  PO_BOX_SHIPPING_PROHIBITED:
    'Require a physical carrier street address on oversized/split-shipment freight orders before opening affirm.checkout.',
  INVALID_MERCHANT_CONFIG:
    'Provide valid absolute HTTP/HTTPS user_confirmation_url, user_cancel_url, and a non-empty order_id.',
  UNSUPPORTED_CURRENCY:
    'Lock currency strictly to "USD" for US Direct Checkout sessions.',
};

export function PayloadDiffPlayground() {
  const defaultPreset = PAYLOAD_PLAYGROUND_PRESETS[0]!;
  const [activePresetId, setActivePresetId] = useState<string>(defaultPreset.id);
  const [rawJson, setRawJson] = useState<string>(() =>
    JSON.stringify(defaultPreset.buildPayload(), null, 2)
  );

  const evaluation = useMemo(():
    | { readonly syntaxOk: true; readonly result: CheckoutValidationResult }
    | { readonly syntaxOk: false; readonly parseError: string } => {
    try {
      const parsed: unknown = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { syntaxOk: false, parseError: 'Checkout payload root must be a JSON object.' };
      }
      return {
        syntaxOk: true,
        result: validateAffirmPayload(parsed as Record<string, unknown>),
      };
    } catch (err) {
      return {
        syntaxOk: false,
        parseError: err instanceof Error ? err.message : 'Malformed JSON syntax.',
      };
    }
  }, [rawJson]);

  function applyPreset(preset: PlaygroundPresetDefinition) {
    setActivePresetId(preset.id);
    setRawJson(JSON.stringify(preset.buildPayload(), null, 2));
  }

  const isPassing = evaluation.syntaxOk && evaluation.result.valid;

  return (
    <div className="docs-widget-box" data-testid="payload-playground">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.6rem',
          marginBottom: '0.85rem',
        }}
      >
        <div>
          <strong style={{ fontSize: '0.95rem' }}>
            Payload Diff &amp; Pre-Modal Guardrail Playground (validateAffirmPayload)
          </strong>
          <div style={{ fontSize: '0.79rem', color: '#94a3b8' }}>
            Click a fault preset or edit raw JSON below to test the 6-rule checkout-spa validator live.
          </div>
        </div>
        <StatusBadge
          label={isPassing ? 'PRE-FLIGHT PASS (6/6 RULES)' : 'PRE-FLIGHT BLOCKED'}
          tone={isPassing ? 'ok' : 'err'}
          testId="playground-status-badge"
        />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.85rem' }}>
        {PAYLOAD_PLAYGROUND_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="wb-scenario-pill"
            data-selected={activePresetId === preset.id ? 'true' : 'false'}
            data-testid={`playground-preset-${preset.id}`}
            onClick={() => applyPreset(preset)}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="wb-grid-2">
        <div>
          <label
            htmlFor="playground-json-textarea"
            style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: '0.3rem' }}
          >
            Editable Affirm Direct Checkout JSON Payload
          </label>
          <textarea
            id="playground-json-textarea"
            data-testid="playground-json-editor"
            className="docs-textarea"
            value={rawJson}
            onChange={(e) => {
              setActivePresetId('CUSTOM_EDIT');
              setRawJson(e.target.value);
            }}
          />
        </div>

        <div data-testid="playground-validation-output">
          <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginBottom: '0.3rem' }}>
            Real-Time Guardrail Evaluation &amp; Remediation
          </div>

          {!evaluation.syntaxOk ? (
            <div
              role="alert"
              style={{
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                borderRadius: '0.6rem',
                padding: '0.85rem',
                fontSize: '0.82rem',
                color: '#fca5a5',
              }}
            >
              <strong>JSON Parse Error:</strong> {evaluation.parseError}
            </div>
          ) : evaluation.result.valid ? (
            <div
              style={{
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.38)',
                borderRadius: '0.6rem',
                padding: '0.9rem',
                fontSize: '0.82rem',
                color: '#a7f3d0',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '0.35rem' }}>
                Payload Valid — Safe to Invoke affirm.checkout(payload)
              </div>
              <div>
                Items Subtotal: <code>{evaluation.result.computedItemsSubtotalCents}c</code> |
                Discounts Deducted: <code>-{evaluation.result.computedDiscountTotalCents}c</code> |
                Verified Total: <code>{evaluation.result.expectedTotalCents}c</code>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {evaluation.result.violations.map((violation, index) => (
                <div
                  key={`${violation.rule}-${violation.field}-${index}`}
                  role="alert"
                  style={{
                    background: 'rgba(239, 68, 68, 0.13)',
                    border: '1px solid rgba(239, 68, 68, 0.42)',
                    borderRadius: '0.6rem',
                    padding: '0.8rem',
                    fontSize: '0.8rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '0.4rem',
                      fontWeight: 700,
                      color: '#fca5a5',
                    }}
                  >
                    <span>{violation.rule}</span>
                    <code>{violation.field}</code>
                  </div>
                  <div style={{ marginTop: '0.3rem', color: '#f1f5f9' }}>
                    {violation.diagnosticDetail}
                  </div>
                  <div style={{ marginTop: '0.35rem', color: '#67e8f9', fontSize: '0.76rem' }}>
                    <strong>Remediation:</strong> {REMEDIATION_BY_RULE[violation.rule]}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

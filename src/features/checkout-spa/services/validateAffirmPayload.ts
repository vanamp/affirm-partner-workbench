import { isNonNegativeSafeIntCents } from '../../../lib/money';
import type { AffirmCheckoutPayload } from '../schemas/checkout.schema';

export type CheckoutValidationRuleCode =
  | 'NON_INTEGER_OR_NEGATIVE_CENTS'
  | 'TOTAL_DISCOUNT_MATH_MISMATCH'
  | 'INVALID_LINE_ITEM_METADATA'
  | 'PO_BOX_SHIPPING_PROHIBITED'
  | 'INVALID_MERCHANT_CONFIG'
  | 'UNSUPPORTED_CURRENCY';

export interface CheckoutValidationViolation {
  readonly rule: CheckoutValidationRuleCode;
  readonly field: string;
  readonly customerMessage: string;
  readonly diagnosticDetail: string;
}

export interface CheckoutValidationResult {
  readonly valid: boolean;
  readonly computedItemsSubtotalCents: number;
  readonly computedDiscountTotalCents: number;
  readonly expectedTotalCents: number;
  readonly actualTotalCents: number;
  readonly violations: readonly CheckoutValidationViolation[];
}

const PO_BOX_REGEX = /\b(?:p\.?\s*o\.?\s*box|post\s+office\s+box|postal\s+box|hc\s+\d+\s+box)\b/i;

function isValidHttpUrl(candidate: unknown): boolean {
  if (typeof candidate !== 'string' || candidate.trim().length === 0) {
    return false;
  }
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Pure 6-rule Affirm Direct Checkout payload pre-flight validator.
 * Executes prior to invoking `affirm.checkout(...)` so malformed totals, float cents,
 * unsubtracted discounts, or P.O. Box physical freight addresses fail closed pre-modal.
 */
export function validateAffirmPayload(
  payload: AffirmCheckoutPayload | Record<string, unknown>
): CheckoutValidationResult {
  const violations: CheckoutValidationViolation[] = [];
  const candidate = payload as Partial<AffirmCheckoutPayload>;

  const rawItems = Array.isArray(candidate.items) ? candidate.items : [];
  const rawDiscounts =
    candidate.discounts && typeof candidate.discounts === 'object' ? candidate.discounts : {};

  // Rule 1: Non-negative safe integer cents on every currency field
  const topCurrencyFields: Array<[string, unknown]> = [
    ['total', candidate.total],
    ['shipping_amount', candidate.shipping_amount],
    ['tax_amount', candidate.tax_amount],
  ];

  for (const [field, val] of topCurrencyFields) {
    if (!isNonNegativeSafeIntCents(val)) {
      violations.push({
        rule: 'NON_INTEGER_OR_NEGATIVE_CENTS',
        field,
        customerMessage:
          'We could not verify your cart pricing right now. Please refresh your bag and try again.',
        diagnosticDetail: `Field "${field}" must be a non-negative safe integer in cents; received ${String(val)}.`,
      });
    }
  }

  let computedItemsSubtotalCents = 0;
  let allItemNumericsValid = true;

  // Rule 3: Line-item metadata & positive integer qty + Rule 1 item unit_price check
  if (rawItems.length === 0) {
    violations.push({
      rule: 'INVALID_LINE_ITEM_METADATA',
      field: 'items',
      customerMessage: 'Your shopping bag is empty. Add at least one item before checking out.',
      diagnosticDetail: 'Affirm checkout payload requires at least one line item in items[].',
    });
    allItemNumericsValid = false;
  }

  rawItems.forEach((item, idx) => {
    if (!isNonNegativeSafeIntCents(item?.unit_price)) {
      allItemNumericsValid = false;
      violations.push({
        rule: 'NON_INTEGER_OR_NEGATIVE_CENTS',
        field: `items[${idx}].unit_price`,
        customerMessage:
          'One of the items in your bag has an invalid price. Please refresh your bag.',
        diagnosticDetail: `items[${idx}].unit_price must be a non-negative safe integer in cents; received ${String(item?.unit_price)}.`,
      });
    }

    const validQty =
      typeof item?.qty === 'number' && Number.isSafeInteger(item.qty) && item.qty >= 1;
    if (!validQty) {
      allItemNumericsValid = false;
      violations.push({
        rule: 'INVALID_LINE_ITEM_METADATA',
        field: `items[${idx}].qty`,
        customerMessage: 'Item quantities must be whole numbers of 1 or more.',
        diagnosticDetail: `items[${idx}].qty must be a positive safe integer; received ${String(item?.qty)}.`,
      });
    }

    if (typeof item?.sku !== 'string' || item.sku.trim().length === 0) {
      violations.push({
        rule: 'INVALID_LINE_ITEM_METADATA',
        field: `items[${idx}].sku`,
        customerMessage: 'An item in your bag is missing catalog details. Please re-add it.',
        diagnosticDetail: `items[${idx}].sku must be a non-empty string.`,
      });
    }

    if (typeof item?.display_name !== 'string' || item.display_name.trim().length === 0) {
      violations.push({
        rule: 'INVALID_LINE_ITEM_METADATA',
        field: `items[${idx}].display_name`,
        customerMessage: 'An item in your bag is missing its product title.',
        diagnosticDetail: `items[${idx}].display_name must be a non-empty string.`,
      });
    }

    if (!isValidHttpUrl(item?.item_url)) {
      violations.push({
        rule: 'INVALID_LINE_ITEM_METADATA',
        field: `items[${idx}].item_url`,
        customerMessage: 'An item in your bag has an invalid product link.',
        diagnosticDetail: `items[${idx}].item_url must be a valid HTTP/HTTPS URL; received ${String(item?.item_url)}.`,
      });
    }

    if (isNonNegativeSafeIntCents(item?.unit_price) && validQty) {
      computedItemsSubtotalCents += item.unit_price * item.qty;
    }
  });

  let computedDiscountTotalCents = 0;
  let allDiscountsValid = true;
  for (const [discountCode, entry] of Object.entries(rawDiscounts)) {
    const amount = entry?.discount_amount;
    if (!isNonNegativeSafeIntCents(amount)) {
      allDiscountsValid = false;
      violations.push({
        rule: 'NON_INTEGER_OR_NEGATIVE_CENTS',
        field: `discounts.${discountCode}.discount_amount`,
        customerMessage: 'A promotional discount could not be applied cleanly. Please re-apply your code.',
        diagnosticDetail: `discounts.${discountCode}.discount_amount must be a non-negative safe integer in cents; received ${String(amount)}.`,
      });
    } else {
      computedDiscountTotalCents += amount;
    }
  }

  // Rule 2: Explicit discount subtraction math
  const shippingCents = isNonNegativeSafeIntCents(candidate.shipping_amount)
    ? candidate.shipping_amount
    : 0;
  const taxCents = isNonNegativeSafeIntCents(candidate.tax_amount) ? candidate.tax_amount : 0;
  const actualTotalCents = typeof candidate.total === 'number' ? candidate.total : NaN;
  const expectedTotalCents =
    computedItemsSubtotalCents + shippingCents + taxCents - computedDiscountTotalCents;

  if (
    allItemNumericsValid &&
    allDiscountsValid &&
    isNonNegativeSafeIntCents(candidate.shipping_amount) &&
    isNonNegativeSafeIntCents(candidate.tax_amount) &&
    isNonNegativeSafeIntCents(candidate.total)
  ) {
    if (expectedTotalCents < 0 || candidate.total !== expectedTotalCents) {
      violations.push({
        rule: 'TOTAL_DISCOUNT_MATH_MISMATCH',
        field: 'total',
        customerMessage:
          'Your order total is out of sync with active promotions. Please refresh your checkout summary.',
        diagnosticDetail: `Checkout total mismatch: expected ${expectedTotalCents}c (items ${computedItemsSubtotalCents}c + shipping ${shippingCents}c + tax ${taxCents}c - discounts ${computedDiscountTotalCents}c), received ${candidate.total}c.`,
      });
    }
  }

  // Rule 4: P.O. Box regex rejection on physical freight shipping street lines
  const shippingLine1 = candidate.shipping?.address?.line1 ?? '';
  const shippingLine2 = candidate.shipping?.address?.line2 ?? '';
  if (PO_BOX_REGEX.test(shippingLine1) || PO_BOX_REGEX.test(shippingLine2)) {
    violations.push({
      rule: 'PO_BOX_SHIPPING_PROHIBITED',
      field: 'shipping.address.line1',
      customerMessage:
        'Oversized watersports gear and custom wakesurf boards require carrier street delivery and cannot ship to a P.O. Box.',
      diagnosticDetail: `Physical split-shipment freight rejected P.O. Box street line ("${shippingLine1}" ${shippingLine2 ? `/ "${shippingLine2}"` : ''}).`,
    });
  }

  // Rule 5: Valid merchant confirmation/cancel URLs and order_id
  if (
    !isValidHttpUrl(candidate.merchant?.user_confirmation_url) ||
    !isValidHttpUrl(candidate.merchant?.user_cancel_url) ||
    typeof candidate.order_id !== 'string' ||
    candidate.order_id.trim().length === 0
  ) {
    violations.push({
      rule: 'INVALID_MERCHANT_CONFIG',
      field: 'merchant',
      customerMessage: 'Checkout configuration is temporarily unavailable. Please try again shortly.',
      diagnosticDetail:
        'Payload requires valid HTTP/HTTPS merchant.user_confirmation_url, merchant.user_cancel_url, and non-empty order_id.',
    });
  }

  // Rule 6: Strict USD currency lock
  if (candidate.currency !== 'USD') {
    violations.push({
      rule: 'UNSUPPORTED_CURRENCY',
      field: 'currency',
      customerMessage: 'Pay-over-time financing is currently available for USD orders only.',
      diagnosticDetail: `Affirm US Direct Checkout requires currency === "USD"; received "${String(candidate.currency)}".`,
    });
  }

  return {
    valid: violations.length === 0,
    computedItemsSubtotalCents,
    computedDiscountTotalCents,
    expectedTotalCents,
    actualTotalCents,
    violations,
  };
}

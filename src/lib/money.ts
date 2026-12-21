/**
 * Pure integer-cent financial arithmetic utilities.
 * All currency amounts in affirm-partner-workbench are non-negative safe integers in USD cents.
 */

const USD_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function isNonNegativeSafeIntCents(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isPositiveSafeIntCents(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function assertNonNegativeSafeIntCents(value: unknown, fieldName: string): number {
  if (!isNonNegativeSafeIntCents(value)) {
    throw new TypeError(
      `Expected ${fieldName} to be a non-negative safe integer in cents, received: ${String(value)}`
    );
  }
  return value;
}

export function assertPositiveSafeIntCents(value: unknown, fieldName: string): number {
  if (!isPositiveSafeIntCents(value)) {
    throw new TypeError(
      `Expected ${fieldName} to be a positive safe integer in cents, received: ${String(value)}`
    );
  }
  return value;
}

export function dollarsToCents(dollars: number): number {
  if (typeof dollars !== 'number' || !Number.isFinite(dollars) || dollars < 0) {
    throw new RangeError(`Invalid dollar amount for cent conversion: ${String(dollars)}`);
  }
  const rounded = Math.round(dollars * 100);
  return assertNonNegativeSafeIntCents(rounded, 'dollarsToCents');
}

export function sumCents(values: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < values.length; i += 1) {
    const item = assertNonNegativeSafeIntCents(values[i], `values[${i}]`);
    total += item;
    if (!Number.isSafeInteger(total)) {
      throw new RangeError('Integer cent summation exceeded Number.MAX_SAFE_INTEGER');
    }
  }
  return total;
}

export function formatUsdFromCents(cents: number): string {
  if (typeof cents !== 'number' || !Number.isSafeInteger(cents)) {
    throw new TypeError(`Cannot format non-integer cent value: ${String(cents)}`);
  }
  return USD_FORMATTER.format(cents / 100);
}

export function estimateZeroAprMonthlyCents(totalCents: number, termMonths = 12): number {
  assertNonNegativeSafeIntCents(totalCents, 'totalCents');
  if (!Number.isSafeInteger(termMonths) || termMonths <= 0) {
    throw new RangeError(`Invalid installment termMonths: ${String(termMonths)}`);
  }
  return Math.round(totalCents / termMonths);
}

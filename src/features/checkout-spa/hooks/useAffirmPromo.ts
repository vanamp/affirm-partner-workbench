'use client';

import { useEffect, useState } from 'react';
import { estimateZeroAprMonthlyCents, formatUsdFromCents } from '../../../lib/money';

export interface AffirmPromoLifecycleState {
  readonly sdkMode: 'AFFIRM_JS_LIVE' | 'HEADLESS_LOCAL_PREVIEW';
  readonly refreshCount: number;
  readonly lastRefreshedTotalCents: number;
  readonly formattedMonthlyEstimate: string;
}

/**
 * Headless SPA lifecycle hook managing `affirm.ui.ready` and `affirm.ui.refresh()`
 * whenever dynamic cart totals or promotional discounts mutate without a full page reload.
 */
export function useAffirmPromo(totalCents: number): AffirmPromoLifecycleState {
  const safeCents =
    typeof totalCents === 'number' && Number.isSafeInteger(totalCents) && totalCents >= 0
      ? totalCents
      : 0;

  const [sdkMode, setSdkMode] = useState<'AFFIRM_JS_LIVE' | 'HEADLESS_LOCAL_PREVIEW'>(
    'HEADLESS_LOCAL_PREVIEW'
  );
  const [refreshCount, setRefreshCount] = useState<number>(0);

  useEffect(() => {
    const win = typeof window !== 'undefined' ? window : undefined;
    if (win?.affirm?.ui) {
      win.affirm.ui.ready(() => {
        win.affirm?.ui.refresh();
        setSdkMode('AFFIRM_JS_LIVE');
        setRefreshCount((prev) => prev + 1);
      });
    } else {
      setSdkMode('HEADLESS_LOCAL_PREVIEW');
      setRefreshCount((prev) => prev + 1);
    }
  }, [safeCents]);

  const monthlyCents = estimateZeroAprMonthlyCents(safeCents, 12);

  return {
    sdkMode,
    refreshCount,
    lastRefreshedTotalCents: safeCents,
    formattedMonthlyEstimate: formatUsdFromCents(monthlyCents),
  };
}

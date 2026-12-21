'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  TC_SCENARIO_PRESETS,
  getScenarioPresetById,
  type ScenarioId,
  type ScenarioPreset,
} from '../presets/tcScenarios';

export interface ScenarioQuerySyncResult {
  readonly activeScenario: ScenarioPreset;
  readonly selectScenario: (scenarioId: ScenarioId) => void;
}

/**
 * Synchronizes active `TC-01`..`TC-07` Break-Fix scenario preset with `?scenario=TC-0X`
 * in the browser query string without triggering Next.js static prerender bailouts.
 */
export function useScenarioQuerySync(
  onScenarioApplied?: (preset: ScenarioPreset) => void
): ScenarioQuerySyncResult {
  const [activeScenario, setActiveScenario] = useState<ScenarioPreset>(TC_SCENARIO_PRESETS[0]!);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const initialQuery = params.get('scenario');
    if (initialQuery) {
      const resolved = getScenarioPresetById(initialQuery);
      setActiveScenario(resolved);
      onScenarioApplied?.(resolved);
    }
    // Hydrate once from URL query on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectScenario = useCallback(
    (scenarioId: ScenarioId) => {
      const resolved = getScenarioPresetById(scenarioId);
      setActiveScenario(resolved);
      onScenarioApplied?.(resolved);

      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('scenario', resolved.id);
        window.history.replaceState({}, '', url.toString());
      }
    },
    [onScenarioApplied]
  );

  return { activeScenario, selectScenario };
}

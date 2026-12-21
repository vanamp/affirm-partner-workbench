'use client';

import React from 'react';
import { PanelCard, StatusBadge } from '../../../components/ui';
import {
  TC_SCENARIO_PRESETS,
  type ChaosSwitchState,
  type ScenarioId,
  type ScenarioPreset,
} from '../presets/tcScenarios';

export interface ChaosSwitchBarProps {
  readonly activeScenario: ScenarioPreset;
  readonly switches: ChaosSwitchState;
  readonly onSelectScenario: (id: ScenarioId) => void;
  readonly onToggleSwitch: (key: keyof ChaosSwitchState) => void;
  readonly onResetAll: () => void;
}

interface SwitchDescriptor {
  readonly key: keyof ChaosSwitchState;
  readonly label: string;
  readonly faultBadge: string;
  readonly description: string;
}

const FIVE_CHAOS_SWITCHES: readonly SwitchDescriptor[] = [
  {
    key: 'omitDiscountMath',
    label: '1. Omit Discount Math',
    faultBadge: 'TC-02 Drift',
    description: 'Skips - sum(discounts) so total sends 102,000c instead of 100,000c.',
  },
  {
    key: 'postAuthTamper',
    label: '2. Post-Auth Total Tamper',
    faultBadge: '422 Auto-Void',
    description: 'Injects +$50.00 mid-flight auth drift to trigger immediate compensating voidLoan.',
  },
  {
    key: 'omitCaptureAmount',
    label: '3. Nullish Capture/Refund Amt',
    faultBadge: '400 Fail-Closed',
    description: 'Omits amountCents (sends null) to test protection against 100% full-loan capture.',
  },
  {
    key: 'expiredRefund120d',
    label: '4. Simulate T+121d Refund Cliff',
    faultBadge: '422 120d Cutoff',
    description: 'Ages captured loan beyond Affirm 120-day refund_expires window.',
  },
  {
    key: 'disputeFreeze',
    label: '5. Active Chargeback Freeze',
    faultBadge: '403 Dispute Lock',
    description: 'Locks void and refund mutations under an open consumer chargeback dispute.',
  },
];

export function ChaosSwitchBar({
  activeScenario,
  switches,
  onSelectScenario,
  onToggleSwitch,
  onResetAll,
}: ChaosSwitchBarProps) {
  const activeCount = FIVE_CHAOS_SWITCHES.filter((item) => switches[item.key]).length;

  return (
    <PanelCard
      title="SE Break-Fix Chaos Bar & TC-01..TC-07 Scenario Hydration"
      subtitle={`${activeScenario.id}: ${activeScenario.headline} — Expected: ${activeScenario.expectedHttpOutcome}`}
      badge={
        <StatusBadge
          label={activeCount === 0 ? 'GOLDEN_PATH_CLEAN' : `${activeCount} FAULT(S) ARMED`}
          tone={activeCount === 0 ? 'ok' : 'warn'}
          testId="chaos-armed-badge"
        />
      }
      testId="se-chaos-switch-bar"
    >
      <div className="wb-scenario-bar" role="tablist" aria-label="Canonical Test Scenarios">
        {TC_SCENARIO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            role="tab"
            aria-selected={activeScenario.id === preset.id}
            data-selected={activeScenario.id === preset.id ? 'true' : 'false'}
            data-testid={`scenario-pill-${preset.id}`}
            className="wb-scenario-pill"
            onClick={() => onSelectScenario(preset.id)}
          >
            {preset.shortTitle}
          </button>
        ))}
        <button
          type="button"
          className="wb-scenario-pill"
          data-testid="chaos-reset-btn"
          onClick={onResetAll}
        >
          Reset Clean State
        </button>
      </div>

      <div className="wb-chaos-grid">
        {FIVE_CHAOS_SWITCHES.map((sw) => {
          const enabled = switches[sw.key];
          return (
            <button
              key={sw.key}
              type="button"
              className="wb-switch-tile"
              data-enabled={enabled ? 'true' : 'false'}
              data-testid={`chaos-switch-${sw.key}`}
              aria-pressed={enabled}
              onClick={() => onToggleSwitch(sw.key)}
              style={{ textAlign: 'left', color: 'inherit' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  gap: '0.4rem',
                }}
              >
                <span style={{ fontWeight: 700, fontSize: '0.83rem' }}>{sw.label}</span>
                <StatusBadge
                  label={enabled ? 'ARMED' : sw.faultBadge}
                  tone={enabled ? 'warn' : 'info'}
                />
              </div>
              <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{sw.description}</span>
            </button>
          );
        })}
      </div>
    </PanelCard>
  );
}

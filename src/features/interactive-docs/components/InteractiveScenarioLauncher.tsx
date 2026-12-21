'use client';

import Link from 'next/link';
import React from 'react';
import { StatusBadge } from '../../../components/ui';
import { TC_SCENARIO_PRESETS } from '../../fault-injector';

export function InteractiveScenarioLauncher() {
  return (
    <div className="docs-widget-box" data-testid="interactive-scenario-launcher">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '0.9rem',
        }}
      >
        <div>
          <strong style={{ fontSize: '0.96rem' }}>
            Interactive Workbench Scenario Launcher (TC-01 through TC-07)
          </strong>
          <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
            Sourced directly from the canonical fault-injector preset barrel with automatic ?scenario=TC-0X hydration.
          </div>
        </div>
        <StatusBadge label={`${TC_SCENARIO_PRESETS.length} Canonical Drills`} tone="info" />
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {TC_SCENARIO_PRESETS.map((preset) => (
          <div
            key={preset.id}
            style={{
              background: '#0b1020',
              border: '1px solid rgba(148, 163, 184, 0.24)',
              borderRadius: '0.65rem',
              padding: '0.9rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '0.65rem',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.4rem',
                  marginBottom: '0.35rem',
                }}
              >
                <StatusBadge
                  label={preset.id}
                  tone={preset.id === 'TC-01' ? 'ok' : 'warn'}
                />
                <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                  {preset.defaultPersona}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#f1f5f9' }}>
                {preset.headline}
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: '#cbd5e1' }}>
                {preset.financialInvariant}
              </p>
              <div
                style={{
                  marginTop: '0.45rem',
                  fontSize: '0.74rem',
                  fontFamily: 'var(--font-mono)',
                  color: '#67e8f9',
                }}
              >
                Expected: {preset.expectedHttpOutcome}
              </div>
            </div>

            <Link
              href={`/?scenario=${preset.id}`}
              data-testid={`launch-scenario-${preset.id}`}
              className="wb-btn wb-btn-primary"
              style={{ textDecoration: 'none', width: '100%', fontSize: '0.82rem' }}
            >
              {`Launch ${preset.id} in Workbench ->`}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

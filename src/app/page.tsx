'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useState } from 'react';
import { PanelCard, StatusBadge } from '../components/ui';
import { MerchantStorefrontView } from '../features/checkout-spa';
import {
  ChaosSwitchBar,
  DEFAULT_CHAOS_SWITCH_STATE,
  DevToolsTelemetryInspector,
  useScenarioQuerySync,
  type ChaosSwitchState,
  type ScenarioPreset,
} from '../features/fault-injector';
import { INTERACTIVE_DOCS_REGISTRY } from '../features/interactive-docs';
import { OmsLedgerConsole, type OmsTelemetryRecord } from '../features/oms-ledger';
import { OrchestratorParityTab } from '../features/orchestrator-parity';

type ActivePersona = 'MERCHANT_STOREFRONT' | 'PARTNER_SE_LAB';

export default function WorkbenchHomePage() {
  const [persona, setPersona] = useState<ActivePersona>('MERCHANT_STOREFRONT');
  const [chaos, setChaos] = useState<ChaosSwitchState>(DEFAULT_CHAOS_SWITCH_STATE);
  const [activeOrderId, setActiveOrderId] = useState<string>('ORD-WAKE-1000');
  const [activeLoanId, setActiveLoanId] = useState<string | null>(null);
  const [adapterMode, setAdapterMode] = useState<string>('LOCAL_DETERMINISTIC_SIMULATOR');
  const [latestTelemetry, setLatestTelemetry] = useState<OmsTelemetryRecord | null>(null);

  const handleScenarioApplied = useCallback((preset: ScenarioPreset) => {
    setChaos(preset.switches);
    setPersona(preset.defaultPersona);
    setActiveOrderId(`ORD-WAKE-${preset.id}`);
  }, []);

  const { activeScenario, selectScenario } = useScenarioQuerySync(handleScenarioApplied);

  useEffect(() => {
    void fetch('/api/system/health')
      .then((res) => res.json())
      .then((data: { adapterMode?: string }) => {
        if (data.adapterMode) {
          setAdapterMode(data.adapterMode);
        }
      })
      .catch(() => undefined);
  }, []);

  function toggleChaosSwitch(key: keyof ChaosSwitchState) {
    setChaos((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="wb-shell">
      <header className="wb-topbar">
        <div className="wb-brand">
          <span className="wb-brand-mark">A</span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Affirm Partner Workbench</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
              Split-Shipment OMS Strategy Boundary &amp; Break-Fix Diagnostic Lab
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <StatusBadge label={adapterMode} tone="info" testId="topbar-adapter-mode" />
          <Link
            href="/docs"
            data-testid="topnav-docs-link"
            className="wb-btn wb-btn-secondary"
            style={{ textDecoration: 'none', padding: '0.42rem 0.8rem', fontSize: '0.82rem' }}
          >
            Interactive Docs (/docs)
          </Link>
          <div className="wb-persona-tabs" role="navigation" aria-label="Persona Switcher">
            <button
              type="button"
              className="wb-persona-btn"
              data-active={persona === 'MERCHANT_STOREFRONT' ? 'true' : 'false'}
              data-testid="persona-tab-storefront"
              onClick={() => setPersona('MERCHANT_STOREFRONT')}
            >
              Merchant Storefront
            </button>
            <button
              type="button"
              className="wb-persona-btn"
              data-active={persona === 'PARTNER_SE_LAB' ? 'true' : 'false'}
              data-testid="persona-tab-se-lab"
              onClick={() => setPersona('PARTNER_SE_LAB')}
            >
              Partner SE Diagnostic Lab
            </button>
          </div>
        </div>
      </header>

      {persona === 'MERCHANT_STOREFRONT' ? (
        <main className="wb-main-storefront">
          <MerchantStorefrontView
            activeOrderId={activeOrderId}
            omitDiscountFaultActive={chaos.omitDiscountMath}
            postAuthTamperFaultActive={chaos.postAuthTamper}
            onLoanAuthorized={(confirmed) => setActiveLoanId(confirmed.loanId)}
            onOpenDiagnosticLab={() => setPersona('PARTNER_SE_LAB')}
          />
        </main>
      ) : (
        <main className="wb-main-lab" data-testid="partner-se-lab-view">
          <div className="wb-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <ChaosSwitchBar
              activeScenario={activeScenario}
              switches={chaos}
              onSelectScenario={selectScenario}
              onToggleSwitch={toggleChaosSwitch}
              onResetAll={() => setChaos(DEFAULT_CHAOS_SWITCH_STATE)}
            />

            <div className="wb-grid-2">
              <OmsLedgerConsole
                orderId={activeOrderId}
                activeLoanId={activeLoanId}
                chaos={chaos}
                onLoanChanged={setActiveLoanId}
                onRecordTelemetry={setLatestTelemetry}
              />
              <DevToolsTelemetryInspector
                adapterMode={adapterMode}
                publicKeyPreview=""
                activeOrderId={activeOrderId}
                latestTelemetry={latestTelemetry}
                onRecordTelemetry={setLatestTelemetry}
              />
            </div>

            <OrchestratorParityTab />

            <PanelCard
              title="Diataxis Architecture & Playbook Registry"
              subtitle="Indexed reference modules prepared for Partner SE architectural reviews."
              testId="interactive-docs-registry-panel"
            >
              <div className="wb-chaos-grid">
                {INTERACTIVE_DOCS_REGISTRY.map((doc) => (
                  <Link
                    key={doc.slug}
                    href={doc.href}
                    className="wb-switch-tile"
                    style={{ textDecoration: 'none', color: 'inherit' }}
                  >
                    <StatusBadge label={doc.quadrant} tone="info" />
                    <strong style={{ fontSize: '0.85rem' }}>{doc.title}</strong>
                    <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>{doc.summary}</span>
                  </Link>
                ))}
              </div>
            </PanelCard>
          </div>
        </main>
      )}
    </div>
  );
}

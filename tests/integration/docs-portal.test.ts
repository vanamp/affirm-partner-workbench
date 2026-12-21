import { describe, expect, it } from 'vitest';
import { validateAffirmPayload } from '../../src/features/checkout-spa';
import { TC_SCENARIO_PRESETS } from '../../src/features/fault-injector';
import {
  INTERACTIVE_DOCS_REGISTRY,
  PAYLOAD_PLAYGROUND_PRESETS,
  getRootColdStartDoc,
  listInteractiveDocsByQuadrant,
  resolveInteractiveDocBySlug,
} from '../../src/features/interactive-docs';

describe('Interactive Diataxis /docs Portal Registry & Cold-Start Widget Contracts', () => {
  it('Populates all 4 Diataxis quadrants with complete, non-empty technical guides and lands /docs on the 5-Minute Cold Start', () => {
    const rootDoc = getRootColdStartDoc();
    expect(rootDoc.href).toBe('/docs');
    expect(rootDoc.quadrant).toBe('TUTORIAL');
    expect(rootDoc.topWidgets).toContain('COLD_START_HEALTH_BANNER');

    expect(listInteractiveDocsByQuadrant('TUTORIAL').length).toBeGreaterThanOrEqual(1);
    expect(listInteractiveDocsByQuadrant('HOW_TO_GUIDE').length).toBeGreaterThanOrEqual(2);
    expect(listInteractiveDocsByQuadrant('REFERENCE').length).toBeGreaterThanOrEqual(3);
    expect(listInteractiveDocsByQuadrant('EXPLANATION').length).toBeGreaterThanOrEqual(3);

    for (const entry of INTERACTIVE_DOCS_REGISTRY) {
      expect(entry.title.trim().length).toBeGreaterThan(10);
      expect(entry.summary.trim().length).toBeGreaterThan(20);
      expect(entry.sections.length).toBeGreaterThan(0);

      const resolved = resolveInteractiveDocBySlug(entry.slugSegments);
      expect(resolved?.slug).toBe(entry.slug);
    }

    expect(resolveInteractiveDocBySlug(['non-existent', 'route'])).toBeNull();
  });

  it('Maintains 100% TC-01..TC-07 deep-link parity between InteractiveScenarioLauncher and fault-injector presets', () => {
    const canonicalIds = new Set(TC_SCENARIO_PRESETS.map((p) => p.id));
    expect(canonicalIds.size).toBe(7);

    for (const entry of INTERACTIVE_DOCS_REGISTRY) {
      for (const linkedId of entry.linkedScenarioIds) {
        expect(canonicalIds.has(linkedId)).toBe(true);
      }
    }
  });

  it('Evaluates all 5 PayloadDiffPlayground presets against real validateAffirmPayload without mocks', () => {
    expect(PAYLOAD_PLAYGROUND_PRESETS).toHaveLength(5);

    for (const preset of PAYLOAD_PLAYGROUND_PRESETS) {
      const payload = preset.buildPayload();
      const validation = validateAffirmPayload(payload);

      expect(validation.valid).toBe(preset.expectedValid);
      if (preset.expectedRule) {
        expect(validation.violations.some((v) => v.rule === preset.expectedRule)).toBe(true);
      }
    }
  });
});

import { EXPLANATION_DOCS } from '../content/explanationContent';
import { HOW_TO_DOCS } from '../content/howToContent';
import { REFERENCE_DOCS } from '../content/referenceContent';
import { TUTORIALS_DOCS } from '../content/tutorialsContent';
import type { DiataxisQuadrant, InteractiveDocEntry } from '../content/types';

export type {
  DiataxisQuadrant,
  DocCodeBlock,
  DocSection,
  DocSequenceStep,
  DocTableBlock,
  DocWidgetSlot,
  InteractiveDocEntry,
} from '../content/types';

export const INTERACTIVE_DOCS_REGISTRY: readonly InteractiveDocEntry[] = [
  ...TUTORIALS_DOCS,
  ...HOW_TO_DOCS,
  ...REFERENCE_DOCS,
  ...EXPLANATION_DOCS,
];

export function getRootColdStartDoc(): InteractiveDocEntry {
  return TUTORIALS_DOCS[0]!;
}

export function listInteractiveDocsByQuadrant(
  quadrant?: DiataxisQuadrant
): readonly InteractiveDocEntry[] {
  if (!quadrant) {
    return INTERACTIVE_DOCS_REGISTRY;
  }
  return INTERACTIVE_DOCS_REGISTRY.filter((entry) => entry.quadrant === quadrant);
}

export function resolveInteractiveDocBySlug(
  slugSegments?: readonly string[]
): InteractiveDocEntry | null {
  if (!slugSegments || slugSegments.length === 0) {
    return getRootColdStartDoc();
  }

  const joined = slugSegments.map((s) => s.trim()).filter(Boolean).join('/');
  if (joined === '' || joined === 'root' || joined === '01-five-minute-cold-start') {
    return getRootColdStartDoc();
  }

  const match = INTERACTIVE_DOCS_REGISTRY.find((entry) => entry.slug === joined);
  return match ?? null;
}

import type { ScenarioId } from '../../fault-injector';

export type DiataxisQuadrant = 'TUTORIAL' | 'HOW_TO_GUIDE' | 'REFERENCE' | 'EXPLANATION';

export type DocWidgetSlot =
  | 'COLD_START_HEALTH_BANNER'
  | 'SCENARIO_LAUNCHER'
  | 'PAYLOAD_DIFF_PLAYGROUND'
  | 'WEBHOOK_CURL_GENERATOR';

export interface DocTableBlock {
  readonly caption: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface DocCodeBlock {
  readonly label: string;
  readonly language: 'bash' | 'typescript' | 'json' | 'text';
  readonly code: string;
}

export interface DocSequenceStep {
  readonly stepNumber: number;
  readonly sourceActor: string;
  readonly targetActor: string;
  readonly message: string;
  readonly detail: string;
}

export interface DocSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
  readonly callout?: {
    readonly tone: 'ok' | 'warn' | 'info';
    readonly title: string;
    readonly body: string;
  };
  readonly table?: DocTableBlock;
  readonly codeBlock?: DocCodeBlock;
  readonly sequenceFlow?: readonly DocSequenceStep[];
  readonly widget?: DocWidgetSlot;
  readonly relatedLinks?: readonly { readonly label: string; readonly href: string }[];
}

export interface InteractiveDocEntry {
  readonly slug: string;
  readonly slugSegments: readonly string[];
  readonly href: string;
  readonly title: string;
  readonly quadrant: DiataxisQuadrant;
  readonly readingTimeMinutes: number;
  readonly summary: string;
  readonly linkedScenarioIds: readonly ScenarioId[];
  readonly canonicalContractFile: string;
  readonly topWidgets?: readonly DocWidgetSlot[];
  readonly sections: readonly DocSection[];
}

export type FeatureStatus = 'shipped' | 'evolving' | 'planned';

export type HarnessTier = 'green' | 'blue' | 'yellow' | 'orange' | 'red' | 'white';

export type DeviceFrameStyle = 'browser' | 'phone' | 'watch' | 'plain';

export interface CodeRef {
  path: string;
  role: string;
  layer: 'pure' | 'glue' | 'driver' | 'ui';
}

export interface StateFrameStep {
  key: string;
  label: string;
  badge: string;
  caption: string;
  accent?: string;
  /** 可选真实截图：随 dist/ 托管可填 "./frames/xxx.png"；严格单文件离线分发请用 data URL */
  image?: string;
  /** 无截图时的极简预览文案，便于在原型期快速表达界面态 */
  screenTitle?: string;
  screenLines?: string[];
  dimmed?: boolean;
}

export type FeatureVisualConfig =
  | {
      kind: 'state-frames';
      frameStyle: DeviceFrameStyle;
      intervalMs?: number;
      steps: StateFrameStep[];
    }
  | {
      kind: 'flow-switch';
      sourceLabel: string;
      targetLabel: string;
      primary: { label: string; activeNote: string; failedNote: string };
      fallback: { label: string; activeNote: string; standbyNote: string };
      normalBtn?: string;
      fallbackBtn?: string;
      intervalMs?: number;
    }
  | {
      kind: 'slot-ring';
      title: string;
      capacity: number;
      initialFilled: number;
      overflowNote: string;
      normalNote: string;
      corruptNote: string;
      intervalMs?: number;
    }
  | {
      kind: 'custom';
      name: string;
    };

export interface FeatureItem {
  id: string;
  title: string;
  aliases: string[];
  status: FeatureStatus;
  harness: {
    tier: HarnessTier;
    label: string;
    detail: string;
  };
  summary: string;
  behavior: {
    trigger: string;
    outcome: string;
    fallback: string;
  };
  promptExample: string;
  visual: FeatureVisualConfig;
  codeRefs: CodeRef[];
  verifyRefs: string[];
  position: { x: number; y: number };
}

export interface FeatureEdge {
  id: string;
  source: string;
  target: string;
  kind: 'evolve' | 'feed';
  label: string;
}

export interface GlossaryEntry {
  humanTerm: string;
  techTerm: string;
  plainMeaning: string;
}

export interface FeatureMapDocument {
  project: {
    name: string;
    subtitle: string;
    version: string;
    note: string;
  };
  glossary: GlossaryEntry[];
  features: FeatureItem[];
  edges: FeatureEdge[];
}

export type PyramidLayerId =
  | 'codebase'
  | 'static-analysis'
  | 'verification'
  | 'prose'
  | 'human-review';

export interface AuditLayerReport {
  id: PyramidLayerId;
  name: string;
  subtitle: string;
  tier: HarnessTier;
  tierLabel: string;
  evidenceState: string;
  headline: string;
  shortOk: string;
  shortGap: string;
  shortAction: string;
  mechanisms: string[];
  blindSpots: string[];
  action: string;
}

export interface AuditDeduction {
  id: string;
  delta: string;
  shortTitle: string;
  title: string;
  detail: string;
  featureId?: string;
}

export interface AuditScopeReport {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  trustPercent: number;
  capNote: string | null;
  verdictLevel: string;
  shortVerdict: string;
  boundarySummary: string;
  layers: AuditLayerReport[];
  deductions: AuditDeduction[];
  openQuestions?: string[];
  nextImprovement: {
    shortTitle: string;
    title: string;
    targetRange: string;
    cost: string;
    experiment: string;
    triggers: string[];
  };
}

export interface HarnessAuditDocument {
  meta: {
    projectName: string;
    commit: string;
    auditedAt: string;
    mode: string;
  };
  scopes: AuditScopeReport[];
}

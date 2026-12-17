export type FeatureStatus = 'shipped' | 'evolving' | 'planned';

export type HarnessTier = 'green' | 'blue' | 'yellow' | 'orange' | 'red' | 'white';

export type DeviceFrameStyle = 'browser' | 'phone' | 'watch' | 'plain';

export type EpistemicStatus = 'extracted_fact' | 'inferred' | 'confirmed' | 'unknown';

export type FreshnessState = 'current' | 'stale' | 'unknown';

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
  image?: string;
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
      disclaimer?: string;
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
      disclaimer?: string;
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
      disclaimer?: string;
    }
  | {
      kind: 'custom';
      name: string;
      disclaimer?: string;
    };

export interface CurrentBehaviorNote {
  revision?: string;
  trigger: string;
  outcome: string;
  fallback: string;
  refs: string[];
  checkSuggestion?: string;
  changeChecklist?: string;
}

export interface FeatureItem {
  code?: string;
  shortTag?: string;
  shortLabel?: string;
  shortNote?: string;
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
  currentBehavior?: CurrentBehaviorNote;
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
    shortName?: string;
    canvasTitle?: string;
    subtitle: string;
    version: string;
    note: string;
    revision?: string;
    demoDisclaimer?: string;
    statusPrefix?: string;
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
    snapshotBanner?: string;
    snapshotWarning?: string;
    currentRevision?: string;
    scoreLabel?: string;
  };
  scopes: AuditScopeReport[];
}

export type ArchLayerKind =
  | 'system'
  | 'model'
  | 'dataflow'
  | 'sequence'
  | 'deployment'
  | 'subview';

export interface ArchSourceRef {
  path: string;
  role?: string;
}

export interface ArchGroup {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  tone?: 'blue' | 'slate' | 'amber' | 'emerald' | 'violet';
}

export interface ArchNode {
  id: string;
  label: string;
  subtitle?: string;
  role: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  specs?: string[];
  responsibility: string;
  sourceRefs: ArchSourceRef[];
  epistemicStatus: EpistemicStatus;
  evidenceState: string;
  freshness?: FreshnessState;
  featureIds: string[];
  decisionIds?: string[];
  subViewId?: string;
}

export interface ArchEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: 'data' | 'control' | 'state' | 'boundary' | 'guard' | 'conditional';
  tensorOrPayload?: string;
  sourceRef?: string;
  epistemicStatus?: EpistemicStatus;
}

export interface SeqParticipant {
  id: string;
  label: string;
  role: string;
  specs?: string[];
  sourceRefs: ArchSourceRef[];
  featureIds: string[];
  decisionIds?: string[];
  epistemicStatus: EpistemicStatus;
  evidenceState: string;
}

export interface SeqStep {
  id: string;
  order: number;
  from: string;
  to: string;
  label: string;
  payload?: string;
  detail: string;
  kind?: 'call' | 'state' | 'return' | 'guard' | 'flush';
  sourceRefs: ArchSourceRef[];
  epistemicStatus: EpistemicStatus;
  evidenceState: string;
  freshness?: FreshnessState;
  featureIds: string[];
  decisionIds?: string[];
}

export interface ArchView {
  id: string;
  title: string;
  layer: ArchLayerKind;
  layerLabel: string;
  kind: 'graph' | 'sequence';
  summary: string;
  parentViewId?: string;
  parentNodeId?: string;
  featureIds: string[];
  sourceRefs: string[];
  epistemicStatus: EpistemicStatus;
  evidenceState: string;
  notes?: {
    fact?: string;
    boundaries?: string;
    unknowns?: string;
  };
  diagramSource?: {
    format: 'mermaid' | 'json-graph';
    code: string;
  };
  groups?: ArchGroup[];
  nodes?: ArchNode[];
  edges?: ArchEdge[];
  participants?: SeqParticipant[];
  steps?: SeqStep[];
  stateBudgetNotes?: string[];
}

export interface ArchitectureDocument {
  schemaVersion: 2;
  source: {
    revision: string;
    scope: string;
    verification: string;
    extractedAt?: string;
  };
  views: ArchView[];
}

export type DecisionOrigin =
  | 'source-code'
  | 'recorded-doc'
  | 'human-confirmed'
  | 'agent-inferred'
  | 'unknown';

export interface DecisionArchRef {
  viewId: string;
  nodeId?: string;
  label?: string;
}

export interface DesignDecision {
  id: string;
  title: string;
  scope: string;
  epistemicStatus: EpistemicStatus;
  origin: DecisionOrigin;
  choice: string;
  basis: string;
  tradeoffs: string[];
  revisitWhen: string[];
  pendingConfirmations: string[];
  sourceRefs: string[];
  snapshot: string;
  freshness?: FreshnessState;
  featureIds: string[];
  archRefs?: DecisionArchRef[];
}

export interface DecisionsDocument {
  schemaVersion: 2;
  source: {
    revision: string;
    updatedAt?: string;
    note?: string;
  };
  decisions: DesignDecision[];
}

export interface DesignClaim {
  id: string;
  featureId: string;
  statement: string;
  requiredPoint: string;
  assumptionIds: string[];
  state?: 'verified' | 'partial' | 'unknown' | 'reverify' | 'failed';
  reason?: string;
}

export interface DesignAssumption {
  id: string;
  text: string;
  basisRefs: string[];
  revision: number;
  state: 'confirmed' | 'provisional' | 'unknown' | 'disproven';
}

export interface DesignTrace {
  id: string;
  claimId: string;
  kind: 'illustrative' | 'simulated' | 'measured';
  sourceRef?: string;
  events: Array<{ id: string; label: string; sourceRef?: string }>;
}

export interface DesignEvidence {
  id: string;
  claimId: string;
  point: string;
  basisIds: string[];
  assumptionIds: string[];
  snapshot: string;
  environment: string;
  result: string;
  artifactRef: string;
  freshness?: FreshnessState;
}

export interface DesignRecovery {
  claimId: string;
  trigger: string;
  procedureRef: string;
  checkRef?: string;
  verifiedAt?: string | null;
}

export interface DesignAssetsDocument {
  schemaVersion: 2;
  source?: {
    revision?: string;
    scope?: string;
    verification?: string;
  };
  claims: DesignClaim[];
  assumptions: DesignAssumption[];
  traces: DesignTrace[];
  evidence: DesignEvidence[];
  recovery?: DesignRecovery[];
}

export const EPISTEMIC_META: Record<
  EpistemicStatus,
  { label: string; shortLabel: string; tone: 'fact' | 'inferred' | 'confirmed' | 'unknown'; hint: string }
> = {
  extracted_fact: {
    label: '提取事实',
    shortLabel: '提取事实',
    tone: 'fact',
    hint: '直接从源码、配置或清单静态核对提取，不等同于运行态已测通过。',
  },
  inferred: {
    label: '推断',
    shortLabel: '推断',
    tone: 'inferred',
    hint: '基于源码结构或边界条件推演，需实测或人工确认前不可视为已确认事实。',
  },
  confirmed: {
    label: '已确认',
    shortLabel: '已确认',
    tone: 'confirmed',
    hint: '有明确文档/人工裁决或已记录执行证据确认，并标注对应版本范围。',
  },
  unknown: {
    label: '未知',
    shortLabel: '未知',
    tone: 'unknown',
    hint: '缺少直接源码依据、运行实测或原始设计动机，明确保留为待确认。',
  },
};

export const ORIGIN_LABELS: Record<DecisionOrigin, string> = {
  'source-code': '源码静态依据',
  'recorded-doc': '项目既有记录',
  'human-confirmed': '人工确认',
  'agent-inferred': '分析推断',
  unknown: '来源未知',
};

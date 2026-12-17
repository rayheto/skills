import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Code2,
  Copy,
  Check,
  Expand,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Scale,
} from 'lucide-react';
import { DrawerResizeHandle } from './DrawerResizeHandle';
import { copyText } from '../utils/copyText';
import { computeArchLayout, DEFAULT_ARCH_NODE_W } from '../utils/archLayout';
import {
  clampDrawerWidth,
  getDrawerWidthBounds,
  loadSavedDrawerWidth,
  saveDrawerWidth,
} from '../utils/storage';
import {
  EPISTEMIC_META,
  type ArchEdge,
  type ArchitectureDocument,
  type ArchNode,
  type ArchView,
  type DecisionsDocument,
  type FeatureMapDocument,
  type SeqParticipant,
  type SeqStep,
} from '../types/feature-map';

interface ArchitectureWorkbenchProps {
  architecture: ArchitectureDocument | null;
  featureMap: FeatureMapDocument;
  decisions: DecisionsDocument | null;
  activeViewId: string;
  activeNodeId: string | null;
  history: Array<{ viewId: string; nodeId: string | null; label: string }>;
  onSelectView: (viewId: string, nodeId?: string | null, pushHistory?: boolean) => void;
  onSelectNode: (nodeId: string | null) => void;
  onGoBack: () => void;
  onJumpToFeature: (featureId: string, change?: boolean) => void;
  onJumpToDecision: (decisionId: string) => void;
  narrow: boolean;
  vw: number;
}

const DEFAULT_ARCH_DRAWER_W = 356;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.4;
const SEQ_LANE_STEP = 276;
const SEQ_PART_W = 212;
const SEQ_STEP_PITCH = 80;

const LAYER_ORDER = ['system', 'model', 'dataflow', 'sequence', 'deployment', 'subview'];

const EDGE_TONE: Record<ArchEdge['kind'], { stroke: string; dash?: string; label: string }> = {
  data: { stroke: '#2858e5', label: '数据流' },
  control: { stroke: '#475569', dash: '6 4', label: '控制流' },
  state: { stroke: '#7c3aed', label: '状态缓存' },
  boundary: { stroke: '#b45309', dash: '8 4', label: '部署/隔离边界' },
  guard: { stroke: '#0f766e', label: '门禁/约束' },
  conditional: { stroke: '#64748b', dash: '4 4', label: '条件路径' },
};

const GROUP_TONE: Record<string, { bg: string; border: string; title: string; titleBg: string }> = {
  blue: { bg: 'rgba(40, 88, 229, 0.045)', border: '#9eb8f6', title: '#1e429f', titleBg: '#edf3ff' },
  slate: { bg: 'rgba(71, 85, 105, 0.045)', border: '#cbd5e1', title: '#334155', titleBg: '#f1f5f9' },
  amber: { bg: 'rgba(217, 119, 6, 0.05)', border: '#f3c782', title: '#92400e', titleBg: '#fef3c7' },
  emerald: { bg: 'rgba(16, 185, 129, 0.05)', border: '#86d9b8', title: '#065f46', titleBg: '#e6f9f1' },
  violet: { bg: 'rgba(124, 58, 237, 0.05)', border: '#c4b5fd', title: '#5b21b6', titleBg: '#f3edff' },
};

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(z.toFixed(4))));
}

function buildFallbackArchitecture(featureMap: FeatureMapDocument): ArchitectureDocument {
  const nodes: ArchNode[] = featureMap.features.map((f, idx) => ({
    id: `fallback-${f.id}`,
    label: f.shortLabel ?? f.title,
    subtitle: f.id,
    role: 'feature',
    x: 40 + (idx % 4) * 280,
    y: 40 + Math.floor(idx / 4) * 180,
    specs: f.codeRefs.slice(0, 2).map((c) => c.path),
    responsibility: f.summary,
    sourceRefs: f.codeRefs.map((c) => ({ path: c.path, role: c.role })),
    epistemicStatus: 'extracted_fact',
    evidenceState: '由 feature-map.json 自动派生（缺失 architecture.json）',
    featureIds: [f.id],
  }));
  const edges: ArchEdge[] = featureMap.edges.map((e) => ({
    id: `fallback-${e.id}`,
    source: `fallback-${e.source}`,
    target: `fallback-${e.target}`,
    label: e.label,
    kind: e.kind === 'evolve' ? 'conditional' : 'data',
  }));
  return {
    schemaVersion: 2,
    source: {
      revision: featureMap.project.revision ?? featureMap.project.version,
      scope: '缺失 architecture.json，使用功能地图降级派生',
      verification: '未提供独立架构文件',
    },
    views: [
      {
        id: 'fallback-system-overview',
        title: '降级功能关系全景',
        layer: 'system',
        layerLabel: '降级概览',
        kind: 'graph',
        summary: '当前项目未附带 architecture.json，以下视图自动从 feature-map.json 的节点与边派生，仅供导航。',
        featureIds: featureMap.features.map((f) => f.id),
        sourceRefs: ['src/data/feature-map.json'],
        epistemicStatus: 'unknown',
        evidenceState: '降级派生 · 缺少架构清单',
        nodes,
        edges,
      },
    ],
  };
}

function generateMermaidFromView(view: ArchView): string {
  if (view.diagramSource?.code) return view.diagramSource.code;
  if (view.kind === 'sequence') {
    const lines = ['sequenceDiagram'];
    (view.participants ?? []).forEach((p) => {
      lines.push(`  participant ${p.id} as ${p.label}`);
    });
    (view.steps ?? []).forEach((s) => {
      const arrow = s.kind === 'return' ? '-->>' : '->>';
      lines.push(`  ${s.from}${arrow}${s.to}: ${s.order}. ${s.label}`);
    });
    return lines.join('\n');
  }
  const lines = ['flowchart LR'];
  (view.nodes ?? []).forEach((n) => {
    lines.push(`  ${n.id.replace(/[^a-zA-Z0-9_]/g, '_')}["${n.label}"]`);
  });
  (view.edges ?? []).forEach((e) => {
    const s = e.source.replace(/[^a-zA-Z0-9_]/g, '_');
    const t = e.target.replace(/[^a-zA-Z0-9_]/g, '_');
    lines.push(`  ${s} -->|${e.label}| ${t}`);
  });
  return lines.join('\n');
}

export const ArchitectureWorkbench: React.FC<ArchitectureWorkbenchProps> = ({
  architecture,
  featureMap,
  decisions,
  activeViewId,
  activeNodeId,
  history,
  onSelectView,
  onSelectNode,
  onGoBack,
  onJumpToFeature,
  onJumpToDecision,
  narrow,
  vw,
}) => {
  const isFallback = !architecture;
  const doc = useMemo(
    () => architecture ?? buildFallbackArchitecture(featureMap),
    [architecture, featureMap],
  );

  const view = useMemo(
    () => doc.views.find((v) => v.id === activeViewId) ?? doc.views[0],
    [doc.views, activeViewId],
  );

  const [fullscreen, setFullscreen] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [drawerWidth, setDrawerWidth] = useState(
    loadSavedDrawerWidth('workbench.arch.drawerWidth.v2') ?? DEFAULT_ARCH_DRAWER_W,
  );
  const [measuredSizes, setMeasuredSizes] = useState<Record<string, { w: number; h: number }>>({});
  const [layoutSettledViewId, setLayoutSettledViewId] = useState<string>('');
  const [viewport, setViewport] = useState({ x: 32, y: 32, zoom: 0.85 });
  const viewportRef = useRef(viewport);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    vpX: number;
    vpY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreen) {
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  // Reset measurements on view change so fresh DOM sizes are captured
  useLayoutEffect(() => {
    setMeasuredSizes({});
    setLayoutSettledViewId('');
  }, [view?.id]);

  // Measure real rendered DOM dimensions of every graph node (unscaled offsetWidth / offsetHeight)
  const measureNodesNow = useCallback(() => {
    if (!view || view.kind !== 'graph' || !worldRef.current) return;
    const nodeEls = worldRef.current.querySelectorAll<HTMLElement>('[data-arch-node]');
    if (nodeEls.length === 0) return;
    const next: Record<string, { w: number; h: number }> = {};
    nodeEls.forEach((el) => {
      const id = el.getAttribute('data-arch-node');
      if (!id) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 20 && h > 20) {
        next[id] = { w, h };
      }
    });
    setMeasuredSizes((prev) => {
      const keys = Object.keys(next);
      if (keys.length === 0) return prev;
      let changed = keys.length !== Object.keys(prev).length;
      if (!changed) {
        for (const k of keys) {
          if (
            !prev[k] ||
            Math.abs(prev[k].w - next[k].w) > 1 ||
            Math.abs(prev[k].h - next[k].h) > 1
          ) {
            changed = true;
            break;
          }
        }
      }
      return changed ? next : prev;
    });
    setLayoutSettledViewId(view.id);
  }, [view]);

  useLayoutEffect(() => {
    if (!view || view.kind !== 'graph' || showSource) return;
    measureNodesNow();
  }, [view, showSource, measureNodesNow]);

  const computedGraph = useMemo(() => {
    if (!view || view.kind !== 'graph') return null;
    return computeArchLayout(view, measuredSizes);
  }, [view, measuredSizes]);

  const applyViewport = useCallback((next: { x: number; y: number; zoom: number }) => {
    const clamped = {
      x: Math.round(next.x * 100) / 100,
      y: Math.round(next.y * 100) / 100,
      zoom: clampZoom(next.zoom),
    };
    viewportRef.current = clamped;
    setViewport(clamped);
  }, []);

  const contentBounds = useMemo(() => {
    if (!view) return { minX: 0, minY: 0, maxX: 900, maxY: 600 };
    if (view.kind === 'sequence') {
      const pCount = Math.max(2, (view.participants ?? []).length);
      const sCount = Math.max(2, (view.steps ?? []).length);
      const w = Math.max(820, 48 + (pCount - 1) * SEQ_LANE_STEP + SEQ_PART_W + 48);
      const h = Math.max(500, 128 + sCount * SEQ_STEP_PITCH + (view.stateBudgetNotes?.length ? 136 : 44));
      return { minX: 0, minY: 0, maxX: w, maxY: h };
    }
    return computedGraph?.bounds ?? { minX: 0, minY: 0, maxX: 900, maxY: 600 };
  }, [view, computedGraph]);

  const fitView = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cw = Math.max(1, contentBounds.maxX - contentBounds.minX);
    const ch = Math.max(1, contentBounds.maxY - contentBounds.minY);
    const padX = narrow ? 16 : 26;
    const padY = narrow ? 20 : 28;
    const bottomReserve = narrow ? 18 : 42;
    const availW = Math.max(120, rect.width - padX * 2);
    const availH = Math.max(120, rect.height - padY - bottomReserve);
    const zoom = clampZoom(Math.min(1.08, availW / cw, availH / ch));
    const cx = (contentBounds.minX + contentBounds.maxX) / 2;
    const cy = (contentBounds.minY + contentBounds.maxY) / 2;
    applyViewport({
      x: rect.width / 2 - cx * zoom,
      y: padY + availH / 2 - cy * zoom,
      zoom,
    });
  }, [applyViewport, contentBounds, narrow]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => fitView());
    return () => window.cancelAnimationFrame(id);
  }, [fitView, view?.id, layoutSettledViewId, fullscreen, vw]);

  // Refit smoothly when stage container changes size (e.g. right drawer resized)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let prevW = el.getBoundingClientRect().width;
    let prevH = el.getBoundingClientRect().height;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (Math.abs(width - prevW) > 4 || Math.abs(height - prevH) > 4) {
        prevW = width;
        prevH = height;
        window.requestAnimationFrame(() => fitView());
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitView]);

  const zoomBy = (factor: number, clientX?: number, clientY?: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ax = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const ay = clientY !== undefined ? clientY - rect.top : rect.height / 2;
    const prev = viewportRef.current;
    const nextZoom = clampZoom(prev.zoom * factor);
    const ratio = nextZoom / prev.zoom;
    applyViewport({
      x: ax - (ax - prev.x) * ratio,
      y: ay - (ay - prev.y) * ratio,
      zoom: nextZoom,
    });
  };

  // Highlight upstream & downstream sets
  const { upstreamIds, downstreamIds, activeEdgeIds } = useMemo(() => {
    const up = new Set<string>();
    const down = new Set<string>();
    const edgeSet = new Set<string>();
    if (!view || !activeNodeId) return { upstreamIds: up, downstreamIds: down, activeEdgeIds: edgeSet };
    if (view.kind === 'graph') {
      (view.edges ?? []).forEach((e) => {
        if (e.target === activeNodeId) {
          up.add(e.source);
          edgeSet.add(e.id);
        }
        if (e.source === activeNodeId) {
          down.add(e.target);
          edgeSet.add(e.id);
        }
      });
    } else {
      const steps = view.steps ?? [];
      const idx = steps.findIndex((s) => s.id === activeNodeId);
      if (idx >= 0) {
        if (idx > 0) up.add(steps[idx - 1].id);
        if (idx + 1 < steps.length) down.add(steps[idx + 1].id);
      }
    }
    return { upstreamIds: up, downstreamIds: down, activeEdgeIds: edgeSet };
  }, [view, activeNodeId]);

  const groupedViews = useMemo(() => {
    const groups = new Map<string, { layer: string; label: string; views: ArchView[] }>();
    doc.views.forEach((v) => {
      const key = v.layer;
      if (!groups.has(key)) {
        groups.set(key, { layer: key, label: v.layerLabel, views: [] });
      }
      groups.get(key)!.views.push(v);
    });
    return Array.from(groups.values()).sort(
      (a, b) => LAYER_ORDER.indexOf(a.layer) - LAYER_ORDER.indexOf(b.layer),
    );
  }, [doc.views]);

  const selectedGraphNode: ArchNode | null =
    view?.kind === 'graph' && activeNodeId
      ? (view.nodes ?? []).find((n) => n.id === activeNodeId) ?? null
      : null;

  const selectedSeqStep: SeqStep | null =
    view?.kind === 'sequence' && activeNodeId
      ? (view.steps ?? []).find((s) => s.id === activeNodeId) ?? null
      : null;

  const selectedSeqParticipant: SeqParticipant | null =
    view?.kind === 'sequence' && activeNodeId && !selectedSeqStep
      ? (view.participants ?? []).find((p) => p.id === activeNodeId) ?? null
      : null;

  const bounds = getDrawerWidthBounds(vw);
  const actualDrawerWidth = clampDrawerWidth(drawerWidth, vw);
  const commitWidth = (w: number) => {
    setDrawerWidth(w);
    saveDrawerWidth(w, 'workbench.arch.drawerWidth.v2');
  };

  if (!view) return null;

  const viewEp = EPISTEMIC_META[view.epistemicStatus];
  const diagramSourceCode = generateMermaidFromView(view);
  const nodeMap = new Map((view.nodes ?? []).map((n) => [n.id, n]));
  const featureById = new Map(featureMap.features.map((f) => [f.id, f]));
  const decisionById = new Map((decisions?.decisions ?? []).map((d) => [d.id, d]));

  const activeSelectionFeatureIds =
    selectedGraphNode?.featureIds ??
    selectedSeqStep?.featureIds ??
    selectedSeqParticipant?.featureIds ??
    view.featureIds;

  const activeSelectionDecisionIds =
    selectedGraphNode?.decisionIds ??
    selectedSeqStep?.decisionIds ??
    selectedSeqParticipant?.decisionIds ??
    [];

  const activeSelectionEpistemic =
    selectedGraphNode?.epistemicStatus ??
    selectedSeqStep?.epistemicStatus ??
    selectedSeqParticipant?.epistemicStatus ??
    view.epistemicStatus;

  const activeSelectionEvidenceState =
    selectedGraphNode?.evidenceState ??
    selectedSeqStep?.evidenceState ??
    selectedSeqParticipant?.evidenceState ??
    view.evidenceState;

  const activeSelectionSourceRefs: Array<{ path: string; role?: string }> =
    selectedGraphNode?.sourceRefs ??
    selectedSeqStep?.sourceRefs ??
    selectedSeqParticipant?.sourceRefs ??
    view.sourceRefs.map((path) => ({ path }));

  const activeSelectionFreshness =
    selectedGraphNode?.freshness ?? selectedSeqStep?.freshness ?? 'current';

  const gridGap = Math.max(14, 18 * viewport.zoom);
  const svgPad = 80;
  const svgMinX = contentBounds.minX - svgPad;
  const svgMinY = contentBounds.minY - svgPad;
  const svgW = Math.max(400, contentBounds.maxX - contentBounds.minX + svgPad * 2);
  const svgH = Math.max(400, contentBounds.maxY - contentBounds.minY + svgPad * 2);

  return (
    <div
      className={`arch-workbench ${fullscreen ? 'is-fullscreen' : ''} ${narrow ? 'is-narrow' : ''}`}
      data-arch-workbench
      data-active-view={view.id}
      data-layout-ready={view.kind === 'sequence' || layoutSettledViewId === view.id ? 'true' : 'false'}
    >
      {/* 左侧分层视图选择器 */}
      {!fullscreen && (
        <aside className="arch-sidebar" aria-label="架构分层视图选择">
          <div className="arch-sidebar-head">
            <div className="arch-sidebar-title">
              <Layers size={15} />
              <strong>分层架构视图</strong>
            </div>
            <small>
              基线：{doc.source.revision.slice(0, 12)} · {doc.views.length} 个视图
            </small>
          </div>
          {isFallback && (
            <div className="arch-fallback-note">
              未检测到 <code>architecture.json</code>，已自动降级为功能关系视图。
            </div>
          )}
          <div className="arch-view-groups">
            {groupedViews.map((g) => (
              <div key={g.layer} className="arch-view-group">
                <div className="arch-group-label">{g.label}</div>
                {g.views.map((v) => {
                  const active = v.id === view.id;
                  const ep = EPISTEMIC_META[v.epistemicStatus];
                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-arch-view-btn={v.id}
                      aria-pressed={active}
                      className={`arch-view-btn ${active ? 'active' : ''}`}
                      onClick={() => onSelectView(v.id, null, false)}
                    >
                      <span className="arch-view-btn-title">{v.title}</span>
                      <span className="arch-view-btn-meta">
                        <span className={`epistemic-dot tone-${ep.tone}`} />
                        <span>
                          {v.kind === 'sequence'
                            ? `${(v.steps ?? []).length} 步时序`
                            : `${(v.nodes ?? []).length} 组件`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* 中心大画布 */}
      <main className="arch-canvas-shell">
        <div className="arch-canvas-bar">
          <div className="arch-canvas-bar-left">
            {history.length > 0 && (
              <button
                type="button"
                className="arch-bar-btn is-back"
                data-arch-back
                onClick={onGoBack}
              >
                <ArrowLeft size={14} /> 回退（{history[history.length - 1].label}）
              </button>
            )}
            <div className="arch-view-heading">
              <span className="arch-layer-pill">{view.layerLabel}</span>
              <h2>{view.title}</h2>
              <span className={`epistemic-badge tone-${viewEp.tone}`}>{viewEp.label}</span>
              <span className="arch-evidence-pill">{view.evidenceState}</span>
            </div>
          </div>

          <div className="arch-canvas-bar-actions">
            <button
              type="button"
              className={`arch-bar-btn ${showSource ? 'active' : ''}`}
              data-arch-source-toggle
              onClick={() => setShowSource((v) => !v)}
            >
              <Code2 size={14} /> {showSource ? '返回画布' : '查看图源'}
            </button>
            <button type="button" className="arch-bar-btn" data-arch-fit onClick={fitView}>
              <Maximize2 size={14} /> 适配全图
            </button>
            <button
              type="button"
              className={`arch-bar-btn ${fullscreen ? 'active' : ''}`}
              data-arch-fullscreen
              onClick={() => setFullscreen((v) => !v)}
            >
              {fullscreen ? <Minimize2 size={14} /> : <Expand size={14} />}
              {fullscreen ? '退出全屏' : '全屏'}
            </button>
          </div>
        </div>

        {showSource ? (
          <div className="arch-source-panel">
            <div className="arch-source-head">
              <span>
                声明式图源（{view.diagramSource?.format ?? 'mermaid'} · 可直接编辑{' '}
                <code>src/data/architecture.json</code>）
              </span>
              <button
                type="button"
                className="arch-bar-btn"
                onClick={async () => {
                  const ok = await copyText(diagramSourceCode);
                  setCopiedSource(ok);
                  window.setTimeout(() => setCopiedSource(false), 1600);
                }}
              >
                {copiedSource ? <Check size={14} /> : <Copy size={14} />}
                {copiedSource ? '已复制图源' : '复制图源'}
              </button>
            </div>
            <pre className="arch-source-code">{diagramSourceCode}</pre>
          </div>
        ) : (
          <div
            ref={stageRef}
            className="arch-stage"
            data-arch-stage
            data-zoom={viewport.zoom.toFixed(3)}
            style={{
              backgroundSize: `${gridGap}px ${gridGap}px`,
              backgroundPosition: `${viewport.x}px ${viewport.y}px`,
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              if (
                (e.target as HTMLElement).closest(
                  '[data-arch-node], [data-seq-step], [data-seq-part], .canvas-controls-stack, button',
                )
              ) {
                return;
              }
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                vpX: viewportRef.current.x,
                vpY: viewportRef.current.y,
                moved: false,
              };
            }}
            onPointerMove={(e) => {
              const drag = dragRef.current;
              if (!drag) return;
              const dx = e.clientX - drag.startX;
              const dy = e.clientY - drag.startY;
              if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true;
              if (!drag.moved) return;
              applyViewport({
                x: drag.vpX + dx,
                y: drag.vpY + dy,
                zoom: viewportRef.current.zoom,
              });
            }}
            onPointerUp={(e) => {
              const drag = dragRef.current;
              if (!drag) return;
              dragRef.current = null;
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              if (!drag.moved) {
                onSelectNode(null);
              }
            }}
            onWheel={(e) => {
              e.preventDefault();
              zoomBy(e.deltaY < 0 ? 1.1 : 0.91, e.clientX, e.clientY);
            }}
          >
            <div
              ref={worldRef}
              className="arch-world"
              style={{
                transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
              }}
            >
              {view.kind === 'graph' && computedGraph ? (
                <>
                  {/* 1. 分组边界底框（自动完整包住成员卡片与独立标题区） */}
                  {computedGraph.groups.map((lg) => {
                    const tone = GROUP_TONE[lg.group.tone ?? 'slate'] ?? GROUP_TONE.slate;
                    return (
                      <div
                        key={lg.group.id}
                        data-arch-group={lg.group.id}
                        className="arch-group-box"
                        style={{
                          left: lg.x,
                          top: lg.y,
                          width: lg.w,
                          height: lg.h,
                          background: tone.bg,
                          borderColor: tone.border,
                        }}
                      >
                        <span
                          data-arch-group-title={lg.group.id}
                          className="arch-group-title-pill"
                          style={{
                            color: tone.title,
                            background: tone.titleBg,
                            borderColor: tone.border,
                            maxWidth: lg.titleRect.w,
                          }}
                        >
                          {lg.titleLines.map((line, i) => (
                            <React.Fragment key={i}>
                              {i > 0 && <br />}
                              {line}
                            </React.Fragment>
                          ))}
                        </span>
                      </div>
                    );
                  })}

                  {/* 2. 正交走线 SVG 层（位于节点卡片下方，但绝不穿越无关节点） */}
                  <svg
                    className="arch-edges-svg"
                    style={{ left: svgMinX, top: svgMinY }}
                    width={svgW}
                    height={svgH}
                    viewBox={`${svgMinX} ${svgMinY} ${svgW} ${svgH}`}
                    aria-hidden="true"
                  >
                    <defs>
                      {Object.entries(EDGE_TONE).map(([kind, st]) => (
                        <marker
                          key={kind}
                          id={`archArrow-${kind}`}
                          markerWidth="10"
                          markerHeight="10"
                          refX="8.5"
                          refY="5"
                          orient="auto"
                        >
                          <path d="M 1 1.5 L 8.5 5 L 1 8.5 Z" fill={st.stroke} />
                        </marker>
                      ))}
                    </defs>
                    {computedGraph.edges.map((le) => {
                      const st = EDGE_TONE[le.edge.kind] ?? EDGE_TONE.data;
                      const hasSelection = Boolean(activeNodeId);
                      const emphasized = activeEdgeIds.has(le.edge.id);
                      const opacity = hasSelection ? (emphasized ? 1 : 0.2) : 0.94;
                      return (
                        <g
                          key={le.edge.id}
                          data-arch-edge={le.edge.id}
                          data-edge-source={le.edge.source}
                          data-edge-target={le.edge.target}
                          data-edge-points={JSON.stringify(le.points)}
                          style={{ opacity }}
                        >
                          <path
                            d={le.path}
                            fill="none"
                            stroke={st.stroke}
                            strokeWidth={emphasized ? 2.6 : 1.7}
                            strokeDasharray={st.dash}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            markerEnd={`url(#archArrow-${le.edge.kind})`}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* 3. 架构组件节点层（基于实测尺寸排版） */}
                  {computedGraph.nodes.map((ln) => {
                    const { node } = ln;
                    const selected = activeNodeId === node.id;
                    const isUp = upstreamIds.has(node.id);
                    const isDown = downstreamIds.has(node.id);
                    const dimmed = Boolean(activeNodeId && !selected && !isUp && !isDown);
                    const ep = EPISTEMIC_META[node.epistemicStatus];
                    return (
                      <div
                        key={node.id}
                        data-arch-node={node.id}
                        data-node-group={ln.groupId ?? ''}
                        data-upstream={isUp ? 'true' : undefined}
                        data-downstream={isDown ? 'true' : undefined}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        style={{
                          left: ln.x,
                          top: ln.y,
                          minHeight: ln.minHeight,
                          width: node.width ?? DEFAULT_ARCH_NODE_W,
                        }}
                        className={[
                          'arch-node',
                          selected ? 'is-selected' : '',
                          isUp ? 'is-upstream' : '',
                          isDown ? 'is-downstream' : '',
                          dimmed ? 'is-dimmed' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectNode(node.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectNode(node.id);
                          }
                        }}
                      >
                        <div className="arch-node-top">
                          <span className="arch-node-role">{node.role}</span>
                          <span className={`epistemic-badge tone-${ep.tone}`}>
                            {ep.shortLabel}
                          </span>
                        </div>
                        <div className="arch-node-title">{node.label}</div>
                        {node.subtitle && <div className="arch-node-sub">{node.subtitle}</div>}
                        {node.specs && node.specs.length > 0 && (
                          <div className="arch-node-specs">
                            {node.specs.slice(0, 2).map((sp) => (
                              <code key={sp}>{sp}</code>
                            ))}
                          </div>
                        )}
                        {(isUp || isDown || node.subViewId) && (
                          <div className="arch-node-foot">
                            {isUp && <span className="rel-chip is-up">上游</span>}
                            {isDown && <span className="rel-chip is-down">下游</span>}
                            {node.subViewId && (
                              <button
                                type="button"
                                className="arch-drill-btn"
                                data-drill-subview={node.subViewId}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectView(node.subViewId!, null, true);
                                }}
                              >
                                <GitBranch size={11} /> 钻取子图 ↘
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* 4. 独立无遮挡边注释标签层（自动折行 + 几何避让，绝不与卡片/标题/其他标签重叠） */}
                  <div className="arch-edge-labels-layer" aria-hidden="true">
                    {computedGraph.edges.map((le) => {
                      if (le.labelLines.length === 0) return null;
                      const st = EDGE_TONE[le.edge.kind] ?? EDGE_TONE.data;
                      const hasSelection = Boolean(activeNodeId);
                      const emphasized = activeEdgeIds.has(le.edge.id);
                      const opacity = hasSelection ? (emphasized ? 1 : 0.24) : 0.98;
                      return (
                        <div
                          key={le.edge.id}
                          data-arch-edge-label={le.edge.id}
                          className={`arch-edge-label-pill ${emphasized ? 'is-emphasized' : ''}`}
                          style={{
                            left: le.labelRect.x,
                            top: le.labelRect.y,
                            width: le.labelRect.w,
                            minHeight: le.labelRect.h,
                            borderColor: emphasized ? st.stroke : '#cdd9ea',
                            opacity,
                          }}
                        >
                          {le.labelLines.map((line, idx) => (
                            <span
                              key={idx}
                              className={idx === 0 ? 'arch-edge-label-main' : 'arch-edge-label-sub'}
                            >
                              {line}
                            </span>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* 交互式时序/生命周期视图（宽泳道 + 完整折行不截断） */
                <div className="arch-seq-canvas" style={{ width: contentBounds.maxX }}>
                  <div className="arch-seq-participants">
                    {(view.participants ?? []).map((p, idx) => {
                      const active = activeNodeId === p.id;
                      const relatedByStep =
                        selectedSeqStep &&
                        (selectedSeqStep.from === p.id || selectedSeqStep.to === p.id);
                      const ep = EPISTEMIC_META[p.epistemicStatus];
                      return (
                        <div
                          key={p.id}
                          className="arch-seq-lane"
                          style={{ left: 32 + idx * SEQ_LANE_STEP, width: SEQ_PART_W }}
                        >
                          <button
                            type="button"
                            data-seq-part={p.id}
                            aria-pressed={active}
                            style={{ width: SEQ_PART_W }}
                            className={`arch-seq-part-card ${active ? 'is-selected' : ''} ${relatedByStep ? 'is-related' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectNode(p.id);
                            }}
                          >
                            <span className="arch-node-role">{p.role}</span>
                            <strong>{p.label}</strong>
                            <span className={`epistemic-badge tone-${ep.tone}`}>
                              {ep.shortLabel}
                            </span>
                          </button>
                          <div
                            className="arch-seq-lifeline"
                            style={{
                              height: Math.max(260, (view.steps ?? []).length * SEQ_STEP_PITCH + 36),
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="arch-seq-steps">
                    {(view.steps ?? []).map((step, sIdx) => {
                      const participants = view.participants ?? [];
                      const fromIdx = Math.max(
                        0,
                        participants.findIndex((p) => p.id === step.from),
                      );
                      const toIdx = Math.max(
                        0,
                        participants.findIndex((p) => p.id === step.to),
                      );
                      const x1 = 32 + fromIdx * SEQ_LANE_STEP + SEQ_PART_W / 2;
                      const x2 = 32 + toIdx * SEQ_LANE_STEP + SEQ_PART_W / 2;
                      const selfLoop = fromIdx === toIdx;
                      const left = selfLoop ? x1 - 115 : Math.min(x1, x2);
                      const width = selfLoop ? 230 : Math.max(244, Math.abs(x2 - x1));
                      const active = activeNodeId === step.id;
                      const isUp = upstreamIds.has(step.id);
                      const isDown = downstreamIds.has(step.id);
                      const dimmed = Boolean(
                        activeNodeId && selectedSeqStep && !active && !isUp && !isDown,
                      );
                      return (
                        <button
                          key={step.id}
                          type="button"
                          data-seq-step={step.id}
                          aria-pressed={active}
                          className={[
                            'arch-seq-step-row',
                            `kind-${step.kind ?? 'call'}`,
                            active ? 'is-selected' : '',
                            isUp ? 'is-upstream' : '',
                            isDown ? 'is-downstream' : '',
                            dimmed ? 'is-dimmed' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          style={{ top: 118 + sIdx * SEQ_STEP_PITCH, left, width }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectNode(step.id);
                          }}
                        >
                          <span className="arch-seq-step-num">#{step.order}</span>
                          <span className="arch-seq-step-body">
                            <span className="arch-seq-step-label">{step.label}</span>
                            {step.payload && (
                              <span className="arch-seq-step-payload">{step.payload}</span>
                            )}
                          </span>
                          <span className="arch-seq-step-dir">
                            {selfLoop ? '↺' : x2 > x1 ? '→' : '←'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {view.stateBudgetNotes && view.stateBudgetNotes.length > 0 && (
                    <div
                      className="arch-seq-budget-box"
                      style={{ top: 134 + (view.steps ?? []).length * SEQ_STEP_PITCH }}
                    >
                      <strong>状态规模与推算边界（非峰值内存实测）</strong>
                      <ul>
                        {view.stateBudgetNotes.map((note) => (
                          <li key={note}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 画布图例与缩放控制 */}
            <div className="arch-canvas-legend">
              {view.kind === 'graph' ? (
                <>
                  <span>实线蓝：数据流</span>
                  <span>紫：状态缓存</span>
                  <span>青：门禁约束</span>
                  <span>虚线橙：部署/隔离边界</span>
                  <span>点选节点高亮上下游</span>
                </>
              ) : (
                <span>点击参与者或任意时序步骤，右侧查看源码位置、状态公式与证据边界</span>
              )}
            </div>

            <div className="canvas-controls-stack" role="group" aria-label="架构画布缩放控制">
              <button
                type="button"
                className="canvas-ctrl-btn"
                aria-label="放大架构画布"
                onClick={() => zoomBy(1.18)}
              >
                <Plus size={15} />
              </button>
              <button
                type="button"
                className="canvas-ctrl-btn"
                aria-label="缩小架构画布"
                onClick={() => zoomBy(0.85)}
              >
                <Minus size={15} />
              </button>
              <button
                type="button"
                className="canvas-ctrl-btn"
                aria-label="适配全图"
                onClick={fitView}
              >
                <Maximize2 size={14} />
              </button>
              <span className="canvas-zoom-readout">{Math.round(viewport.zoom * 100)}%</span>
            </div>
          </div>
        )}
      </main>

      {/* 右侧可调宽组件详情抽屉 */}
      {!fullscreen && (
        <aside
          className="arch-detail-drawer"
          aria-label="架构组件详情"
          style={narrow ? undefined : { width: actualDrawerWidth }}
        >
          {!narrow && (
            <DrawerResizeHandle
              width={actualDrawerWidth}
              minWidth={bounds.min}
              maxWidth={bounds.max}
              onPreviewWidth={setDrawerWidth}
              onCommitWidth={commitWidth}
              onResetWidth={() => commitWidth(DEFAULT_ARCH_DRAWER_W)}
            />
          )}

          <div className="arch-detail-scroll">
            <div className="arch-detail-head">
              <small>
                {selectedGraphNode
                  ? `COMPONENT / ${selectedGraphNode.id}`
                  : selectedSeqStep
                    ? `SEQUENCE STEP #${selectedSeqStep.order}`
                    : selectedSeqParticipant
                      ? `PARTICIPANT / ${selectedSeqParticipant.id}`
                      : `VIEW / ${view.id}`}
              </small>
              <h3>
                {selectedGraphNode?.label ??
                  selectedSeqStep?.label ??
                  selectedSeqParticipant?.label ??
                  view.title}
              </h3>
              <div className="arch-detail-badges">
                <span
                  className={`epistemic-badge tone-${EPISTEMIC_META[activeSelectionEpistemic].tone}`}
                  title={EPISTEMIC_META[activeSelectionEpistemic].hint}
                >
                  {EPISTEMIC_META[activeSelectionEpistemic].label}
                </span>
                <span className="arch-evidence-pill">{activeSelectionEvidenceState}</span>
                {activeSelectionFreshness === 'stale' && (
                  <span className="epistemic-badge tone-unknown">证据过期 · 待复验</span>
                )}
              </div>
              <p className="arch-epistemic-hint">
                {EPISTEMIC_META[activeSelectionEpistemic].hint}
              </p>
            </div>

            <section className="arch-detail-sec">
              <h4>职责与边界说明</h4>
              <p>
                {selectedGraphNode?.responsibility ??
                  selectedSeqStep?.detail ??
                  (selectedSeqParticipant
                    ? `角色：${selectedSeqParticipant.role}`
                    : view.summary)}
              </p>
              {selectedGraphNode?.subViewId && (
                <button
                  type="button"
                  className="arch-action-btn is-primary"
                  data-detail-drill={selectedGraphNode.subViewId}
                  onClick={() => onSelectView(selectedGraphNode.subViewId!, null, true)}
                >
                  <GitBranch size={14} /> 钻取进入子图视图 ↘
                </button>
              )}
              {view.parentViewId && !selectedGraphNode && (
                <button
                  type="button"
                  className="arch-action-btn"
                  onClick={() => onSelectView(view.parentViewId!, view.parentNodeId ?? null, false)}
                >
                  <ArrowLeft size={14} /> 返回父视图
                </button>
              )}
            </section>

            {(selectedGraphNode?.specs?.length ||
              selectedSeqParticipant?.specs?.length ||
              selectedSeqStep?.payload) && (
              <section className="arch-detail-sec">
                <h4>张量维度 / 关键规格</h4>
                <ul className="arch-spec-list">
                  {selectedSeqStep?.payload && (
                    <li>
                      <code>{selectedSeqStep.payload}</code>
                    </li>
                  )}
                  {(selectedGraphNode?.specs ?? selectedSeqParticipant?.specs ?? []).map((sp) => (
                    <li key={sp}>
                      <code>{sp}</code>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {selectedGraphNode && (
              <section className="arch-detail-sec">
                <h4>上下游链路</h4>
                <div className="arch-rel-group">
                  <strong>上游（{upstreamIds.size}）</strong>
                  {upstreamIds.size === 0 ? (
                    <span className="arch-muted">当前视图入口节点</span>
                  ) : (
                    Array.from(upstreamIds).map((uid) => {
                      const n = nodeMap.get(uid);
                      return (
                        <button
                          key={uid}
                          type="button"
                          className="arch-jump-chip"
                          onClick={() => onSelectNode(uid)}
                        >
                          ← {n?.label ?? uid}
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="arch-rel-group">
                  <strong>下游（{downstreamIds.size}）</strong>
                  {downstreamIds.size === 0 ? (
                    <span className="arch-muted">当前视图出口节点</span>
                  ) : (
                    Array.from(downstreamIds).map((did) => {
                      const n = nodeMap.get(did);
                      return (
                        <button
                          key={did}
                          type="button"
                          className="arch-jump-chip"
                          onClick={() => onSelectNode(did)}
                        >
                          → {n?.label ?? did}
                        </button>
                      );
                    })
                  )}
                </div>
              </section>
            )}

            <section className="arch-detail-sec">
              <h4>源码定位与证据引用</h4>
              {activeSelectionSourceRefs.length > 0 ? (
                <ul className="arch-ref-list">
                  {activeSelectionSourceRefs.map((ref) => (
                    <li key={`${ref.path}-${ref.role ?? ''}`}>
                      <code>{ref.path}</code>
                      {ref.role && <span>{ref.role}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="arch-muted">暂未登记源码引用。</p>
              )}
            </section>

            <section className="arch-detail-sec">
              <h4>关联功能地图（双向跳转）</h4>
              {activeSelectionFeatureIds.length > 0 ? (
                <div className="arch-jump-list">
                  {activeSelectionFeatureIds.map((fid) => {
                    const f = featureById.get(fid);
                    return (
                      <button
                        key={fid}
                        type="button"
                        data-arch-jump-feature={fid}
                        className="arch-jump-btn"
                        onClick={() => onJumpToFeature(fid, false)}
                      >
                        <span>{f?.title ?? fid}</span>
                        <ArrowUpRight size={13} />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="arch-muted">无直接绑定功能。</p>
              )}
            </section>

            {activeSelectionDecisionIds.length > 0 && (
              <section className="arch-detail-sec">
                <h4>关联设计决策</h4>
                <div className="arch-jump-list">
                  {activeSelectionDecisionIds.map((did) => {
                    const d = decisionById.get(did);
                    return (
                      <button
                        key={did}
                        type="button"
                        data-arch-jump-decision={did}
                        className="arch-jump-btn"
                        onClick={() => onJumpToDecision(did)}
                      >
                        <span>
                          <Scale size={12} /> {d?.title ?? did}
                        </span>
                        <ArrowUpRight size={13} />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {view.notes && (
              <section className="arch-detail-sec arch-notes-sec">
                <h4>视图核对边界</h4>
                {view.notes.fact && (
                  <p>
                    <b>提取事实：</b>
                    {view.notes.fact}
                  </p>
                )}
                {view.notes.boundaries && (
                  <p>
                    <b>边界与推算：</b>
                    {view.notes.boundaries}
                  </p>
                )}
                {view.notes.unknowns && (
                  <p className="notice">
                    <b>未知与待确认：</b>
                    {view.notes.unknowns}
                  </p>
                )}
              </section>
            )}
          </div>
        </aside>
      )}
    </div>
  );
};
